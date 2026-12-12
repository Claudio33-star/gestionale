// @ts-nocheck
/* Email per gli ordini. Manda da sola, con un tocco nel gestionale, l'ordine della biancheria alla lavanderia: un'email che parte
   dall'indirizzo scelto dal proprietario (su un dominio suo, verificato sul servizio Resend), con le risposte e una copia per lui.

   Chi può chiamare: solo una persona abilitata che ha fatto l'accesso. Azioni:
   - "prova": un'email di prova all'indirizzo delle risposte, per sapere se chiave, mittente e dominio funzionano. Alla lavanderia non va niente.
   - "manda": l'ordine. Il testo e l'oggetto li scrive questa funzione, con una copia identica delle funzioni del gestionale che li scrivono
     nel foglio dell'ordine (test/allineamento.test.js lo controlla): dalla pagina arrivano solo struttura, giorno di consegna e righe, e
     l'email può andare solo all'indirizzo della lavanderia scritto nelle impostazioni. Partita l'email, l'ordine viene segnato nel
     gestionale (raccolta "ordini", con l'id scelto dalla pagina), così la biancheria risulta in arrivo e non viene proposta di nuovo.

   Mai due email per lo stesso ordine: ogni ordine ha il suo id, che va al servizio come chiave contro i doppioni (Idempotency-Key, vale
   24 ore). Se la risposta del servizio si perde, la pagina può riprovare con lo stesso id: se l'email era già partita, non ne parte
   un'altra. Se l'ordine risulta già segnato, non si manda niente.

   La chiave del servizio l'ha scritta il proprietario nelle Impostazioni: sta cifrata nel deposito del database e la legge solo questa
   funzione. Nei registri restano solo l'esito e il codice del servizio: mai la chiave, mai gli indirizzi, mai il testo. */
import { createClient } from 'jsr:@supabase/supabase-js@2';

const oggiRoma = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ORIGINI = ['https://claudio33-star.github.io'];   /* le sole pagine che un browser lascia parlare con questa funzione */
const SERVIZIO = 'https://api.resend.com/emails';
const MAX_CORPO = 20000;      /* caratteri di una richiesta */
const MAX_RIGHE = 60;         /* righe di un ordine */
const SCADENZA = 15000;       /* millisecondi concessi al servizio per ogni tentativo */
const TENTATIVI = 2;          /* tentativi per un ordine, quando il servizio non risponde: con la chiave contro i doppioni è sicuro riprovare */
const NOME_MITTENTE = 'Ordini biancheria';   /* il nome che vede la lavanderia, se il proprietario non ne ha scritto uno */

