// @ts-nocheck
/* Invio delle schedine ad Alloggiati Web con il servizio ufficiale della Polizia di Stato (protocollo SOAP), senza passare dal portale.
   La chiama solo una persona abilitata che ha fatto l'accesso al gestionale.
   Le credenziali del portale stanno nel deposito cifrato del database: questa funzione le legge, le usa e non le restituisce mai.
   Manuale del servizio: https://alloggiatiweb.poliziadistato.it/PortaleAlloggiati/Download/Manuali/MANUALEWS.pdf */
import { createClient } from 'jsr:@supabase/supabase-js@2';

const SERVIZIO = 'https://alloggiatiweb.poliziadistato.it/service/service.asmx';
const MAX_RIGHE = 60;

/* ----- Scrivere una richiesta ----- */
const xml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const campo = (nome, v) => '<' + nome + '>' + xml(v) + '</' + nome + '>';
const elenco = righe => '<ElencoSchedine>' + righe.map(r => campo('string', r)).join('') + '</ElencoSchedine>';
/* Il servizio vuole nella richiesta anche il posto dove scriverà l'esito, vuoto. */
const ESITO_VUOTO = '<result esito="false" ErroreCod="" ErroreDes=""><ErroreDettaglio></ErroreDettaglio></result>';
const ELENCO_VUOTO = '<result><SchedineValide>0</SchedineValide><Dettaglio></Dettaglio></result>';
function busta(metodo, dentro) {
  return '<?xml version="1.0" encoding="utf-8"?>'
    + '<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">'
    + '<soap12:Body><' + metodo + ' xmlns="AlloggiatiService">' + dentro + '</' + metodo + '></soap12:Body></soap12:Envelope>';
}

/* ----- Leggere una risposta: basta trovare un elemento per nome, con i suoi attributi e il suo contenuto ----- */
const daXml = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
function nodi(testo, nome) {
  const out = [], re = new RegExp('<(?:[A-Za-z0-9_]+:)?' + nome + '(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:[A-Za-z0-9_]+:)?' + nome + '>)', 'g');
  let m;
  while ((m = re.exec(String(testo || '')))) {
    const attr = {};
    String(m[1] || '').replace(/([A-Za-z_][\w:.-]*)\s*=\s*"([^"]*)"/g, (_, k, v) => { attr[k] = v; return ''; });
    out.push({ attr, dentro: m[2] || '' });
  }
  return out;
}
/* Un valore può essere scritto come attributo dell'elemento oppure come elemento figlio: si accettano tutti e due i modi. */
function valore(n, nome) {
  if (!n) return '';
  if (nome in n.attr) return daXml(n.attr[nome]);
  const f = nodi(n.dentro, nome)[0];
  return f ? daXml(f.dentro) : '';
}
function esitoDi(n) {
  return { ok: /^true$/i.test(valore(n, 'esito')), codice: valore(n, 'ErroreCod'), testo: valore(n, 'ErroreDes'), dettaglio: valore(n, 'ErroreDettaglio') };
}
const frase = e => [e.testo, e.dettaglio].filter(Boolean).join(': ').slice(0, 300);
/* L'errore generale di una risposta: quello dichiarato dal servizio oppure un guasto del protocollo. */
function guasto(risposta) {
  const f = nodi(risposta, 'Fault')[0];
  if (!f) return '';
  return (daXml((nodi(f.dentro, 'Text')[0] || nodi(f.dentro, 'faultstring')[0] || { dentro: '' }).dentro) || 'il portale non ha accettato la richiesta').slice(0, 300);
}
function leggiElenco(risposta, nomeEsito) {
  const generale = esitoDi(nodi(risposta, nomeEsito)[0]), r = nodi(risposta, 'result')[0];
  const dettaglio = r ? nodi(r.dentro, 'EsitoOperazioneServizio').map(esitoDi) : [];
  return { generale, valide: r ? Number(valore(r, 'SchedineValide')) || 0 : 0, dettaglio };
}

