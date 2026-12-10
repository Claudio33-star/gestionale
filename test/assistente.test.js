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
  constructor(o) { this.o = o; this.beta = { messages: { create: async (p, richiesta) => { viste.push({ chiave: o.apiKey, opzioni: o, p, richiesta }); const r = prossima ? prossima(p) : {}; if (r instanceof Error) throw r; return r; } } }; }
}
Object.assign(Finta, { APIError, BadRequestError: classe(400), AuthenticationError: classe(401), PaymentRequiredError: classe(402), PermissionDeniedError: classe(403), NotFoundError: classe(404), RateLimitError: classe(429),
  APIConnectionError: class extends APIError { constructor() { super(undefined); } }, APIUserAbortError: class extends APIError { constructor() { super(undefined); } } });
/* Come nella libreria vera: il tetto di spesa del conto è un 429 con il suo codice, e la sua classe discende da quella dei 429. */
Finta.EnforcedSpendLimitReachedError = class extends Finta.RateLimitError { constructor() { super(); this.errorCode = 'enforced_spend_limit_reached'; this.requestID = 'req_prova'; } };
const crea = () => new Function('Deno', 'createClient', 'Anthropic', src + '; return { esegui, regole, conoscenza, istruzioniChat, istruzioniBozza, richiesta, leggiRisposta, collegaVero, archivioSupabase, pulito, MODELLI, MAX_TESTO, MAX_DOMANDE, MAX_STORIA, SCADENZA };')({ env: { get: () => undefined } }, () => ({}), Finta);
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
  prenota: async (oggi, massimo) => contati >= massimo ? 'pieno' : (contati++, 'ok'),   /* qui il conto è un numero solo; le richieste insieme si provano più sotto, con l'archivio vero */
};
const dice = (o, stop) => ({ stop_reason: stop || 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ risposta: 'Risposta di prova.', serve_persona: false, motivo: '', lingua: 'it', ...(o || {}) }) }] });
const chiama = (corpo, altro) => mod.esegui(archivio, corpo, { oggi: OGGI, ora: ORA, membro: false, collega: mod.collegaVero, ...(altro || {}) });
const chiedi = (testo, altro) => chiama({ a: 'chiedi', c: C('a'), conv: CONV(1), testo, ...(altro || {}) });
const conv = n => (docs.conversazioni['s1-' + CONV(n || 1)] || {}).doc;

