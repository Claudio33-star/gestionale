// Prove della logica pura (date, conflitti, prezzi, tassa di soggiorno, schedine, lettura dei calendari).
// Legge il blocco <script id="logica"> dalla pagina costruita: prova quello che viene pubblicato.
// Uso: node test/logica.test.js   (prima: python3 build.py)
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
const m = html.match(/<script id="logica">([\s\S]*?)<\/script>/);
const G = new Function(m[1] + '; return G;')();
let fail = 0; const ok = (c, t) => { if (!c) { fail++; console.log('FAIL', t); } else console.log('ok  ', t); };

// date
ok(G.addDays('2026-12-30', 3) === '2027-01-02', 'addDays oltre fine anno');
ok(G.diffDays('2027-03-27', '2027-03-29') === 2, 'diffDays sul cambio ora legale');
ok(G.addMonths('2026-12-15', 1) === '2027-01-01', 'addMonths');
ok(G.itDate('2026-12-01') === '01/12/2026', 'itDate');

// conflitti
const tutte = [{ id: 'a', unitaId: 'u1', arrivo: '2026-12-10', partenza: '2026-12-13', stato: 'confermata' }, { id: 'c', unitaId: 'u1', arrivo: '2026-12-20', partenza: '2026-12-22', stato: 'cancellata' }];
ok(G.conflitto({ id: 'b', unitaId: 'u1', arrivo: '2026-12-13', partenza: '2026-12-15' }, tutte) === null, 'arrivo nel giorno di partenza: nessun conflitto');
ok(G.conflitto({ id: 'b', unitaId: 'u1', arrivo: '2026-12-12', partenza: '2026-12-15' }, tutte).id === 'a', 'sovrapposizione rilevata');
ok(G.conflitto({ id: 'b', unitaId: 'u2', arrivo: '2026-12-12', partenza: '2026-12-15' }, tutte) === null, 'altra unita: nessun conflitto');
ok(G.conflitto({ id: 'b', unitaId: 'u1', arrivo: '2026-12-20', partenza: '2026-12-21' }, tutte) === null, 'le cancellate non bloccano');
ok(G.conflitto({ id: 'a', unitaId: 'u1', arrivo: '2026-12-10', partenza: '2026-12-14' }, tutte) === null, 'modifica di se stessa');

// prezzi: 2026-12-04 e' venerdi
ok(G.dow('2026-12-04') === 5, 'venerdi');
const imp = { weekendPerc: 10, anticipoGiorni: 60, anticipoPerc: 20 };
const ev = [{ dal: '2026-12-05', al: '2026-12-08', perc: 40 }, { dal: '2026-12-05', al: '2026-12-06', perc: 25 }, { dal: '2027-01-10', al: '2027-01-20', perc: -15 }];
ok(G.prezzoNotte({ prezzoBase: 100 }, '2026-12-02', imp, ev, '2026-12-01') === 100, 'base');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2026-12-04', imp, ev, '2026-12-01') === 110, 'weekend +10%');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2026-12-05', imp, ev, '2026-12-01') === 154, 'sabato + evento (vale il piu alto)');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2027-01-12', imp, ev, '2026-12-01') === 85, 'bassa stagione -15%');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2027-03-03', imp, ev, '2026-12-01') === 120, 'date lontane +20%');
ok(G.prezzoNotte({ prezzoBase: 0 }, '2026-12-02', imp, ev, '2026-12-01') === 0, 'senza prezzo base');

// tassa
ok(G.tassa({ arrivo: '2026-12-01', partenza: '2026-12-08', adulti: 2, bambini: 1 }, { tassa: 3.5 }, { tassaMaxNotti: 5 }) === 35, 'tassa con tetto notti');
ok(G.tassa({ arrivo: '2026-12-01', partenza: '2026-12-03', adulti: 2 }, { tassa: 2 }, { tassaMaxNotti: 0 }) === 8, 'tassa senza tetto');
ok(G.tassa({ arrivo: '2026-12-01', partenza: '2026-12-03', adulti: 2 }, null, {}) === 0, 'tassa senza struttura');