/* La chiamata vera al portale della Polizia. Nelle prove è sostituita da una finta. */
async function scaricaVero(metodo, dentro) {
  const r = await fetch(SERVIZIO, { method: 'POST', headers: { 'Content-Type': 'application/soap+xml; charset=utf-8' }, body: busta(metodo, dentro), signal: AbortSignal.timeout(40000) });
  const testo = await r.text();
  if (!r.ok && !/Fault/.test(testo)) throw new Error('il portale della Polizia ha risposto con errore ' + r.status);
  return testo;
}

/* Apre la pagina pubblica del servizio, senza mandare niente: dice solo se da qui il portale si raggiunge. */
async function raggiungiVero() {
  const r = await fetch(SERVIZIO, { method: 'GET', signal: AbortSignal.timeout(15000) });
  try { await r.body?.cancel(); } catch (e) { /* già chiuso */ }
  return r.status;
}

/* Che cosa fa la funzione, senza sapere da dove arrivano credenziali e risposte: così si prova con finti.
   corpo.a: "prova" (le credenziali funzionano?), "appartamenti" (l'elenco degli appartamenti dell'utenza), "invia" (controlla e manda le schedine),
   "raggiungibile" (il portale risponde da qui? non usa credenziali: apre soltanto la pagina pubblica del servizio).
   "autoprova" (la funzione prova sé stessa con un finto portale: vedi più sotto).
   Risponde sempre con ok vero o falso e, se falso, con il motivo: chi chiama non deve interpretare codici di errore. */
