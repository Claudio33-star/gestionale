// Prova della funzione del server che invia le schedine ad Alloggiati Web (supabase/functions/alloggiati),
// con un finto portale della Polizia e un finto archivio: nessun contatto con il portale vero né con il database.
// Uso: node test/alloggiati.test.js
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'alloggiati', 'index.ts'), 'utf8');
src = src.replace(/^import .*$/m, '').replace('Deno.serve(', 'globalThis.__servi = (');
let clienteFinto = null;
const mod = new Function('Deno', 'createClient', 'fetch', src + '; return { esegui, archivioSupabase, busta, nodi, valore, esitoDi, leggiElenco, guasto, scaricaVero, servi: globalThis.__servi };')(
  { env: { get: k => (k === 'SUPABASE_URL' ? 'https://esempio.invalid' : k === 'SUPABASE_SERVICE_ROLE_KEY' ? 'chiave-finta' : undefined) } }, () => clienteFinto, async () => { throw new Error('nelle prove non si esce in rete'); });

const ORA = '2026-12-10T09:00:00.000Z';
const BUSTA = dentro => '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><soap:Body>' + dentro + '</soap:Body></soap:Envelope>';
const ES = (nome, ok, des, det) => `<${nome} esito="${ok ? 'true' : 'false'}" ErroreCod="${ok ? '' : '12'}" ErroreDes="${des || ''}">${det ? '<ErroreDettaglio>' + det + '</ErroreDettaglio>' : '<ErroreDettaglio />'}</${nome}>`;
const TOKEN_OK = BUSTA('<GenerateTokenResponse xmlns="AlloggiatiService"><GenerateTokenResult><issued>2026-12-10T10:00:00+01:00</issued><expires>2026-12-10T11:00:00+01:00</expires><token>GETTONE-FINTO</token></GenerateTokenResult>' + ES('result', true) + '</GenerateTokenResponse>');
const TOKEN_NO = BUSTA('<GenerateTokenResponse xmlns="AlloggiatiService"><GenerateTokenResult><issued>0001-01-01T00:00:00</issued><expires>0001-01-01T00:00:00</expires></GenerateTokenResult>' + ES('result', false, 'Autenticazione fallita', 'Utente, password o chiave non corretti') + '</GenerateTokenResponse>');
const ELENCO = (nome, esiti) => BUSTA(`<${nome}Response xmlns="AlloggiatiService">` + ES(nome + 'Result', true) + `<result><SchedineValide>${esiti.filter(e => e === true).length}</SchedineValide><Dettaglio>` + esiti.map(e => ES('EsitoOperazioneServizio', e === true, e === true ? '' : 'Errore nella riga', e === true ? '' : e)).join('') + `</Dettaglio></result></${nome}Response>`);

const riga = (n, testo) => (String(n) + (testo || 'PROVA')).padEnd(168, ' ').slice(0, 168);
let chiamate, risposte, docs, cred, cancellaDoc;
function azzera() {
  chiamate = []; cancellaDoc = true;
  risposte = { GenerateToken: TOKEN_OK, Authentication_Test: BUSTA('<Authentication_TestResponse xmlns="AlloggiatiService">' + ES('Authentication_TestResult', true) + '</Authentication_TestResponse>') };
  cred = { s1: { utente: 'XX000001', password: 'segreta&<1>', wskey: 'CHIAVE+FINTA/==', tipo: 'struttura' }, s2: { utente: 'XX000002', password: 'altra', wskey: 'CHIAVE2', tipo: 'appartamenti' } };
  docs = { p1: { v: 1, doc: { referente: 'PROVA Uno', stato: 'confermata', arrivo: '2026-12-10', partenza: '2026-12-12', ospiti: [{ tipo: '17', cognome: 'PROVA', nome: 'UNO', docNumero: 'AA1' }, { tipo: '19', cognome: 'PROVA', nome: 'DUE' }] } },
    p2: { v: 1, doc: { referente: 'PROVA Inviata', stato: 'confermata', schedineInviate: ORA, ospiti: [] } }, p3: { v: 1, doc: { referente: 'PROVA Annullata', stato: 'cancellata', ospiti: [] } } };
}
const scarica = async (metodo, dentro) => { chiamate.push({ metodo, dentro }); const r = risposte[metodo]; if (r instanceof Error) throw r; if (r === undefined) throw new Error('metodo non previsto: ' + metodo); return typeof r === 'function' ? r(dentro) : r; };
const archivio = () => ({ cancellaDoc,
  credenziali: async s => cred[s] || null,
  prenotazione: async id => docs[id] ? { doc: JSON.parse(JSON.stringify(docs[id].doc)), versione: docs[id].v } : null,
  segna: async (id, cambia) => { if (!docs[id]) return false; docs[id].doc = cambia(JSON.parse(JSON.stringify(docs[id].doc))); docs[id].v++; return true; } });