// schedine (codici di fantasia, solo per provare il formato)
const capo = { tipo: '17', cognome: "D'Angelò-Müller", nome: 'José María', sesso: '1', nascita: '1985-03-09', natoItalia: true, comuneNascita: { c: '111111111', d: 'XXX', p: 'VR' }, cittadinanza: { c: '222222222' }, docTipo: 'ABCDE', docNumero: 'ca 123-45 xy', docLuogo: { c: '111111111' } };
const r = G.schedinaRiga(capo, '2026-12-01', 3, '222222222');
ok(r.ok && r.riga.length === 168, 'capofamiglia: 168 caratteri');
ok(r.riga.slice(0, 2) === '17' && r.riga.slice(2, 12) === '01/12/2026' && r.riga.slice(12, 14) === '03', 'tipo, arrivo, giorni');
ok(r.riga.slice(14, 64).trimEnd() === "D'ANGELO-MULLER" && r.riga.slice(14, 64).length === 50, 'cognome normalizzato a 50');
ok(r.riga.slice(64, 94).trimEnd() === 'JOSE MARIA', 'nome a 30');
ok(r.riga[94] === '1' && r.riga.slice(95, 105) === '09/03/1985', 'sesso e nascita');
ok(r.riga.slice(105, 114) === '111111111' && r.riga.slice(114, 116) === 'VR', 'comune e provincia');
ok(r.riga.slice(116, 125) === '222222222' && r.riga.slice(125, 134) === '222222222', 'stato nascita e cittadinanza');
ok(r.riga.slice(134, 139) === 'ABCDE' && r.riga.slice(139, 159).trimEnd() === 'CA12345XY' && r.riga.slice(159, 168) === '111111111', 'documento');
const fam = { tipo: '19', cognome: 'Rossi', nome: 'Anna', sesso: '2', nascita: '2015-07-01', natoItalia: false, statoNascita: { c: '333333333' }, cittadinanza: { c: '222222222' } };
const rf = G.schedinaRiga(fam, '2026-12-01', 45, '222222222');
ok(rf.ok && rf.riga.length === 168, 'familiare: 168 caratteri');
ok(rf.riga.slice(12, 14) === '30', 'giorni limitati a 30');
ok(rf.riga.slice(105, 116) === ' '.repeat(11), 'nato estero: comune e provincia vuoti');
ok(rf.riga.slice(116, 125) === '333333333', 'nato estero: stato');
ok(rf.riga.slice(134) === ' '.repeat(34), 'familiare: 34 spazi al posto del documento');
const inc = G.schedinaRiga({ tipo: '16', cognome: 'Bianchi' }, '2026-12-01', 1, '');
ok(!inc.ok && inc.errori.length >= 6, 'incompleta: ' + inc.errori.join(', '));