async function esegui(archivio, corpo, scarica, ora, raggiungi) {
  const no = (motivo, altro) => ({ ok: false, motivo, ...(altro || {}) });
  const a = corpo && corpo.a, struttura = String((corpo && corpo.struttura) || '');
  if (a === 'autoprova') return autoprova(corpo.dettagli === true);
  if (a === 'raggiungibile') {
    try { const stato = Number(await raggiungi()) || 0; return stato >= 200 && stato < 500 ? { ok: true, stato } : no('rete', { stato }); }
    catch (e) { return no('rete', { testo: String((e && e.message) || e).slice(0, 200) }); }
  }
  if (!['prova', 'appartamenti', 'invia'].includes(a)) return no('richiesta');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(struttura)) return no('struttura');
  let righe = [], pren = null;
  if (a === 'invia') {
    righe = Array.isArray(corpo.righe) ? corpo.righe : [];
    if (!righe.length || righe.length > MAX_RIGHE || righe.some(r => typeof r !== 'string' || !/^[\x20-\x7e]{168}$/.test(r))) return no('righe-non-valide');
    if (corpo.prenotazione != null) {
      pren = await archivio.prenotazione(String(corpo.prenotazione));
      if (!pren) return no('prenotazione');
      if (pren.doc.stato === 'cancellata') return no('cancellata');
      if (pren.doc.schedineInviate) return no('gia-inviata');
    }
  }
  const cred = await archivio.credenziali(struttura);
  if (!cred || !cred.utente || !cred.password || !cred.wskey) return no('non-collegata');
  const appartamenti = cred.tipo === 'appartamenti', idApp = Number(corpo.idAppartamento);
  if (a === 'invia' && appartamenti && !(Number.isInteger(idApp) && idApp > 0)) return no('appartamento');

  /* Ogni conversazione con il portale comincia chiedendo un gettone temporaneo con utente, password e chiave. */
  let partito = false;
  const chiama = async (metodo, dentro) => { const t = await scarica(metodo, dentro); const g = guasto(t); if (g) throw new Error(g); return t; };
  try {
    const primo = await chiama('GenerateToken', campo('Utente', cred.utente) + campo('Password', cred.password) + campo('WsKey', cred.wskey) + ESITO_VUOTO);
    const accesso = esitoDi(nodi(primo, 'result')[0]), token = valore(nodi(primo, 'GenerateTokenResult')[0], 'token');
    if (!accesso.ok || !token) return no('accesso', { testo: frase(accesso) || 'il portale non ha riconosciuto le credenziali' });
    const base = campo('Utente', cred.utente) + campo('token', token);

    if (a === 'prova') {
      const t = esitoDi(nodi(await chiama('Authentication_Test', base), 'Authentication_TestResult')[0]);
      return t.ok ? { ok: true, utente: cred.utente, tipo: appartamenti ? 'appartamenti' : 'struttura' } : no('accesso', { testo: frase(t) });
    }
    if (a === 'appartamenti') {
      const t = await chiama('Tabella', base + campo('tipo', 'ListaAppartamenti') + '<CSV></CSV>'), e = esitoDi(nodi(t, 'TabellaResult')[0]);
      if (!e.ok) return no('servizio', { testo: frase(e) });
      const elencoApp = daXml((nodi(t, 'CSV')[0] || { dentro: '' }).dentro).split(/\r?\n/).map(r => r.split(';').map(x => x.trim())).filter(r => /^\d+$/.test(r[0] || ''))
        .map(r => ({ id: Number(r[0]), nome: r.slice(1).filter(Boolean).join(', ').slice(0, 160) }));
      return { ok: true, appartamenti: elencoApp };
    }
    /* Invio. Prima si fa controllare tutto al portale senza registrare niente; si manda solo se ogni riga è accettata,
       perché altrimenti il portale registrerebbe le righe buone e scarterebbe le altre, lasciando una famiglia a metà. */
    const pre = appartamenti ? 'GestioneAppartamenti_' : '';
    const dentro = base + elenco(righe) + (appartamenti ? campo('IdAppartamento', idApp) : '') + ELENCO_VUOTO;
    const dett = e => e.dettaglio.map(d => ({ ok: d.ok, testo: d.ok ? '' : (frase(d) || 'riga non accettata') }));
    const c = leggiElenco(await chiama(pre + 'Test', dentro), pre + 'TestResult');
    if (!c.generale.ok) return no('servizio', { testo: frase(c.generale) || 'il portale non ha fatto il controllo' });
    if (c.valide !== righe.length || c.dettaglio.some(d => !d.ok)) return no('righe', { valide: c.valide, dettaglio: dett(c) });
    if (corpo.soloControllo) return { ok: true, inviato: false, valide: c.valide };
    partito = true;
    const s = leggiElenco(await chiama(pre + 'Send', dentro), pre + 'SendResult');
    if (!s.generale.ok) return no('servizio', { testo: frase(s.generale) || 'il portale non ha confermato l\'invio', daVerificare: true });
    const tutte = s.valide === righe.length;
    /* La prenotazione si segna qui, sul server, subito dopo la conferma del portale: così non si rischia di inviare due volte. */
    let segnata = false;
    if (pren) segnata = await archivio.segna(String(corpo.prenotazione), tutte
      ? d => ({ ...d, schedineInviate: ora, alloggiati: { esito: 'ok', inviato: ora, righe: righe.length }, ospiti: archivio.cancellaDoc ? (d.ospiti || []).map(o => ({ ...o, docNumero: '' })) : (d.ospiti || []) })
      : d => ({ ...d, alloggiati: { esito: 'parziale', inviato: ora, righe: righe.length, valide: s.valide } }));
    return tutte ? { ok: true, inviato: true, valide: s.valide, segnata } : no('parziale', { inviato: true, valide: s.valide, dettaglio: dett(s), segnata });
  } catch (e) {
    /* Se l'errore arriva dopo che l'invio è partito non si sa se il portale ha registrato: va guardato sul portale prima di riprovare. */
    return no(partito ? 'servizio' : 'rete', { testo: String((e && e.message) || e).slice(0, 200), daVerificare: partito });
  }
}

/* Una batteria di prove che la funzione fa su sé stessa, con un finto portale e un finto archivio: non legge credenziali e non parla con nessuno.
   Serve dopo ogni pubblicazione, per controllare che la funzione online si comporti come quella dell'archivio: le stesse domande devono dare
   le stesse risposte, quindi la stessa impronta che stampa test/alloggiati.test.js. Con "dettagli" restituisce anche le risposte una per una. */
