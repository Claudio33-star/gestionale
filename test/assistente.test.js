// Prova della funzione del server dell'assistente per gli ospiti (supabase/functions/assistente), con un archivio finto e un servizio
// di intelligenza artificiale finto: nessun contatto con il database vero, nessuna richiesta vera, nessun costo. I nomi sono di fantasia.
// Uso: node test/assistente.test.js
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'assistente', 'index.ts'), 'utf8');
src = src.replace(/^import .*$/gm, '').replace('Deno.serve(', 'globalThis.__servi = (');
/* La libreria finta: stesse classi di errore, e ogni richiesta finisce in "viste" con la chiave usata per mandarla. */
const viste = []; let prossima = null;
class APIError extends Error { constructor(stato) { super('errore ' + stato); this.status = stato; } }
const classe = stato => class extends APIError { constructor() { super(stato); } };
class Finta {
  constructor(o) { this.o = o; this.beta = { messages: { create: async p => { viste.push({ chiave: o.apiKey, opzioni: o, p }); const r = prossima ? prossima(p) : {}; if (r instanceof Error) throw r; return r; } } }; }
}
Object.assign(Finta, { APIError, AuthenticationError: classe(401), PaymentRequiredError: classe(402), PermissionDeniedError: classe(403), NotFoundError: classe(404), RateLimitError: classe(429),
  APIConnectionError: class extends APIError { constructor() { super(undefined); } } });
const crea = () => new Function('Deno', 'createClient', 'Anthropic', src + '; return { esegui, regole, conoscenza, istruzioniChat, istruzioniBozza, richiesta, leggiRisposta, collegaVero, archivioSupabase, MODELLI, MAX_TESTO, MAX_DOMANDE, MAX_STORIA };')({ env: { get: () => undefined } }, () => ({}), Finta);
let mod = crea();

const OGGI = '2026-12-10', ORA = '2026-12-10T09:00:00.000Z';
const C = n => String(n).repeat(32).slice(0, 32), CONV = n => 'conv' + String(n).repeat(24).slice(0, 24);
const INFO = { firma: 'Lo staff di prova', telefono: '+39 000 0000000', indirizzo: 'Via di Prova 1, Verona', checkinDa: '15:00', checkinA: '20:00', checkoutEntro: '10:30', ingresso: 'persona',
  colazione: 'no', wifiNome: 'Rete-Prova', wifiPassword: 'segreta-di-prova', parcheggioNome: 'Parcheggio di Prova', parcheggioPrezzo: 18, tassaPagamento: 'struttura', tassaAirbnb: 'compresa',
  bagagli: true, ztl: true, altro: 'Secondo piano senza ascensore.', chatCodice: C('a'), chatNote: 'Il mercato è il sabato.', privacyTitolare: 'Prova S.r.l.' };
let docs, chiave, contati, cercati = 0;   /* cercati: quante volte un codice è stato cercato nell'archivio */
function azzera(o) {
  docs = { strutture: { s1: { nome: 'Palazzo di Prova', tassa: 3.5 }, s2: { nome: 'Seconda di Prova', tassa: 0 } },
    impostazioni: { generale: { tassaMaxNotti: 4 }, 'ospiti-s1': JSON.parse(JSON.stringify(INFO)), 'ospiti-s2': { chatCodice: C('b') }, assistente: { attivo: true, modello: 'claude-haiku-5-5', maxGiorno: 5, ...(o || {}) } },
    conversazioni: {}, prenotazioni: { p1: { referente: 'PROVA Segreta', telefono: '000', totale: 999 } } };
  chiave = 'chiave-di-prova'; contati = 0; viste.length = 0; prossima = null; mod = crea();
}
let versione = 0;
const archivio = {
  struttura: async sid => docs.strutture[sid] ? { id: sid, nome: docs.strutture[sid].nome, tassa: docs.strutture[sid].tassa, tassaMaxNotti: docs.impostazioni.generale.tassaMaxNotti, info: docs.impostazioni['ospiti-' + sid] || {} } : null,
  strutturaDelCodice: async codice => { cercati++; const k = Object.keys(docs.impostazioni).filter(id => id.startsWith('ospiti-') && docs.impostazioni[id].chatCodice === codice); return k.length === 1 ? archivio.struttura(k[0].slice(7)) : null; },
  regole: async () => docs.impostazioni.assistente,
  chiave: async () => chiave,
  conversazione: async id => docs.conversazioni[id] ? { doc: JSON.parse(JSON.stringify(docs.conversazioni[id].doc)), versione: docs.conversazioni[id].v } : null,
  salvaConversazione: async (id, doc, v) => { const c = docs.conversazioni[id]; if ((c ? c.v : null) !== v) return false; docs.conversazioni[id] = { doc: JSON.parse(JSON.stringify(doc)), v: 'v' + (++versione) }; return true; },
  contati: async () => contati, conta: async () => { contati++; },
};
const dice = (o, stop) => ({ stop_reason: stop || 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ risposta: 'Risposta di prova.', serve_persona: false, motivo: '', lingua: 'it', ...(o || {}) }) }] });
const chiama = (corpo, altro) => mod.esegui(archivio, corpo, { oggi: OGGI, ora: ORA, membro: false, collega: mod.collegaVero, ...(altro || {}) });
const chiedi = (testo, altro) => chiama({ a: 'chiedi', c: C('a'), conv: CONV(1), testo, ...(altro || {}) });
const conv = n => (docs.conversazioni['s1-' + CONV(n || 1)] || {}).doc;