/* ----- Copie identiche di src/js/00-logica.js (le controlla test/allineamento.test.js: se ne cambi una, cambia anche l'altra) ----- */
const pad2 = n => String(n).padStart(2, '0');
const toDate = s => new Date(s + 'T00:00:00Z');
const fmtISO = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return fmtISO(d); };
const dow = s => toDate(s).getUTCDay();
const MESI_PREZZI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const MG_GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const mgGiorno = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toDate(s));
const mgNetto = n => Math.round(n * 1e6) / 1e6;
const mgNum = (v, se) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN; return Number.isFinite(n) ? n : se; };
const mgData = s => mgGiorno(s) ? MG_GIORNI[dow(s)] + ' ' + toDate(s).getUTCDate() + ' ' + MESI_PREZZI[toDate(s).getUTCMonth()].toLowerCase() : '';
const mgEmail = v => { const s = String(v == null ? '' : v).trim(); return s.length <= 254 && /^[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/.test(s) && !/^\.|\.\.|\.@/.test(s) ? s : ''; };
function mgMessaggio(nomeLavanderia, nomeStruttura, consegna, righe, aggiunta) {
  const pulito = s => String(s || '').replace(/\s+/g, ' ').trim(), lavanderia = pulito(nomeLavanderia), struttura = pulito(nomeStruttura);
  const voci = (Array.isArray(righe) ? righe : []).map(r => [Math.ceil(mgNetto(mgNum(r && r.q, 0))), pulito(r && r.nome)]).filter(v => v[0] > 0).map(v => (v[0] + ' x ' + v[1]).trim());
  if (!voci.length) return '';
  const giorno = mgData(consegna);
  const testa = aggiunta ? 'all\'ordine della biancheria' + (struttura ? ' per ' + struttura : '') + (giorno ? ' da consegnare ' + giorno : '') + ' vi chiedo di aggiungere'
    : 'vi mando l\'ordine della biancheria' + (struttura ? ' per ' + struttura : '') + (giorno ? ', da consegnare ' + giorno : '');
  return 'Buongiorno' + (lavanderia ? ' ' + lavanderia : '') + ',\n' + testa + ':\n\n' + voci.join('\n') + '\n\nGrazie e buona giornata.';
}
function mgOggetto(nomeStruttura, consegna, aggiunta) {
  const struttura = String(nomeStruttura || '').replace(/\s+/g, ' ').trim(), giorno = mgData(consegna);
  return (aggiunta ? 'Aggiunta all\'ordine della biancheria' : 'Ordine della biancheria') + (giorno ? ' per ' + giorno : '') + (struttura ? ', ' + struttura : '');
}
function mgPosta(posta, magazzino) {
  const p = posta && typeof posta === 'object' ? posta : {}, m = magazzino && typeof magazzino === 'object' ? magazzino : {};
  const l = m.lavanderia && typeof m.lavanderia === 'object' ? m.lavanderia : {}, ct = mgContatto(l.contatto);
  const r = { mittente: mgEmail(p.mittente), nome: String(p.nome || '').replace(/[\u0000-\u001F\u007F<>"\\,;:@()[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60),
    risposte: mgEmail(p.risposte), lavanderia: { nome: String(l.nome || '').replace(/\s+/g, ' ').trim(), email: ct.k === 'email' ? mgEmail(ct.v) : '' } };
  r.manca = !r.mittente ? 'mittente' : !r.risposte ? 'risposte' : !r.lavanderia.email ? 'lavanderia' : '';
  return r;
}
function mgContatto(v) {
  const s = String(v || '').trim();
  if (!s) return { k: '', v: '' };
  if (s.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? { k: 'email', v: s } : { k: 'errore', v: '', t: 'Questo indirizzo email non sembra completo.' };
  const cifre = s.replace(/[\s().\/-]/g, ''), n = cifre.replace(/^00/, '+');
  if (/^\+[1-9]\d{7,14}$/.test(n)) return { k: 'whatsapp', v: n.slice(1) };
  if (/^\d{6,15}$/.test(cifre)) return { k: 'errore', v: '', t: 'Al numero manca il prefisso: scrivilo con +39 davanti.' };
  return { k: 'errore', v: '', t: 'Scrivi un numero di telefono con il prefisso (+39…) oppure un indirizzo email.' };
}
/* Un testo scritto da una persona, su una riga: senza caratteri di controllo, senza spazi in fila, tagliato alla misura. */
const riga = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
  .replace(/\s+/g, ' ').trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trim();

/* L'ordine che arriva dalla pagina: solo quello che serve, controllato campo per campo. null se qualcosa non va. */
function leggiOrdine(c, oggi) {
  const id = String(c.id || ''), sid = String(c.sid || ''), consegna = String(c.consegna || '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id) || !/^[A-Za-z0-9_-]{1,80}$/.test(sid)) return null;
  /* Il giorno di consegna: da oggi a qualche mese. Un ordine per un giorno passato non ha senso, e la pagina lo sa già. */
  if (!mgGiorno(consegna) || consegna < oggi || consegna > addDays(oggi, 120)) return null;
  if (!Array.isArray(c.righe) || !c.righe.length || c.righe.length > MAX_RIGHE) return null;
  const righe = [];
  for (const r of c.righe) {
    if (!r || typeof r !== 'object') return null;
    const articoloId = String(r.articoloId || ''), nome = riga(r.nome, 80), q = r.q;
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(articoloId) || !nome || typeof q !== 'number' || !Number.isInteger(q) || q < 1 || q > 9999) return null;
    righe.push({ articoloId, nome, q });
  }
  return { id, sid, consegna, righe, aggiunta: c.aggiunta === true };
}

/* Un freno contro gli incidenti (un pulsante premuto in fila, una pagina impazzita): per ogni azione, al massimo "massimo" richieste in un'ora.
   Vive nella memoria di una sola copia della funzione: non è un limite preciso, e non serve che lo sia. */
const conteggi = new Map();
function troppe(chiave, adesso, massimo) {
  const c = conteggi.get(chiave);
  if (!c || adesso - c.da > 3600 * 1000) { conteggi.set(chiave, { da: adesso, n: 1 }); return false; }
  c.n++;
  return c.n > massimo;
}

/* Tutto il lavoro, senza rete: "archivio" legge e scrive i dati, x.manda manda un'email e dice com'è andata.
   x: { oggi (AAAA-MM-GG, a Roma), ora (istante ISO), membro (vero se chiama una persona abilitata), manda(chiave, email, idem) }. */
async function esegui(archivio, corpo, x) {
  const no = (stato, motivo, altro) => ({ stato, corpo: { ok: false, motivo, ...(altro || {}) } });
  const a = corpo && corpo.a;
  if (a !== 'prova' && a !== 'manda') return no(400, 'richiesta');
  if (!x.membro) return no(401, 'non-autorizzato');
  if (troppe(a, Date.parse(x.ora) || 0, a === 'prova' ? 20 : 60)) return no(429, 'troppe');
  let ordine = null;
  if (a === 'manda') {
    ordine = leggiOrdine(corpo, x.oggi);
    if (!ordine) return no(400, 'richiesta');
    /* Già segnato: l'email di questo ordine è già partita (la risposta di prima si è persa per strada). Non se ne manda un'altra. */
    const gia = await archivio.ordine(ordine.id);
    if (gia) return { stato: 200, corpo: { ok: true, gia: true, ordine: gia } };
  }
  const reg = mgPosta(await archivio.impostazioni('posta'), await archivio.impostazioni('magazzino'));
  /* Per la prova basta sapere da dove parte e dove arriva: l'email della lavanderia non serve. */
  if (reg.manca && !(a === 'prova' && reg.manca === 'lavanderia')) return no(200, 'impostazioni', { manca: reg.manca });
  const chiave = await archivio.chiave();
  if (!chiave) return no(200, 'non-collegato');
  /* Una chiave con un carattere che non può stare in un'intestazione (per esempio uno spazio invisibile incollato con lei) farebbe fallire la
     richiesta prima ancora di partire: è la chiave che non va, non la rete. */
  if (!/^[\x21-\x7E]+$/.test(chiave)) return no(200, 'chiave');
  const da = (reg.nome || NOME_MITTENTE) + ' <' + reg.mittente + '>';
  const esito = r => no(200, r.motivo || 'servizio', r.daVerificare ? { daVerificare: true } : {});
  if (a === 'prova') {
    const r = await x.manda(chiave, { from: da, to: [reg.risposte], reply_to: reg.risposte, subject: 'Prova del gestionale: le email degli ordini partono',
      text: 'Buongiorno,\nquesta è un\'email di prova mandata dal gestionale.\n\nSe la stai leggendo, gli ordini alla lavanderia partiranno da ' + reg.mittente
        + ', e le risposte della lavanderia, con una copia di ogni ordine, arriveranno a questo indirizzo.\n\nNon serve rispondere.' }, '');
    return r.ok ? { stato: 200, corpo: { ok: true, a: reg.risposte, da: reg.mittente } } : esito(r);
  }
  const s = await archivio.struttura(ordine.sid);
  if (!s) return no(200, 'struttura');
  const testo = mgMessaggio(reg.lavanderia.nome, s.nome, ordine.consegna, ordine.righe, ordine.aggiunta);
  if (!testo) return no(400, 'richiesta');
  /* Alla lavanderia l'ordine; a chi riceve le risposte una copia nascosta, che resta nella sua posta come ricevuta di quello che è partito. */
  const email = { from: da, to: [reg.lavanderia.email], reply_to: reg.risposte, subject: mgOggetto(s.nome, ordine.consegna, ordine.aggiunta), text: testo };
  if (reg.risposte.toLowerCase() !== reg.lavanderia.email.toLowerCase()) email.bcc = [reg.risposte];
  const r = await x.manda(chiave, email, 'ordine/' + ordine.id);
  if (!r.ok) return esito(r);
  const doc = { tipo: 'biancheria', strutturaId: ordine.sid, creato: x.ora, consegna: ordine.consegna, righe: ordine.righe, stato: 'inviato', posta: { id: r.id || '', quando: x.ora } };
  /* L'email è partita: adesso l'ordine si segna. Se non ci si riesce lo dice la risposta (segnato falso), e lo segna la pagina. */
  let segnato = await archivio.segna(ordine.id, doc);
  if (segnato === 'errore') { await new Promise(f => setTimeout(f, 300)); segnato = await archivio.segna(ordine.id, doc); }
  if (segnato === 'errore') console.error('posta: ordine partito ma non segnato');
  const scritto = segnato === 'esiste' ? (await archivio.ordine(ordine.id)) || doc : doc;
  return { stato: 200, corpo: { ok: true, ordine: scritto, segnato: segnato !== 'errore', a: reg.lavanderia.email, copia: reg.risposte } };
}

/* Che cosa vuol dire la risposta del servizio (https://resend.com/docs/api-reference/errors). Esiti: { ok: true, id } oppure
   { ok: false, motivo } con motivo "chiave" (mancante, sbagliata, sospesa o senza permesso di mandare), "dominio" (il mittente non è su un
   dominio verificato), "quota" (raggiunto il numero di email del giorno o del mese: non parte niente fino a quando si rinnova), "limite"
   (troppe richieste insieme), "doppio" (con lo stesso id era già partita un'email con un testo diverso), "in-corso" (con lo stesso id c'è
   un'altra richiesta che non ha ancora finito), "rifiutata" (una richiesta che il servizio non accetta: per esempio un indirizzo che non va),
   "servizio" (un guasto del servizio). daVerificare: l'email potrebbe essere partita lo stesso. riprova: si può ritentare subito. */
function esitoServizio(stato, j) {
  const nome = String((j && j.name) || ''), msg = String((j && j.message) || '');
  if (stato >= 200 && stato < 300) return { ok: true, id: j && typeof j.id === 'string' ? j.id.slice(0, 100) : '' };
  console.error('posta: il servizio ha risposto ' + stato + (/^[a-z_]{1,60}$/.test(nome) ? ' ' + nome : ''));
  if (stato === 401 || ['missing_api_key', 'restricted_api_key', 'suspended_api_key', 'invalid_permission'].includes(nome) || (nome === 'validation_error' && /api key/i.test(msg))) return { ok: false, motivo: 'chiave' };
  if (stato === 403) return { ok: false, motivo: /domain|verif|testing emails/i.test(msg) ? 'dominio' : 'chiave' };
  if (nome === 'invalid_idempotent_request') return { ok: false, motivo: 'doppio', daVerificare: true };
  if (stato === 409) return { ok: false, motivo: 'in-corso', daVerificare: true, riprova: true };
  if (nome === 'daily_quota_exceeded' || nome === 'monthly_quota_exceeded') return { ok: false, motivo: 'quota' };
  if (stato === 429) return { ok: false, motivo: 'limite', riprova: true };
  if (stato >= 500) return { ok: false, motivo: 'servizio', daVerificare: true, riprova: true };
  return { ok: false, motivo: 'rifiutata' };
}
/* Il servizio vero. Con una chiave contro i doppioni (gli ordini) riprova una volta quando non ha una risposta certa; senza (la prova), mai. */
async function mandaVero(chiave, email, idem) {
  /* incerto: un tentativo prima non ha avuto una risposta certa. Allora anche l'esito finale, se non è buono, resta da verificare: che il
     secondo tentativo non sia partito non dice niente del primo. */
  let ultimo = { ok: false, motivo: 'rete', daVerificare: true }, incerto = false;
  const fine = e => (e.ok || !incerto ? e : { ...e, daVerificare: true });
  for (let giro = 0; giro < (idem ? TENTATIVI : 1); giro++) {
    if (giro) await new Promise(f => setTimeout(f, 800));
    let r;
    try {
      r = await fetch(SERVIZIO, { method: 'POST', body: JSON.stringify(email), signal: AbortSignal.timeout(SCADENZA),
        headers: { 'Authorization': 'Bearer ' + chiave, 'Content-Type': 'application/json', 'User-Agent': 'gestionale-affitti/1.0', ...(idem ? { 'Idempotency-Key': idem } : {}) } });
    } catch (e) {
      console.error('posta: il servizio non risponde (' + String((e && e.name) || 'errore').slice(0, 40) + ')');
      ultimo = { ok: false, motivo: 'rete', daVerificare: true }; incerto = true;
      continue;
    }
    let j = {}; try { j = (await r.json()) || {}; } catch (e) { /* una risposta senza testo: conta il codice */ }
    const esito = esitoServizio(r.status, j);
    if (esito.ok || !esito.riprova) return fine(esito);
    if (esito.daVerificare) incerto = true;
    ultimo = esito;
  }
  return fine(ultimo);
}

/* L'archivio vero. Legge e scrive con la chiave del server, ma solo quello che serve a mandare l'ordine. */
function archivioSupabase(db) {
  const scheda = async (coll, id) => {
    const { data, error } = await db.from('docs').select('data').eq('coll', coll).eq('id', id).maybeSingle();
    if (error) throw new Error('archivio non leggibile');
    return data ? data.data : null;
  };
  return {
    async impostazioni(id) { return (await scheda('impostazioni', id)) || {}; },
    async struttura(sid) { return /^[A-Za-z0-9_-]{1,80}$/.test(sid) ? scheda('strutture', sid) : null; },
    async ordine(id) { return scheda('ordini', id); },
    /* La chiave, oppure '' se non c'è. Se il database non risponde non si fa finta che manchi: l'errore esce, e la pagina sa che l'esito non è certo. */
    async chiave() { const { data, error } = await db.rpc('posta_chiave'); if (error) throw new Error('chiave non leggibile'); return typeof data === 'string' ? data : ''; },
    /* Un ordine nuovo si inserisce, mai sopra a un altro: 'ok', 'esiste' (c'era già, con questo id) oppure 'errore'. */
    async segna(id, doc) {
      try {
        const { error } = await db.from('docs').insert({ coll: 'ordini', id, data: doc });
        return !error ? 'ok' : error.code === '23505' ? 'esiste' : 'errore';
      } catch (e) { return 'errore'; }
    },
  };
}

/* La chiave riservata al server, che la piattaforma mette a disposizione della funzione. */
function chiaveServer() {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') || {};
    if (typeof k.default === 'string' && k.default) return k.default;
    const altre = Object.values(k).filter(v => typeof v === 'string' && v);
    if (altre.length) return altre[0];
  } catch (e) { /* si passa alla chiave di vecchio tipo */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
function intestazioni(req) {
  const origine = req.headers.get('Origin') || '';
  const h = { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': req.headers.get('Access-Control-Request-Headers') || 'authorization, x-client-info, apikey, content-type, x-region', 'Access-Control-Max-Age': '86400',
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
    /* Può chiamare solo una persona abilitata che ha fatto l'accesso. */
    let membro = false;
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (jwt.split('.').length === 3) {
      /* Un accesso scaduto o finto è «non autorizzato»; un guasto nel controllo no: l'errore esce (500), e la pagina non lo prende per certo. */
      const { data, error } = await db.auth.getUser(jwt);
      if (error && !(error.status >= 400 && error.status < 500)) throw new Error('accesso non verificabile');
      const id = data && data.user && data.user.id;
      if (id) { const { data: si, error: e2 } = await db.rpc('utente_abilitato', { utente: id }); if (e2) throw new Error('accesso non verificabile'); membro = si === true; }
    }
    const r = await esegui(archivioSupabase(db), corpo, { oggi: oggiRoma(), ora: new Date().toISOString(), membro, manda: mandaVero });
    return risposta(r.corpo, r.stato, cors);
  } catch (e) {
    /* Verso l'esterno nessun dettaglio: nei registri resta solo il tipo di errore. */
    console.error('posta: ' + String((e && e.message) || e).slice(0, 120));
    return risposta({ ok: false, motivo: 'errore' }, 500, cors);
  }
});