// tabelle
const comuni = 'Codice;Descrizione;Provincia;DataFineVal\n111111111;VERONA;VR;\n111111112;RE;VB;\n111111113;"FORLI\'";FC;31/12/1990';
const tc = G.leggiTabella('comuni.csv', comuni);
ok(tc.tipo === 'comuni' && tc.righe.length === 3 && tc.righe[0].join('|') === '111111111|VERONA|VR', 'comuni');
ok(tc.righe[1].join('|') === '111111112|RE|VB', 'comune di due lettere');
ok(tc.righe[2][1] === "FORLI'", 'virgolette tolte');
ok(tc.righe[0].length === 3 && tc.righe[2].join('|') === "111111113|FORLI'|FC|1990-12-31", 'comune cessato: la data di fine validità diventa la quarta voce');
const ts = G.leggiTabella('tabella.txt', '100000001,AAA\n100000002,BBB\n100000003,CCC');
ok(ts.tipo === 'stati' && ts.righe.length === 3, 'stati riconosciuti dal contenuto');
const td = G.leggiTabella('documenti.csv', 'Codice;Descrizione\nABCDE;DOCUMENTO DI PROVA\nFGHIJ;ALTRO');
ok(td.tipo === 'documenti' && td.righe.length === 2 && td.righe[1][0] === 'FGHIJ', 'documenti');
ok(G.leggiTabella('tipi_alloggiato.csv', '16;OSPITE SINGOLO').tipo === 'tipi', 'tipi alloggiato ignorati');
ok(G.leggiTabella('boh.csv', 'ciao;mondo') === null, 'file non riconosciuto');
// il formato vero dei file del portale Alloggiati Web (5 dicembre 2026): virgole, intestazione, a capo di Windows, data di fine validità
const cu = G.leggiTabella('COMUNI.csv', 'Codice,Descrizione,Provincia,DataFineVal\r\n405028001,ABANO TERME,PD,\r\n403015699,ABBADIA CERRETO,MI,05/03/1992 00:00:00\r\n403098001,ABBADIA CERRETO,LO,\r\n');
ok(cu.tipo === 'comuni' && cu.righe.map(r => r.join('|')).join(' ') === '405028001|ABANO TERME|PD 403015699|ABBADIA CERRETO|MI|1992-03-05 403098001|ABBADIA CERRETO|LO', 'comuni nel formato ufficiale, con la data di fine dei cessati');
const statiUff = 'Codice,Descrizione,Provincia,DataFineVal\r\n100000100,ITALIA,ES,\r\n100000201,ALBANIA,ES,\r\n999999998,STATO DI PROVA,ES,01/01/1993 00:00:00\r\n';
const su = G.leggiTabella('STATI.csv', statiUff);
ok(su.tipo === 'stati' && su.righe.map(r => r.join('|')).join(' ') === '100000100|ITALIA| 100000201|ALBANIA| 999999998|STATO DI PROVA||1993-01-01', 'stati nel formato ufficiale: la sigla ES non diventa una provincia, i cessati hanno la data');
ok(G.leggiTabella('Download.ashx', statiUff).tipo === 'stati' && G.leggiTabella('Download.ashx', 'Codice,Descrizione,Provincia,DataFineVal\r\n405028001,ABANO TERME,PD,\r\n405023091,VERONA,VR,\r\n').tipo === 'comuni', 'formato ufficiale riconosciuto anche se il file ha un nome qualsiasi');
const du = G.leggiTabella('DOCUMENTI.csv', "Codice,Descrizione\r\nIDENT,CARTA DI IDENTITA'\r\nPASOR,PASSAPORTO ORDINARIO\r\n");
ok(du.tipo === 'documenti' && du.righe.map(r => r.join('|')).join(' ') === "IDENT|CARTA DI IDENTITA'| PASOR|PASSAPORTO ORDINARIO|", 'documenti nel formato ufficiale');
ok(G.leggiTabella('TIPO_ALLOGGIATO.csv', 'Codice,Descrizione\r\n16,OSPITE SINGOLO\r\n17,CAPO FAMIGLIA\r\n').tipo === 'tipi', 'tipi alloggiato nel formato ufficiale: ignorati');
const vera = G.schedinaRiga({ tipo: '16', cognome: 'Prova', nome: 'Uno', sesso: '1', nascita: '1980-05-17', comuneNascita: { c: '405023091', d: 'VERONA', p: 'VR' }, cittadinanza: { c: '100000100', d: 'ITALIA' }, docTipo: 'IDELE', docNumero: 'CA00000AA', docLuogo: { c: '405023091', d: 'VERONA', p: 'VR' } }, '2026-12-05', 2, '100000100');
ok(vera.ok && vera.riga.slice(105, 134) === '405023091VR100000100100000100' && vera.riga.slice(134, 139) === 'IDELE', 'schedina con i codici veri di Verona e dell\'Italia');
// un comune o uno stato cessato vale solo per chi è nato entro la data di fine validità
const natoA = (nascita, extra) => G.schedinaRiga({ tipo: '19', cognome: 'Prova', nome: 'Due', sesso: '2', nascita, comuneNascita: { c: '403015699', d: 'ABBADIA CERRETO', p: 'MI', fine: '1992-03-05' }, cittadinanza: { c: '100000100', d: 'ITALIA' }, ...extra }, '2026-12-05', 1, '100000100');
ok(natoA('1992-03-05').ok && natoA('1980-01-01').riga.slice(105, 116) === '403015699MI', 'comune cessato: valido per chi è nato entro la data di fine, giorno compreso');
ok(!natoA('1992-03-06').ok && natoA('1992-03-06').errori.join() === 'comune di nascita valido alla data di nascita', 'comune cessato: non valido per chi è nato dopo');
const estero = natoA('1995-01-01', { natoItalia: false, statoNascita: { c: '999999998', d: 'STATO DI PROVA', p: '', fine: '1993-01-01' } });
ok(!estero.ok && estero.errori.join() === 'stato di nascita valido alla data di nascita' && natoA('1990-01-01', { natoItalia: false, statoNascita: { c: '999999998', d: 'STATO DI PROVA', p: '', fine: '1993-01-01' } }).ok, 'stato cessato: stessa regola');

