// Prova della funzione del server dell'assistente dentro Deno, il motore su cui gira online, caricata come viene pubblicata:
// un file di una riga che rimanda al sorgente con un indirizzo http, con la libreria vera di Supabase e quella vera di Anthropic.
// test/assistente.test.js prova le regole con librerie finte; qui si vede che il file si carica davvero, che le librerie vere
// vengono usate nel modo giusto e che richieste e risposte passano dalla rete come online.
// Il database e il servizio di intelligenza artificiale sono finti e vivono in questo programma, su 127.0.0.1. La funzione parte
// con il permesso di rete per il solo 127.0.0.1: verso internet non può uscire niente, e non si spende niente. Dati di fantasia.
// Uso: node test/assistente-deno.cjs            (serve Deno 2: se non c'è, la prova viene saltata ed esce con 2)
//      DENO=/percorso/di/deno node test/assistente-deno.cjs
//      Per avere Deno senza installarlo nel sistema: npm install --prefix /tmp/deno deno   e poi DENO=/tmp/deno/node_modules/.bin/deno
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const DENO = process.env.DENO || 'deno';
const SORGENTE = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'assistente', 'index.ts'), 'utf8');
const C = n => String(n).repeat(32).slice(0, 32), CONV = n => 'conv' + String(n).repeat(24).slice(0, 24);
const CHIAVE_SERVIZIO = 'chiave-finta-del-servizio', CHIAVE_SERVER = 'chiave-finta-del-server', JWT_SI = 'aaa.bbb.ccc', JWT_NO = 'ddd.eee.fff';
const salta = perche => { console.log('SALTATA: ' + perche); process.exit(2); };

const versione = spawnSync(DENO, ['--version'], { encoding: 'utf8' });
if (versione.error || versione.status !== 0) salta('qui non c\'è Deno (npm install --prefix /tmp/deno deno, poi DENO=/tmp/deno/node_modules/.bin/deno)');
if (Number((/deno (\d+)\./.exec(versione.stdout) || [])[1]) < 2) salta('serve Deno 2 o più recente, qui c\'è ' + versione.stdout.split('\n')[0]);