async function autoprova(dettagli) {
  const B = d => '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>' + d + '</soap:Body></soap:Envelope>';
  const E = (nome, ok, des, det) => '<' + nome + ' esito="' + (ok ? 'true' : 'false') + '" ErroreCod="' + (ok ? '' : '12') + '" ErroreDes="' + (des || '') + '">' + (det ? '<ErroreDettaglio>' + det + '</ErroreDettaglio>' : '<ErroreDettaglio />') + '</' + nome + '>';
  const gettone = si => B('<GenerateTokenResponse xmlns="AlloggiatiService"><GenerateTokenResult><issued>2026-12-10T10:00:00+01:00</issued><expires>2026-12-10T11:00:00+01:00</expires>' + (si ? '<token>GETTONE-DI-PROVA</token>' : '') + '</GenerateTokenResult>'
    + E('result', si, si ? '' : 'Autenticazione fallita', si ? '' : 'Utente, password o chiave non corretti') + '</GenerateTokenResponse>');
  const elencoR = (nome, esiti) => B('<' + nome + 'Response xmlns="AlloggiatiService">' + E(nome + 'Result', true) + '<result><SchedineValide>' + esiti.filter(x => x === true).length + '</SchedineValide><Dettaglio>'
    + esiti.map(x => E('EsitoOperazioneServizio', x === true, x === true ? '' : 'Errore nella riga', x === true ? '' : x)).join('') + '</Dettaglio></result></' + nome + 'Response>');
  const riga = n => (String(n) + 'PROVA').padEnd(168, ' ');
  const esiti = [];
  const giro = async (nome, corpo, risposte, tipo) => {
    const chiamate = [], docs = { p1: { stato: 'confermata', ospiti: [{ cognome: 'PROVA', docNumero: 'AA1' }, { cognome: 'PROVA' }] } };
    const archivio = { cancellaDoc: true,
      credenziali: async s => s === 's1' ? { utente: 'XX000001', password: 'segreta&<1>', wskey: 'CHIAVE+DI/PROVA==', tipo: tipo || 'struttura' } : null,
      prenotazione: async id => docs[id] ? { doc: JSON.parse(JSON.stringify(docs[id])), versione: 1 } : null,
      segna: async (id, cambia) => { if (!docs[id]) return false; docs[id] = cambia(JSON.parse(JSON.stringify(docs[id]))); return true; } };
    const scarica = async (metodo, dentro) => { chiamate.push(metodo + '|' + dentro); const r = risposte[metodo]; if (r === undefined) throw new Error('metodo non previsto: ' + metodo); if (r === null) throw new Error('tempo scaduto'); return r; };
    esiti.push({ nome, r: await esegui(archivio, corpo, scarica, '2026-12-10T09:00:00.000Z', async () => 200), chiamate, docs });
  };
  const due = [riga(17), riga(19)], si = gettone(true);
  await giro('senza credenziali', { a: 'prova', struttura: 's9' }, {});
  await giro('prova riuscita', { a: 'prova', struttura: 's1' }, { GenerateToken: si, Authentication_Test: B('<Authentication_TestResponse xmlns="AlloggiatiService">' + E('Authentication_TestResult', true) + '</Authentication_TestResponse>') });
  await giro('accesso rifiutato', { a: 'prova', struttura: 's1' }, { GenerateToken: gettone(false) });
  await giro('elenco degli appartamenti', { a: 'appartamenti', struttura: 's1' }, { GenerateToken: si, Tabella: B('<TabellaResponse xmlns="AlloggiatiService">' + E('TabellaResult', true) + '<CSV>101;Via di Prova 1;Verona\r\n102;Via di Prova 2;Verona</CSV></TabellaResponse>') }, 'appartamenti');
  await giro('righe con un errore', { a: 'invia', struttura: 's1', righe: due, prenotazione: 'p1' }, { GenerateToken: si, Test: elencoR('Test', [true, 'Comune di nascita non valido']) });
  await giro('invio riuscito', { a: 'invia', struttura: 's1', righe: due, prenotazione: 'p1' }, { GenerateToken: si, Test: elencoR('Test', [true, true]), Send: elencoR('Send', [true, true]) });
  await giro('invio registrato a metà', { a: 'invia', struttura: 's1', righe: due, prenotazione: 'p1' }, { GenerateToken: si, Test: elencoR('Test', [true, true]), Send: elencoR('Send', [true, 'Schedina gia presente']) });
  await giro('portale muto dopo l\'invio', { a: 'invia', struttura: 's1', righe: due, prenotazione: 'p1' }, { GenerateToken: si, Test: elencoR('Test', [true, true]), Send: null });
  await giro('guasto del portale', { a: 'invia', struttura: 's1', righe: due }, { GenerateToken: B('<soap:Fault><soap:Reason><soap:Text xml:lang="it">Servizio non disponibile</soap:Text></soap:Reason></soap:Fault>') });
  await giro('invio per un appartamento', { a: 'invia', struttura: 's1', righe: [riga(16)], idAppartamento: 101 }, { GenerateToken: si, GestioneAppartamenti_Test: elencoR('GestioneAppartamenti_Test', [true]), GestioneAppartamenti_Send: elencoR('GestioneAppartamenti_Send', [true]) }, 'appartamenti');
  await giro('appartamento non indicato', { a: 'invia', struttura: 's1', righe: [riga(16)] }, {}, 'appartamenti');
  await giro('righe malformate', { a: 'invia', struttura: 's1', righe: ['corta'] }, {});
  esiti.push({ nome: 'busta', r: busta('Send', '<Utente>X</Utente>') });
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(esiti))));
  const out = { ok: true, prove: esiti.length, impronta: Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('') };
  return dettagli ? { ...out, esiti } : out;
}