// calendari iCal
ok(G.linkValido('https://ical.booking.com/v1/export?t=abc', 'booking') && !G.linkValido('http://ical.booking.com/x', 'booking'), 'link Booking: solo https');
ok(!G.linkValido('https://booking.com.evil.io/x', 'booking') && !G.linkValido('file:///etc/passwd', 'booking') && !G.linkValido('-o /tmp/x', 'airbnb'), 'link falsi rifiutati');
ok(G.linkValido('https://www.airbnb.it/calendar/ical/123.ics?s=abc', 'airbnb') && G.linkValido('https://www.airbnb.com/calendar/ical/1.ics', 'airbnb') && !G.linkValido('https://airbnb.evil.example.com.io.net.org/x', 'airbnb'), 'link Airbnb');
const ics = ['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','DTEND;VALUE=DATE:20261213','DTSTART;VALUE=DATE:20261210','UID:aaa@airbnb.com','DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/',' details/HMTEST1234\\nPhone Number (Last 4 Digits): 9876','SUMMARY:Reserved','END:VEVENT','BEGIN:VEVENT','DTSTART;VALUE=DATE:20261220','DTEND;VALUE=DATE:20261222','SUMMARY:Airbnb (Not available)','UID:bbb@airbnb.com','END:VEVENT','BEGIN:VEVENT','DTSTART;VALUE=DATE:20261101','DTEND;VALUE=DATE:20261103','SUMMARY:Reserved','UID:ccc','END:VEVENT','END:VCALENDAR'].join('\r\n');
const evs = G.leggiIcs(ics);
ok(evs.length === 3 && evs[0].dal === '2026-12-10' && evs[0].al === '2026-12-13' && evs[0].titolo === 'Reserved', 'lettura eventi');
ok(/details\/HMTEST1234/.test(evs[0].descr), 'righe spezzate ricomposte');
ok(G.leggiIcs('<html>login</html>') === null, 'pagina che non e un calendario');
const ORA = '2026-12-01T20:00:00.000Z';
let pl = G.pianoSync('u1', 'airbnb', evs, [], '2026-12-01', ORA);
ok(pl.crea.length === 1 && pl.crea[0].id === 'ic-airbnb-u1-2026-12-10-2026-12-13', 'crea solo la prenotazione futura, non i blocchi ne il passato');
ok(pl.crea[0].doc.referente === 'Airbnb HMTEST1234' && /9876/.test(pl.crea[0].doc.note) && pl.crea[0].doc.sync.daCompletare, 'codice e telefono presi dalla descrizione');
const creata = { ...pl.crea[0].doc, id: pl.crea[0].id };
pl = G.pianoSync('u1', 'airbnb', evs, [creata], '2026-12-01', ORA);
ok(pl.crea.length === 0 && pl.annulla.length === 0, 'seconda passata: nessun doppione');
const book = G.leggiIcs('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261210\nDTEND;VALUE=DATE:20261213\nSUMMARY:CLOSED - Not available\nEND:VEVENT\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261215\nDTEND;VALUE=DATE:20261218\nSUMMARY:CLOSED - Not available\nEND:VEVENT\nEND:VCALENDAR');
pl = G.pianoSync('u1', 'booking', book, [creata], '2026-12-01', ORA);
ok(pl.crea.length === 1 && pl.saltati === 1 && pl.crea[0].doc.referente === 'Occupata su Booking' && pl.crea[0].doc.arrivo === '2026-12-15', 'eco tra portali saltata, la nuova creata');
const manuale = { id: 'm1', unitaId: 'u1', arrivo: '2026-12-14', partenza: '2026-12-19', stato: 'confermata' };
pl = G.pianoSync('u1', 'booking', book, [creata, manuale], '2026-12-01', ORA);
ok(pl.crea.length === 0 && pl.saltati === 2, 'chiusura dentro una prenotazione inserita a mano: saltata');
pl = G.pianoSync('u1', 'booking', book, [{ id: 'm2', unitaId: 'u1', arrivo: '2026-12-16', partenza: '2026-12-20', stato: 'confermata' }], '2026-12-01', ORA);
ok(pl.crea.length === 2 && pl.sovrapposte === 1, 'sovrapposizione parziale segnalata');
const b2 = { id: 'ic-booking-u1-2026-12-15-2026-12-18', unitaId: 'u1', arrivo: '2026-12-15', partenza: '2026-12-18', stato: 'confermata', sync: { canale: 'booking', auto: true, dal: '2026-12-15', al: '2026-12-18' } };
const soloPrima = G.leggiIcs('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261210\nDTEND;VALUE=DATE:20261213\nSUMMARY:CLOSED\nEND:VEVENT\nEND:VCALENDAR');
pl = G.pianoSync('u1', 'booking', soloPrima, [creata, b2], '2026-12-01', ORA);
ok(pl.annulla.length === 1 && pl.annulla[0] === b2.id, 'sparita dal calendario: da annullare');
pl = G.pianoSync('u1', 'booking', soloPrima, [creata, { ...b2, partenza: '2026-12-19' }], '2026-12-01', ORA);
ok(pl.annulla.length === 0, 'date cambiate a mano: non la tocco');
pl = G.pianoSync('u1', 'booking', soloPrima, [creata, { ...b2, arrivo: '2026-11-30', sync: { ...b2.sync, dal: '2026-11-30' } }], '2026-12-01', ORA);
ok(pl.annulla.length === 0, 'ospite gia arrivato: non la tocco');
const b3 = { ...b2, id: 'ic-booking-u1-2026-12-22-2026-12-24', arrivo: '2026-12-22', partenza: '2026-12-24', sync: { canale: 'booking', auto: true, dal: '2026-12-22', al: '2026-12-24' } };
pl = G.pianoSync('u1', 'booking', G.leggiIcs('BEGIN:VCALENDAR\nEND:VCALENDAR'), [b2, b3], '2026-12-01', ORA);
ok(pl.annulla.length === 0 && pl.avviso, 'calendario vuoto: nessun annullamento di massa');
pl = G.pianoSync('u1', 'booking', book, [{ ...b2, stato: 'cancellata', sync: { ...b2.sync, sparita: '2026-12-01' } }], '2026-12-01', ORA);
ok(pl.ripristina.length === 1 && pl.crea.length === 1, 'riappare nel calendario: ripristinata');
pl = G.pianoSync('u1', 'booking', book, [{ ...b2, stato: 'cancellata' }], '2026-12-01', ORA);
ok(pl.ripristina.length === 0 && pl.crea.length === 1, 'cancellata a mano dall utente: non la riapro');