/* ---------- il finto database, come lo vede la libreria di Supabase (PostgREST) ---------- */
let orologio = 0;
const adessoDb = () => '2026-12-09T04:10:00.' + String(++orologio).padStart(6, '0') + '+00:00';
let docs = [], viste = { db: [], ai: [], sconosciuti: [] }, ai = { modo: 'ok', risposta: null, prima: null };
function azzera() {
  orologio = 0;
  docs = [
    { coll: 'strutture', id: 's1', data: { nome: 'Palazzo di Prova', tassa: 3.5 } },
    { coll: 'strutture', id: 's2', data: { nome: 'Seconda di Prova', tassa: 0 } },
    { coll: 'impostazioni', id: 'generale', data: { tassaMaxNotti: 4 } },
    { coll: 'impostazioni', id: 'ospiti-s1', data: { firma: 'Lo staff di prova', telefono: '+39 000 0000000', checkinDa: '15:00', checkinA: '20:00', chatCodice: C('a'), privacyTitolare: 'Prova S.r.l.', privacyEmail: 'privacy@example.com', wifiNome: 'Rete-Prova', wifiPassword: 'segreta-di-prova' } },
    { coll: 'impostazioni', id: 'ospiti-s2', data: { chatCodice: C('b') } },
    { coll: 'impostazioni', id: 'assistente', data: { attivo: true, modello: 'claude-haiku-5-5', maxGiorno: 50 } },
    { coll: 'prenotazioni', id: 'p1', data: { referente: 'PROVA Segreta', telefono: '000' } },
  ].map(r => ({ ...r, updated_at: adessoDb() }));
  viste = { db: [], ai: [], sconosciuti: [] }; ai = { modo: 'ok', risposta: null, prima: null };
}
const valore = (r, col) => col.startsWith('data->>') ? ((r.data || {})[col.slice(7)] == null ? null : String(r.data[col.slice(7)])) : r[col];
function passa(r, col, cond) {
  const v = valore(r, col);
  if (cond.startsWith('eq.')) return v != null && String(v) === cond.slice(3);
  if (cond.startsWith('like.')) return v != null && new RegExp('^' + cond.slice(5).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$').test(String(v));
  if (cond.startsWith('in.(') && cond.endsWith(')')) return cond.slice(4, -1).split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(v));
  throw new Error('filtro non previsto: ' + col + '=' + cond);
}
function filtra(q) {
  let righe = docs.slice();
  for (const [k, v] of q) { if (['select', 'limit', 'on_conflict', 'columns', 'order'].includes(k)) continue; righe = righe.filter(r => passa(r, k, v)); }
  return righe;
}
const scegli = (r, select) => { if (!select || select === '*') return r; const o = {}; for (const c of select.split(',')) o[c] = r[c]; return o; };
function finteRest(req, res, url, corpo) {
  const q = url.searchParams, p = url.pathname, h = req.headers;
  viste.db.push({ m: req.method, p, q: q.toString(), prefer: h.prefer || '', chiave: h.apikey || '', corpo });
  const json = (stato, o) => { res.writeHead(stato, { 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)); };
  if (h.apikey !== CHIAVE_SERVER) return json(401, { message: 'chiave del server sbagliata' });
  if (p === '/rest/v1/rpc/assistente_chiave') return json(200, CHIAVE_SERVIZIO);
  if (p === '/rest/v1/rpc/utente_abilitato') return json(200, JSON.parse(corpo || '{}').utente === 'utente-abilitato');
  if (p !== '/rest/v1/docs') { viste.sconosciuti.push(req.method + ' ' + p); return json(404, { message: 'non previsto' }); }
  if (req.method === 'GET') {
    let righe = filtra(q); const lim = Number(q.get('limit')); if (lim) righe = righe.slice(0, lim);
    return json(200, righe.map(r => scegli(r, q.get('select'))));
  }
  if (req.method === 'POST') {
    const nuove = [].concat(JSON.parse(corpo)), unisci = /resolution=merge-duplicates/.test(h.prefer || '');
    for (const n of nuove) {
      const c = docs.find(r => r.coll === n.coll && r.id === n.id);
      if (c && !unisci) return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "docs_pkey"' });
      if (c) Object.assign(c, n, { updated_at: adessoDb() }); else docs.push({ ...n, updated_at: adessoDb() });
    }
    return /return=representation/.test(h.prefer || '') ? json(201, nuove) : json(201);
  }
  if (req.method === 'PATCH') {
    const righe = filtra(q), cambi = JSON.parse(corpo);
    for (const r of righe) Object.assign(r, cambi, { updated_at: adessoDb() });
    return /return=representation/.test(h.prefer || '') ? json(200, righe.map(r => scegli(r, q.get('select')))) : json(204);
  }
  viste.sconosciuti.push(req.method + ' ' + p); return json(405, { message: 'non previsto' });
}
function finteAuth(req, res) {
  const jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const json = (stato, o) => { res.writeHead(stato, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const utente = (id, email) => ({ id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' });
  if (jwt === JWT_SI) return json(200, utente('utente-abilitato', 'titolare@example.com'));
  if (jwt === JWT_NO) return json(200, utente('utente-qualsiasi', 'altro@example.com'));
  return json(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
}
/* ---------- il finto servizio di intelligenza artificiale ---------- */
function finteAi(req, res, url, corpo) {
  let p = null; try { p = JSON.parse(corpo); } catch (e) { /* si vede nei controlli */ }
  if (ai.prima) { const f = ai.prima; ai.prima = null; f(); }
  viste.ai.push({ p: url.pathname + url.search, h: req.headers, corpo: p });
  const json = (stato, o, altre) => { res.writeHead(stato, { 'Content-Type': 'application/json', 'request-id': 'req_finta', ...(altre || {}) }); res.end(JSON.stringify(o)); };
  const errore = (stato, tipo) => json(stato, { type: 'error', error: { type: tipo, message: 'errore finto ' + stato }, request_id: 'req_finta' }, stato === 429 ? { 'retry-after': '0' } : {});
  const errori = { 400: 'invalid_request_error', 401: 'authentication_error', 402: 'billing_error', 403: 'permission_error', 404: 'not_found_error', 429: 'rate_limit_error', 500: 'api_error' };
  if (ai.modo === 'tetto') return json(429, { type: 'error', error: { type: 'rate_limit_error', message: 'errore finto: tetto di spesa', details: { error_code: 'enforced_spend_limit_reached' } }, request_id: 'req_finta' }, { 'retry-after': '0' });
  if (ai.modo === 'cade') { req.socket.destroy(); return; }
  if (errori[ai.modo]) return errore(Number(ai.modo), errori[ai.modo]);
  const r = ai.risposta || { risposta: 'Il check-in è dalle 15:00 alle 20:00.', serve_persona: false, motivo: '', lingua: 'it' };
  return json(200, { id: 'msg_finta', type: 'message', role: 'assistant', model: (p || {}).model, content: [{ type: 'text', text: ai.modo === 'storto' ? 'questo non è nel formato' : JSON.stringify(r) }],
    stop_reason: ai.modo === 'rifiuto' ? 'refusal' : ai.modo === 'troncata' ? 'max_tokens' : 'end_turn', stop_sequence: null, usage: { input_tokens: 900, output_tokens: 40 } });
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1'); let corpo = '';
  req.on('data', d => { corpo += d; });
  req.on('end', () => {
    try {
      /* Il sorgente esce come da raw.githubusercontent.com: testo semplice, e il tipo lo dice il nome del file. */
      if (url.pathname.endsWith('/supabase/functions/assistente/index.ts')) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(SORGENTE); }
      if (url.pathname.startsWith('/rest/v1/')) return finteRest(req, res, url, corpo);
      if (url.pathname.startsWith('/auth/v1/')) return finteAuth(req, res);
      if (url.pathname.startsWith('/anthropic/')) return finteAi(req, res, url, corpo);
      viste.sconosciuti.push(req.method + ' ' + url.pathname); res.writeHead(404); res.end('{}');
    } catch (e) { viste.sconosciuti.push('ERRORE ' + e.message); res.writeHead(500); res.end('{}'); }
  });
});

let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'NO   ') + t + (e !== undefined && !x ? ' -> ' + JSON.stringify(e) : '')); };
const aspetta = ms => new Promise(r => setTimeout(r, ms));
const lancia = (argomenti, opzioni) => new Promise(fatto => { const c = spawn(DENO, argomenti, opzioni); let t = ''; c.stdout.on('data', d => { t += d; }); c.stderr.on('data', d => { t += d; }); c.on('error', e => fatto({ codice: 1, t: String(e) })); c.on('close', codice => fatto({ codice, t })); });
const portaLibera = () => new Promise(r => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'assistente-deno-'));
let figlio = null;
const chiudi = codice => { try { if (figlio) figlio.kill(); } catch (e) { /* già fermo */ } try { server.close(); } catch (e) { /* già chiuso */ } try { fs.rmSync(cartella, { recursive: true, force: true }); } catch (e) { /* resta nella cartella temporanea */ } process.exit(codice); };
setTimeout(() => { console.log('NO   la prova non è finita in tre minuti'); chiudi(1); }, 180000).unref();

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const P = server.address().port, Q = await portaLibera(), QUI = 'http://127.0.0.1:' + P;
  const conRete = { ...process.env, NO_COLOR: '1', NO_PROXY: [process.env.NO_PROXY || process.env.no_proxy || '', '127.0.0.1', 'localhost'].filter(Boolean).join(',') };
  /* Le librerie: le stesse righe di importazione della funzione. Se non si riescono a scaricare, qui la prova non si può fare. */
  const librerie = path.join(cartella, 'librerie.ts'), una = path.join(cartella, 'index.ts');
  fs.writeFileSync(librerie, SORGENTE.split('\n').filter(r => /^import .* from '(jsr|npm):/.test(r)).join('\n') + '\n');
  let r = await lancia(['cache', librerie], { cwd: cartella, env: conRete });
  if (r.codice !== 0) { console.log(r.t.trim().split('\n').slice(-3).join('\n')); try { fs.rmSync(cartella, { recursive: true, force: true }); } catch (e) { /* pazienza */ } server.close(); salta('Deno non riesce a scaricare le librerie della funzione (serve la rete verso jsr.io e registry.npmjs.org)'); }
  /* La funzione, come viene pubblicata: un file di una riga che rimanda al sorgente. */
  fs.writeFileSync(una, "import '" + QUI + "/Claudio33-star/gestionale/0000000000000000000000000000000000000000/supabase/functions/assistente/index.ts';\n");
  const importa = '--allow-import=jsr.io:443,127.0.0.1:' + P;
  r = await lancia(['cache', importa, '--reload=' + QUI, una], { cwd: cartella, env: conRete });
  ok(r.codice === 0, 'Deno carica la funzione da un indirizzo http, con le librerie jsr: e npm: dentro il file remoto', r.t.slice(-600));
  if (r.codice !== 0) chiudi(1);
  /* La funzione gira senza scaricare più niente e senza poter uscire da 127.0.0.1; dell'ambiente vede solo quello che serve. */
  const ambiente = { PATH: process.env.PATH, HOME: process.env.HOME, NO_COLOR: '1', SUPABASE_URL: QUI, SUPABASE_SERVICE_ROLE_KEY: CHIAVE_SERVER, ANTHROPIC_BASE_URL: QUI + '/anthropic', DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:' + Q };
  if (process.env.DENO_DIR) ambiente.DENO_DIR = process.env.DENO_DIR;
  figlio = spawn(DENO, ['run', '--cached-only', '--no-prompt', '--allow-env', importa, '--allow-net=127.0.0.1', una], { cwd: cartella, env: ambiente });
  let registri = ''; figlio.stdout.on('data', d => { registri += d; }); figlio.stderr.on('data', d => { registri += d; });
  const F = 'http://127.0.0.1:' + Q + '/assistente';
  let su = false; for (let i = 0; i < 120 && !su; i++) { await aspetta(250); try { su = (await fetch(F, { method: 'GET' })).status === 405; } catch (e) { /* non ancora */ } }
  ok(su, 'la funzione parte dentro Deno e risponde', registri.slice(-600));
  if (!su) chiudi(1);
  const chiama = async (corpo, o) => {
    const risposta = await fetch(F, { method: 'POST', headers: { 'Content-Type': 'application/json', ...((o || {}).h || {}) }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
    let j = null; try { j = await risposta.json(); } catch (e) { /* vuoto */ }
    return { stato: risposta.status, corpo: j || {} };
  };
  const doc = (coll, id) => (docs.find(x => x.coll === coll && x.id === id) || {}).data;
  const con = jwt => ({ h: { Authorization: 'Bearer ' + jwt } });

  /* --- la porta d'ingresso --- */
  azzera();
  let h = await fetch(F, { method: 'OPTIONS', headers: { Origin: 'https://claudio33-star.github.io' } });
  ok(h.status === 204 && h.headers.get('access-control-allow-origin') === 'https://claudio33-star.github.io', 'risponde alla pagina pubblicata');
  h = await fetch(F, { method: 'OPTIONS', headers: { Origin: 'https://esempio.example' } });
  ok(h.headers.get('access-control-allow-origin') === null, 'a un altro sito il browser non lascia leggere la risposta');
  r = await chiama('questo non è json');
  ok(r.stato === 400 && r.corpo.motivo === 'richiesta' && !viste.db.length, 'una richiesta che non è nostra: 400, e il database non viene toccato', r);
  r = await chiama(JSON.stringify({ a: 'apri', c: C('a'), x: 'y'.repeat(13000) }));
  ok(r.stato === 413 && !viste.db.length, 'una richiesta troppo grande non viene letta fino in fondo', r.stato);

  /* --- apri --- */
  r = await chiama({ a: 'apri', c: C('z') });
  const cerca = viste.db[0] || {}, cercato = new URLSearchParams(cerca.q || '');
  ok(r.stato === 404 && r.corpo.motivo === 'non-valido' && viste.db.length === 1 && cerca.m === 'GET' && cercato.get('data->>chatCodice') === 'eq.' + C('z') && cercato.get('id') === 'like.ospiti-%' && cerca.chiave === CHIAVE_SERVER,
    'un codice inventato: 404 non-valido, con una sola ricerca nel database fatta con la chiave del server', [r, cerca.q]);
  viste.db.length = 0;
  r = await chiama({ a: 'apri', c: C('a') });
  ok(r.stato === 200 && JSON.stringify(r.corpo) === JSON.stringify({ ok: true, struttura: 'Palazzo di Prova', firma: 'Lo staff di prova', telefono: '+39 000 0000000', titolare: 'Prova S.r.l.', email: 'privacy@example.com', attivo: true }) && !viste.ai.length,
    'apri: struttura, contatti, chi tratta i dati, assistente attivo; nessuna richiesta al servizio', r.corpo);
  ok(viste.db.some(x => x.p === '/rest/v1/rpc/assistente_chiave' && x.m === 'POST') && !viste.sconosciuti.length, 'la chiave del servizio viene chiesta al database con la funzione riservata', viste.sconosciuti);
  r = await chiama({ a: 'apri', c: C('b') });
  ok(r.corpo.titolare === 'Seconda di Prova' && r.corpo.email === '' && r.corpo.firma === '', 'apri sulla seconda struttura: chi tratta i dati è la struttura', r.corpo);

  /* --- chiedi: una domanda, una risposta, con la libreria vera --- */
  viste.db.length = 0;
  r = await chiama({ a: 'chiedi', c: C('a'), conv: CONV(1), testo: 'A che ora è il check-in?' });
  const v = viste.ai[0] || { p: '', h: {}, corpo: {} }, b = v.corpo || {};
  ok(r.stato === 200 && r.corpo.ok && r.corpo.risposta === 'Il check-in è dalle 15:00 alle 20:00.' && r.corpo.persona === false && viste.ai.length === 1, 'chiedi: la risposta del servizio arriva all\'ospite', r);
  ok(v.p.startsWith('/anthropic/v1/messages') && (v.h['x-api-key'] === CHIAVE_SERVIZIO || v.h.authorization === 'Bearer ' + CHIAVE_SERVIZIO) && String(v.h['anthropic-beta']).includes('server-side-fallback-2026-07-01') && !!v.h['anthropic-version'],
    'la richiesta parte con la chiave scritta dal proprietario e con la riserva per i rifiuti', [v.p, Object.keys(v.h)]);
  ok(b.model === 'claude-haiku-5-5' && b.max_tokens === 4096 && Array.isArray(b.system) && b.system[0].cache_control && b.system[0].cache_control.type === 'ephemeral' && /Oggi è /.test(b.system[1].text) && b.output_config.effort === 'low'
    && b.output_config.format.type === 'json_schema' && b.fallbacks === 'default' && !('betas' in b) && b.messages.length === 1 && b.messages[0].content === 'A che ora è il check-in?' && !b.stream,
    'la richiesta ha il modello scelto, le istruzioni in memoria, il formato fisso e l\'impegno basso', Object.keys(b));
  ok(/Palazzo di Prova/.test(b.system[0].text) && /dalle 15:00 alle 20:00/.test(b.system[0].text) && !/segreta-di-prova/.test(b.system[0].text) && !/PROVA Segreta/.test(JSON.stringify(b)) && !JSON.stringify(b).includes(C('a')),
    'nelle istruzioni ci sono le informazioni della struttura; non la password del Wi-Fi (non scelta), non le prenotazioni, non il codice');
  let cv = doc('conversazioni', 's1-' + CONV(1));
  ok(!!cv && cv.strutturaId === 's1' && cv.n === 1 && cv.messaggi.length === 2 && cv.messaggi[0].d === 'o' && cv.messaggi[1].d === 'a' && cv.lingua === 'it' && !cv.daGuardare && (doc('stato', 'assistente') || {}).n === 1,
    'la conversazione è salvata nel database e la richiesta è contata', [cv, doc('stato', 'assistente')]);
  const ins = viste.db.find(x => x.m === 'POST' && x.p === '/rest/v1/docs' && /conversazioni/.test(x.corpo)), primo = viste.db.find(x => x.m === 'POST' && x.p === '/rest/v1/docs' && /"stato"/.test(x.corpo));
  const posto = viste.db.findIndex(x => x.m === 'POST' && /"stato"/.test(x.corpo || '')), domandaAi = viste.db.findIndex(x => x.m === 'POST' && /conversazioni/.test(x.corpo || ''));
  ok(!!ins && !/merge-duplicates/.test(ins.prefer) && !!primo && !/merge-duplicates/.test(primo.prefer) && posto >= 0 && posto < domandaAi, 'la conversazione nuova è un inserimento; il posto nel conto del giorno si prenota con un inserimento, prima di spendere', [ins && ins.prefer, primo && primo.prefer, posto, domandaAi]);

  /* --- la seconda domanda rilegge la conversazione e la aggiorna solo se nessuno l'ha toccata --- */
  viste.db.length = 0; viste.ai.length = 0; ai.risposta = { risposta: 'Lo chiedo a chi gestisce la casa. Come ti chiami?', serve_persona: true, motivo: 'Chiede di partire alle 14.', lingua: 'it' };
  r = await chiama({ a: 'chiedi', c: C('a'), conv: CONV(1), testo: 'Posso partire alle 14?' });
  cv = doc('conversazioni', 's1-' + CONV(1));
  const agg = viste.db.find(x => x.m === 'PATCH' && /coll=eq\.conversazioni/.test(x.q)), aggConto = viste.db.find(x => x.m === 'PATCH' && /coll=eq\.stato/.test(x.q));
  ok(!!aggConto && /return=representation/.test(aggConto.prefer) && String(new URLSearchParams(aggConto.q).get('updated_at')).startsWith('eq.2026-12-09T04:10:00.'), 'il conto del giorno sale solo se nel frattempo nessun altro lo ha toccato (updated_at)', aggConto && aggConto.q);
  ok(r.stato === 200 && r.corpo.persona === true && viste.ai[0].corpo.messages.length === 3 && viste.ai[0].corpo.messages[1].role === 'assistant' && cv.n === 2 && cv.messaggi.length === 4 && cv.daGuardare === true && cv.vista === false && cv.motivo === 'Chiede di partire alle 14.' && doc('stato', 'assistente').n === 2,
    'la seconda domanda porta con sé la conversazione; quando serve una persona la conversazione viene segnata', [r.corpo, cv && cv.n]);
  ok(!!agg && /return=representation/.test(agg.prefer) && String(new URLSearchParams(agg.q).get('updated_at')).startsWith('eq.2026-12-09T04:10:00.'), 'l\'aggiornamento passa solo se la scheda non è cambiata nel frattempo (updated_at)', agg && agg.q);
  /* qualcuno segna la conversazione come vista mentre l'assistente scrive: la scrittura riprova e non perde niente */
  const scheda = docs.find(x => x.coll === 'conversazioni' && x.id === 's1-' + CONV(1));
  ai.prima = () => { scheda.data = { ...scheda.data, vista: true }; scheda.updated_at = adessoDb(); };
  ai.risposta = null; viste.db.length = 0;
  r = await chiama({ a: 'chiedi', c: C('a'), conv: CONV(1), testo: 'Grazie' });
  cv = doc('conversazioni', 's1-' + CONV(1));
  ok(r.stato === 200 && cv.messaggi.length === 6 && cv.vista === true && viste.db.filter(x => x.m === 'PATCH' && /coll=eq\.conversazioni/.test(x.q)).length === 2, 'se nel frattempo qualcuno ha segnato la conversazione, la scrittura riprova e tiene tutte e due le cose', [cv.messaggi.length, cv.vista, viste.db.filter(x => x.m === 'PATCH' && /coll=eq\.conversazioni/.test(x.q)).length]);

  /* --- il tetto giornaliero con domande che arrivano insieme, con la libreria vera di Supabase --- */
  const regoleDb = docs.find(x => x.coll === 'impostazioni' && x.id === 'assistente'), contoDb = () => (docs.find(x => x.coll === 'stato' && x.id === 'assistente') || {}).data || {};
  regoleDb.data = { ...regoleDb.data, maxGiorno: contoDb().n + 4 }; viste.ai.length = 0; ai.risposta = null;
  const insieme = await Promise.all(Array.from({ length: 40 }, (_, i) => chiama({ a: 'chiedi', c: C('a'), conv: 'insieme' + String(i).padStart(20, '0'), testo: 'domanda ' + i })));
  ok(viste.ai.length === 4 && insieme.filter(x => x.stato === 200).length === 4 && insieme.filter(x => x.stato === 429).length === 36 && contoDb().n === regoleDb.data.maxGiorno && insieme.filter(x => x.stato === 429).every(x => x.corpo.telefono === '+39 000 0000000'),
    'quaranta domande nello stesso istante con quattro posti rimasti: al servizio ne arrivano quattro, le altre ricevono i contatti', [viste.ai.length, insieme.map(x => x.stato).join(''), contoDb()]);
  regoleDb.data = { ...regoleDb.data, maxGiorno: 50 }; docs.find(x => x.coll === 'stato' && x.id === 'assistente').data = { giorno: contoDb().giorno, n: 3 };

  /* --- quando il servizio non va: la domanda resta, la conversazione viene segnata, l'ospite riceve i contatti --- */
  /* Quante richieste arrivano al finto servizio: la libreria riprova una volta sola; quando la connessione cade, anche chi la apre può
     ritentare una volta per conto suo. Quindi mai più di quattro. */
  for (const [modo, minimo] of [['rifiuto', 1], ['troncata', 1], ['storto', 1], ['401', 1], ['500', 2], ['cade', 2]]) {
    viste.ai.length = 0; ai.modo = modo;
    r = await chiama({ a: 'chiedi', c: C('a'), conv: CONV(modo.length + modo), testo: 'ciao' });
    cv = doc('conversazioni', 's1-' + CONV(modo.length + modo));
    ok(r.stato === 502 && r.corpo.motivo === 'servizio' && r.corpo.telefono === '+39 000 0000000' && viste.ai.length >= minimo && viste.ai.length <= 4 && !!cv && cv.daGuardare === true && cv.messaggi.length === 1,
      'il servizio risponde "' + modo + '": l\'ospite riceve i contatti, la domanda resta e la conversazione è segnata', [r, viste.ai.length, cv && cv.motivo]);
  }
  ai.modo = 'ok';

  /* --- prova e bozza: solo per una persona abilitata che ha fatto l'accesso --- */
  viste.ai.length = 0;
  r = await chiama({ a: 'prova' });
  ok(r.stato === 401 && r.corpo.motivo === 'non-autorizzato' && !viste.ai.length, 'prova senza accesso: non si entra');
  r = await chiama({ a: 'prova' }, con(JWT_NO));
  ok(r.stato === 401 && !viste.ai.length, 'prova con l\'accesso di una persona non abilitata: non si entra', r);
  r = await chiama({ a: 'prova' }, con('non-un-accesso'));
  ok(r.stato === 401 && !viste.ai.length, 'prova con un accesso finto: non si entra', r);
  ai.risposta = { risposta: 'pronto', serve_persona: false, motivo: '', lingua: 'it' };
  r = await chiama({ a: 'prova' }, con(JWT_SI));
  ok(r.stato === 200 && r.corpo.ok === true && r.corpo.modello === 'claude-haiku-5-5' && viste.ai.length === 1 && viste.ai[0].corpo.output_config.format.type === 'json_schema', 'prova con l\'accesso giusto: una richiesta piccola fatta come quelle vere', r);
  for (const [modo, motivo, minimo] of [['400', 'rifiutata', 1], ['tetto', 'tetto', 1], ['401', 'chiave', 1], ['403', 'chiave', 1], ['402', 'credito', 1], ['404', 'modello', 1], ['429', 'limite', 2], ['500', 'servizio', 2], ['cade', 'rete', 2]]) {
    viste.ai.length = 0; ai.modo = modo;
    r = await chiama({ a: 'prova' }, con(JWT_SI));
    ok(r.stato === 200 && r.corpo.ok === false && r.corpo.motivo === motivo && viste.ai.length >= minimo && viste.ai.length <= 4, 'prova, il servizio risponde "' + modo + '": il motivo è "' + motivo + '"', [r.corpo, viste.ai.length]);
  }
  ai.modo = 'ok'; viste.ai.length = 0; ai.risposta = { risposta: 'Buongiorno PROVA Uno, vi aspettiamo dalle 15:00.', serve_persona: false, motivo: '', lingua: 'it' };
  r = await chiama({ a: 'bozza', struttura: 's1', testo: 'A che ora possiamo arrivare?', pren: { nome: 'PROVA Uno', arrivo: '2026-12-12', partenza: '2026-12-14', unita: 'Camera 1', ospiti: 2, canale: 'booking' } }, con(JWT_SI));
  const chiesto = ((viste.ai[0] || {}).corpo || { messages: [{}] }).messages[0].content || '';
  ok(r.stato === 200 && r.corpo.ok && /PROVA Uno/.test(r.corpo.risposta) && r.corpo.controlla === false && /Si chiama PROVA Uno/.test(chiesto) && /Messaggio dell'ospite:\nA che ora possiamo arrivare\?/.test(chiesto),
    'bozza: la risposta torna a chi la manderà, con i soli dati utili della prenotazione', r.corpo);
  r = await chiama({ a: 'bozza', struttura: 's1', testo: 'ciao' });
  ok(r.stato === 401, 'bozza senza accesso: non si entra', r);

  ok(!viste.sconosciuti.length, 'nessuna richiesta imprevista verso il database o il servizio', viste.sconosciuti);
  const resto = registri.split('\n').filter(x => x && !/^Listening on /.test(x) && !/^assistente: (il servizio ha risposto|richiesta rifiutata|tetto di spesa raggiunto) \d+( [\w-]+)*$/.test(x));
  ok(!resto.length, 'nei registri della funzione non c\'è niente di inatteso (e mai quello che scrivono gli ospiti)', resto.slice(0, 5));

  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  chiudi(fail ? 1 : 0);
})().catch(e => { console.error(e); chiudi(1); });
