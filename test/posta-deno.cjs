// Prova della funzione del server che manda l'ordine alla lavanderia per email (supabase/functions/posta) dentro Deno, il motore su cui
// gira online, caricata come viene pubblicata: un file di una riga che rimanda al sorgente con un indirizzo http, con la libreria vera
// di Supabase. test/posta.test.js prova le regole con un archivio finto; qui si vede che il file si carica davvero, che la libreria vera
// viene usata nel modo giusto (letture, inserimento, doppione riconosciuto) e che richieste e risposte passano dalla rete come online.
// Il database e il servizio di posta sono finti e vivono in questo programma, su 127.0.0.1. Il servizio di posta vero (api.resend.com)
// non si raggiunge: un file di avvio, solo qui, gira quelle richieste al servizio finto. La funzione parte con il permesso di rete per il
// solo 127.0.0.1: verso internet non può uscire niente. Indirizzi e nomi di fantasia (example.com).
// Uso: node test/posta-deno.cjs            (serve Deno 2: se non c'è, la prova viene saltata ed esce con 2)
//      DENO=/percorso/di/deno node test/posta-deno.cjs
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const DENO = process.env.DENO || 'deno';
const SORGENTE = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'posta', 'index.ts'), 'utf8');
const CHIAVE_POSTA = 're_chiave_finta_di_prova_0001', CHIAVE_SERVER = 'chiave-finta-del-server', JWT_SI = 'aaa.bbb.ccc', JWT_NO = 'ddd.eee.fff';
const JWT_GUASTO = 'ggg.hhh.iii', JWT_RPC_GUASTO = 'jjj.kkk.lll';   /* il servizio di accesso che si guasta; la domanda «è abilitato?» che si guasta */
const salta = perche => { console.log('SALTATA: ' + perche); process.exit(2); };

const versione = spawnSync(DENO, ['--version'], { encoding: 'utf8' });
if (versione.error || versione.status !== 0) salta('qui non c\'è Deno (npm install --prefix /tmp/deno deno, poi DENO=/tmp/deno/node_modules/.bin/deno)');
if (Number((/deno (\d+)\./.exec(versione.stdout) || [])[1]) < 2) salta('serve Deno 2 o più recente, qui c\'è ' + versione.stdout.split('\n')[0]);