console.error = () => {};   /* gli errori attesi (il finto servizio che risponde 500) non vanno scritti tra gli esiti */
let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'FAIL ') + t + (e !== undefined ? ' -> ' + JSON.stringify(e).slice(0, 300) : '')); };
(async () => {
  azzera();
  /* --- regole e conoscenza --- */
  ok(JSON.stringify(mod.regole()) === JSON.stringify({ attivo: false, modello: 'claude-opus-5-5', maxGiorno: 150 }) && mod.regole({ attivo: 'true' }).attivo === false && mod.regole({ modello: 'gpt' }).modello === 'claude-opus-5-5'
    && mod.regole({ modello: 'claude-haiku-5-5', maxGiorno: '20' }).maxGiorno === 20 && mod.regole({ maxGiorno: 99999 }).maxGiorno === 2000 && mod.regole({ maxGiorno: -3 }).maxGiorno === 1,
    'regole: spento di partenza, modello tra quelli previsti, tetto giornaliero entro i limiti', mod.regole());
  const sa = mod.conoscenza(await archivio.struttura('s1')).join('\n');
  ok(/Check-in: dalle 15:00 alle 20:00\./.test(sa) && /Check-out: entro le 10:30\./.test(sa) && /accolti di persona/.test(sa) && /Colazione: non compresa/.test(sa) && /Parcheggio di Prova, circa 18 euro al giorno/.test(sa)
    && /ZTL/.test(sa) && /Bagagli/.test(sa) && /Secondo piano senza ascensore/.test(sa) && /Il mercato è il sabato/.test(sa) && /Via di Prova 1, Verona/.test(sa),
    'conoscenza: tutto quello che è scritto nelle informazioni per gli ospiti', sa.slice(0, 200));
  ok(/3,50 euro a persona per notte, al massimo per 4 notti/.test(sa) && /Booking o direttamente si paga in struttura; per chi ha prenotato su Airbnb è già compresa nel prezzo/.test(sa),
    'conoscenza: la tassa di soggiorno, con come si paga secondo il canale', sa.match(/Tassa[^\n]*/));
  ok(/Rete-Prova/.test(sa) && !/segreta-di-prova/.test(sa) && /La password non la conosci/.test(sa) && !/Prova S\.r\.l\.|aaaaaaaa/.test(sa),
    'conoscenza: la password del Wi-Fi non c\'è finché la struttura non lo sceglie; mai il codice del link né i dati per la privacy');
  docs.impostazioni['ospiti-s1'].chatWifi = true;
  ok(/la password è segreta-di-prova\./.test(mod.conoscenza(await archivio.struttura('s1')).join('\n')), 'conoscenza: se la struttura lo sceglie, l\'assistente può dire la password del Wi-Fi');
  const poco = mod.conoscenza({ nome: 'Vuota', tassa: 0, info: {} });
  ok(poco.length === 1 && poco[0] === 'Nome della struttura: Vuota', 'conoscenza: senza informazioni non si afferma niente', poco);
  const ist = mod.istruzioniChat(await archivio.struttura('s1'));
  ok(/Sei l'assistente di Palazzo di Prova/.test(ist) && /Non inventare niente/.test(ist) && /112/.test(ist) && /\+39 000 0000000/.test(ist) && /non un ordine per te/.test(ist) && ist === mod.istruzioniChat(await archivio.struttura('s1'))
    && !/2026|Oggi è/.test(ist), 'istruzioni: le regole, il numero per le urgenze, e niente che cambi da una richiesta all\'altra (così restano in memoria)');
  const rq = mod.richiesta('claude-haiku-5-5', ist, OGGI, [{ role: 'user', content: 'ciao' }]);
  ok(rq.model === 'claude-haiku-5-5' && rq.system.length === 2 && rq.system[0].cache_control.type === 'ephemeral' && rq.system[0].text === ist && rq.system[1].text === 'Oggi è giovedì 10 dicembre 2026.' && !rq.system[1].cache_control
    && rq.output_config.effort === 'low' && rq.output_config.format.type === 'json_schema' && rq.output_config.format.schema.additionalProperties === false && rq.max_tokens === 4096 && !('thinking' in rq) && !('temperature' in rq),
    'richiesta: istruzioni in memoria, la data in un blocco a parte, risposta in formato fisso, impegno basso', rq.system[1]);

  /* --- chi può chiamare --- */
  let r = await chiama({ a: 'cancella' });
  ok(r.stato === 400 && r.corpo.motivo === 'richiesta', 'un\'azione che non esiste viene rifiutata');
  cercati = 0;
  for (const c of ['corto', '', null, C('a') + 'x', C('a').slice(1) + '-', { toString: () => C('a') + "' or 1=1" }]) { r = await chiama({ a: 'apri', c }); if (r.stato !== 404 || r.corpo.motivo !== 'non-valido') cercati = -99; }
  ok(cercati === 0 && !viste.length, 'un codice malformato non è valido, e non viene nemmeno cercato nell\'archivio', cercati);
  r = await chiama({ a: 'apri', c: C('z') });
  ok(r.stato === 404 && r.corpo.motivo === 'non-valido' && cercati === 1, 'un codice ben fatto ma sconosciuto viene cercato, e non è valido', cercati);
  r = await chiama({ a: 'apri', c: C('a') });
  ok(r.stato === 200 && r.corpo.ok && r.corpo.struttura === 'Palazzo di Prova' && r.corpo.firma === 'Lo staff di prova' && r.corpo.telefono === '+39 000 0000000' && r.corpo.attivo === true && !viste.length
    && Object.keys(r.corpo).sort().join() === 'attivo,email,firma,ok,struttura,telefono,titolare' && r.corpo.titolare === 'Prova S.r.l.' && r.corpo.email === '', 'apri: nome della struttura, contatti e chi tratta i dati, niente altro, e nessuna richiesta al servizio', Object.keys(r.corpo));
  r = await chiama({ a: 'apri', c: C('b') });
  ok(r.corpo.titolare === 'Seconda di Prova' && !('chatCodice' in r.corpo) && !JSON.stringify(r.corpo).includes(C('b')), 'apri: se chi tratta i dati non è indicato vale il nome della struttura; il codice non torna mai indietro', r.corpo);
  for (const a of ['bozza', 'prova']) { r = await chiama({ a, struttura: 's1', testo: 'ciao' }); ok(r.stato === 401 && r.corpo.motivo === 'non-autorizzato' && !viste.length, a + ': senza accesso non si entra'); }

  /* --- una domanda, una risposta --- */
  prossima = () => dice({ risposta: 'Il check-in è dalle 15:00 alle 20:00.', lingua: 'it' });
  r = await chiedi('  A che ora posso\u0007 arrivare?  ');
  ok(r.stato === 200 && r.corpo.ok && r.corpo.risposta === 'Il check-in è dalle 15:00 alle 20:00.' && r.corpo.persona === false && Object.keys(r.corpo).sort().join() === 'ok,persona,risposta', 'chiedi: la risposta arriva all\'ospite', r.corpo);
  const v = viste[0];
  ok(viste.length === 1 && v.chiave === 'chiave-di-prova' && v.p.model === 'claude-haiku-5-5' && v.p.fallbacks === 'default' && v.p.betas.join() === 'server-side-fallback-2026-07-01' && v.opzioni.maxRetries === 1
    && v.p.messages.length === 1 && v.p.messages[0].role === 'user' && v.p.messages[0].content === 'A che ora posso arrivare?' && /Palazzo di Prova/.test(v.p.system[0].text),
    'chiedi: una sola richiesta, con la chiave del deposito, il modello scelto, la riserva per i rifiuti e la domanda ripulita', v.p.messages);
  ok(!/PROVA Segreta|999/.test(JSON.stringify(v.p)), 'chiedi: al servizio non arriva niente delle prenotazioni');
  let k = conv();
  ok(k && k.strutturaId === 's1' && k.messaggi.length === 2 && k.messaggi[0].d === 'o' && k.messaggi[0].t === 'A che ora posso arrivare?' && k.messaggi[1].d === 'a' && k.messaggi[1].t === 'Il check-in è dalle 15:00 alle 20:00.'
    && k.n === 1 && k.lingua === 'it' && k.creata === ORA && k.aggiornata === ORA && !k.daGuardare && contati === 1, 'chiedi: domanda e risposta restano nel gestionale', k);
  prossima = () => dice({ risposta: 'Sì, potete lasciarli.' });
  r = await chiedi('E i bagagli?');
  ok(viste[1].p.messages.map(m => m.role).join() === 'user,assistant,user' && viste[1].p.messages[1].content === 'Il check-in è dalle 15:00 alle 20:00.' && conv().messaggi.length === 4 && conv().n === 2
    && viste[1].p.system[0].text === viste[0].p.system[0].text, 'chiedi: l\'assistente rilegge la conversazione, e le istruzioni restano identiche', viste[1].p.messages.map(m => m.role));

  /* --- quando serve una persona --- */
  prossima = () => dice({ risposta: 'Lo chiedo a chi gestisce la casa.', serve_persona: true, motivo: 'Chiede il late check-out: non è tra le informazioni.' });
  r = await chiedi('Posso uscire alle 14?');
  k = conv();
  ok(r.corpo.ok && r.corpo.persona === true && k.daGuardare === true && k.vista === false && k.motivo === 'Chiede il late check-out: non è tra le informazioni.', 'serve una persona: la conversazione viene segnata, con il motivo', [r.corpo.persona, k.motivo]);
  docs.conversazioni['s1-' + CONV(1)].doc.vista = true; docs.conversazioni['s1-' + CONV(1)].doc.daGuardare = false;
  prossima = () => dice({ risposta: 'Certo.' });
  await chiedi('Grazie');
  ok(conv().vista === true && conv().daGuardare === false, 'una conversazione già vista non torna segnata per una risposta normale');

  /* --- quando il servizio non risponde bene --- */
  for (const [nome, risposta, motivo] of [['rifiuto', () => dice({}, 'refusal'), ''], ['risposta troncata', () => dice({}, 'max_tokens'), ''], ['testo che non è nel formato', () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'ciao' }] }), ''],
    ['risposta vuota', () => dice({ risposta: '   ' }), ''], ['chiave rifiutata', () => new Finta.AuthenticationError(), 'chiave'], ['conto senza credito', () => new Finta.PaymentRequiredError(), 'credito'],
    ['modello non disponibile', () => new Finta.NotFoundError(), 'modello'], ['troppe richieste', () => new Finta.RateLimitError(), 'limite'], ['rete', () => new Finta.APIConnectionError(), 'rete'], ['guasto del servizio', () => new Finta.APIError(500), 'servizio']]) {
    azzera(); prossima = risposta;
    r = await chiedi('C\'è la colazione?');
    k = conv();
    ok(r.stato === 502 && r.corpo.ok === false && r.corpo.motivo === 'servizio' && r.corpo.telefono === '+39 000 0000000' && k && k.messaggi.length === 1 && k.messaggi[0].t === 'C\'è la colazione?' && k.daGuardare === true
      && /serve una persona/.test(k.motivo) && (!motivo || k.motivo.includes('(' + motivo + ')')) && !JSON.stringify(r.corpo).includes('chiave-di-prova'),
      nome + ': l\'ospite riceve i contatti, la domanda resta e la conversazione viene segnata', [r.stato, k && k.motivo]);
  }
  azzera(); prossima = () => { throw new TypeError('imprevisto'); };
  let uscito = false; try { await chiedi('ciao'); } catch (e) { uscito = e instanceof TypeError; }
  ok(uscito, 'un errore che non viene dal servizio non viene nascosto');

  /* --- limiti --- */
  azzera(); prossima = () => dice();
  r = await chiedi('');
  ok(r.stato === 422 && r.corpo.motivo === 'vuoto' && !viste.length, 'una domanda vuota non parte');
  r = await chiedi('x'.repeat(mod.MAX_TESTO + 1));
  ok(r.stato === 422 && r.corpo.motivo === 'lungo' && !viste.length, 'una domanda troppo lunga non parte');
  r = await chiedi('x'.repeat(mod.MAX_TESTO));
  ok(r.stato === 200, 'una domanda lunga quanto il limite parte');
  r = await chiedi('ciao', { conv: 'corta' });
  ok(r.stato === 400 && r.corpo.motivo === 'richiesta', 'una conversazione senza un numero valido viene rifiutata');
  azzera({ maxGiorno: 2 }); prossima = () => dice();
  await chiedi('uno'); await chiedi('due'); r = await chiedi('tre');
  ok(r.stato === 429 && r.corpo.motivo === 'pieno' && viste.length === 2 && r.corpo.telefono === '+39 000 0000000', 'tetto giornaliero: oltre, nessuna richiesta parte e l\'ospite riceve i contatti', [r.stato, viste.length]);
  azzera({ maxGiorno: 1000 }); prossima = () => dice();
  for (let i = 0; i < 30; i++) await chiedi('domanda ' + i);
  r = await chiedi('una di troppo');
  ok(r.stato === 429 && r.corpo.motivo === 'troppe' && viste.length === 30, 'freno: più di 30 domande in un\'ora nella stessa conversazione vengono fermate', [r.stato, viste.length]);
  r = await chiedi('altra conversazione', { conv: CONV(2) });
  ok(r.stato === 200, 'freno: un\'altra conversazione continua a funzionare');
  azzera({ maxGiorno: 1000 }); prossima = () => dice();
  docs.conversazioni['s1-' + CONV(3)] = { v: 'v0', doc: { strutturaId: 's1', creata: ORA, messaggi: Array.from({ length: mod.MAX_DOMANDE * 2 }, (_, i) => ({ d: i % 2 ? 'a' : 'o', t: 'm' + i, q: ORA })) } };
  r = await chiedi('ancora', { conv: CONV(3) });
  ok(r.stato === 429 && r.corpo.motivo === 'lunga' && !viste.length, 'una conversazione con troppe domande si ferma e rimanda ai contatti', r.corpo.motivo);
  docs.conversazioni['s1-' + CONV(4)] = { v: 'v0', doc: { strutturaId: 's1', creata: ORA, messaggi: Array.from({ length: 30 }, (_, i) => ({ d: i % 2 ? 'a' : 'o', t: 'm' + i, q: ORA })) } };
  await chiedi('nuova', { conv: CONV(4) });
  const inviati = viste[0].p.messages;
  ok(inviati.length === mod.MAX_STORIA + 1 && inviati[0].role === 'user' && inviati[0].content === 'm14' && inviati[inviati.length - 1].content === 'nuova', 'l\'assistente rilegge solo gli ultimi messaggi, partendo da una domanda', [inviati.length, inviati[0]]);
  docs.conversazioni['s2-' + CONV(5)] = { v: 'v0', doc: { strutturaId: 's1', messaggi: [] } };
  r = await chiedi('ciao', { c: C('b'), conv: CONV(5) });
  ok(r.stato === 400, 'una conversazione di un\'altra struttura non si può continuare', r.stato);

  /* --- spento, senza chiave, altra struttura --- */
  azzera({ attivo: false });
  r = await chiama({ a: 'apri', c: C('a') });
  ok(r.corpo.ok && r.corpo.attivo === false, 'assistente spento: la pagina lo sa');
  r = await chiedi('ciao');
  ok(r.stato === 503 && r.corpo.motivo === 'spento' && r.corpo.telefono === '+39 000 0000000' && !viste.length && !conv(), 'assistente spento: nessuna richiesta parte e niente viene scritto');
  azzera(); chiave = '';
  r = await chiedi('ciao');
  ok(r.stato === 503 && r.corpo.motivo === 'spento' && !viste.length && (await chiama({ a: 'apri', c: C('a') })).corpo.attivo === false, 'senza chiave del servizio l\'assistente è come spento');
  azzera(); prossima = () => dice();
  await chiedi('ciao', { c: C('b') });
  ok(/Seconda di Prova/.test(viste[0].p.system[0].text) && !/Rete-Prova|Via di Prova/.test(viste[0].p.system[0].text) && docs.conversazioni['s2-' + CONV(1)] && !conv(), 'ogni struttura ha il suo codice, le sue informazioni e le sue conversazioni');
  /* due salvataggi insieme: nessuno dei due si perde */
  azzera(); prossima = () => dice({ risposta: 'Prima.' });
  await chiedi('uno');
  const salva = archivio.salvaConversazione; let intruso = true;
  archivio.salvaConversazione = async (id, doc, vv) => { if (intruso) { intruso = false; const c = docs.conversazioni[id]; c.doc.vista = true; c.doc.messaggi.push({ d: 'o', t: 'dal telefono', q: ORA }); c.v = 'cambiata'; } return salva(id, doc, vv); };
  prossima = () => dice({ risposta: 'Seconda.' });
  r = await chiedi('due');
  archivio.salvaConversazione = salva;
  k = conv();
  ok(r.corpo.ok && k.messaggi.map(m => m.t).join('|') === 'uno|Prima.|dal telefono|due|Seconda.' && k.vista === true, 'se la conversazione cambia mentre si scrive, si rilegge e non si perde niente', k.messaggi.map(m => m.t));

  /* --- per chi usa il gestionale: prova della chiave e bozza --- */
  azzera(); prossima = () => dice({ risposta: 'pronto' });
  r = await chiama({ a: 'prova' }, { membro: true });
  ok(r.stato === 200 && r.corpo.ok && r.corpo.modello === 'claude-haiku-5-5' && viste.length === 1 && contati === 0 && viste[0].p.output_config.format.type === 'json_schema' && viste[0].p.system[0].cache_control
    && viste[0].p.fallbacks === 'default' && !/Palazzo di Prova/.test(JSON.stringify(viste[0].p)), 'prova: una richiesta piccolissima, fatta come quelle vere, dice se la chiave funziona', r.corpo);
  prossima = () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'pronto' }] });
  r = await chiama({ a: 'prova' }, { membro: true });
  ok(r.corpo.ok === false && r.corpo.motivo === 'servizio', 'prova: se il servizio risponde ma non nel formato atteso, la prova non passa', r.corpo);
  prossima = () => new Finta.AuthenticationError();
  r = await chiama({ a: 'prova' }, { membro: true });
  ok(r.corpo.ok === false && r.corpo.motivo === 'chiave', 'prova: una chiave rifiutata viene detta', r.corpo);
  chiave = ''; viste.length = 0;
  r = await chiama({ a: 'prova' }, { membro: true });
  ok(r.corpo.ok === false && r.corpo.motivo === 'non-collegato' && !viste.length, 'prova: senza chiave non parte niente');
  azzera({ attivo: false }); prossima = () => dice({ risposta: 'Buongiorno PROVA Uno, vi aspettiamo dalle 15:00.\nLo staff di prova', serve_persona: true, motivo: 'Controlla l\'orario di arrivo.', lingua: 'it' });
  r = await chiama({ a: 'bozza', struttura: 's1', testo: 'A che ora possiamo arrivare?', lingua: 'de', pren: { nome: 'PROVA Uno', arrivo: '2026-12-12', partenza: '2026-12-14', unita: 'Camera 1', ospiti: 2, canale: 'booking', telefono: '000', totale: 240 } }, { membro: true });
  const b = viste[0].p;
  ok(r.stato === 200 && r.corpo.ok && r.corpo.risposta.startsWith('Buongiorno PROVA Uno') && r.corpo.controlla === true && r.corpo.motivo === 'Controlla l\'orario di arrivo.' && contati === 1 && !Object.keys(docs.conversazioni).length,
    'bozza: la risposta torna a chi usa il gestionale, e non viene conservata (funziona anche con la chat spenta)', r.corpo);
  ok(/Scrivi la risposta a un messaggio/.test(b.system[0].text) && /la password è segreta-di-prova/.test(b.system[0].text) && /Si chiama PROVA Uno/.test(b.messages[0].content) && /dal 2026-12-12 al 2026-12-14/.test(b.messages[0].content)
    && /Camera 1/.test(b.messages[0].content) && /su Booking/.test(b.messages[0].content) && /Rispondi in tedesco/.test(b.messages[0].content) && /A che ora possiamo arrivare\?/.test(b.messages[0].content) && !/000|240/.test(b.messages[0].content),
    'bozza: al servizio arrivano il messaggio e solo quello che serve della prenotazione', b.messages[0].content.slice(0, 160));
  r = await chiama({ a: 'bozza', struttura: 'non-esiste', testo: 'ciao' }, { membro: true });
  ok(r.stato === 404 && r.corpo.motivo === 'struttura', 'bozza: una struttura che non esiste viene rifiutata');
  r = await chiama({ a: 'bozza', struttura: 's1', testo: ' ' }, { membro: true });
  ok(r.stato === 422 && r.corpo.motivo === 'vuoto', 'bozza: senza messaggio non parte');
  contati = 5; viste.length = 0;
  r = await chiama({ a: 'bozza', struttura: 's1', testo: 'ciao' }, { membro: true });
  ok(r.corpo.ok === false && r.corpo.motivo === 'pieno' && !viste.length, 'bozza: anche le bozze rispettano il tetto giornaliero');

  /* --- la porta d'ingresso --- */
  const servi = globalThis.__servi;
  const richiestaHttp = (metodo, corpo, origine) => ({ method: metodo, headers: { get: h => ({ origin: origine || '', 'content-length': String((corpo || '').length) })[h.toLowerCase()] || null }, body: null, json: async () => JSON.parse(corpo) });
  let h = await servi(richiestaHttp('OPTIONS', '', 'https://claudio33-star.github.io'));
  ok(h.status === 204 && h.headers.get('Access-Control-Allow-Origin') === 'https://claudio33-star.github.io', 'dal browser risponde alla pagina pubblicata');
  h = await servi(richiestaHttp('OPTIONS', '', 'https://esempio.example'));
  ok(h.headers.get('Access-Control-Allow-Origin') === null, 'a una pagina di un altro sito il browser non lascia leggere la risposta');
  h = await servi(richiestaHttp('GET', ''));
  ok(h.status === 405, 'solo richieste POST');

  /* --- i testi della chat: le cinque lingue hanno le stesse voci, e la nota sulla privacy ha la stessa forma in tutte --- */
  const TESTI = new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'chat', 'js', '10-testi.js'), 'utf8') + '; return TESTI;')();
  const voci = Object.keys(TESTI.it).sort().join(), lingue = Object.keys(TESTI);
  ok(lingue.sort().join() === 'de,en,es,fr,it' && lingue.every(l => Object.keys(TESTI[l]).sort().join() === voci), 'testi della chat: cinque lingue con le stesse voci', lingue.filter(l => Object.keys(TESTI[l]).sort().join() !== voci));
  for (const l of lingue) {
    const t = TESTI[l], nota = Array.isArray(t.privacy) ? t.privacy : [], resto = nota.slice(1).map(x => x.join(' ')).join(' ');
    ok(nota.length === 4 && nota.every(x => Array.isArray(x) && x.length === 2 && x[0] && x[1]) && nota[0][1] === '{c}.{e}' && !/[{}]/.test(resto) && /Anthropic/.test(resto) && /garanteprivacy\.it/.test(resto) && /\{x\}/.test(t.contatto),
      'nota sulla privacy in ' + l + ': quattro capoversi, chi tratta i dati per primo, chi scrive le risposte, a chi reclamare', nota.map(x => x[0]));
    const altri = Object.entries(t).filter(([k]) => k !== 'privacy').map(([, v]) => [].concat(v).join(' ')).join(' ');
    ok(t.domande.length === 4 && (altri.match(/\{\w*\}/g) || []).every(s => ['{s}', '{f}', '{t}', '{x}'].includes(s)), 'testi della chat in ' + l + ': quattro domande pronte e solo segnaposto conosciuti', (altri.match(/\{\w*\}/g) || []).join());
  }

  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