const chiama = corpo => mod.esegui(archivio(), corpo, scarica, ORA);
const metodi = () => chiamate.map(c => c.metodo).join(',');

let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'FAIL ') + t + (e !== undefined ? ' -> ' + JSON.stringify(e) : '')); };
(async () => {
  /* Come è fatta una richiesta. */
  const b = mod.busta('Send', '<Utente>X</Utente>');
  ok(b.startsWith('<?xml version="1.0" encoding="utf-8"?><soap12:Envelope ') && b.includes('xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"') && b.includes('<soap12:Body><Send xmlns="AlloggiatiService"><Utente>X</Utente></Send></soap12:Body>'), 'la richiesta è una busta SOAP 1.2 per il servizio AlloggiatiService');

  /* Come si legge una risposta: valori scritti come attributi oppure come elementi. */
  let n = mod.nodi(TOKEN_NO, 'result')[0];
  ok(mod.esitoDi(n).ok === false && mod.esitoDi(n).testo === 'Autenticazione fallita' && mod.esitoDi(n).dettaglio === 'Utente, password o chiave non corretti', 'esito letto dagli attributi', mod.esitoDi(n));
  n = mod.nodi('<a:result xmlns:a="x"><a:esito>true</a:esito><a:ErroreDes>Tutto &amp; bene &lt;ok&gt;</a:ErroreDes></a:result>', 'result')[0];
  ok(mod.esitoDi(n).ok === true && mod.esitoDi(n).testo === 'Tutto & bene <ok>', 'esito letto anche dagli elementi, con i segni speciali', mod.esitoDi(n));
  ok(mod.valore(mod.nodi(TOKEN_OK, 'GenerateTokenResult')[0], 'token') === 'GETTONE-FINTO', 'gettone letto');
  const el = mod.leggiElenco(ELENCO('Test', [true, 'Comune di nascita non valido']), 'TestResult');
  ok(el.generale.ok && el.valide === 1 && el.dettaglio.length === 2 && el.dettaglio[1].ok === false && el.dettaglio[1].dettaglio === 'Comune di nascita non valido', 'elenco degli esiti, riga per riga', el);
  ok(mod.guasto(BUSTA('<soap:Fault><soap:Code><soap:Value>soap:Receiver</soap:Value></soap:Code><soap:Reason><soap:Text xml:lang="it">Servizio non disponibile</soap:Text></soap:Reason></soap:Fault>')) === 'Servizio non disponibile' && mod.guasto(TOKEN_OK) === '', 'guasto del protocollo riconosciuto');

  azzera();
  let r = await chiama({ a: 'prova', struttura: 's9' });
  ok(r.ok === false && r.motivo === 'non-collegata' && !chiamate.length, 'struttura senza credenziali: non si chiama nemmeno il portale', r);
  r = await chiama({ a: 'altro', struttura: 's1' });
  ok(r.motivo === 'richiesta', 'azione sconosciuta rifiutata');
  r = await chiama({ a: 'prova', struttura: '../x' });
  ok(r.motivo === 'struttura', 'nome di struttura non valido rifiutato');

  r = await chiama({ a: 'prova', struttura: 's1' });
  ok(r.ok === true && r.utente === 'XX000001' && r.tipo === 'struttura' && metodi() === 'GenerateToken,Authentication_Test', 'prova: gettone e verifica', [r, metodi()]);
  ok(chiamate[0].dentro.startsWith('<Utente>XX000001</Utente><Password>segreta&amp;&lt;1&gt;</Password><WsKey>CHIAVE+FINTA/==</WsKey><result ') && chiamate[1].dentro === '<Utente>XX000001</Utente><token>GETTONE-FINTO</token>', 'credenziali scritte nell\'ordine giusto, con i segni speciali protetti');
  ok(!/segreta|CHIAVE/.test(JSON.stringify(r)), 'la risposta non contiene mai password né chiave');
  azzera(); risposte.GenerateToken = TOKEN_NO;
  r = await chiama({ a: 'prova', struttura: 's1' });
  ok(r.ok === false && r.motivo === 'accesso' && /Autenticazione fallita: Utente, password o chiave non corretti/.test(r.testo) && metodi() === 'GenerateToken' && !/segreta/.test(JSON.stringify(r)), 'credenziali sbagliate: lo dice con le parole del portale', r);

  /* Invio. */
  azzera();
  const R = [riga(17, 'PROVA UNO D\'ESEMPIO & CO'), riga(19, 'PROVA DUE')];
  r = await chiama({ a: 'invia', struttura: 's1', righe: [R[0].slice(1)] });
  ok(r.motivo === 'righe-non-valide' && !chiamate.length, 'una riga che non è lunga 168 caratteri non parte', r.motivo);
  r = await chiama({ a: 'invia', struttura: 's1', righe: [riga(16, 'PROVÀ')] });
  ok(r.motivo === 'righe-non-valide', 'una riga con lettere accentate non parte');
  r = await chiama({ a: 'invia', struttura: 's1', righe: [] });
  ok(r.motivo === 'righe-non-valide', 'senza righe non parte');
  r = await chiama({ a: 'invia', struttura: 's1', righe: Array.from({ length: 61 }, (_, i) => riga(16, 'P' + i)) });
  ok(r.motivo === 'righe-non-valide', 'troppe righe in una volta non partono');

  risposte.Test = ELENCO('Test', [true, true]); risposte.Send = ELENCO('Send', [true, true]);
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.ok === true && r.inviato === true && r.valide === 2 && r.segnata === true && metodi() === 'GenerateToken,Test,Send', 'invio riuscito: prima il controllo, poi l\'invio', [r, metodi()]);
  const inviato = chiamate[2].dentro;
  ok(inviato.startsWith('<Utente>XX000001</Utente><token>GETTONE-FINTO</token><ElencoSchedine><string>') && inviato.includes('D&apos;ESEMPIO &amp; CO') && inviato.endsWith('</ElencoSchedine><result><SchedineValide>0</SchedineValide><Dettaglio></Dettaglio></result>') && (inviato.match(/<string>/g) || []).length === 2 && chiamate[1].dentro === inviato, 'le righe arrivano al portale intere e nell\'ordine giusto');
  ok(inviato.includes('<string>' + R[1].replace(/&/g, '&amp;') + '</string>') && R[1].endsWith('   '), 'gli spazi finali di una riga non si perdono');
  let p = docs.p1.doc;
  ok(p.schedineInviate === ORA && p.alloggiati.esito === 'ok' && p.alloggiati.righe === 2 && p.ospiti[0].docNumero === '' && p.ospiti[0].cognome === 'PROVA' && p.referente === 'PROVA Uno', 'la prenotazione è segnata come inviata e i numeri dei documenti sono cancellati', p);
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.motivo === 'gia-inviata' && chiamate.length === 3, 'una prenotazione già inviata non si manda due volte', r.motivo);

  azzera(); cancellaDoc = false; risposte.Test = ELENCO('Test', [true, true]); risposte.Send = ELENCO('Send', [true, true]);
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.ok && docs.p1.doc.ospiti[0].docNumero === 'AA1', 'se si è scelto di tenerli, i numeri dei documenti restano');
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p2' });
  ok(r.motivo === 'gia-inviata', 'già inviata (segnata a mano): non parte');
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p3' });
  ok(r.motivo === 'cancellata', 'prenotazione cancellata: non parte');
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'manca' });
  ok(r.motivo === 'prenotazione', 'prenotazione inesistente: non parte');

  azzera(); risposte.Test = ELENCO('Test', [true, 'Comune di nascita non valido']); risposte.Send = ELENCO('Send', [true, true]);
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.ok === false && r.motivo === 'righe' && r.valide === 1 && r.dettaglio[0].ok === true && /Comune di nascita non valido/.test(r.dettaglio[1].testo) && metodi() === 'GenerateToken,Test' && !docs.p1.doc.schedineInviate, 'se il portale rifiuta anche una sola riga non si invia niente', [r, metodi()]);
  azzera(); risposte.Test = ELENCO('Test', [true, true]);
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1', soloControllo: true });
  ok(r.ok === true && r.inviato === false && metodi() === 'GenerateToken,Test' && !docs.p1.doc.schedineInviate, 'solo controllo: non invia', r);

  azzera(); risposte.Test = ELENCO('Test', [true, true]); risposte.Send = ELENCO('Send', [true, 'Riga scartata']);
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.ok === false && r.motivo === 'parziale' && r.inviato === true && r.valide === 1 && !docs.p1.doc.schedineInviate && docs.p1.doc.alloggiati.esito === 'parziale' && docs.p1.doc.ospiti[0].docNumero === 'AA1', 'invio accettato a metà: segnalato, e la prenotazione non risulta inviata', [r, docs.p1.doc.alloggiati]);

  azzera(); risposte.Test = new Error('tempo scaduto');
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.motivo === 'rete' && r.daVerificare === false && !docs.p1.doc.schedineInviate, 'errore prima dell\'invio: niente è partito', r);
  azzera(); risposte.Test = ELENCO('Test', [true, true]); risposte.Send = new Error('tempo scaduto');
  r = await chiama({ a: 'invia', struttura: 's1', righe: R, prenotazione: 'p1' });
  ok(r.motivo === 'servizio' && r.daVerificare === true && !docs.p1.doc.schedineInviate, 'errore durante l\'invio: da verificare sul portale prima di riprovare', r);
  azzera(); risposte.GenerateToken = BUSTA('<soap:Fault><soap:Reason><soap:Text xml:lang="it">Servizio non disponibile</soap:Text></soap:Reason></soap:Fault>');
  r = await chiama({ a: 'prova', struttura: 's1' });
  ok(r.motivo === 'rete' && r.testo === 'Servizio non disponibile', 'portale fuori servizio: lo dice', r);

  /* Utenze di tipo "gestione appartamenti". */
  azzera(); risposte.GestioneAppartamenti_Test = ELENCO('GestioneAppartamenti_Test', [true]); risposte.GestioneAppartamenti_Send = ELENCO('GestioneAppartamenti_Send', [true]);
  r = await chiama({ a: 'invia', struttura: 's2', righe: [riga(16, 'PROVA TRE')] });
  ok(r.motivo === 'appartamento' && !chiamate.length, 'appartamenti: senza il numero dell\'appartamento non parte', r.motivo);
  r = await chiama({ a: 'invia', struttura: 's2', righe: [riga(16, 'PROVA TRE')], idAppartamento: 7 });
  ok(r.ok && metodi() === 'GenerateToken,GestioneAppartamenti_Test,GestioneAppartamenti_Send' && /<\/ElencoSchedine><IdAppartamento>7<\/IdAppartamento><result>/.test(chiamate[2].dentro), 'appartamenti: metodi dedicati, con il numero dell\'appartamento dopo l\'elenco', [r.ok, metodi()]);
  azzera(); risposte.Tabella = BUSTA('<TabellaResponse xmlns="AlloggiatiService">' + ES('TabellaResult', true) + '<CSV>ID;Descrizione;Comune;Indirizzo\r\n7;Appartamento di prova;VERONA;Via di Prova 1\r\n12;Secondo &amp; ultimo;VERONA;\r\n</CSV></TabellaResponse>');
  r = await chiama({ a: 'appartamenti', struttura: 's2' });
  ok(r.ok && r.appartamenti.length === 2 && r.appartamenti[0].id === 7 && r.appartamenti[0].nome === 'Appartamento di prova, VERONA, Via di Prova 1' && r.appartamenti[1].nome === 'Secondo & ultimo, VERONA' && /<tipo>ListaAppartamenti<\/tipo><CSV><\/CSV>$/.test(chiamate[1].dentro), 'appartamenti: elenco letto dal portale', r);

  /* L'archivio vero e la porta. */
  const passi = [];
  const finto = esiti => { let i = 0; const q = { from: () => q, select: () => q, update: d => { passi.push('update'); return q; }, eq: (k, v) => { if (k === 'updated_at') passi.push('versione ' + v); return q; }, maybeSingle: () => Promise.resolve(esiti.letture[Math.min(i, esiti.letture.length - 1)]), then: (a, b) => Promise.resolve(esiti.scritture[i++] || { data: [], error: null }).then(a, b), rpc: (nome, arg) => { passi.push('rpc ' + nome + ' ' + JSON.stringify(arg)); return Promise.resolve({ data: { utente: 'X' }, error: null }); } }; return q; };
  let a = await mod.archivioSupabase(finto({ letture: [{ data: { data: { cancellaDoc: false }, updated_at: 't0' }, error: null }], scritture: [] }));
  ok(a.cancellaDoc === false && (await a.credenziali('s1')).utente === 'X' && passi.includes('rpc alloggiati_credenziali {"struttura":"s1"}'), 'archivio: impostazione letta, credenziali chieste solo attraverso la funzione riservata al server', passi);
  passi.length = 0;
  a = await mod.archivioSupabase(finto({ letture: [{ data: { data: { x: 1 }, updated_at: 't1' }, error: null }], scritture: [{ data: [], error: null }, { data: [{ updated_at: 't2' }], error: null }] }));
  ok(a.cancellaDoc === true && await a.segna('p1', d => ({ ...d, y: 2 })) === true && passi.filter(x => x === 'update').length === 2, 'segna: se qualcuno ha salvato nel frattempo rilegge e riprova', passi);

  const richiesta = (metodo, intest, corpo) => new Request('https://esempio.invalid/functions/v1/alloggiati', { method: metodo, headers: { 'Content-Type': 'application/json', ...(intest || {}) }, body: corpo });
  clienteFinto = { auth: { getUser: async jwt => ({ data: { user: jwt === 'a.b.membro' ? { id: 'u1' } : jwt === 'a.b.estraneo' ? { id: 'u2' } : null } }) }, rpc: async (nome, arg) => ({ data: nome === 'utente_abilitato' ? arg.utente === 'u1' : null, error: null }), from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) }; return q; } };
  let x = await mod.servi(richiesta('POST', {}, JSON.stringify({ a: 'prova', struttura: 's1' })));
  ok(x.status === 401 && (await x.json()).motivo === 'non-autorizzato', 'senza accesso la funzione non fa niente', x.status);
  x = await mod.servi(richiesta('POST', { Authorization: 'Bearer a.b.estraneo' }, JSON.stringify({ a: 'prova', struttura: 's1' })));
  ok(x.status === 401, 'chi ha fatto l\'accesso ma non è abilitato resta fuori', x.status);
  x = await mod.servi(richiesta('POST', { Authorization: 'Bearer a.b.membro' }, JSON.stringify({ a: 'prova', struttura: 's1' })));
  const corpo = await x.json();
  ok(x.status === 200 && corpo.ok === false && corpo.motivo === 'non-collegata', 'una persona abilitata arriva alla funzione', [x.status, corpo]);
  x = await mod.servi(richiesta('GET', { Authorization: 'Bearer a.b.membro' }));
  ok(x.status === 405, 'solo richieste di tipo POST', x.status);

  /* Il portale si raggiunge? Una domanda che non usa credenziali e non manda niente. */
  azzera();
  let giri = 0;
  r = await mod.esegui(archivio(), { a: 'raggiungibile' }, scarica, ORA, async () => { giri++; return 200; });
  ok(r.ok === true && r.stato === 200 && giri === 1 && chiamate.length === 0, 'raggiungibile: se la pagina del servizio risponde lo dice, senza leggere credenziali e senza chiamare il servizio', r);
  r = await mod.esegui(archivio(), { a: 'raggiungibile' }, scarica, ORA, async () => 503);
  ok(r.ok === false && r.motivo === 'rete' && r.stato === 503, 'raggiungibile: un errore del portale conta come non raggiungibile', r);
  r = await mod.esegui(archivio(), { a: 'raggiungibile' }, scarica, ORA, async () => { throw new Error('tempo scaduto'); });
  ok(r.ok === false && r.motivo === 'rete' && r.testo === 'tempo scaduto', 'raggiungibile: se non risponde lo dice', r);

  /* La funzione prova sé stessa: serve a confrontare quella online con questa, dopo ogni pubblicazione. */
  azzera();
  r = await mod.esegui(archivio(), { a: 'autoprova' }, scarica, ORA);
  const piena = await mod.esegui(archivio(), { a: 'autoprova', dettagli: true }, scarica, ORA), per = Object.fromEntries(piena.esiti.map(e => [e.nome, e]));
  ok(r.ok === true && r.prove === 13 && /^[0-9a-f]{64}$/.test(r.impronta) && r.esiti === undefined && piena.impronta === r.impronta && chiamate.length === 0, 'autoprova: tredici prove, sempre la stessa impronta, senza credenziali e senza chiamare nessuno', r);
  ok(per['prova riuscita'].r.ok === true && per['accesso rifiutato'].r.motivo === 'accesso' && per['elenco degli appartamenti'].r.appartamenti.length === 2 && per['righe con un errore'].r.motivo === 'righe' && per['righe con un errore'].docs.p1.schedineInviate === undefined
    && per['invio riuscito'].r.ok === true && per['invio riuscito'].docs.p1.schedineInviate === '2026-12-10T09:00:00.000Z' && per['invio riuscito'].docs.p1.ospiti[0].docNumero === '' && per['invio registrato a metà'].r.motivo === 'parziale'
    && per['portale muto dopo l\'invio'].r.daVerificare === true && per['guasto del portale'].r.motivo === 'rete' && per['invio per un appartamento'].r.ok === true && per['invio per un appartamento'].chiamate[2].includes('<IdAppartamento>101</IdAppartamento>')
    && per['appartamento non indicato'].r.motivo === 'appartamento' && per['righe malformate'].r.motivo === 'righe-non-valide' && per['senza credenziali'].r.motivo === 'non-collegata', 'autoprova: ogni prova dà la risposta attesa', piena.esiti.map(e => e.nome + ': ' + (e.r && (e.r.ok ? 'ok' : e.r.motivo))));
  console.log('impronta della funzione: ' + r.impronta);

  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  process.exit(fail ? 1 : 0);
})();