/* L'archivio vero: le credenziali (solo il server le può leggere) e la prenotazione da segnare come inviata. */
async function archivioSupabase(db) {
  const { data: imp } = await db.from('docs').select('data').eq('coll', 'impostazioni').eq('id', 'generale').maybeSingle();
  return {
    /* Dopo l'invio il gestionale cancella i numeri dei documenti, se non è stato chiesto di tenerli. */
    cancellaDoc: !(imp && imp.data && imp.data.cancellaDoc === false),
    async credenziali(struttura) { const { data, error } = await db.rpc('alloggiati_credenziali', { struttura }); return error ? null : data; },
    async prenotazione(id) {
      const { data, error } = await db.from('docs').select('data,updated_at').eq('coll', 'prenotazioni').eq('id', id).maybeSingle();
      return !error && data ? { doc: data.data, versione: data.updated_at } : null;
    },
    /* Scrive solo se nel frattempo nessuno ha toccato la scheda; altrimenti rilegge e riprova. */
    async segna(id, cambia) {
      for (let giro = 0; giro < 4; giro++) {
        const cur = await this.prenotazione(id); if (!cur) return false;
        const { data, error } = await db.from('docs').update({ data: cambia(cur.doc) }).eq('coll', 'prenotazioni').eq('id', id).eq('updated_at', cur.versione).select('updated_at');
        if (!error && data && data.length) return true;
      }
      return false;
    },
  };
}

function chiaveServer() {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') || {};
    if (typeof k.default === 'string' && k.default) return k.default;
    const altre = Object.values(k).filter(x => typeof x === 'string' && x);
    if (altre.length) return altre[0];
  } catch (e) { /* si passa alla chiave di vecchio tipo */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
const intestazioni = req => ({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store',
  'Access-Control-Allow-Headers': req.headers.get('Access-Control-Request-Headers') || 'authorization, x-client-info, apikey, content-type, x-region' });
const risposta = (corpo, stato, cors) => new Response(JSON.stringify(corpo), { status: stato, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const cors = intestazioni(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return risposta({ ok: false, motivo: 'richiesta' }, 405, cors);
  try {
    const url = Deno.env.get('SUPABASE_URL'), chiave = chiaveServer();
    if (!url || !chiave) return risposta({ ok: false, motivo: 'errore' }, 500, cors);
    const db = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    /* Può chiamare solo una persona abilitata che ha fatto l'accesso. */
    let ammesso = false;
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (jwt.split('.').length === 3) {
      const { data } = await db.auth.getUser(jwt);
      const id = data && data.user && data.user.id;
      if (id) { const { data: si } = await db.rpc('utente_abilitato', { utente: id }); ammesso = si === true; }
    }
    if (!ammesso) return risposta({ ok: false, motivo: 'non-autorizzato' }, 401, cors);
    let corpo = {}; try { corpo = (await req.json()) || {}; } catch (e) { /* corpo assente */ }
    return risposta(await esegui(await archivioSupabase(db), corpo, scaricaVero, new Date().toISOString(), raggiungiVero), 200, cors);
  } catch (e) {
    console.error('alloggiati: ' + String((e && e.message) || e).slice(0, 120));
    return risposta({ ok: false, motivo: 'errore' }, 500, cors);
  }
});
