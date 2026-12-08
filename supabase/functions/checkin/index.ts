// @ts-nocheck
/* Check-in online. Riceve dalla pagina pubblica per gli ospiti (checkin.html) i dati che gli ospiti scrivono da soli.
   Non serve un accesso: si entra solo con il codice segreto del link di una prenotazione, e si vede solo quella.
   Che cosa restituisce: nome della struttura, date e numero di ospiti. Mai i dati già salvati.
   Che cosa scrive: l'elenco degli ospiti di quella prenotazione e la data della compilazione. Nient'altro. */
import { createClient } from 'jsr:@supabase/supabase-js@2';

/* ----- Stessa logica dell'app, copiata tale e quale da src/js/00-logica.js. test/allineamento.test.js fallisce se le due copie differiscono ----- */
const pad2 = n => String(n).padStart(2, '0');
const toDate = s => new Date(s + 'T00:00:00Z');
const fmtISO = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return fmtISO(d); };
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
const itDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
const SPECIALI = { 'ß': 'SS', 'Ø': 'O', 'ø': 'O', 'Æ': 'AE', 'æ': 'AE', 'Œ': 'OE', 'œ': 'OE', 'Đ': 'D', 'đ': 'D', 'Ł': 'L', 'ł': 'L', 'Þ': 'TH', 'þ': 'TH' };
function normNome(s) {
  return String(s || '').replace(/[ßØøÆæŒœĐđŁłÞþ]/g, c => SPECIALI[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9 '\-\/]/g, ' ').replace(/\s+/g, ' ').trim();
}
const normDoc = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const fisso = (s, n) => String(s || '').padEnd(n, ' ').slice(0, n);
const CAPI = ['16', '17', '18'];
function schedinaRiga(o, arrivo, notti, codItalia) {
  const errori = [];
  const tipo = String(o.tipo || '');
  if (!['16', '17', '18', '19', '20'].includes(tipo)) errori.push('tipo di alloggiato');
  const cognome = normNome(o.cognome), nome = normNome(o.nome);
  if (!cognome) errori.push('cognome');
  if (!nome) errori.push('nome');
  if (!['1', '2'].includes(o.sesso)) errori.push('sesso');
  if (!itDate(o.nascita)) errori.push('data di nascita');
  let comune = ' '.repeat(9), prov = '  ', stato = '';
  /* Un comune o uno stato cessato vale solo per chi è nato entro la sua data di fine validità. */
  const dopoLaFine = l => /^\d{4}-\d{2}-\d{2}$/.test(l.fine || '') && /^\d{4}-\d{2}-\d{2}$/.test(o.nascita || '') && o.nascita > l.fine;
  if (o.natoItalia !== false) {
    const c = o.comuneNascita || {};
    if (!/^\d{9}$/.test(c.c || '')) errori.push('comune di nascita');
    else if (dopoLaFine(c)) errori.push('comune di nascita valido alla data di nascita');
    else comune = c.c;
    if (/^[A-Z]{2}$/.test(c.p || '')) prov = c.p; else errori.push('provincia di nascita');
    if (/^\d{9}$/.test(codItalia || '')) stato = codItalia; else errori.push('tabella Stati non caricata');
  } else {
    const s = o.statoNascita || {};
    if (!/^\d{9}$/.test(s.c || '')) errori.push('stato di nascita');
    else if (dopoLaFine(s)) errori.push('stato di nascita valido alla data di nascita');
    else stato = s.c;
  }
  const citt = (o.cittadinanza || {}).c || '';
  if (!/^\d{9}$/.test(citt)) errori.push('cittadinanza');
  let doc = ' '.repeat(34);
  if (CAPI.includes(tipo)) {
    const td = String(o.docTipo || '').toUpperCase();
    if (!/^[A-Z0-9]{5}$/.test(td)) errori.push('tipo di documento');
    const nd = normDoc(o.docNumero);
    if (!nd) errori.push('numero del documento');
    const lr = (o.docLuogo || {}).c || '';
    if (!/^\d{9}$/.test(lr)) errori.push('luogo di rilascio del documento');
    doc = fisso(td, 5) + fisso(nd, 20) + fisso(lr, 9);
  }
  const giorni = pad2(Math.min(Math.max(Number(notti) || 1, 1), 30));
  const riga = fisso(tipo, 2) + fisso(itDate(arrivo), 10) + giorni + fisso(cognome, 50) + fisso(nome, 30) +
    fisso(o.sesso, 1) + fisso(itDate(o.nascita), 10) + comune + prov + fisso(stato, 9) + fisso(citt, 9) + doc;
  return { riga, errori, ok: errori.length === 0 && riga.length === 168 };
}
const CK_MAX = 12;
const ckCodice = s => /^[A-Za-z0-9]{24,64}$/.test(String(s || ''));
function ckTipi(n, gruppo) {
  if (n <= 1) return ['16'];
  const g = gruppo === 'gruppo';
  return Array.from({ length: n }, (_, i) => i === 0 ? (g ? '18' : '17') : (g ? '20' : '19'));
}
function ckAperto(p, oggi) {
  const giorno = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  if (!p || !p.checkin || !ckCodice(p.checkin.codice) || p.stato === 'cancellata' || !giorno(p.arrivo) || !giorno(p.partenza)) return 'non-valido';
  if (oggi > p.partenza) return 'scaduto';
  if (p.schedineInviate) return 'inviato';
  if (p.checkin.controllato) return 'controllato';
  return '';
}
function ckPulisci(grezzi, gruppo, tab, arrivo, notti) {
  const lista = Array.isArray(grezzi) ? grezzi.slice(0, CK_MAX + 1) : [];
  if (!lista.length) return { ospiti: [], errori: [{ i: 0, campi: ['ospiti'] }] };
  if (lista.length > CK_MAX) return { ospiti: [], errori: [{ i: CK_MAX, campi: ['troppi ospiti'] }] };
  const tipi = ckTipi(lista.length, gruppo), ospiti = [], errori = [];
  const testo = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const luogo = v => {
    const r = tab.luogo(String((v && typeof v === 'object' ? v.c : v) || ''));
    if (!r) return null;
    const o = { c: r[0], d: r[1], p: r[2] || '' };
    if (r[3]) o.fine = r[3];
    return o;
  };
  const dataVera = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && fmtISO(toDate(s)) === s;
  lista.forEach((g, i) => {
    if (!g || typeof g !== 'object') g = {};
    const o = { tipo: tipi[i], cognome: testo(g.cognome, 50), nome: testo(g.nome, 30), sesso: String(g.sesso) === '1' ? '1' : String(g.sesso) === '2' ? '2' : '', nascita: dataVera(g.nascita) ? g.nascita : '', natoItalia: g.natoItalia !== false };
    const nato = luogo(o.natoItalia ? g.comuneNascita : g.statoNascita);
    if (o.natoItalia) { if (nato && nato.p) o.comuneNascita = nato; } else if (nato && !nato.p) o.statoNascita = nato;
    const citt = luogo(g.cittadinanza);
    if (citt && !citt.p) o.cittadinanza = citt;
    if (CAPI.includes(o.tipo)) {
      const td = String(g.docTipo || '').toUpperCase();
      o.docTipo = tab.documento(td) ? td : '';
      o.docNumero = normDoc(g.docNumero).slice(0, 20);
      const rilascio = luogo(g.docLuogo);
      if (rilascio) o.docLuogo = rilascio;
    }
    const campi = schedinaRiga(o, arrivo, notti, tab.italia).errori.slice();
    if (o.nascita && (o.nascita > arrivo || o.nascita < '1900-01-01') && !campi.includes('data di nascita')) campi.push('data di nascita');
    if (campi.length) errori.push({ i, campi });
    ospiti.push(o);
  });
  return { ospiti, errori };
}

/* ----- Da qui in poi è solo del server ----- */
const oggiRoma = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const LINGUE = ['it', 'en', 'de', 'fr', 'es'];
const TABELLE = ['stati', 'documenti', 'comuni'];
const MAX_CORPO = 24000;                       /* caratteri: una dozzina di ospiti ne occupa meno di un terzo */
const ORIGINI = ['https://claudio33-star.github.io'];   /* le sole pagine che un browser lascia parlare con questa funzione */

/* Le tabelle dei codici cambiano di rado: restano in memoria finché la funzione è calda, al massimo sei ore. */
const memoria = {};
async function tabella(archivio, tipo, adesso) {
  const m = memoria[tipo];
  if (m && adesso - m.quando < 6 * 3600 * 1000) return m.righe;
  const righe = await archivio.tabella(tipo);
  if (righe.length) memoria[tipo] = { quando: adesso, righe };
  return righe;
}
/* Un freno alla buona per chi insiste sullo stesso codice. La protezione vera è il codice, lungo e casuale. */
const conteggi = new Map();
function troppe(chiave, adesso, massimo) {
  if (conteggi.size > 2000) for (const [k, v] of conteggi) if (adesso - v.da > 3600 * 1000) conteggi.delete(k);
  if (conteggi.size > 4000) conteggi.clear();
  const c = conteggi.get(chiave);
  if (!c || adesso - c.da > 3600 * 1000) { conteggi.set(chiave, { da: adesso, n: 1 }); return false; }
  c.n++;
  return c.n > massimo;
}

/* Che cosa fa la funzione, senza sapere da dove arrivano i dati: così si prova con un archivio finto.
   corpo.a è l'azione: "apri" (che prenotazione è), "tabelle" (i codici di stati, documenti o comuni), "salva" (gli ospiti). */
async function esegui(archivio, corpo, oggi, ora) {
  const no = (stato, motivo, altro) => ({ stato, corpo: { ok: false, motivo, ...(altro || {}) } });
  const a = corpo && corpo.a, codice = corpo && corpo.c, adesso = Date.parse(ora) || 0;
  if (!ckCodice(codice)) return no(404, 'non-valido');
  if (!['apri', 'tabelle', 'salva'].includes(a)) return no(400, 'richiesta');
  const r = await archivio.trova(codice);
  if (!r) return no(404, 'non-valido');
  /* Il freno conta solo i codici veri: un codice inventato non lascia traccia in memoria. */
  if (troppe(codice + ':' + a, adesso, a === 'salva' ? 20 : 120)) return no(429, 'troppe');
  const p = r.doc, motivo = ckAperto(p, oggi);
  if (motivo === 'non-valido') return no(404, 'non-valido');
  if (motivo === 'scaduto') return no(410, 'scaduto');
  if (a === 'apri') {
    const c = await archivio.contesto(p.unitaId);
    const attesi = Math.min(CK_MAX, Math.max(1, (Number(p.adulti) || 0) + (Number(p.bambini) || 0)));
    return { stato: 200, corpo: { ok: true, struttura: c.struttura, firma: c.firma, telefono: c.telefono, titolare: c.titolare, email: c.email,
      dal: p.arrivo, al: p.partenza, attesi, compilati: p.checkin.compilato ? (Number(p.checkin.n) || 0) : 0, chiuso: motivo } };
  }
  /* Dopo il controllo dei documenti o l'invio alla Polizia i dati non si cambiano più da qui. */
  if (motivo) return no(409, motivo);
  if (a === 'tabelle') {
    if (!TABELLE.includes(corpo.t)) return no(400, 'richiesta');
    return { stato: 200, corpo: { ok: true, t: corpo.t, righe: await tabella(archivio, corpo.t, adesso) } };
  }
  const lista = Array.isArray(corpo.ospiti) ? corpo.ospiti : [];
  const gruppo = corpo.gruppo === 'gruppo' ? 'gruppo' : 'famiglia', lingua = LINGUE.includes(corpo.lingua) ? corpo.lingua : 'en';
  const stati = (await tabella(archivio, 'stati', adesso)).map(x => x.split('|')), documenti = new Set((await tabella(archivio, 'documenti', adesso)).map(x => x.split('|')[0]));
  const luoghi = new Map(stati.map(x => [x[0], x]));
  /* I comuni sono tanti: si leggono solo se nella richiesta c'è un codice che non è uno stato. */
  const cod = v => String((v && typeof v === 'object' ? v.c : v) || '');
  const serveComune = lista.some(g => g && typeof g === 'object' && [g.comuneNascita, g.statoNascita, g.cittadinanza, g.docLuogo].some(v => /^\d{9}$/.test(cod(v)) && !luoghi.has(cod(v))));
  if (serveComune) for (const x of await tabella(archivio, 'comuni', adesso)) { const q = x.split('|'); luoghi.set(q[0], q); }
  const tab = { luogo: c => luoghi.get(c) || null, documento: c => documenti.has(c), italia: (stati.find(x => x[1] === 'ITALIA') || [])[0] || '' };
  const esito = ckPulisci(lista, gruppo, tab, p.arrivo, Math.max(1, diffDays(p.arrivo, p.partenza)));
  if (esito.errori.length) return no(422, 'dati', { errori: esito.errori });
  /* Si scrive solo se nel frattempo nessuno ha toccato la scheda; altrimenti si rilegge e si riprova, senza perdere le modifiche altrui. */
  let cur = r;
  for (let giro = 0; giro < 3; giro++) {
    if (giro) {
      cur = await archivio.trova(codice);
      const m = cur ? ckAperto(cur.doc, oggi) : 'non-valido';
      if (m) return no(m === 'non-valido' ? 404 : m === 'scaduto' ? 410 : 409, m);
    }
    const checkin = { ...cur.doc.checkin, compilato: ora, n: esito.ospiti.length, lingua };
    if (esito.ospiti.length > 1) checkin.gruppo = gruppo; else delete checkin.gruppo;
    if (await archivio.aggiorna(cur.id, { ...cur.doc, ospiti: esito.ospiti, checkin }, cur.versione)) return { stato: 200, corpo: { ok: true, n: esito.ospiti.length } };
  }
  return no(409, 'riprova');
}

/* L'archivio vero. Legge e scrive con la chiave del server, ma solo quello che serve a una prenotazione. */
function archivioSupabase(db) {
  return {
    async trova(codice) {
      const { data, error } = await db.from('docs').select('id,data,updated_at').eq('coll', 'prenotazioni').eq('data->checkin->>codice', codice).limit(2);
      if (error) throw new Error('archivio non leggibile');
      return data && data.length === 1 ? { id: data[0].id, doc: data[0].data, versione: data[0].updated_at } : null;
    },
    async aggiorna(id, doc, versione) {
      const { data, error } = await db.from('docs').update({ data: doc }).eq('coll', 'prenotazioni').eq('id', id).eq('updated_at', versione).select('updated_at');
      return !error && data && data.length ? data[0].updated_at : null;
    },
    /* Il nome della struttura e i contatti che la struttura ha scelto di dare agli ospiti. */
    async contesto(unitaId) {
      const vuoto = { struttura: '', firma: '', telefono: '', titolare: '', email: '' };
      const { data: u } = await db.from('docs').select('data').eq('coll', 'unita').eq('id', String(unitaId || '')).maybeSingle();
      const sid = u && u.data && u.data.strutturaId;
      if (!sid) return vuoto;
      const { data: righe } = await db.from('docs').select('coll,id,data').in('coll', ['strutture', 'impostazioni']).in('id', [sid, 'ospiti-' + sid]);
      const trova = (c, id) => ((righe || []).find(x => x.coll === c && x.id === id) || {}).data || {};
      const s = trova('strutture', sid), info = trova('impostazioni', 'ospiti-' + sid), t = v => String(v || '').trim().slice(0, 120);
      return { struttura: t(s.nome), firma: t(info.firma), telefono: t(info.telefono), titolare: t(info.privacyTitolare), email: t(info.privacyEmail) };
    },
    async tabella(tipo) {
      const { data, error } = await db.from('docs').select('id,data').eq('coll', 'tabelle').like('id', tipo + '-%');
      if (error) throw new Error('tabelle non leggibili');
      const pezzi = (data || []).filter(x => x.data && x.data.tipo === tipo && Array.isArray(x.data.righe)).sort((x, y) => Number(x.id.split('-')[1]) - Number(y.id.split('-')[1]));
      return [].concat(...pezzi.map(x => x.data.righe.map(String)));
    },
  };
}

/* La chiave riservata al server, che la piattaforma mette a disposizione della funzione. */
function chiaveServer() {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') || {};
    if (typeof k.default === 'string' && k.default) return k.default;
    const altre = Object.values(k).filter(x => typeof x === 'string' && x);
    if (altre.length) return altre[0];
  } catch (e) { /* si passa alla chiave di vecchio tipo */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
function intestazioni(req) {
  const origine = req.headers.get('Origin') || '';
  const h = { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Max-Age': '86400',
    'Vary': 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
  if (ORIGINI.includes(origine)) h['Access-Control-Allow-Origin'] = origine;
  return h;
}
const risposta = (corpo, stato, cors) => new Response(JSON.stringify(corpo), { status: stato, headers: { ...cors, 'Content-Type': 'application/json' } });
/* Legge il corpo della richiesta fermandosi al limite: chi manda troppo non viene nemmeno letto fino in fondo. */
async function leggiCorpo(req) {
  if (Number(req.headers.get('Content-Length') || 0) > MAX_CORPO * 4) return null;
  const lettore = req.body && req.body.getReader ? req.body.getReader() : null;
  if (!lettore) return '';
  const dec = new TextDecoder(); let testo = '';
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    testo += dec.decode(value, { stream: true });
    if (testo.length > MAX_CORPO) { try { await lettore.cancel(); } catch (e) { /* già chiuso */ } return null; }
  }
  return testo + dec.decode();
}

Deno.serve(async (req) => {
  const cors = intestazioni(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return risposta({ ok: false, motivo: 'richiesta' }, 405, cors);
  try {
    const testo = await leggiCorpo(req);
    if (testo === null) return risposta({ ok: false, motivo: 'richiesta' }, 413, cors);
    let corpo = null; try { corpo = JSON.parse(testo); } catch (e) { /* non è una richiesta nostra */ }
    if (!corpo || typeof corpo !== 'object') return risposta({ ok: false, motivo: 'richiesta' }, 400, cors);
    const url = Deno.env.get('SUPABASE_URL'), chiave = chiaveServer();
    if (!url || !chiave) return risposta({ ok: false, motivo: 'errore' }, 500, cors);
    const db = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const r = await esegui(archivioSupabase(db), corpo, oggiRoma(), new Date().toISOString());
    return risposta(r.corpo, r.stato, cors);
  } catch (e) {
    /* Verso l'esterno nessun dettaglio: nei registri resta solo il tipo di errore, mai i dati degli ospiti. */
    console.error('checkin: ' + String((e && e.message) || e).slice(0, 120));
    return risposta({ ok: false, motivo: 'errore' }, 500, cors);
  }
});