const registri = []; console.error = (...a) => { registri.push(a.join(' ')); };   /* gli errori attesi non vanno scritti tra gli esiti: si raccolgono, per controllare che cosa finisce nei registri */
let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'FAIL ') + t + (e !== undefined ? ' -> ' + JSON.stringify(e).slice(0, 300) : '')); };
(async () => {
  azzera();
  /* --- regole e conoscenza --- */
  ok(JSON.stringify(mod.regole()) === JSON.stringify({ attivo: false, modello: 'claude-opus-5-5', maxGiorno: 150 }) && mod.regole({ attivo: 'true' }).attivo === false && mod.regole({ modello: 'gpt' }).modello === 'claude-opus-5-5'
    && mod.regole({ modello: 'claude-haiku-5-5', maxGiorno: '20' }).maxGiorno === 20 && mod.regole({ maxGiorno: 99999 }).maxGiorno === 2000 && mod.regole({ maxGiorno: 1 }).maxGiorno === 1,
    'regole: spento di partenza, modello tra quelli previsti, tetto giornaliero entro i limiti', mod.regole());
  ok([-3, 0, '', ' ', 0.5, 'tanti', null, undefined].every(v => mod.regole({ maxGiorno: v }).maxGiorno === 150), 'regole: un limite vuoto, a zero, negativo o scritto male vale quello di partenza (150), come mostra l\'app', [-3, 0, '', 0.5].map(v => mod.regole({ maxGiorno: v }).maxGiorno));
  const sa = mod.conoscenza(await archivio.struttura('s1')).join('\n');
  ok(/Check-in: dalle 15:00 alle 20:00\./.test(sa) && /Check-out: entro le 10:30\./.test(sa) && /accolti di persona/.test(sa) && /Colazione: non compresa/.test(sa) && /Parcheggio di Prova, circa 18 euro al giorno/.test(sa)
    && /ZTL/.test(sa) && /Bagagli/.test(sa) && /Secondo piano senza ascensore/.test(sa) && /Il mercato è il sabato/.test(sa) && /Via di Prova 1, Verona/.test(sa),
    'conoscenza: tutto quello che è scritto nelle informazioni per gli ospiti', sa.slice(0, 200));
  ok(/3,50 euro a persona per notte, al massimo per 4 notti/.test(sa) && /Booking o direttamente si paga in struttura; per chi ha prenotato su Airbnb è già compresa nel prezzo/.test(sa),
    'conoscenza: la tassa di soggiorno, con come si paga secondo il canale', sa.match(/Tassa[^\n]*/));
  ok(/meno di 15 anni/.test(sa) && /da 15 a 17 anni c'è una riduzione/.test(sa), 'conoscenza: la tassa dice chi non la paga, come il resto del gestionale (i ragazzi sotto i 15 anni)', sa.match(/Tassa[^\n]*/));
  ok(/Rete-Prova/.test(sa) && !/segreta-di-prova/.test(sa) && /La password non la conosci e non sai dove sia scritta/.test(sa) && !/scritta nell'alloggio/.test(sa) && /segnala che serve una persona/.test(sa) && !/Prova S\.r\.l\.|aaaaaaaa/.test(sa),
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
    ['modello non disponibile', () => new Finta.NotFoundError(), 'modello'], ['troppe richieste', () => new Finta.RateLimitError(), 'limite'], ['tetto di spesa del conto', () => new Finta.EnforcedSpendLimitReachedError(), 'tetto'], ['richiesta rifiutata', () => new Finta.BadRequestError(), 'rifiutata'], ['rete', () => new Finta.APIConnectionError(), 'rete'], ['guasto del servizio', () => new Finta.APIError(500), 'servizio']]) {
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
  registri.length = 0; prossima = () => new Finta.EnforcedSpendLimitReachedError();
  r = await chiama({ a: 'prova' }, { membro: true });
  ok(r.corpo.ok === false && r.corpo.motivo === 'tetto' && registri.join('|') === 'assistente: tetto di spesa raggiunto 429 enforced_spend_limit_reached req_prova', 'prova: il tetto di spesa del conto viene detto per quello che è, e nei registri resta il codice', [r.corpo, registri]);
  prossima = () => new Finta.BadRequestError();
  r = await chiama({ a: 'prova' }, { membro: true });
  ok(r.corpo.ok === false && r.corpo.motivo === 'rifiutata', 'prova: una richiesta rifiutata (per esempio un limite di spesa fissato sul sito di Anthropic) non viene detta come un guasto passeggero', r.corpo);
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

  /* --- una conversazione eliminata mentre l'assistente scrive non rinasce --- */
  azzera(); prossima = () => dice({ risposta: 'Prima.' });
  await chiedi('uno'); await chiedi('due');
  prossima = () => { delete docs.conversazioni['s1-' + CONV(1)]; return dice({ risposta: 'Terza.' }); };
  r = await chiedi('tre'); k = conv();
  ok(r.stato === 200 && k && k.messaggi.map(m => m.t).join('|') === 'tre|Terza.' && k.n === 1 && k.creata === ORA, 'una conversazione eliminata mentre l\'assistente risponde non torna con i messaggi di prima', k && k.messaggi.map(m => m.t));
  /* --- se la conversazione non si riesce a conservare --- */
  azzera(); registri.length = 0;
  const salvaVera = archivio.salvaConversazione; let tentativi = 0; archivio.salvaConversazione = async () => { tentativi++; return false; };
  prossima = () => dice({ risposta: 'Lo chiedo a chi gestisce la casa.', serve_persona: true, motivo: 'Chiede una culla.' });
  r = await chiedi('Avete una culla? Mi chiamo PROVA Tre.');
  ok(r.stato === 502 && r.corpo.motivo === 'servizio' && r.corpo.telefono === '+39 000 0000000' && tentativi === 3 && registri.join('|') === 'assistente: conversazione non salvata' && !/culla|PROVA Tre/.test(registri.join('|')),
    'se la richiesta non si riesce a conservare, all\'ospite che aspetta una persona si danno i contatti, e nei registri resta solo che è successo', [r.stato, tentativi, registri]);
  prossima = () => dice({ risposta: 'Il check-in è dalle 15:00.' }); tentativi = 0;
  r = await chiedi('A che ora?', { conv: CONV(2) });
  ok(r.stato === 200 && r.corpo.risposta === 'Il check-in è dalle 15:00.' && tentativi === 3, 'se non serviva una persona, la risposta arriva lo stesso', [r.stato, tentativi]);
  archivio.salvaConversazione = salvaVera;
  /* --- la richiesta al servizio ha una scadenza unica --- */
  azzera(); prossima = () => dice();
  await chiedi('ciao');
  ok(mod.SCADENZA === 60000 && viste[0].richiesta && viste[0].richiesta.signal instanceof AbortSignal && viste[0].richiesta.signal.aborted === false, 'la richiesta al servizio parte con una scadenza per tutti i tentativi, più corta dell\'attesa della pagina (70 secondi)', mod.SCADENZA);
  for (const [nome, errore] of [['interrotta dalla libreria', () => new Finta.APIUserAbortError()], ['scaduta', () => Object.assign(new Error('scaduta'), { name: 'TimeoutError' })], ['interrotta', () => Object.assign(new Error('interrotta'), { name: 'AbortError' })]]) {
    azzera(); prossima = errore;
    r = await chiedi('ciao'); k = conv();
    ok(r.stato === 502 && k && /\(rete\)/.test(k.motivo), 'una richiesta ' + nome + ' alla scadenza diventa un problema di rete, e la conversazione viene segnata', k && k.motivo);
  }
  /* --- caratteri rotti: una faccina a metà farebbe rifiutare il testo al database --- */
  ok(mod.pulito('ciao \uD83D', 100) === 'ciao' && mod.pulito('a\uDE00b', 100) === 'ab' && mod.pulito('x'.repeat(9) + '😀', 10) === 'x'.repeat(9) && mod.pulito('😀 ok', 100) === '😀 ok' && mod.pulito('x'.repeat(8) + '😀', 10).length === 10,
    'un testo non resta mai con una faccina a metà, né quando arriva rotto né quando viene tagliato', [mod.pulito('x'.repeat(9) + '😀', 10).length]);
  azzera(); prossima = () => dice();
  r = await chiedi('x'.repeat(mod.MAX_TESTO - 1) + '😀');
  ok(r.stato === 422 && r.corpo.motivo === 'lungo' && !viste.length, 'una domanda troppo lunga resta troppo lunga anche se finisce con una faccina');
  r = await chiedi('x'.repeat(mod.MAX_TESTO) + '\uD83D\uDE00');
  ok(r.stato === 422 && r.corpo.motivo === 'lungo' && !viste.length, 'una domanda troppo lunga non viene accorciata di nascosto quando il taglio cade su una faccina', r.stato);
  r = await chiedi('x'.repeat(mod.MAX_TESTO - 2) + '😀');
  ok(r.stato === 200 && conv().messaggi[0].t.endsWith('😀'), 'una domanda lunga quanto il limite, faccina compresa, parte intera');
  prossima = () => dice({ risposta: 'y'.repeat(2499) + '😀', serve_persona: true, motivo: 'z'.repeat(299) + '😀' });
  r = await chiedi('ciao', { conv: CONV(2) }); k = conv(2);
  ok(r.stato === 200 && r.corpo.risposta === 'y'.repeat(2499) && k.motivo === 'z'.repeat(299) && !/[\uD800-\uDBFF]$/.test(k.messaggi[1].t), 'una risposta o un motivo tagliati al limite non finiscono con mezza faccina', [r.corpo.risposta && r.corpo.risposta.length, k.motivo.length]);

  /* --- il tetto giornaliero quando le domande arrivano insieme. Qui lavora l'archivio vero della funzione (archivioSupabase), sopra un
         database finto in cui ogni lettura e ogni scrittura impiega un po' di tempo, come su quello vero: tra il momento in cui una
         richiesta legge il conto e quello in cui lo scrive, le altre fanno in tempo a leggere lo stesso numero. --- */
  let seme = 7; const caso = () => { seme = (Math.imul(seme, 1103515245) + 12345) >>> 0; return seme / 4294967296; };
  function dbFinto(massimo, conto) {
    let orologio = 0;
    const st = { rotto: '', righe: [{ coll: 'strutture', id: 's1', data: { nome: 'Palazzo di Prova', tassa: 3.5 } }, { coll: 'impostazioni', id: 'generale', data: { tassaMaxNotti: 4 } },
      { coll: 'impostazioni', id: 'ospiti-s1', data: JSON.parse(JSON.stringify(INFO)) }, { coll: 'impostazioni', id: 'assistente', data: { attivo: true, modello: 'claude-haiku-5-5', maxGiorno: massimo } }]
      .concat(conto ? [{ coll: 'stato', id: 'assistente', data: conto }] : []).map(x => ({ ...x, updated_at: 't' + (++orologio) })) };
    const val = (x, c) => c.startsWith('data->>') ? (x.data || {})[c.slice(7)] : x[c];
    const passa = (x, f) => f.every(([tipo, c, v]) => tipo === 'in' ? v.includes(val(x, c)) : tipo === 'like' ? new RegExp('^' + String(v).replace(/%/g, '.*') + '$').test(String(val(x, c))) : String(val(x, c)) === String(v));
    st.conto = () => (st.righe.find(x => x.coll === 'stato' && x.id === 'assistente') || {}).data;
    st.db = { rpc: async nome => ({ data: nome === 'assistente_chiave' ? 'chiave-di-prova' : null, error: null }),
      from: () => {
        const q = { az: 'leggi', f: [], dati: null, uno: false };
        const b = { select: () => b, insert: d => { q.az = 'inserisci'; q.dati = d; return b; }, update: d => { q.az = 'aggiorna'; q.dati = d; return b; },
          eq: (c, v) => { q.f.push(['eq', c, v]); return b; }, in: (c, v) => { q.f.push(['in', c, v]); return b; }, like: (c, v) => { q.f.push(['like', c, v]); return b; }, limit: () => b, maybeSingle: () => { q.uno = true; return b; },
          then: (si, no) => (async () => {
            await new Promise(f => setTimeout(f, Math.floor(caso() * 3)));
            const sulConto = q.f.some(x => x[1] === 'coll' && x[2] === 'stato') || (q.dati && q.dati.coll === 'stato');
            if (sulConto && (st.rotto === 'tutto' || st.rotto === q.az)) return { data: null, error: { message: 'guasto finto' } };
            if (q.az === 'leggi') { const t = st.righe.filter(x => passa(x, q.f)).map(x => JSON.parse(JSON.stringify(x))); return { data: q.uno ? (t[0] || null) : t, error: null }; }
            if (q.az === 'inserisci') { if (st.righe.some(x => x.coll === q.dati.coll && x.id === q.dati.id)) return { data: null, error: { code: '23505' } }; st.righe.push({ ...JSON.parse(JSON.stringify(q.dati)), updated_at: 't' + (++orologio) }); return { data: null, error: null }; }
            const t = st.righe.filter(x => passa(x, q.f)); for (const x of t) Object.assign(x, JSON.parse(JSON.stringify(q.dati)), { updated_at: 't' + (++orologio) });
            return { data: t.map(x => ({ id: x.id })), error: null };
          })().then(si, no) };
        return b;
      } };
    return st;
  }
  const domanda = (m, st, i) => m.esegui(m.archivioSupabase(st.db), { a: 'chiedi', c: C('a'), conv: 'insieme' + String(i).padStart(20, '0'), testo: 'domanda ' + i }, { oggi: OGGI, ora: ORA, membro: false, collega: m.collegaVero });
  const conta = esiti => ({ ok: esiti.filter(x => x.stato === 200).length, pieno: esiti.filter(x => x.corpo.motivo === 'pieno').length, troppe: esiti.filter(x => x.corpo.motivo === 'troppe').length, altro: esiti.filter(x => x.stato !== 200 && x.stato !== 429).length });
  prossima = () => dice(); viste.length = 0;
  let st = dbFinto(5), m1 = crea(), esiti = [];
  for (let i = 0; i < 8; i++) esiti.push(await domanda(m1, st, i));
  let e = conta(esiti);
  ok(e.ok === 5 && e.pieno === 3 && viste.length === 5 && st.conto().n === 5 && st.conto().giorno === OGGI, 'tetto, una domanda alla volta: ne passano quante ne concede il tetto, poi «pieno»', [e, viste.length, st.conto()]);
  st = dbFinto(5); m1 = crea(); viste.length = 0;
  esiti = await Promise.all(Array.from({ length: 60 }, (_, i) => domanda(m1, st, i))); e = conta(esiti);
  ok(viste.length === 5 && e.ok === 5 && e.pieno + e.troppe === 55 && e.altro === 0 && st.conto().n === 5 && esiti.filter(x => x.stato === 429).every(x => x.corpo.telefono === '+39 000 0000000'),
    'tetto, sessanta domande nello stesso istante: al servizio ne arrivano cinque, e le altre ricevono i contatti', [e, viste.length, st.conto()]);
  st = dbFinto(20); m1 = crea(); const m2 = crea(); viste.length = 0;
  esiti = await Promise.all(Array.from({ length: 400 }, (_, i) => domanda(i % 2 ? m1 : m2, st, i))); e = conta(esiti);
  ok(viste.length <= 20 && viste.length >= 8 && e.ok === viste.length && st.conto().n === viste.length && e.altro === 0, 'tetto, due copie della funzione e quattrocento domande insieme: mai oltre il tetto, e il conto dice quante sono partite', [e, viste.length, st.conto()]);
  st = dbFinto(1000); m1 = crea(); viste.length = 0; esiti = [];
  for (let giro = 0; giro < 50; giro++) esiti.push(...await Promise.all([0, 1, 2, 3].map(i => domanda(m1, st, giro * 4 + i))));
  e = conta(esiti);
  ok(e.ok === 200 && viste.length === 200 && st.conto().n === 200, 'tetto, quattro ospiti che scrivono nello stesso istante, cinquanta volte: nessuno viene respinto per sbaglio', [e, st.conto()]);
  for (const guasto of ['leggi', 'aggiorna', 'tutto']) {
    st = dbFinto(50, { giorno: OGGI, n: 3 }); st.rotto = guasto; m1 = crea(); viste.length = 0;
    r = await domanda(m1, st, 1);
    ok(r.stato === 429 && r.corpo.motivo === 'troppe' && r.corpo.telefono === '+39 000 0000000' && viste.length === 0 && st.conto().n === 3, 'tetto, il conto non si riesce a ' + (guasto === 'leggi' ? 'leggere' : guasto === 'aggiorna' ? 'scrivere' : 'leggere né a scrivere') + ': non si spende, e il conto non viene azzerato', [r.stato, r.corpo.motivo, viste.length, st.conto()]);
  }
  st = dbFinto(50); st.rotto = 'inserisci'; m1 = crea(); viste.length = 0;
  r = await domanda(m1, st, 1);
  ok(r.stato === 429 && viste.length === 0 && !st.conto(), 'tetto, la prima scrittura del conto fallisce: non si spende', [r.stato, viste.length]);
  st = dbFinto(50, { giorno: '2026-12-09', n: 50 }); m1 = crea(); viste.length = 0;
  r = await domanda(m1, st, 1);
  ok(r.stato === 200 && st.conto().giorno === OGGI && st.conto().n === 1, 'tetto: il giorno dopo il conto riparte da capo', st.conto());
  st = dbFinto(50, { giorno: OGGI, n: 'tanti' }); m1 = crea(); viste.length = 0;
  r = await domanda(m1, st, 1);
  ok(r.stato === 200 && st.conto().n === 1, 'tetto: un conto scritto male vale zero, e viene rimesso a posto', st.conto());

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