/* ---------- il finto database, come lo vede la libreria di Supabase (PostgREST) ---------- */
let orologio = 0;
const adessoDb = () => '2026-12-11T09:10:00.' + String(++orologio).padStart(6, '0') + '+00:00';
let docs = [], viste = { db: [], posta: [], sconosciuti: [] }, posta = { modo: 'ok', prima: null }, chiaveDb = CHIAVE_POSTA;
function azzera() {
  orologio = 0;
  docs = [
    { coll: 'strutture', id: 's1', data: { nome: 'Palazzo di Prova' } },
    { coll: 'impostazioni', id: 'posta', data: { mittente: 'ordini@ordini.example.com', risposte: 'titolare@example.com', nome: 'Palazzo di Prova' } },
    { coll: 'impostazioni', id: 'magazzino', data: { lavanderia: { nome: 'Lavanderia Prova', contatto: 'ordini@lavanderia.example.com', giorni: [2, 5], anticipo: 1 } } },
    { coll: 'prenotazioni', id: 'p1', data: { referente: 'PROVA Segreta', telefono: '000' } },
  ].map(r => ({ ...r, updated_at: adessoDb() }));
  viste = { db: [], posta: [], sconosciuti: [] }; posta = { modo: 'ok', prima: null }; chiaveDb = CHIAVE_POSTA;
}
const valore = (r, col) => r[col];
function passa(r, col, cond) {
  const v = valore(r, col);
  if (cond.startsWith('eq.')) return v != null && String(v) === cond.slice(3);
  throw new Error('filtro non previsto: ' + col + '=' + cond);
}
function filtra(q) {
  let righe = docs.slice();
  for (const [k, v] of q) { if (['select', 'limit', 'columns'].includes(k)) continue; righe = righe.filter(r => passa(r, k, v)); }
  return righe;
}
const scegli = (r, select) => { if (!select || select === '*') return r; const o = {}; for (const c of select.split(',')) o[c] = r[c]; return o; };
function finteRest(req, res, url, corpo) {
  const q = url.searchParams, p = url.pathname, h = req.headers;
  viste.db.push({ m: req.method, p, q: q.toString(), prefer: h.prefer || '', chiave: h.apikey || '', corpo });
  const json = (stato, o) => { res.writeHead(stato, { 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)); };
  if (h.apikey !== CHIAVE_SERVER) return json(401, { message: 'chiave del server sbagliata' });
  if (p === '/rest/v1/rpc/posta_chiave') return chiaveDb === 'GUASTO' ? json(500, { code: 'XX000', message: 'guasto finto' }) : json(200, chiaveDb);
  if (p === '/rest/v1/rpc/utente_abilitato') { const u = JSON.parse(corpo || '{}').utente; return u === 'utente-rpc-guasto' ? json(503, { code: 'PGRST000', message: 'guasto finto' }) : json(200, u === 'utente-abilitato' || u === 'utente-rpc-guasto-no'); }
  if (p !== '/rest/v1/docs') { viste.sconosciuti.push(req.method + ' ' + p); return json(404, { message: 'non previsto' }); }
  if (req.method === 'GET') return json(200, filtra(q).map(r => scegli(r, q.get('select'))));
  if (req.method === 'POST') {
    const nuove = [].concat(JSON.parse(corpo)), unisci = /resolution=merge-duplicates/.test(h.prefer || '');
    for (const n of nuove) {
      const c = docs.find(r => r.coll === n.coll && r.id === n.id);
      if (c && !unisci) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "docs_pkey"' });
      if (c) Object.assign(c, n, { updated_at: adessoDb() }); else docs.push({ ...n, updated_at: adessoDb() });
    }
    return /return=representation/.test(h.prefer || '') ? json(201, nuove) : json(201);
  }
  viste.sconosciuti.push(req.method + ' ' + p); return json(405, { message: 'non previsto' });
}
function finteAuth(req, res) {
  const jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const json = (stato, o) => { res.writeHead(stato, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const utente = (id, email) => ({ id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' });
  if (jwt === JWT_SI) return json(200, utente('utente-abilitato', 'titolare@example.com'));
  if (jwt === JWT_NO) return json(200, utente('utente-qualsiasi', 'altro@example.com'));
  if (jwt === JWT_GUASTO) return json(500, { code: 500, error_code: 'unexpected_failure', msg: 'guasto finto' });
  if (jwt === JWT_RPC_GUASTO) return json(200, utente('utente-rpc-guasto', 'titolare@example.com'));
  return json(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
}
/* ---------- il finto servizio di posta (come Resend: POST /emails) ---------- */
function fintaPosta(req, res, url, corpo) {
  let b = null; try { b = JSON.parse(corpo); } catch (e) { /* si vede nei controlli */ }
  if (posta.prima) { const f = posta.prima; posta.prima = null; f(); }
  viste.posta.push({ p: url.pathname, h: req.headers, corpo: b });
  const json = (stato, o) => { res.writeHead(stato, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const errori = { 401: ['validation_error', 'API key is invalid'], 403: ['validation_error', 'The `ordini.example.com` domain is not verified. Please, add and verify your domain.'],
    429: ['daily_quota_exceeded', 'You have exceeded your daily email sending quota.'], 500: ['application_error', 'An unexpected error occurred.'] };
  if (posta.modo === 'cade') { req.socket.destroy(); return; }
  if (errori[posta.modo]) return json(Number(posta.modo), { statusCode: Number(posta.modo), name: errori[posta.modo][0], message: errori[posta.modo][1] });
  return json(200, { id: 'email-finta-' + viste.posta.length });
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1'); let corpo = '';
  req.on('data', d => { corpo += d; });
  req.on('end', () => {
    try {
      /* Il sorgente esce come da raw.githubusercontent.com: testo semplice, e il tipo lo dice il nome del file. */
      if (url.pathname.endsWith('/supabase/functions/posta/index.ts')) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(SORGENTE); }
      if (url.pathname.startsWith('/rest/v1/')) return finteRest(req, res, url, corpo);
      if (url.pathname.startsWith('/auth/v1/')) return finteAuth(req, res);
      if (url.pathname.startsWith('/resend/')) return fintaPosta(req, res, url, corpo);
      viste.sconosciuti.push(req.method + ' ' + url.pathname); res.writeHead(404); res.end('{}');
    } catch (e) { viste.sconosciuti.push('ERRORE ' + e.message); res.writeHead(500); res.end('{}'); }
  });
});

let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'NO   ') + t + (e !== undefined && !x ? ' -> ' + JSON.stringify(e).slice(0, 600) : '')); };
const aspetta = ms => new Promise(r => setTimeout(r, ms));
const lancia = (argomenti, opzioni) => new Promise(fatto => { const c = spawn(DENO, argomenti, opzioni); let t = ''; c.stdout.on('data', d => { t += d; }); c.stderr.on('data', d => { t += d; }); c.on('error', e => fatto({ codice: 1, t: String(e) })); c.on('close', codice => fatto({ codice, t })); });
const portaLibera = () => new Promise(r => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'posta-deno-'));
let figlio = null;
const chiudi = codice => { try { if (figlio) figlio.kill(); } catch (e) { /* già fermo */ } try { server.close(); } catch (e) { /* già chiuso */ } try { fs.rmSync(cartella, { recursive: true, force: true }); } catch (e) { /* resta nella cartella temporanea */ } process.exit(codice); };
setTimeout(() => { console.log('NO   la prova non è finita in tre minuti'); chiudi(1); }, 180000).unref();

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const P = server.address().port, Q = await portaLibera(), QUI = 'http://127.0.0.1:' + P;
  const conRete = { ...process.env, NO_COLOR: '1', NO_PROXY: [process.env.NO_PROXY || process.env.no_proxy || '', '127.0.0.1', 'localhost'].filter(Boolean).join(',') };
  const librerie = path.join(cartella, 'librerie.ts'), una = path.join(cartella, 'index.ts'), avvio = path.join(cartella, 'avvio.ts');
  fs.writeFileSync(librerie, SORGENTE.split('\n').filter(r => /^import .* from '(jsr|npm):/.test(r)).join('\n') + '\n');
  let r = await lancia(['cache', librerie], { cwd: cartella, env: conRete });
  if (r.codice !== 0) { console.log(r.t.trim().split('\n').slice(-3).join('\n')); try { fs.rmSync(cartella, { recursive: true, force: true }); } catch (e) { /* pazienza */ } server.close(); salta('Deno non riesce a scaricare le librerie della funzione (serve la rete verso jsr.io)'); }
  /* La funzione, come viene pubblicata: un file di una riga che rimanda al sorgente. */
  fs.writeFileSync(una, "import '" + QUI + "/Claudio33-star/gestionale/0000000000000000000000000000000000000000/supabase/functions/posta/index.ts';\n");
  /* Solo qui: prima di caricarla, le richieste al servizio di posta vero vanno a quello finto. */
  fs.writeFileSync(avvio, "const vero = globalThis.fetch;\nglobalThis.fetch = (u, o) => vero(typeof u === 'string' && u.startsWith('https://api.resend.com/') ? '" + QUI + "/resend/' + u.slice('https://api.resend.com/'.length) : u, o);\nawait import('./index.ts');\n");
  const importa = '--allow-import=jsr.io:443,127.0.0.1:' + P;
  r = await lancia(['cache', importa, '--reload=' + QUI, una], { cwd: cartella, env: conRete });
  ok(r.codice === 0, 'Deno carica la funzione da un indirizzo http, con la libreria jsr: dentro il file remoto', r.t.slice(-600));
  if (r.codice !== 0) chiudi(1);
  const ambiente = { PATH: process.env.PATH, HOME: process.env.HOME, NO_COLOR: '1', SUPABASE_URL: QUI, SUPABASE_SERVICE_ROLE_KEY: CHIAVE_SERVER, DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:' + Q };
  if (process.env.DENO_DIR) ambiente.DENO_DIR = process.env.DENO_DIR;
  figlio = spawn(DENO, ['run', '--cached-only', '--no-prompt', '--allow-env', importa, '--allow-net=127.0.0.1', avvio], { cwd: cartella, env: ambiente });
  let registri = ''; figlio.stdout.on('data', d => { registri += d; }); figlio.stderr.on('data', d => { registri += d; });
  const F = 'http://127.0.0.1:' + Q + '/posta';
  let su = false; for (let i = 0; i < 120 && !su; i++) { await aspetta(250); try { su = (await fetch(F, { method: 'GET' })).status === 405; } catch (e) { /* non ancora */ } }
  ok(su, 'la funzione parte dentro Deno e risponde', registri.slice(-600));
  if (!su) chiudi(1);
  const chiama = async (corpo, jwt) => {
    const risposta = await fetch(F, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}) }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
    let j = null; try { j = await risposta.json(); } catch (e) { /* vuoto */ }
    return { stato: risposta.status, corpo: j || {} };
  };
  const doc = (coll, id) => (docs.find(x => x.coll === coll && x.id === id) || {}).data;
  const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const tra = n => { const d = new Date(oggi + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const ORDINE = o => ({ a: 'manda', id: 'xordine0001', sid: 's1', consegna: tra(3), righe: [{ articoloId: 'consigliato-federa', nome: 'Federa', q: 8 }, { articoloId: 'xabc123', nome: 'Telo doccia', q: 4 }], ...(o || {}) });

  /* --- la porta d'ingresso --- */
  azzera();
  let h = await fetch(F, { method: 'OPTIONS', headers: { Origin: 'https://claudio33-star.github.io' } });
  ok(h.status === 204 && h.headers.get('access-control-allow-origin') === 'https://claudio33-star.github.io', 'risponde alla pagina pubblicata');
  h = await fetch(F, { method: 'OPTIONS', headers: { Origin: 'https://esempio.example' } });
  ok(h.headers.get('access-control-allow-origin') === null, 'a un altro sito il browser non lascia leggere la risposta');
  r = await chiama('questo non è json');
  ok(r.stato === 400 && r.corpo.motivo === 'richiesta' && !viste.db.length, 'una richiesta che non è nostra: 400, e il database non viene toccato', r);
  r = await chiama(JSON.stringify({ a: 'prova', x: 'y'.repeat(21000) }), JWT_SI);
  ok(r.stato === 413 && !viste.db.length && !viste.posta.length, 'una richiesta troppo grande non viene letta fino in fondo', r.stato);

  /* --- chi può chiamare --- */
  for (const [t, jwt] of [['senza accesso', ''], ['con l\'accesso di una persona non abilitata', JWT_NO], ['con un accesso finto', 'non-un-accesso']]) {
    viste.db.length = 0;
    r = await chiama(ORDINE(), jwt);
    ok(r.stato === 401 && r.corpo.motivo === 'non-autorizzato' && !viste.posta.length && !viste.db.some(x => x.p === '/rest/v1/docs' || /posta_chiave/.test(x.p)), 'manda ' + t + ': non si entra, nessuna email, nessuna lettura dei dati', r);
  }

  /* --- un guasto nel controllo dell'accesso o nella lettura della chiave: 500, cioè «non so», mai «non autorizzato» o «manca la chiave» --- */
  for (const [t2, jwt] of [['il servizio di accesso si guasta', JWT_GUASTO], ['la domanda «è abilitato?» si guasta', JWT_RPC_GUASTO]]) {
    viste.posta.length = 0;
    r = await chiama(ORDINE({ id: 'xguasto0001' }), jwt);
    ok(r.stato === 500 && r.corpo.motivo === 'errore' && !viste.posta.length && !doc('ordini', 'xguasto0001'), t2 + ': 500 (la pagina lo prende per incerto), nessuna email', r);
  }
  viste.posta.length = 0; chiaveDb = 'GUASTO';
  r = await chiama(ORDINE({ id: 'xguasto0002' }), JWT_SI);
  ok(r.stato === 500 && r.corpo.motivo === 'errore' && !viste.posta.length, 'la chiave non si legge per un guasto del database: 500, non «manca la chiave»', r);
  chiaveDb = CHIAVE_POSTA;

  /* --- la prova --- */
  viste.db.length = 0;
  r = await chiama({ a: 'prova' }, JWT_SI);
  const v0 = viste.posta[0] || { h: {}, corpo: {} };
  ok(r.stato === 200 && r.corpo.ok === true && r.corpo.a === 'titolare@example.com' && viste.posta.length === 1 && v0.p === '/resend/emails', 'prova con l\'accesso giusto: un\'email al servizio di posta', r);
  ok(v0.h.authorization === 'Bearer ' + CHIAVE_POSTA && /^gestionale-affitti\//.test(v0.h['user-agent'] || '') && /application\/json/.test(v0.h['content-type'] || '') && !v0.h['idempotency-key'],
    'la richiesta parte con la chiave scritta dal proprietario e con il nome del programma (senza, il servizio rifiuta)', Object.keys(v0.h));
  ok(v0.corpo.from === 'Palazzo di Prova <ordini@ordini.example.com>' && JSON.stringify(v0.corpo.to) === '["titolare@example.com"]' && !JSON.stringify(v0.corpo).includes('lavanderia.example.com') && typeof v0.corpo.text === 'string',
    'la prova va solo a chi riceve le risposte, dal mittente scritto', v0.corpo);
  ok(viste.db.some(x => x.p === '/rest/v1/rpc/posta_chiave' && x.m === 'POST' && x.chiave === CHIAVE_SERVER), 'la chiave viene chiesta al database con la funzione riservata, con la chiave del server');

  /* --- l'ordine --- */
  viste.db.length = 0; viste.posta.length = 0;
  r = await chiama(ORDINE(), JWT_SI);
  const v1 = viste.posta[0] || { h: {}, corpo: {} }, d = doc('ordini', 'xordine0001') || {};
  ok(r.stato === 200 && r.corpo.ok === true && r.corpo.segnato === true && viste.posta.length === 1 && v1.h['idempotency-key'] === 'ordine/xordine0001', 'l\'ordine parte, con l\'id dell\'ordine contro i doppioni', [r.corpo, v1.h['idempotency-key']]);
  ok(JSON.stringify(v1.corpo.to) === '["ordini@lavanderia.example.com"]' && JSON.stringify(v1.corpo.bcc) === '["titolare@example.com"]' && v1.corpo.reply_to === 'titolare@example.com'
    && /^Ordine della biancheria per \S+ \d+ \S+, Palazzo di Prova$/.test(v1.corpo.subject) && /^Buongiorno Lavanderia Prova,\nvi mando l'ordine della biancheria per Palazzo di Prova, da consegnare .+:\n\n8 x Federa\n4 x Telo doccia\n\nGrazie e buona giornata\.$/.test(v1.corpo.text),
    'alla lavanderia, con la copia e le risposte al proprietario; oggetto e testo come nel gestionale', v1.corpo);
  const ins = viste.db.find(x => x.m === 'POST' && x.p === '/rest/v1/docs');
  ok(d.stato === 'inviato' && d.tipo === 'biancheria' && d.consegna === tra(3) && d.posta && d.posta.id === 'email-finta-1' && d.righe.length === 2 && !!ins && !/merge-duplicates/.test(ins.prefer) && JSON.stringify(r.corpo.ordine) === JSON.stringify(d),
    'l\'ordine viene segnato nel database con un inserimento (mai sopra a un altro), con l\'id dell\'email', [d, ins && ins.prefer]);
  const lettura = viste.db.findIndex(x => x.m === 'GET' && /coll=eq\.ordini/.test(x.q)), scrittura = viste.db.findIndex(x => x.m === 'POST' && x.p === '/rest/v1/docs');
  ok(lettura >= 0 && lettura < scrittura, 'prima di mandare si guarda se l\'ordine è già segnato');
  viste.posta.length = 0;
  r = await chiama(ORDINE(), JWT_SI);
  ok(r.corpo.ok === true && r.corpo.gia === true && !viste.posta.length && r.corpo.ordine.posta.id === 'email-finta-1', 'lo stesso ordine una seconda volta: già segnato, nessuna seconda email', r.corpo);
  /* mentre l'email parte, da un'altra parte qualcuno segna lo stesso ordine: l'inserimento trova il doppione e la funzione risponde con quello */
  viste.posta.length = 0; posta.prima = () => docs.push({ coll: 'ordini', id: 'xordine0002', data: { tipo: 'biancheria', stato: 'inviato', altrove: true }, updated_at: adessoDb() });
  r = await chiama(ORDINE({ id: 'xordine0002' }), JWT_SI);
  ok(r.corpo.ok === true && r.corpo.segnato === true && r.corpo.ordine.altrove === true && doc('ordini', 'xordine0002').altrove === true && viste.posta.length === 1, 'il doppione nel database (23505) è riconosciuto con la libreria vera: si risponde con quello che c\'è, senza scrivergli sopra', r.corpo);

  /* --- quando il servizio di posta non manda --- */
  /* Quando la connessione cade, anche il motore che la apre può ritentare una volta per conto suo: con la chiave contro i doppioni non
     cambia niente (il servizio non manda due volte lo stesso ordine), quindi lì le richieste sono da due a quattro. */
  for (const [modo, motivo, dubbio, quante, fino] of [['401', 'chiave', false, 1, 1], ['403', 'dominio', false, 1, 1], ['429', 'quota', false, 1, 1], ['500', 'servizio', true, 2, 2], ['cade', 'rete', true, 2, 4]]) {
    viste.posta.length = 0; posta.modo = modo; const id = 'xmodo' + modo + '00';
    r = await chiama(ORDINE({ id }), JWT_SI);
    ok(r.stato === 200 && r.corpo.ok === false && r.corpo.motivo === motivo && !!r.corpo.daVerificare === dubbio && viste.posta.length >= quante && viste.posta.length <= fino && viste.posta.every(x => x.h['idempotency-key'] === 'ordine/' + id) && !doc('ordini', id) && Object.keys(r.corpo).every(k => ['ok', 'motivo', 'daVerificare'].includes(k)),
      'il servizio risponde "' + modo + '": "' + motivo + '"' + (dubbio ? ', da verificare, ogni tentativo con lo stesso id' : '') + ', e l\'ordine non viene segnato', [r.corpo, viste.posta.length]);
  }
  posta.modo = 'ok';
  viste.posta.length = 0; chiaveDb = '';
  r = await chiama(ORDINE({ id: 'xsenzachiave' }), JWT_SI);
  ok(r.corpo.ok === false && r.corpo.motivo === 'non-collegato' && !viste.posta.length, 'senza chiave nel database: non collegato, nessuna email', r.corpo);
  chiaveDb = CHIAVE_POSTA;

  ok(!viste.sconosciuti.length, 'nessuna richiesta imprevista verso il database o il servizio', viste.sconosciuti);
  const resto = registri.split('\n').filter(x => x && !/^Listening on /.test(x) && !/^posta: (il servizio ha risposto \d+( [a-z_]+)?|il servizio non risponde \(\w+\)|accesso non verificabile|chiave non leggibile)$/.test(x));
  ok(!resto.length && !/re_chiave|example\.com|Federa/.test(registri), 'nei registri della funzione non c\'è niente di inatteso (mai la chiave, gli indirizzi o il testo)', resto.slice(0, 5));

  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  chiudi(fail ? 1 : 0);
})().catch(e => { console.error(e); chiudi(1); });
