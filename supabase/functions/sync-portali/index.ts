// @ts-nocheck
/* Legge i calendari di Booking e Airbnb e aggiorna le prenotazioni. La chiama il timer del database ogni 15 minuti, oppure il pulsante "Leggi i portali adesso" dell'app. */
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CANALI = { booking: 'Booking', airbnb: 'Airbnb' };
/* ----- Stessa logica dell'app, già provata: date, lettura del calendario, decisione su cosa creare o annullare ----- */
const pad2 = n => String(n).padStart(2, '0');
const toDate = s => new Date(s + 'T00:00:00Z');
const fmtISO = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return fmtISO(d); };
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
const itDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
function linkValido(url, canale) {
  let u; try { u = new URL(String(url || '').trim()); } catch (e) { return false; }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname.toLowerCase();
  return canale === 'booking' ? /(^|\.)booking\.com$/.test(h) : /(^|\.)airbnb\.[a-z.]{2,8}$/.test(h);
}
function leggiIcs(testo) {
  const t = String(testo || '');
  if (!/BEGIN:VCALENDAR/i.test(t)) return null;
  const righe = t.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), out = [];
  let ev = null;
  for (const r of righe) {
    if (/^BEGIN:VEVENT/i.test(r)) { ev = {}; continue; }
    if (/^END:VEVENT/i.test(r)) { if (ev && ev.dal && ev.al && ev.al > ev.dal) out.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = r.indexOf(':'); if (i < 0) continue;
    const nome = r.slice(0, i).split(';')[0].toUpperCase(), val = r.slice(i + 1).trim();
    if (nome === 'DTSTART' || nome === 'DTEND') { const m = val.match(/^(\d{4})(\d{2})(\d{2})/); if (m) ev[nome === 'DTSTART' ? 'dal' : 'al'] = m[1] + '-' + m[2] + '-' + m[3]; }
    else if (nome === 'SUMMARY') ev.titolo = val.replace(/\\,/g, ',').replace(/\\n/gi, ' ');
    else if (nome === 'UID') ev.uid = val;
    else if (nome === 'DESCRIPTION') ev.descr = val.replace(/\\n/gi, '\n').replace(/\\,/g, ',');
  }
  return out;
}
/* Decide cosa fare con gli eventi di un calendario: quali prenotazioni creare, ripristinare o annullare. Non scrive nulla.
   Un calendario dice solo quali notti sono occupate. Booking unisce in un blocco solo le prenotazioni attaccate, ci mette anche le date
   chiuse a mano e ogni giorno toglie le notti passate: per questo si ragiona per notti e non per blocchi. */
function pianoSync(unitaId, canale, eventi, tutte, oggi, ora) {
  const mie = tutte.filter(p => p.unitaId === unitaId), attive = mie.filter(p => p.stato !== 'cancellata');
  /* Fuori dal conto: i blocchi "non disponibile" di Airbnb e le chiusure lunghe o lontanissime (per esempio la fine del calendario prenotabile su Booking), che non sono prenotazioni. */
  const lontano = addDays(oggi, 450);
  const futuri = eventi.filter(e => e.al > oggi && !(canale === 'airbnb' && /not available/i.test(e.titolo || '')));
  const validi = futuri.filter(e => e.dal <= lontano && diffDays(e.dal, e.al) <= 60);
  const piano = { crea: [], ripristina: [], annulla: [], saltati: 0, sovrapposte: 0, avviso: '', ignorati: eventi.filter(e => e.al > oggi).length - validi.length };
  const coperta = n => attive.some(p => p.arrivo <= n && n < p.partenza);
  for (const e of validi) {
    /* Le notti del blocco che nessuna prenotazione copre, a tratti: serve una scheda nuova solo per quelle. */
    const tratti = [];
    for (let n = e.dal; n < e.al; n = addDays(n, 1)) {
      if (coperta(n)) continue;
      const ultimo = tratti[tratti.length - 1];
      if (ultimo && ultimo.al === n) ultimo.al = addDays(n, 1); else tratti.push({ dal: n, al: addDays(n, 1) });
    }
    if (!tratti.length) { piano.saltati++; continue; }
    if (tratti.length > 1 || tratti[0].dal !== e.dal || tratti[0].al !== e.al) piano.sovrapposte++;
    for (const t of tratti) {
      const id = 'ic-' + canale + '-' + unitaId + '-' + t.dal + '-' + t.al;
      const gia = mie.find(p => p.id === id) || mie.find(p => p.stato === 'cancellata' && p.sync && p.sync.sparita && p.sync.canale === canale && p.arrivo === t.dal && p.partenza === t.al);
      if (gia) { if (gia.stato === 'cancellata' && gia.sync && gia.sync.sparita && !piano.ripristina.includes(gia.id)) piano.ripristina.push(gia.id); continue; }
      if (piano.crea.some(c => c.id === id)) continue;
      const cod = (String(e.descr || '').match(/details\/([A-Z0-9]{6,})/i) || [])[1] || '', tel = (String(e.descr || '').match(/Last 4 Digits\)?:?\s*(\d{4})/i) || [])[1] || '';
      piano.crea.push({ id, doc: {
        unitaId, arrivo: t.dal, partenza: t.al, stato: 'confermata', canale,
        referente: canale === 'airbnb' ? 'Airbnb ' + (cod || 'prenotazione') : 'Occupata su Booking',
        telefono: '', email: '', adulti: 0, bambini: 0, totale: 0, pagato: false,
        note: 'Importata dal calendario di ' + (canale === 'airbnb' ? 'Airbnb' : 'Booking') + '.' + (tel ? ' Telefono dell\'ospite, ultime 4 cifre: ' + tel + '.' : ''),
        ospiti: [], sync: { canale, auto: true, dal: t.dal, al: t.al, uid: e.uid || '', daCompletare: true }, creato: ora } });
    }
  }
  /* Si annulla una prenotazione arrivata da questo portale solo se deve ancora arrivare, nessuno le ha cambiato le date e tutte le sue notti sono tornate libere. */
  const occupata = n => futuri.some(e => e.dal <= n && n < e.al);
  const tuttaLibera = p => { for (let n = p.arrivo; n < p.partenza; n = addDays(n, 1)) if (occupata(n)) return false; return true; };
  const candidati = attive.filter(p => p.sync && p.sync.auto && p.sync.canale === canale && p.arrivo > oggi && p.arrivo === p.sync.dal && p.partenza === p.sync.al && tuttaLibera(p));
  if (candidati.length >= 2 && validi.length === 0) piano.avviso = 'Il calendario risulta vuoto: non ho annullato nulla, controlla il link.';
  else piano.annulla = candidati.map(p => p.id);
  return piano;
}

