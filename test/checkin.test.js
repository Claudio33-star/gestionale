// Prova della funzione del server che riceve i dati degli ospiti (supabase/functions/checkin), con un archivio finto:
// nessun contatto con il database vero. I nomi sono di fantasia.
// Uso: node test/checkin.test.js
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'checkin', 'index.ts'), 'utf8');
src = src.replace(/^import .*$/m, '').replace('Deno.serve(', 'globalThis.__servi = (');
const crea = () => new Function('Deno', 'createClient', src + '; return { esegui, archivioSupabase, addDays, CK_MAX, servi: globalThis.__servi };')({ env: { get: () => undefined } }, () => ({}));
let mod = crea();

const OGGI = '2026-12-10', ORA = '2026-12-10T09:00:00.000Z';
const g = n => mod.addDays(OGGI, n);
const C = n => String(n).repeat(32).slice(0, 32).replace(/[^A-Za-z0-9]/g, 'x');
const TAB = {
  stati: ['100000100|ITALIA|', '100000216|GERMANIA|', '100000215|FRANCIA|', '100000210|CECOSLOVACCHIA||1993-01-01', '100000257|REPUBBLICA CECA|'],
  documenti: ['IDENT|CARTA DI IDENTITA\'|', 'PASOR|PASSAPORTO ORDINARIO|'],
  comuni: ['405023091|VERONA|VR', '401001001|COMUNE DI PROVA|TO', '401001999|COMUNE CESSATO|TO|1990-01-01'],
};
let docs, letture, primaDiAggiornare;
function azzera() {
  docs = [
    { coll: 'strutture', id: 's1', data: { nome: 'Palazzo di Prova' } },
    { coll: 'impostazioni', id: 'ospiti-s1', data: { firma: 'Lo staff di prova', telefono: '+39 000 000000', wifiPassword: 'segreta', privacyTitolare: 'Prova S.r.l.', privacyEmail: 'privacy@example.com' } },
    { coll: 'unita', id: 'u1', data: { nome: 'Camera 1', strutturaId: 's1' } },
    { coll: 'prenotazioni', id: 'p1', v: 'v0', data: { unitaId: 'u1', arrivo: g(3), partenza: g(5), referente: 'PROVA Uno', telefono: '000', email: 'ospite@example.com', adulti: 2, bambini: 0, totale: 240, pagato: false, stato: 'confermata', note: 'nota di prova', ospiti: [], checkin: { codice: C('a'), creato: ORA } } },
    { coll: 'prenotazioni', id: 'p2', v: 'v0', data: { unitaId: 'u1', arrivo: g(8), partenza: g(9), referente: 'PROVA Annullata', adulti: 1, stato: 'cancellata', checkin: { codice: C('b'), creato: ORA } } },
    { coll: 'prenotazioni', id: 'p3', v: 'v0', data: { unitaId: 'u1', arrivo: g(-6), partenza: g(-2), referente: 'PROVA Passata', adulti: 1, stato: 'confermata', checkin: { codice: C('c'), creato: ORA } } },
    { coll: 'prenotazioni', id: 'p4', v: 'v0', data: { unitaId: 'u1', arrivo: g(0), partenza: g(2), referente: 'PROVA Controllata', adulti: 1, stato: 'confermata', ospiti: [{ tipo: '16', cognome: 'PROVA', nome: 'QUATTRO' }], checkin: { codice: C('d'), creato: ORA, compilato: ORA, n: 1, controllato: ORA } } },
    { coll: 'prenotazioni', id: 'p5', v: 'v0', data: { unitaId: 'u1', arrivo: g(-1), partenza: g(1), referente: 'PROVA Inviata', adulti: 1, stato: 'confermata', schedineInviate: ORA, checkin: { codice: C('e'), creato: ORA, compilato: ORA, n: 1 } } },
    { coll: 'prenotazioni', id: 'p6', v: 'v0', data: { unitaId: 'u1', arrivo: g(12), partenza: g(13), referente: 'PROVA Senza numeri', adulti: 0, bambini: 0, stato: 'confermata', checkin: { codice: C('f'), creato: ORA } } },
  ];
  letture = []; primaDiAggiornare = null; mod = crea();
}
let n = 0;
const archivio = {
  trova: async codice => { letture.push('trova'); const r = docs.filter(x => x.coll === 'prenotazioni' && x.data.checkin && x.data.checkin.codice === codice); return r.length === 1 ? { id: r[0].id, doc: JSON.parse(JSON.stringify(r[0].data)), versione: r[0].v } : null; },
  aggiorna: async (id, doc, versione) => { if (primaDiAggiornare) { const f = primaDiAggiornare; primaDiAggiornare = null; f(); } const r = docs.find(x => x.coll === 'prenotazioni' && x.id === id); if (!r || r.v !== versione) return null; r.data = JSON.parse(JSON.stringify(doc)); r.v = 'v' + (++n); return r.v; },
  contesto: async unitaId => { letture.push('contesto'); const u = docs.find(x => x.coll === 'unita' && x.id === unitaId), s = u && docs.find(x => x.coll === 'strutture' && x.id === u.data.strutturaId), i = u && docs.find(x => x.id === 'ospiti-' + u.data.strutturaId); return { struttura: s ? s.data.nome : '', firma: i ? i.data.firma : '', telefono: i ? i.data.telefono : '', titolare: i ? i.data.privacyTitolare : '', email: i ? i.data.privacyEmail : '' }; },
  tabella: async tipo => { letture.push('tabella:' + tipo); return TAB[tipo] || []; },
};
const chiama = (corpo, ora) => mod.esegui(archivio, corpo, OGGI, ora || ORA);
const pren = id => docs.find(x => x.id === id).data;
const capo = o => ({ cognome: 'Prova', nome: 'Uno', sesso: '1', nascita: '1980-05-17', natoItalia: false, statoNascita: { c: '100000216' }, cittadinanza: { c: '100000216' }, docTipo: 'PASOR', docNumero: 'c01x 00t-47', docLuogo: { c: '100000216' }, ...(o || {}) });
const familiare = o => ({ cognome: 'Prova', nome: 'Due', sesso: '2', nascita: '2010-01-31', natoItalia: true, comuneNascita: { c: '405023091' }, cittadinanza: { c: '100000100' }, ...(o || {}) });