// Booking unisce in un blocco solo le prenotazioni attaccate e ogni giorno toglie le notti passate: si ragiona per notti
const blocco = (dal, al) => ({ dal, al, titolo: 'CLOSED - Not available', uid: 'x' });
const daPortale = (id, canale, arrivo, partenza) => ({ id, unitaId: 'u1', arrivo, partenza, stato: 'confermata', canale, sync: { canale, auto: true, dal: arrivo, al: partenza } });
const prima = { ...daPortale('ic-booking-u1-2026-12-07-2026-12-12', 'booking', '2026-12-07', '2026-12-09') }, seconda = daPortale('x9', 'booking', '2026-12-09', '2026-12-12');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-07', '2026-12-12')], [prima, seconda], '2026-12-01', ORA);
ok(pl.crea.length === 0 && pl.annulla.length === 0 && pl.saltati === 1, 'blocco unico coperto da due prenotazioni di seguito: nessun doppione');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-08', '2026-12-12')], [prima, seconda], '2026-12-08', ORA);
ok(pl.crea.length === 0 && pl.annulla.length === 0, 'blocco accorciato perche le prime notti sono passate: nessun doppione');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-07', '2026-12-14')], [prima, seconda], '2026-12-01', ORA);
ok(pl.crea.length === 1 && pl.crea[0].id === 'ic-booking-u1-2026-12-12-2026-12-14' && pl.crea[0].doc.arrivo === '2026-12-12' && pl.crea[0].doc.sync.dal === '2026-12-12' && pl.annulla.length === 0 && pl.sovrapposte === 1, 'prenotazione nuova attaccata a un blocco: scheda solo per le notti nuove, le altre restano');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-07', '2026-12-09')], [prima, seconda], '2026-12-01', ORA);
ok(pl.crea.length === 0 && pl.annulla.join() === 'x9', 'una delle due prenotazioni del blocco sparisce: annullata solo quella');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-07', '2026-12-11')], [prima, seconda], '2026-12-01', ORA);
ok(pl.crea.length === 0 && pl.annulla.length === 0, 'soggiorno accorciato sul portale: restano notti occupate, non annullo');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-09', '2026-12-12')], [{ ...seconda, stato: 'cancellata', sync: { ...seconda.sync, sparita: '2026-12-01' } }], '2026-12-01', ORA);
ok(pl.ripristina.join() === 'x9' && pl.crea.length === 0, 'riappare una prenotazione annullata che ha un identificativo suo: ripristinata, non doppiata');
pl = G.pianoSync('u1', 'booking', [blocco('2026-12-10', '2026-12-13'), blocco('2026-12-15', '2026-12-18')], [{ id: 'm3', unitaId: 'u1', arrivo: '2026-12-16', partenza: '2026-12-20', stato: 'confermata' }], '2026-12-01', ORA);
ok(pl.crea.length === 2 && pl.crea[1].doc.arrivo === '2026-12-15' && pl.crea[1].doc.partenza === '2026-12-16', 'blocco coperto solo in parte: scheda per la sola notte scoperta');
const suAirbnb = daPortale('ic-airbnb-u1-2026-12-20-2026-12-22', 'airbnb', '2026-12-20', '2026-12-22');
pl = G.pianoSync('u1', 'airbnb', evs, [creata, suAirbnb], '2026-12-01', ORA);
ok(pl.annulla.join() === suAirbnb.id && pl.crea.length === 0, 'Airbnb: prenotazione sparita, le notti ora sono solo bloccate: annullata lo stesso');

// dati reali: chiusura di fine calendario su Booking e blocco lungo su Airbnb
const reali = G.leggiIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261205\r\nDTEND;VALUE=DATE:20261206\r\nSUMMARY:CLOSED - Not available\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20271001\r\nDTEND;VALUE=DATE:20271005\r\nSUMMARY:CLOSED - Not available\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20280327\r\nDTEND;VALUE=DATE:20280601\r\nSUMMARY:CLOSED - Not available\r\nEND:VEVENT\r\nEND:VCALENDAR');
pl = G.pianoSync('u9', 'booking', reali, [], '2026-12-01', ORA);
ok(pl.crea.length === 2 && pl.ignorati === 1 && pl.crea[1].doc.arrivo === '2027-10-01', 'chiusura di fine calendario ignorata, prenotazione lontana tenuta');
console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
process.exit(fail ? 1 : 0);
