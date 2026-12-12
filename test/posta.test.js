// Prova della funzione del server che manda l'ordine alla lavanderia per email (supabase/functions/posta), con un archivio finto e un
// servizio di posta finto: nessun contatto con il database vero, nessuna email vera. Indirizzi e nomi sono di fantasia (example.com).
// Uso: node test/posta.test.js   (prima: python3 build.py, perché confronta testo e oggetto con quelli che scrive l'app)
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'posta', 'index.ts'), 'utf8');
src = src.replace(/^import .*$/gm, '').replace('Deno.serve(', 'globalThis.__servi = (');
const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
const G = new Function(html.match(/<script id="logica">([\s\S]*?)<\/script>/)[1] + '; return G;')();
/* Il servizio di posta finto, al posto di fetch: ogni richiesta finisce in "chiamate"; "risponde" decide che cosa torna. */
const chiamate = []; let risponde = null;
const fetchFinto = async (url, o) => {
  chiamate.push({ url, o, corpo: JSON.parse(o.body), h: o.headers });
  const r = risponde ? risponde(chiamate.length) : { stato: 200, j: { id: 'email-finta-' + chiamate.length } };
  if (r instanceof Error) throw r;
  return { status: r.stato, json: async () => { if (r.j === undefined) throw new Error('senza testo'); return r.j; } };
};
const crea = () => new Function('Deno', 'createClient', 'fetch', src + '; return { esegui, esitoServizio, mandaVero, leggiOrdine, archivioSupabase, mgPosta, mgEmail, MAX_RIGHE, SERVIZIO };')({ env: { get: () => undefined } }, () => ({}), fetchFinto);
let mod = crea();

const OGGI = '2026-12-11', ORA = '2026-12-11T09:00:00.000Z';
let docs, chiave, scritte, segnaFa;
function azzera(o) {
  docs = {
    strutture: { s1: { nome: 'Palazzo di Prova' }, s2: { nome: 'Seconda  di Prova' } },
    impostazioni: { posta: { mittente: 'ordini@ordini.example.com', risposte: 'titolare@example.com', nome: '' }, magazzino: { lavanderia: { nome: 'Lavanderia Prova', contatto: 'ordini@lavanderia.example.com' } }, ...(o || {}) },
    ordini: {},
  };
  chiave = 're_chiave_finta_di_prova_0001'; scritte = []; segnaFa = null; chiamate.length = 0; risponde = null; mod = crea();
}
const archivio = {
  impostazioni: async id => JSON.parse(JSON.stringify(docs.impostazioni[id] || {})),
  struttura: async sid => docs.strutture[sid] ? JSON.parse(JSON.stringify(docs.strutture[sid])) : null,
  ordine: async id => docs.ordini[id] ? JSON.parse(JSON.stringify(docs.ordini[id])) : null,
  chiave: async () => chiave,
  segna: async (id, doc) => { scritte.push(id); if (segnaFa) { const r = segnaFa(scritte.length); if (r) return r; } if (docs.ordini[id]) return 'esiste'; docs.ordini[id] = JSON.parse(JSON.stringify(doc)); return 'ok'; },
};
/* Le email "partite" con il servizio finto in memoria (per le prove di esegui): x.manda registra e risponde come gli si dice. */
let mandate = [], esitoManda = null;
const manda = async (k, email, idem) => { mandate.push({ k, email, idem }); return esitoManda ? esitoManda(mandate.length) : { ok: true, id: 'email-' + mandate.length }; };
const chiama = (corpo, altro) => mod.esegui(archivio, corpo, { oggi: OGGI, ora: ORA, membro: true, manda, ...(altro || {}) });
const RIGHE = [{ articoloId: 'consigliato-lenzuolo-matrimoniale', nome: 'Lenzuolo matrimoniale', q: 12 }, { articoloId: 'xabc123', nome: 'Federa', q: 8 }];
const ORDINE = (o) => ({ a: 'manda', id: 'xordine0001', sid: 's1', consegna: '2026-12-15', righe: JSON.parse(JSON.stringify(RIGHE)), ...(o || {}) });