let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'FAIL ') + t + (e !== undefined ? ' -> ' + JSON.stringify(e) : '')); };
(async () => {
  azzera();
  let r = await chiama({ a: 'apri', c: 'corto' });
  ok(r.stato === 404 && r.corpo.motivo === 'non-valido' && !letture.length, 'un codice malformato non arriva nemmeno all\'archivio', [r.stato, letture]);
  r = await chiama({ a: 'apri', c: C('z') });
  ok(r.stato === 404 && r.corpo.ok === false, 'codice sconosciuto: non trovato', r.stato);
  r = await chiama({ a: 'cancella', c: C('a') });
  ok(r.stato === 400, 'un\'azione che non esiste viene rifiutata', r.stato);

  r = await chiama({ a: 'apri', c: C('a') });
  ok(r.stato === 200 && r.corpo.ok && r.corpo.struttura === 'Palazzo di Prova' && r.corpo.dal === g(3) && r.corpo.al === g(5) && r.corpo.attesi === 2 && r.corpo.compilati === 0 && r.corpo.chiuso === '', 'apri: struttura, date e numero di ospiti', r.corpo);
  const testo = JSON.stringify(r.corpo);
  ok(!/PROVA Uno|ospite@example|nota di prova|240|segreta|Camera 1/.test(testo) && !('ospiti' in r.corpo), 'apri non rivela nome, contatti, importo, note né dati già inseriti', Object.keys(r.corpo));
  ok(r.corpo.titolare === 'Prova S.r.l.' && r.corpo.email === 'privacy@example.com' && r.corpo.firma === 'Lo staff di prova', 'apri: titolare e contatto per l\'informativa', [r.corpo.titolare, r.corpo.email]);
  r = await chiama({ a: 'apri', c: C('f') });
  ok(r.corpo.attesi === 1, 'senza numero di ospiti se ne propone uno', r.corpo.attesi);
  r = await chiama({ a: 'apri', c: C('b') });
  ok(r.stato === 404, 'prenotazione cancellata: il link non vale più', r.stato);
  r = await chiama({ a: 'apri', c: C('c') });
  ok(r.stato === 410 && r.corpo.motivo === 'scaduto', 'soggiorno finito: link scaduto', [r.stato, r.corpo.motivo]);
  r = await chiama({ a: 'apri', c: C('d') });
  ok(r.stato === 200 && r.corpo.chiuso === 'controllato' && r.corpo.compilati === 1 && !/QUATTRO/.test(JSON.stringify(r.corpo)), 'documenti già controllati: si vede solo che è chiuso', r.corpo.chiuso);
  r = await chiama({ a: 'apri', c: C('e') });
  ok(r.stato === 200 && r.corpo.chiuso === 'inviato', 'già inviato alla Polizia: chiuso', r.corpo.chiuso);

  r = await chiama({ a: 'tabelle', c: C('a'), t: 'stati' });
  ok(r.stato === 200 && r.corpo.righe.length === 5 && r.corpo.righe[1] === '100000216|GERMANIA|', 'tabelle: gli stati', r.corpo.righe && r.corpo.righe.length);
  const prima = letture.filter(x => x === 'tabella:stati').length;
  await chiama({ a: 'tabelle', c: C('a'), t: 'stati' });
  ok(letture.filter(x => x === 'tabella:stati').length === prima, 'le tabelle restano in memoria: non si rileggono a ogni richiesta');
  r = await chiama({ a: 'tabelle', c: C('a'), t: 'prenotazioni' });
  ok(r.stato === 400, 'tabelle: solo stati, documenti e comuni', r.stato);
  r = await chiama({ a: 'tabelle', c: C('d'), t: 'stati' });
  ok(r.stato === 409, 'a prenotazione chiusa non si scarica più niente', r.stato);

  azzera();
  r = await chiama({ a: 'salva', c: C('a'), gruppo: 'famiglia', lingua: 'de', ospiti: [capo({ cittadinanza: { c: '100000216', d: 'UN ALTRO NOME', p: 'XX' } }), familiare()] });
  let p = pren('p1');
  ok(r.stato === 200 && r.corpo.n === 2 && p.ospiti.length === 2, 'salva: due ospiti registrati', [r.stato, r.corpo]);
  ok(p.ospiti[0].tipo === '17' && p.ospiti[1].tipo === '19', 'famiglia: capofamiglia e familiare', p.ospiti.map(o => o.tipo));
  ok(p.ospiti[0].docNumero === 'C01X00T47' && p.ospiti[0].docTipo === 'PASOR' && p.ospiti[0].docLuogo.d === 'GERMANIA' && !('docNumero' in p.ospiti[1]), 'il documento solo per il capo, ripulito', [p.ospiti[0].docNumero, Object.keys(p.ospiti[1])]);
  ok(p.ospiti[0].cittadinanza.d === 'GERMANIA' && p.ospiti[0].cittadinanza.p === '' && p.ospiti[1].comuneNascita.d === 'VERONA' && p.ospiti[1].comuneNascita.p === 'VR', 'i nomi dei luoghi vengono dalle tabelle, non da chi scrive', [p.ospiti[0].cittadinanza, p.ospiti[1].comuneNascita]);
  ok(p.checkin.compilato === ORA && p.checkin.n === 2 && p.checkin.lingua === 'de' && p.checkin.gruppo === 'famiglia' && p.checkin.codice === C('a'), 'la scheda ricorda quando e in che lingua', p.checkin);
  ok(p.referente === 'PROVA Uno' && p.totale === 240 && p.note === 'nota di prova' && p.stato === 'confermata' && p.pagato === false, 'il resto della prenotazione non cambia');
  ok(!letture.includes('tabella:comuni') === false, 'i comuni si leggono quando servono');
  r = await chiama({ a: 'apri', c: C('a') });
  ok(r.corpo.compilati === 2 && !/PROVA|C01X/.test(JSON.stringify({ ...r.corpo, struttura: '', firma: '', titolare: '' })), 'dopo il salvataggio apri dice quanti, non chi', r.corpo.compilati);

  azzera();
  r = await chiama({ a: 'salva', c: C('a'), gruppo: 'gruppo', lingua: 'xx', ospiti: [capo()] });
  p = pren('p1');
  ok(r.stato === 200 && p.ospiti[0].tipo === '16' && !('gruppo' in p.checkin) && p.checkin.lingua === 'en', 'un ospite solo: ospite singolo, lingua sconosciuta diventa inglese', [p.ospiti[0].tipo, p.checkin]);
  ok(!letture.includes('tabella:comuni'), 'senza comuni nella richiesta la tabella dei comuni non si legge');
  r = await chiama({ a: 'salva', c: C('a'), gruppo: 'gruppo', lingua: 'it', ospiti: [capo(), familiare({ nome: 'Tre' }), familiare({ nome: 'Quattro' })] });
  p = pren('p1');
  ok(r.corpo.n === 3 && p.ospiti.map(o => o.tipo).join() === '18,20,20' && p.checkin.gruppo === 'gruppo', 'una seconda compilazione sostituisce la prima; gruppo: capogruppo e membri', p.ospiti.map(o => o.tipo));

  azzera();
  r = await chiama({ a: 'salva', c: C('a'), stato: 'cancellata', pagato: true, totale: 0, ospiti: [capo({ cognome: '<script>alert(1)</script> Prova', nome: 'Uno\u0000\n  Due', tipo: '20', puliziaFatta: true, id: 'x' })] });
  p = pren('p1');
  ok(r.stato === 200 && p.ospiti[0].cognome === 'script alert(1) /script Prova' && p.ospiti[0].nome === 'Uno Due' && p.ospiti[0].tipo === '16', 'niente segni di codice nei nomi, e il tipo non lo sceglie chi scrive', p.ospiti[0]);
  ok(Object.keys(p.ospiti[0]).sort().join() === 'cittadinanza,cognome,docLuogo,docNumero,docTipo,nascita,natoItalia,nome,sesso,statoNascita,tipo', 'si tengono solo i campi della schedina', Object.keys(p.ospiti[0]).sort());
  ok(p.stato === 'confermata' && p.pagato === false && p.totale === 240, 'chi scrive non può toccare stato, saldo o importo');

  azzera();
  const male = async (ospiti, atteso, titolo) => { const x = await chiama({ a: 'salva', c: C('a'), ospiti }); const campi = (x.corpo.errori || []).map(e => e.i + ':' + e.campi.join('+')).join(' '); ok(x.stato === 422 && x.corpo.motivo === 'dati' && campi.includes(atteso) && pren('p1').ospiti.length === 0, titolo, [x.stato, campi]); };
  await male([], 'ospiti', 'nessun ospite: rifiutato');
  await male(Array.from({ length: 13 }, () => capo()), 'troppi ospiti', 'più di dodici ospiti: rifiutato');
  await male([capo({ cittadinanza: { c: '999999999' } })], '0:cittadinanza', 'uno stato che non esiste: rifiutato');
  await male([capo({ cittadinanza: { c: '405023091' } })], '0:cittadinanza', 'un comune al posto della cittadinanza: rifiutato');
  await male([capo({ docTipo: 'FALSO' })], 'tipo di documento', 'un tipo di documento che non esiste: rifiutato');
  await male([capo({ docNumero: ' -- ' })], 'numero del documento', 'documento senza numero: rifiutato');
  await male([capo({ nascita: '1980-02-31' })], 'data di nascita', 'una data che non esiste: rifiutata');
  await male([capo({ nascita: g(40) })], 'data di nascita', 'una nascita nel futuro: rifiutata');
  await male([capo({ nascita: '1850-01-01' })], 'data di nascita', 'una nascita impossibile: rifiutata');
  await male([capo(), familiare({ sesso: '3' })], '1:sesso', 'l\'errore dice quale ospite e quale dato');
  await male([capo(), 'non un ospite'], '1:cognome', 'una voce che non è un ospite: rifiutata');
  await male([capo({ natoItalia: true, comuneNascita: { c: '100000216' } })], 'comune di nascita', 'uno stato al posto del comune: rifiutato');
  await male([familiare({ docTipo: 'IDENT', docNumero: 'AA123', docLuogo: { c: '405023091' }, comuneNascita: { c: '401001999' }, nascita: '1995-03-03' })], 'comune di nascita valido alla data di nascita', 'comune cessato prima della nascita: rifiutato');
  r = await chiama({ a: 'salva', c: C('a'), ospiti: [familiare({ docTipo: 'IDENT', docNumero: 'AA123', docLuogo: { c: '405023091' }, comuneNascita: { c: '401001999' }, nascita: '1985-03-03' })] });
  ok(r.stato === 200 && pren('p1').ospiti[0].comuneNascita.fine === '1990-01-01', 'comune cessato dopo la nascita: accettato, con la sua data di fine', r.stato);

  azzera();
  primaDiAggiornare = () => { const x = docs.find(d => d.id === 'p1'); x.data = { ...x.data, note: 'cambiata nel frattempo' }; x.v = 'altro'; };
  r = await chiama({ a: 'salva', c: C('a'), ospiti: [capo()] });
  p = pren('p1');
  ok(r.stato === 200 && p.note === 'cambiata nel frattempo' && p.ospiti.length === 1, 'se qualcuno salva nello stesso momento si rilegge e non si perde niente', [r.stato, p.note]);
  azzera();
  primaDiAggiornare = () => { const x = docs.find(d => d.id === 'p1'); x.data = { ...x.data, checkin: { ...x.data.checkin, controllato: ORA } }; x.v = 'altro'; };
  r = await chiama({ a: 'salva', c: C('a'), ospiti: [capo()] });
  ok(r.stato === 409 && r.corpo.motivo === 'controllato' && pren('p1').ospiti.length === 0, 'se nel frattempo i documenti sono stati controllati non si scrive più', [r.stato, r.corpo.motivo]);
  r = await chiama({ a: 'salva', c: C('d'), ospiti: [capo()] });
  ok(r.stato === 409 && pren('p4').ospiti[0].nome === 'QUATTRO', 'prenotazione già controllata: gli ospiti non si cambiano', r.stato);
  r = await chiama({ a: 'salva', c: C('e'), ospiti: [capo()] });
  ok(r.stato === 409 && r.corpo.motivo === 'inviato', 'prenotazione già inviata alla Polizia: non si cambia', r.corpo.motivo);
  r = await chiama({ a: 'salva', c: C('b'), ospiti: [capo()] });
  ok(r.stato === 404, 'prenotazione cancellata: non si scrive', r.stato);

  azzera();
  let ultimo = null; for (let i = 0; i < 21; i++) ultimo = await chiama({ a: 'salva', c: C('a'), ospiti: [capo()] });
  ok(ultimo.stato === 429 && ultimo.corpo.motivo === 'troppe', 'troppi salvataggi di fila sullo stesso codice: fermati', ultimo.stato);
  r = await chiama({ a: 'salva', c: C('a'), ospiti: [capo()] }, '2026-12-10T10:30:00.000Z');
  ok(r.stato === 200, 'dopo un\'ora si può di nuovo', r.stato);

  /* L'archivio vero: che cosa chiede al database. */
  const chiamate = [];
  const finto = risultato => { const q = { from: t => { chiamate.push(['from', t]); return q; }, select: s => { chiamate.push(['select', s]); return q; }, update: d => { chiamate.push(['update', Object.keys(d).join()]); return q; }, eq: (k, v) => { chiamate.push(['eq', k, v]); return q; }, in: (k, v) => { chiamate.push(['in', k, v.join()]); return q; }, like: (k, v) => { chiamate.push(['like', k, v]); return q; }, limit: x => { chiamate.push(['limit', x]); return q; }, maybeSingle: () => Promise.resolve(risultato), then: (a, b) => Promise.resolve(risultato).then(a, b) }; return q; };
  let a = mod.archivioSupabase(finto({ data: [{ id: 'p1', data: { x: 1 }, updated_at: 't1' }], error: null }));
  let t = await a.trova(C('a'));
  ok(t && t.id === 'p1' && t.versione === 't1' && JSON.stringify(chiamate) === JSON.stringify([['from', 'docs'], ['select', 'id,data,updated_at'], ['eq', 'coll', 'prenotazioni'], ['eq', 'data->checkin->>codice', C('a')], ['limit', 2]]), 'trova: cerca solo tra le prenotazioni, per codice', chiamate);
  a = mod.archivioSupabase(finto({ data: [{ id: 'p1', data: {}, updated_at: 't' }, { id: 'p9', data: {}, updated_at: 't' }], error: null }));
  ok(await a.trova(C('a')) === null, 'due prenotazioni con lo stesso codice: nessuna delle due');
  chiamate.length = 0;
  a = mod.archivioSupabase(finto({ data: [{ updated_at: 't2' }], error: null }));
  ok(await a.aggiorna('p1', { y: 2 }, 't1') === 't2' && chiamate.some(c => c[0] === 'eq' && c[1] === 'updated_at' && c[2] === 't1') && chiamate.some(c => c[0] === 'eq' && c[1] === 'coll' && c[2] === 'prenotazioni'), 'aggiorna: solo quella prenotazione, e solo se nessuno l\'ha cambiata', chiamate);
  a = mod.archivioSupabase(finto({ data: [], error: null }));
  ok(await a.aggiorna('p1', {}, 'vecchia') === null, 'aggiorna: versione vecchia, niente scrittura');
  a = mod.archivioSupabase(finto({ data: [{ id: 'comuni-10', data: { tipo: 'comuni', righe: ['c'] } }, { id: 'comuni-2', data: { tipo: 'comuni', righe: ['b'] } }, { id: 'comuni-0', data: { tipo: 'comuni', righe: ['a'] } }, { id: 'comuni-x', data: { tipo: 'altro', righe: ['z'] } }], error: null }));
  ok((await a.tabella('comuni')).join() === 'a,b,c', 'tabella: i pezzi nell\'ordine giusto', await a.tabella('comuni'));

  /* La porta: da dove si può chiamare e che cosa viene respinto prima ancora di guardare i dati. */
  const richiesta = (metodo, origine, corpo, altre) => new Request('https://esempio.invalid/functions/v1/checkin', { method: metodo, headers: { ...(origine ? { Origin: origine } : {}), 'Content-Type': 'application/json', ...(altre || {}) }, body: corpo });
  let x = await mod.servi(richiesta('OPTIONS', 'https://claudio33-star.github.io'));
  ok(x.status === 204 && x.headers.get('Access-Control-Allow-Origin') === 'https://claudio33-star.github.io' && /apikey/.test(x.headers.get('Access-Control-Allow-Headers')), 'il sito del gestionale può chiamare la funzione', [x.status, x.headers.get('Access-Control-Allow-Origin')]);
  x = await mod.servi(richiesta('OPTIONS', 'https://altro.example'));
  ok(x.headers.get('Access-Control-Allow-Origin') === null, 'un altro sito no', x.headers.get('Access-Control-Allow-Origin'));
  x = await mod.servi(richiesta('GET', 'https://claudio33-star.github.io'));
  ok(x.status === 405, 'solo richieste di tipo POST', x.status);
  x = await mod.servi(richiesta('POST', 'https://claudio33-star.github.io', 'questo non è JSON'));
  ok(x.status === 400 && x.headers.get('Cache-Control') === 'no-store', 'un corpo che non è una richiesta viene respinto', x.status);
  x = await mod.servi(richiesta('POST', 'https://claudio33-star.github.io', JSON.stringify({ a: 'salva', c: C('a'), ospiti: [{ cognome: 'x'.repeat(30000) }] })));
  ok(x.status === 413, 'un corpo troppo grande viene respinto senza elaborarlo', x.status);
  x = await mod.servi(richiesta('POST', 'https://claudio33-star.github.io', JSON.stringify({ a: 'apri', c: C('a') })));
  ok(x.status === 500 && (await x.json()).motivo === 'errore', 'senza configurazione del server: errore generico, nessun dettaglio', x.status);

  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  process.exit(fail ? 1 : 0);
})();