const oggiRoma = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function scarica(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; gestionale-calendari)', 'Accept': 'text/calendar, text/plain, */*' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('il portale ha risposto con errore ' + r.status);
  const t = await r.text();
  if (t.length > 4000000) throw new Error('calendario troppo grande');
  return t;
}

/* Il lavoro vero. Scarica tutti i calendari insieme, poi decide e scrive un calendario alla volta.
   "archivio" sa leggere e scrivere le schede: quello vero parla con il database, quello delle prove è finto. */
async function esegui(archivio, oggi, ora, scaricaFn) {
  /* Bastano le prenotazioni recenti e future: un periodo occupato dura al massimo 60 notti. */
  const letto = await archivio.leggi(addDays(oggi, -61));
  const tutte = letto.prenotazioni, lavori = [];
  for (const u of letto.unita) for (const canale of ['airbnb', 'booking']) {
    const url = String((canale === 'booking' ? u.icalBooking : u.icalAirbnb) || '').trim();
    if (url) lavori.push({ u, canale, url });
  }
  const scaricati = await Promise.all(lavori.map(async l => {
    try { if (!linkValido(l.url, l.canale)) throw new Error('il link non è un calendario di ' + CANALI[l.canale]); return { testo: await scaricaFn(l.url) }; }
    catch (e) { return { errore: e }; }
  }));
  let nuove = 0, annullate = 0, errori = 0; const esiti = {};
  for (let i = 0; i < lavori.length; i++) {
    const { u, canale } = lavori[i], chiave = u.id + ':' + canale;
    try {
      if (scaricati[i].errore) throw scaricati[i].errore;
      const ev = leggiIcs(scaricati[i].testo); if (!ev) throw new Error('il link non restituisce un calendario');
      const piano = pianoSync(u.id, canale, ev, tutte, oggi, ora);
      /* Una prenotazione nuova si scrive solo se nel frattempo non è già comparsa. */
      for (const c of piano.crea) { const v = await archivio.crea(c.id, c.doc); if (v) { tutte.push({ ...c.doc, id: c.id, versione: v }); nuove++; } }
      for (const id of piano.ripristina.concat(piano.annulla)) {
        const j = tutte.findIndex(p => p.id === id); if (j < 0) continue;
        const { id: _id, versione, ...resto } = tutte[j];
        const doc = JSON.parse(JSON.stringify(resto)), torna = piano.ripristina.includes(id); doc.sync = doc.sync || {};
        if (torna) { doc.stato = 'confermata'; delete doc.sync.sparita; }
        else { doc.stato = 'cancellata'; doc.sync.sparita = oggi; doc.note = (doc.note ? doc.note + ' ' : '') + 'Sparita dal calendario di ' + CANALI[canale] + ' il ' + itDate(oggi) + '.'; }
        /* Se qualcuno l'ha modificata dall'app mentre leggevo, non la tocco: ci ripenso alla prossima lettura. */
        const v = await archivio.aggiorna(id, doc, versione);
        if (v) { tutte[j] = { ...doc, id, versione: v }; if (torna) nuove++; else annullate++; }
      }
      esiti[chiave] = { ok: true, n: ev.length, avviso: piano.avviso, sovrapposte: piano.sovrapposte };
    } catch (e) { errori++; esiti[chiave] = { ok: false, errore: String((e && e.message) || e).slice(0, 160) }; }
  }
  await archivio.salvaStato({ ultimo: ora, esiti, nuove, annullate, errori });
  return { nuove, annullate, errori, esiti };
}