const registri = []; console.error = (...a) => { registri.push(a.join(' ')); };
let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'FAIL ') + t + (e !== undefined && !x ? ' -> ' + JSON.stringify(e).slice(0, 400) : '')); };
(async () => {
  /* --- chi può chiamare --- */
  azzera(); mandate = []; esitoManda = null;
  let r = await chiama({ a: 'cancella' });
  ok(r.stato === 400 && r.corpo.motivo === 'richiesta', 'un\'azione che non esiste viene rifiutata');
  r = await chiama(ORDINE(), { membro: false });
  ok(r.stato === 401 && r.corpo.motivo === 'non-autorizzato' && !mandate.length, 'manda senza essere una persona abilitata: non si entra, non parte niente');
  r = await chiama({ a: 'prova' }, { membro: false });
  ok(r.stato === 401 && !mandate.length, 'prova senza essere una persona abilitata: non si entra');

  /* --- l'ordine che arriva dalla pagina --- */
  const storti = [['id corto', { id: 'x1' }], ['id con caratteri strani', { id: 'x<script>1234' }], ['id assente', { id: undefined }], ['struttura con caratteri strani', { sid: 's1/../s2' }],
    ['consegna ieri', { consegna: '2026-12-10' }], ['consegna fra cinque mesi', { consegna: '2027-05-11' }], ['consegna che non esiste', { consegna: '2026-02-31' }], ['consegna scritta male', { consegna: '15/12/2026' }],
    ['nessuna riga', { righe: [] }], ['righe non in elenco', { righe: 'tante' }], ['troppe righe', { righe: Array.from({ length: 61 }, (_, i) => ({ articoloId: 'a' + i, nome: 'Federa', q: 1 })) }],
    ['quantità a zero', { righe: [{ articoloId: 'a', nome: 'Federa', q: 0 }] }], ['quantità con la virgola', { righe: [{ articoloId: 'a', nome: 'Federa', q: 1.5 }] }], ['quantità scritta come testo', { righe: [{ articoloId: 'a', nome: 'Federa', q: '3' }] }],
    ['quantità enorme', { righe: [{ articoloId: 'a', nome: 'Federa', q: 10000 }] }], ['quantità negativa', { righe: [{ articoloId: 'a', nome: 'Federa', q: -2 }] }], ['nome vuoto', { righe: [{ articoloId: 'a', nome: '  \n ', q: 2 }] }],
    ['articolo con caratteri strani', { righe: [{ articoloId: 'a b', nome: 'Federa', q: 2 }] }], ['riga che non è un oggetto', { righe: [null] }],
    ['una riga buona e una a zero', { righe: [{ articoloId: 'a', nome: 'Federa', q: 3 }, { articoloId: 'b', nome: 'Telo', q: 0 }] }], ['una riga buona e una senza nome', { righe: [{ articoloId: 'a', nome: 'Federa', q: 3 }, { articoloId: 'b', nome: '', q: 2 }] }]];
  for (const [t, o] of storti) {
    r = await chiama(ORDINE(o));
    ok(r.stato === 400 && r.corpo.motivo === 'richiesta' && !mandate.length && !scritte.length, 'ordine rifiutato prima di mandare qualcosa: ' + t, r);
  }
  ok(mod.MAX_RIGHE === 60 && (await chiama(ORDINE({ id: 'xordine0060', righe: Array.from({ length: 60 }, (_, i) => ({ articoloId: 'a' + i, nome: 'Telo ' + i, q: 1 })) }))).corpo.ok === true, 'sessanta righe vanno bene');
  azzera(); mandate = [];
  const lungo = mod.leggiOrdine(ORDINE({ righe: [{ articoloId: 'a', nome: 'Federa\u0000 con\n\n\ta capo ' + 'x'.repeat(200), q: 3 }], aggiunta: 'sì' }), OGGI);
  ok(lungo && lungo.righe[0].nome.length === 80 && !/[\u0000\n\t]|  /.test(lungo.righe[0].nome) && lungo.aggiunta === false, 'il nome di un articolo si ripulisce e si taglia; "aggiunta" vale solo se è proprio vero', lungo);
  ok(mod.leggiOrdine(ORDINE({ consegna: OGGI }), OGGI) && mod.leggiOrdine(ORDINE({ consegna: G.addDays(OGGI, 120) }), OGGI) && !mod.leggiOrdine(ORDINE({ consegna: G.addDays(OGGI, 121) }), OGGI), 'la consegna va da oggi a 120 giorni');

  /* --- le impostazioni --- */
  for (const [t, imp, manca] of [['senza mittente', { posta: { risposte: 'titolare@example.com' } }, 'mittente'], ['mittente scritto male', { posta: { mittente: 'ordini@', risposte: 'titolare@example.com' } }, 'mittente'],
    ['senza indirizzo per le risposte', { posta: { mittente: 'ordini@ordini.example.com' } }, 'risposte'], ['lavanderia con WhatsApp', { magazzino: { lavanderia: { nome: 'L', contatto: '+39 333 1234567' } } }, 'lavanderia'],
    ['lavanderia senza contatto', { magazzino: {} }, 'lavanderia'], ['due indirizzi nel contatto della lavanderia', { magazzino: { lavanderia: { contatto: 'a@lavanderia.example.com,b@altro.example.com' } } }, 'lavanderia']]) {
    azzera(imp); mandate = [];
    r = await chiama(ORDINE());
    ok(r.stato === 200 && r.corpo.ok === false && r.corpo.motivo === 'impostazioni' && r.corpo.manca === manca && !mandate.length, 'impostazioni incomplete (' + t + '): dice che cosa manca e non manda niente', r.corpo);
  }
  azzera({ magazzino: { lavanderia: { contatto: '+39 333 1234567' } } }); mandate = [];
  r = await chiama({ a: 'prova' });
  ok(r.corpo.ok === true && mandate.length === 1, 'per la prova l\'email della lavanderia non serve', r.corpo);
  azzera(); mandate = []; chiave = '';
  r = await chiama(ORDINE());
  ok(r.corpo.ok === false && r.corpo.motivo === 'non-collegato' && !mandate.length && !scritte.length, 'senza chiave: non collegato, non parte niente');
  azzera(); mandate = []; chiave = 're_chiave_finta_di_prova_0001\u200b';
  r = await chiama(ORDINE());
  ok(r.corpo.ok === false && r.corpo.motivo === 'chiave' && !mandate.length, 'una chiave con un carattere invisibile: è la chiave che non va (non la rete), e non parte niente', r.corpo);
  azzera(); mandate = []; archivio.chiave = async () => { throw new Error('chiave non leggibile'); };
  let rotta = null; try { await chiama(ORDINE()); } catch (e) { rotta = e; }
  ok(rotta && /chiave non leggibile/.test(rotta.message) && !mandate.length, 'se il database non dà la chiave per un guasto, l\'errore esce (risposta 500, incerta per la pagina): non si dice «manca la chiave»');
  archivio.chiave = async () => chiave; chiave = '';
  r = await chiama({ a: 'prova' });
  ok(r.corpo.motivo === 'non-collegato' && !mandate.length, 'anche la prova, senza chiave, non parte');
  azzera(); mandate = [];
  r = await chiama(ORDINE({ sid: 's9' }));
  ok(r.corpo.ok === false && r.corpo.motivo === 'struttura' && !mandate.length, 'una struttura che non c\'è: non parte niente');

  /* --- l'ordine che parte --- */
  azzera(); mandate = []; esitoManda = null;
  r = await chiama(ORDINE());
  const m = mandate[0] || { email: {} }, e = m.email;
  ok(r.stato === 200 && r.corpo.ok === true && r.corpo.segnato === true && mandate.length === 1 && m.k === 're_chiave_finta_di_prova_0001' && m.idem === 'ordine/xordine0001', 'l\'ordine parte, con la chiave scritta dal proprietario e l\'id dell\'ordine contro i doppioni', [r.corpo, m.idem]);
  ok(e.from === 'Ordini biancheria <ordini@ordini.example.com>' && JSON.stringify(e.to) === '["ordini@lavanderia.example.com"]' && JSON.stringify(e.bcc) === '["titolare@example.com"]' && e.reply_to === 'titolare@example.com',
    'parte dal mittente scritto, va alla lavanderia, la copia nascosta e le risposte vanno al proprietario', e);
  ok(e.text === G.magazzino.messaggioOrdine('Lavanderia Prova', 'Palazzo di Prova', '2026-12-15', RIGHE, false) && e.subject === G.magazzino.oggettoOrdine('Palazzo di Prova', '2026-12-15', false)
    && e.subject === 'Ordine della biancheria per martedì 15 dicembre, Palazzo di Prova' && /12 x Lenzuolo matrimoniale\n8 x Federa/.test(e.text) && !('html' in e),
    'testo e oggetto sono quelli che il foglio dell\'ordine mostra nel gestionale, solo testo', [e.subject, e.text]);
  const d = docs.ordini.xordine0001 || {};
  ok(JSON.stringify(Object.keys(d).sort()) === JSON.stringify(['consegna', 'creato', 'posta', 'righe', 'stato', 'strutturaId', 'tipo']) && d.tipo === 'biancheria' && d.stato === 'inviato' && d.strutturaId === 's1' && d.consegna === '2026-12-15'
    && d.creato === ORA && JSON.stringify(d.righe) === JSON.stringify(RIGHE) && d.posta.id === 'email-1' && d.posta.quando === ORA && JSON.stringify(r.corpo.ordine) === JSON.stringify(d),
    'partita l\'email, l\'ordine viene segnato come mandato, come lo segnerebbe il foglio, con l\'id dell\'email', d);
  ok(r.corpo.a === 'ordini@lavanderia.example.com' && r.corpo.copia === 'titolare@example.com', 'la risposta dice a chi è andato e dove è arrivata la copia');
  /* la stessa richiesta di nuovo (la risposta di prima si era persa): non parte un'altra email */
  r = await chiama(ORDINE());
  ok(r.corpo.ok === true && r.corpo.gia === true && mandate.length === 1 && JSON.stringify(r.corpo.ordine) === JSON.stringify(d), 'lo stesso ordine una seconda volta: già segnato, nessuna seconda email', r.corpo);
  /* un'aggiunta */
  r = await chiama(ORDINE({ id: 'xaggiunta001', aggiunta: true, righe: [{ articoloId: 'a', nome: 'Telo doccia', q: 4 }] }));
  const ag = (mandate[1] || { email: {} }).email;
  ok(r.corpo.ok && ag.subject === 'Aggiunta all\'ordine della biancheria per martedì 15 dicembre, Palazzo di Prova' && /vi chiedo di aggiungere:\n\n4 x Telo doccia/.test(ag.text) && !('aggiunta' in docs.ordini.xaggiunta001),
    'un\'aggiunta: lo dice l\'oggetto e lo dice il testo', ag.subject);
  /* nome del mittente: quello scritto, ripulito di quello che potrebbe cambiare l'indirizzo */
  azzera({ posta: { mittente: 'ordini@ordini.example.com', risposte: 'TITOLARE@example.com', nome: 'Palazzo "Prova" <altro@example.com>, ordini' }, magazzino: { lavanderia: { nome: 'Lavanderia Prova', contatto: 'titolare@example.com' } } }); mandate = [];
  r = await chiama(ORDINE());
  const n = (mandate[0] || { email: {} }).email;
  ok(r.corpo.ok && n.from === 'Palazzo Prova altro example.com ordini <ordini@ordini.example.com>' && !('bcc' in n), 'il nome del mittente non può nascondere un altro indirizzo; niente copia se le risposte arrivano già alla lavanderia', [n.from, n.bcc]);
  ok(G.magazzino.posta({ nome: 'x'.repeat(80) }, {}).nome.length === 60, 'il nome del mittente è lungo al massimo 60 caratteri');

  /* --- quando il servizio non manda --- */
  for (const [esito, atteso] of [[{ ok: false, motivo: 'chiave' }, { ok: false, motivo: 'chiave' }], [{ ok: false, motivo: 'dominio' }, { ok: false, motivo: 'dominio' }],
    [{ ok: false, motivo: 'rete', daVerificare: true }, { ok: false, motivo: 'rete', daVerificare: true }], [{ ok: false, motivo: 'in-corso', daVerificare: true, riprova: true }, { ok: false, motivo: 'in-corso', daVerificare: true }],
    [{ ok: false }, { ok: false, motivo: 'servizio' }]]) {
    azzera(); mandate = []; esitoManda = () => esito;
    r = await chiama(ORDINE());
    ok(JSON.stringify(r.corpo) === JSON.stringify(atteso) && !scritte.length && !docs.ordini.xordine0001, 'il servizio non manda (' + (esito.motivo || 'senza motivo') + '): lo si dice, e l\'ordine non viene segnato', r.corpo);
  }
  esitoManda = null;
  /* l'email parte ma segnare l'ordine non riesce: una seconda prova, poi lo dice */
  azzera(); mandate = []; segnaFa = () => 'errore';
  r = await chiama(ORDINE());
  ok(r.corpo.ok === true && r.corpo.segnato === false && scritte.length === 2 && r.corpo.ordine.stato === 'inviato' && registri.includes('posta: ordine partito ma non segnato'), 'partita ma non segnata: si riprova una volta, poi la risposta lo dice (lo segna la pagina)', [r.corpo.segnato, scritte.length]);
  azzera(); mandate = []; segnaFa = n => n === 1 ? 'errore' : null;
  r = await chiama(ORDINE());
  ok(r.corpo.ok === true && r.corpo.segnato === true && scritte.length === 2 && !!docs.ordini.xordine0001, 'partita, e segnata al secondo tentativo');
  azzera(); mandate = []; docs.ordini.xordine0001 = null; segnaFa = n => { docs.ordini.xordine0001 = { tipo: 'biancheria', stato: 'arrivato', segnato: 'altrove' }; return 'esiste'; };
  r = await chiama(ORDINE());
  ok(r.corpo.ok === true && r.corpo.segnato === true && r.corpo.ordine.segnato === 'altrove', 'se intanto l\'ordine è stato segnato altrove, si risponde con quello che c\'è', r.corpo.ordine);

  /* --- la prova --- */
  azzera(); mandate = [];
  r = await chiama({ a: 'prova' });
  const p = (mandate[0] || { email: {} }).email;
  ok(r.corpo.ok === true && r.corpo.a === 'titolare@example.com' && r.corpo.da === 'ordini@ordini.example.com' && mandate[0].idem === '' && JSON.stringify(p.to) === '["titolare@example.com"]' && !p.bcc && !JSON.stringify(p).includes('lavanderia.example.com')
    && /Prova/.test(p.subject) && /ordini@ordini\.example\.com/.test(p.text) && !Object.keys(docs.ordini).length, 'la prova va solo a chi riceve le risposte, mai alla lavanderia, e non segna niente', p);

  /* --- il freno contro gli incidenti --- */
  azzera(); mandate = []; let ultima = null;
  for (let i = 0; i < 21; i++) ultima = await chiama({ a: 'prova' });
  ok(ultima.stato === 429 && ultima.corpo.motivo === 'troppe' && mandate.length === 20, 'più di venti prove in un\'ora: la ventunesima si ferma', [ultima, mandate.length]);

  /* --- il servizio vero, visto da fuori: che cosa manda e come legge le risposte --- */
  azzera(); chiamate.length = 0;
  let v = await mod.mandaVero('re_chiave_finta', { from: 'a <b@example.com>', to: ['c@example.com'], subject: 's', text: 't' }, 'ordine/xordine0001');
  const c0 = chiamate[0] || { h: {}, o: {} };
  ok(v.ok === true && v.id === 'email-finta-1' && chiamate.length === 1 && c0.url === 'https://api.resend.com/emails' && c0.o.method === 'POST' && c0.h.Authorization === 'Bearer re_chiave_finta' && c0.h['Content-Type'] === 'application/json'
    && /^gestionale-affitti\//.test(c0.h['User-Agent']) && c0.h['Idempotency-Key'] === 'ordine/xordine0001' && c0.o.signal && c0.corpo.to[0] === 'c@example.com', 'la richiesta al servizio: chiave, tipo, nome del programma (senza, il servizio rifiuta), id contro i doppioni, scadenza', c0.h);
  chiamate.length = 0;
  v = await mod.mandaVero('k', { to: ['c@example.com'] }, '');
  ok(v.ok && chiamate.length === 1 && !('Idempotency-Key' in chiamate[0].h), 'senza id (la prova) la richiesta non porta la chiave contro i doppioni');
  const casi = [
    ['401 chiave che non esiste', () => ({ stato: 401, j: { name: 'validation_error', message: 'API key is invalid' } }), 'chiave', false, 1],
    ['401 senza chiave', () => ({ stato: 401, j: { name: 'missing_api_key', message: 'Missing API Key' } }), 'chiave', false, 1],
    ['400 chiave non valida', () => ({ stato: 400, j: { name: 'validation_error', message: 'API key is invalid' } }), 'chiave', false, 1],
    ['403 chiave non attiva', () => ({ stato: 403, j: { name: 'restricted_api_key', message: 'API key is not active' } }), 'chiave', false, 1],
    ['403 chiave sospesa', () => ({ stato: 403, j: { name: 'suspended_api_key', message: 'This API key is suspended' } }), 'chiave', false, 1],
    ['403 dominio non verificato', () => ({ stato: 403, j: { name: 'validation_error', message: 'The `example.com` domain is not verified. Please, add and verify your domain.' } }), 'dominio', false, 1],
    ['403 dominio di prova', () => ({ stato: 403, j: { name: 'validation_error', message: 'You can only send testing emails to your own email address (x@example.com).' } }), 'dominio', false, 1],
    ['409 stesso id, testo diverso', () => ({ stato: 409, j: { name: 'invalid_idempotent_request', message: 'x' } }), 'doppio', true, 1],
    ['409 stesso id, richiesta in corso', () => ({ stato: 409, j: { name: 'concurrent_idempotent_requests', message: 'x' } }), 'in-corso', true, 2],
    ['429 email del giorno finite', () => ({ stato: 429, j: { name: 'daily_quota_exceeded', message: 'x' } }), 'quota', false, 1],
    ['429 email del mese finite', () => ({ stato: 429, j: { name: 'monthly_quota_exceeded', message: 'x' } }), 'quota', false, 1],
    ['429 troppe richieste insieme', () => ({ stato: 429, j: { name: 'rate_limit_exceeded', message: 'x' } }), 'limite', false, 2],
    ['422 campo che non va', () => ({ stato: 422, j: { name: 'missing_required_field', message: 'x' } }), 'rifiutata', false, 1],
    ['400 indirizzo che non va', () => ({ stato: 400, j: { name: 'validation_error', message: 'Invalid `to` field.' } }), 'rifiutata', false, 1],
    ['500 guasto', () => ({ stato: 500, j: { name: 'application_error', message: 'x' } }), 'servizio', true, 2],
    ['503 senza testo', () => ({ stato: 503 }), 'servizio', true, 2],
    ['rete che cade', () => new TypeError('fetch failed'), 'rete', true, 2],
    ['scadenza', () => { const x = new Error('timeout'); x.name = 'TimeoutError'; return x; }, 'rete', true, 2],
  ];
  for (const [t, f, motivo, dubbio, quante] of casi) {
    chiamate.length = 0; risponde = f;
    v = await mod.mandaVero('k', { to: ['c@example.com'] }, 'ordine/x1234567');
    ok(v.ok === false && v.motivo === motivo && !!v.daVerificare === dubbio && chiamate.length === quante, 'il servizio risponde ' + t + ': "' + motivo + '"' + (dubbio ? ', da verificare' : '') + ', ' + quante + (quante === 1 ? ' tentativo' : ' tentativi'), [v, chiamate.length]);
  }
  /* Il primo tentativo resta senza risposta certa, il secondo fallisce di sicuro: il risultato resta da verificare (il primo può essere partito). */
  for (const [t2, primo, secondo, motivo] of [['scadenza, poi troppe richieste', () => { const x = new Error('timeout'); x.name = 'TimeoutError'; return x; }, () => ({ stato: 429, j: { name: 'rate_limit_exceeded' } }), 'limite'],
    ['guasto, poi chiave rifiutata', () => ({ stato: 500, j: { name: 'application_error' } }), () => ({ stato: 401, j: { name: 'validation_error', message: 'API key is invalid' } }), 'chiave'],
    ['rete che cade, poi email del giorno finite', () => new TypeError('fetch failed'), () => ({ stato: 429, j: { name: 'daily_quota_exceeded' } }), 'quota'],
    ['in corso, poi dominio', () => ({ stato: 409, j: { name: 'concurrent_idempotent_requests' } }), () => ({ stato: 403, j: { name: 'validation_error', message: 'The `x` domain is not verified.' } }), 'dominio']]) {
    chiamate.length = 0; risponde = n => (n === 1 ? primo : secondo)();
    v = await mod.mandaVero('k', { to: ['c@example.com'] }, 'ordine/x1234567');
    ok(v.ok === false && v.motivo === motivo && v.daVerificare === true && chiamate.length === 2, 'il primo tentativo senza risposta certa e il secondo che fallisce (' + t2 + '): resta da verificare', v);
  }
  chiamate.length = 0; risponde = n => n === 1 ? ({ stato: 429, j: { name: 'rate_limit_exceeded' } }) : ({ stato: 403, j: { name: 'restricted_api_key' } });
  v = await mod.mandaVero('k', { to: ['c@example.com'] }, 'ordine/x1234567');
  ok(v.ok === false && v.motivo === 'chiave' && !v.daVerificare, 'due tentativi che non partono di sicuro (troppe richieste, poi chiave): non è da verificare', v);
  chiamate.length = 0; risponde = n => n === 1 ? new TypeError('fetch failed') : { stato: 200, j: { id: 'partita-al-secondo' } };
  v = await mod.mandaVero('k', { to: ['c@example.com'] }, 'ordine/x1234567');
  ok(v.ok && v.id === 'partita-al-secondo' && chiamate.length === 2 && chiamate[1].h['Idempotency-Key'] === 'ordine/x1234567', 'se la prima volta la rete cade, si riprova con lo stesso id: se l\'email era già partita il servizio non la rimanda');
  chiamate.length = 0; risponde = () => new TypeError('fetch failed');
  v = await mod.mandaVero('k', { to: ['c@example.com'] }, '');
  ok(v.motivo === 'rete' && chiamate.length === 1, 'la prova (senza id contro i doppioni) non riprova mai');
  chiamate.length = 0; risponde = () => ({ stato: 200 });
  v = await mod.mandaVero('k', { to: ['c@example.com'] }, 'ordine/x1234567');
  ok(v.ok === true && v.id === '', 'una risposta 200 senza testo vuol dire partita');
  risponde = null;
  ok(mod.esitoServizio(202, { id: 'x' }).ok && mod.esitoServizio(418, {}).motivo === 'rifiutata', 'qualunque 2xx è partita; un codice sconosciuto è rifiutata');

  /* --- nei registri: solo esiti e codici --- */
  const sporchi = registri.filter(x => /re_chiave|example\.com|Lenzuolo|Federa|Palazzo|titolare/i.test(x) || !/^posta: (il servizio ha risposto \d+( [a-z_]+)?|il servizio non risponde \(\w+\)|ordine partito ma non segnato)$/.test(x));
  ok(registri.length > 0 && !sporchi.length, 'nei registri della funzione restano solo esiti e codici del servizio: mai la chiave, gli indirizzi o il testo', sporchi.slice(0, 3));

  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL errore inatteso: ' + (e && e.stack)); process.exit(1); });