/* ----- Archivio vero: la tabella "docs" del database ----- */
function archivioSupabase(db) {
  /* Il database consegna al massimo un certo numero di righe per volta: leggo a pagine finché le ho tutte. */
  const pagine = async crea => {
    const out = [];
    for (;;) {
      const { data, error, count } = await crea().order('id').range(out.length, out.length + 999);
      if (error) throw new Error('archivio non leggibile');
      out.push(...data);
      if (!data.length || out.length >= (count || 0)) return out;
    }
  };
  return {
    async leggi(da) {
      const u = await pagine(() => db.from('docs').select('id,data', { count: 'exact' }).eq('coll', 'unita'));
      const p = await pagine(() => db.from('docs').select('id,data,updated_at', { count: 'exact' }).eq('coll', 'prenotazioni').gt('data->>partenza', da));
      return { unita: u.map(r => ({ ...r.data, id: r.id })), prenotazioni: p.map(r => ({ ...r.data, id: r.id, versione: r.updated_at })) };
    },
    async crea(id, doc, coll) {
      const { data, error } = await db.from('docs').upsert({ coll: coll || 'prenotazioni', id, data: doc }, { onConflict: 'coll,id', ignoreDuplicates: true }).select('updated_at');
      return !error && data && data.length ? data[0].updated_at : null;
    },
    async aggiorna(id, doc, versione, coll) {
      const { data, error } = await db.from('docs').update({ data: doc }).eq('coll', coll || 'prenotazioni').eq('id', id).eq('updated_at', versione).select('updated_at');
      return !error && data && data.length ? data[0].updated_at : null;
    },
    async salvaStato(doc) { const { error } = await db.from('docs').upsert({ coll: 'stato', id: 'sync', data: doc }); return !error; },
  };
}

/* Collaudo: prova lettura e scrittura su una riga di servizio che l'app non mostra. Lo può chiedere solo il timer. */
async function collaudo(db) {
  const a = archivioSupabase(db), ora = new Date().toISOString();
  const prima = await a.crea('collaudo', { passo: 1, ora }, 'stato');
  const { data: riga } = await db.from('docs').select('updated_at').eq('coll', 'stato').eq('id', 'collaudo').maybeSingle();
  const giusta = riga ? await a.aggiorna('collaudo', { passo: 2, ora }, riga.updated_at, 'stato') : null;
  const vecchia = riga ? await a.aggiorna('collaudo', { passo: 3, ora }, riga.updated_at, 'stato') : 'non provato';
  const letto = await a.leggi(addDays(oggiRoma(), -61));
  return { collaudo: true, rigaCreataOra: !!prima, rigaTrovata: !!riga, aggiornaConVersioneGiusta: !!giusta, aggiornaConVersioneVecchiaRifiutato: vecchia === null,
    unita: letto.unita.length, unitaConCalendari: letto.unita.filter(u => u.icalBooking || u.icalAirbnb).length, prenotazioniRecenti: letto.prenotazioni.length,
    chiaveServer: Deno.env.get('SUPABASE_SECRET_KEYS') ? 'nuova' : 'vecchia', oggi: oggiRoma() };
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
const intestazioni = req => ({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400',
  'Access-Control-Allow-Headers': req.headers.get('Access-Control-Request-Headers') || 'authorization, x-client-info, apikey, content-type' });
const risposta = (corpo, stato, cors) => new Response(JSON.stringify(corpo), { status: stato, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const cors = intestazioni(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return risposta({ errore: 'richiesta non prevista' }, 405, cors);
  try {
    const url = Deno.env.get('SUPABASE_URL'), chiave = chiaveServer();
    if (!url || !chiave) return risposta({ errore: 'server non configurato' }, 500, cors);
    const db = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    /* Può chiamare solo il timer del database, riconosciuto dal suo segreto, oppure una persona abilitata che ha fatto l'accesso. */
    let ammesso = false, daTimer = false;
    const timer = req.headers.get('x-timer');
    if (timer) { const { data } = await db.rpc('timer_valido', { segreto: timer }); ammesso = daTimer = data === true; }
    if (!ammesso) {
      const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      if (jwt.split('.').length === 3) {
        const { data } = await db.auth.getUser(jwt);
        const id = data && data.user && data.user.id;
        if (id) { const { data: si } = await db.rpc('utente_abilitato', { utente: id }); ammesso = si === true; }
      }
    }
    if (!ammesso) return risposta({ errore: 'non autorizzato' }, 401, cors);
    let corpo = {}; try { corpo = (await req.json()) || {}; } catch (e) { /* corpo assente */ }
    if (daTimer && corpo.collaudo) return risposta(await collaudo(db), 200, cors);
    return risposta(await esegui(archivioSupabase(db), oggiRoma(), new Date().toISOString(), scarica), 200, cors);
  } catch (e) { return risposta({ errore: String((e && e.message) || e).slice(0, 200) }, 500, cors); }
});
