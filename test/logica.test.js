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
ok(G.prezzoNotte({ prezzoBase: 100 }, '2026-12-05', imp, ev, '2026-12-01') === 140, 'sabato dentro un evento: vale l\'aumento piu alto, non la somma');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2026-12-05', { weekendPerc: 50 }, ev, '2026-12-01') === 150, 'sabato dentro un evento piu debole: vale il fine settimana');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2027-01-12', imp, ev, '2026-12-01') === 85, 'bassa stagione -15%');
ok(G.prezzoNotte({ prezzoBase: 100 }, '2027-03-03', imp, ev, '2026-12-01') === 120, 'date lontane +20%');
ok(G.prezzoNotte({ prezzoBase: 0 }, '2026-12-02', imp, ev, '2026-12-01') === 0, 'senza prezzo base');

// prezzo consigliato: ogni regola e' una percentuale, e i passi spiegano la cifra
const regole = { mesi: [0, 8, 20, 40, 45, 50, 50, 50, 50, 30, 5, 10], weekendPerc: 30, anticipoGiorni: 120, anticipoPerc: 15, ultimoGiorni: 7, ultimoSconto: 10, occSoglia: 60, occPerc: 10, livello: 0, arrotonda: 5 };
const cam = { prezzoBase: 90 }, og = '2026-12-07', pd = (u, data, r, e, occ) => G.prezzoDettaglio(u, data, r || regole, e || [], og, occ);
ok(pd(cam, '2027-01-13').prezzo === 90 && pd(cam, '2027-01-13').passi.length === 0, 'prezzo: feriale di gennaio, resta il prezzo base');
ok(pd(cam, '2027-01-15').prezzo === 115 && pd(cam, '2027-01-15').passi[0].t === 'Venerdì' && pd(cam, '2027-01-16').passi[0].t === 'Sabato', 'prezzo: venerdi e sabato +30%, arrotondato a 5 euro');
ok(pd(cam, '2027-03-03').prezzo === 110 && pd(cam, '2027-03-03').passi[0].t === 'Marzo' && pd(cam, '2027-03-03').passi[0].perc === 20, 'prezzo: il mese alza il prezzo base');
ok(pd(cam, '2027-06-16').prezzo === 155 && pd(cam, '2027-06-16').passi.map(x => x.t).join('|') === 'Giugno|Data lontana, oltre 120 giorni', 'prezzo: oltre i 120 giorni la data lontana vale di piu', pd(cam, '2027-06-16'));
ok(pd(cam, '2026-12-10').prezzo === 90 && pd(cam, '2026-12-10').passi.map(x => x.perc).join() === '10,-10' && pd(cam, '2026-12-07').passi[1].t === 'Notte di oggi ancora libera' && pd(cam, '2026-12-15').passi.length === 1, 'prezzo: negli ultimi 7 giorni la notte ancora libera scende', pd(cam, '2026-12-10'));
ok(pd(cam, '2026-12-06').passi.length === 1, 'prezzo: una notte gia passata non prende lo sconto degli ultimi giorni');
ok(pd(cam, '2027-01-13', null, null, { altre: 4, vendute: 3 }).prezzo === 100 && pd(cam, '2027-01-13', null, null, { altre: 4, vendute: 2 }).prezzo === 90 && pd(cam, '2027-01-13', null, null, { altre: 0, vendute: 0 }).prezzo === 90
  && pd(cam, '2027-01-13', null, null, { altre: 4, vendute: 3 }).passi[0].t === 'Altri alloggi già venduti: 3 su 4', 'prezzo: quando gli altri alloggi sono quasi tutti venduti l\'ultimo vale di piu');
ok(pd(cam, '2026-12-10', null, null, { altre: 4, vendute: 3 }).prezzo === 110 && pd(cam, '2026-12-10', null, null, { altre: 4, vendute: 3 }).passi.map(x => x.perc).join() === '10,10' && pd(cam, '2026-12-10', null, null, { altre: 4, vendute: 1 }).prezzo === 90, 'prezzo: se gli altri alloggi sono quasi tutti venduti lo sconto degli ultimi giorni non scatta');
ok(pd(cam, '2027-01-13', { ...regole, livello: -10 }).prezzo === 80 && pd(cam, '2027-01-13', { ...regole, livello: -10, arrotonda: 1 }).prezzo === 81, 'prezzo: livello generale e arrotondamento');
ok(pd({ prezzoBase: 90, prezzoMinimo: 85 }, '2026-12-08', { ...regole, mesi: [] }).prezzo === 85 && pd({ prezzoBase: 90, prezzoMinimo: 85 }, '2026-12-08', { ...regole, mesi: [] }).limite === 'min'
  && pd({ prezzoBase: 90, prezzoMassimo: 100 }, '2027-01-15').prezzo === 100 && pd({ prezzoBase: 90, prezzoMassimo: 100 }, '2027-01-15').limite === 'max', 'prezzo: non scende sotto il minimo e non sale sopra il massimo');
const fissa = { prezzoBase: 90, prezziFissi: { '2027-01-15': 150 } };
ok(pd(fissa, '2027-01-15').prezzo === 150 && pd(fissa, '2027-01-15').fisso && pd(fissa, '2027-01-15').calcolato === 115 && pd(fissa, '2027-01-16').prezzo === 115 && !pd(fissa, '2027-01-16').fisso
  && pd({ prezziFissi: { '2027-01-15': 150 } }, '2027-01-15').prezzo === 150, 'prezzo: quello fissato a mano vince, solo per quella notte');
const sconto = [{ nome: 'Lavori in strada', dal: '2027-01-10', al: '2027-01-20', perc: -15 }];
ok(pd(cam, '2027-01-15', null, sconto).prezzo === 100 && pd(cam, '2027-01-15', null, sconto).passi.map(x => x.t).join('|') === 'Venerdì|Lavori in strada', 'prezzo: un periodo scontato si applica anche nel fine settimana');
ok(pd(cam, '2027-01-15', { weekendPerc: -10 }).prezzo === 81 && pd(cam, '2027-01-15', { weekendPerc: -10 }, [{ nome: 'Fiera', dal: '2027-01-15', al: '2027-01-15', perc: 20 }]).prezzo === 108, 'prezzo: anche un fine settimana che vale meno e un evento che vale di piu');
ok(pd(cam, '2027-01-13', {}).prezzo === 90 && pd({ prezzoBase: 0 }, '2027-01-13').prezzo === 0 && pd(null, '2027-01-13').prezzo === 0 && G.prezzoNotte(cam, '2027-01-15', regole, [], og) === 115, 'prezzo: senza regole resta il base, senza base resta zero');
ok(G.chiusura({ referente: 'Chiusa su Booking' }) && G.chiusura({ referente: ' doppione' }) && !G.chiusura({ referente: 'PROVA Uno' }) && !G.chiusura({}), 'una data chiusa a mano non e\' una vendita');
// Confronto con i portali: quando il prezzo consigliato e quello caricato sul portale sono abbastanza diversi da proporre un cambio
const cf = (c, n, s) => G.confrontaPrezzo(c, n, s).stato;
ok(cf(145, [120, 1]) === 'su' && cf(100, [120, 1]) === 'giu' && G.confrontaPrezzo(145, [120, 1]).diff === 25 && Math.round(G.confrontaPrezzo(145, [120, 1]).perc) === 21 && G.confrontaPrezzo(145, [120, 1]).portale === 120, 'confronto: consigliato piu alto si alza, piu basso si abbassa');
ok(cf(123, [120, 1]) === 'pari' && cf(124, [120, 1]) === 'pari' && cf(126, [120, 1]) === 'su' && cf(1050, [1000, 1]) === 'su' && cf(1040, [1000, 1]) === 'pari' && cf(44, [40, 1]) === 'pari' && cf(46, [40, 1]) === 'su', 'confronto: una differenza sotto i 5 euro o sotto il 5% non merita un cambio');
ok(cf(145, [120, 0]) === 'chiusa' && cf(145, [0, 0]) === 'chiusa' && G.confrontaPrezzo(145, [120, 0]).portale === 120, 'confronto: una notte chiusa sul portale resta chiusa, non si propone niente');
ok(cf(145, null) === 'ignota' && cf(145, undefined) === 'ignota' && cf(145, [0, 1]) === 'ignota' && cf(0, [120, 1]) === 'ignota', 'confronto: senza un prezzo da una delle due parti non si propone niente');
ok(cf(126, [120, 1], { perc: 10, euro: 5 }) === 'pari' && cf(121, [120, 1], { perc: 0, euro: 0 }) === 'su', 'confronto: le soglie si possono cambiare');
const cp = G.cambiProposti([{ data: '2027-01-12', da: 90, a: 100 }, { data: '2027-01-13', da: 90, a: 100 }, { data: '2027-01-14', da: 90, a: 100 }, { data: '2027-01-15', da: 116, a: 130 }, { data: '2027-01-17', da: 90, a: 100 }, { data: '2027-01-18', da: 90, a: 100 }]);
ok(cp.length === 3 && cp[0].dal === '2027-01-12' && cp[0].al === '2027-01-14' && cp[0].da === 90 && cp[0].a === 100 && cp[1].dal === '2027-01-15' && cp[1].al === '2027-01-15' && cp[2].dal === '2027-01-17' && cp[2].al === '2027-01-18' && G.cambiProposti([]).length === 0, 'confronto: le notti di fila con lo stesso cambio diventano una riga sola', cp);
// Il punto di partenza per Verona: mesi, fine settimana ed eventi danno cifre sensate e in ordine
const V = G.PREZZI_VERONA, pv = (base, data) => G.prezzoNotte({ prezzoBase: base }, data, V.regole, V.eventi, og);
ok(V.regole.mesi.length === 12 && V.eventi.length >= 10 && V.eventi.every(e => e.nome && /^\d{4}-\d{2}-\d{2}$/.test(e.dal) && /^\d{4}-\d{2}-\d{2}$/.test(e.al) && e.dal <= e.al && e.perc > 0), 'Verona: regole ed eventi di partenza ben formati');
ok(pv(90, '2027-01-13') === 90 && pv(90, '2027-01-15') === 115 && pv(90, '2027-02-10') === 95 && pv(90, '2027-03-03') === 110 && pv(90, '2027-03-05') === 140, 'Verona: gennaio-marzo vicini ai prezzi di riferimento', [pv(90, '2027-01-13'), pv(90, '2027-01-15'), pv(90, '2027-02-10'), pv(90, '2027-03-03'), pv(90, '2027-03-05')]);
ok(pv(110, '2027-04-12') >= 450 && pv(110, '2027-04-12') <= 490 && pv(110, '2027-04-10') === pv(110, '2027-04-12') && pv(110, '2027-04-09') < pv(110, '2027-04-10') && pv(110, '2027-04-14') < pv(110, '2027-04-09'), 'Verona: Vinitaly nell\'intervallo di riferimento, il sabato non raddoppia', [pv(110, '2027-04-09'), pv(110, '2027-04-10'), pv(110, '2027-04-12'), pv(110, '2027-04-14')]);
ok(pv(90, '2026-12-31') > pv(90, '2026-12-29') && pv(90, '2027-01-22') > pv(90, '2027-01-15') && pv(90, '2027-09-28') > pv(90, '2027-09-21') && pv(90, '2027-07-14') > pv(90, '2027-03-10'), 'Verona: Capodanno, fiere ed estate valgono piu dei giorni normali');
// Le feste ricalcano i prezzi di riferimento del proprietario (una camera da 90 euro, letta su Booking a dicembre 2026)
const feste = { '2026-12-24': 130, '2026-12-25': 130, '2026-12-26': 130, '2026-12-27': 90, '2026-12-28': 105, '2026-12-30': 120, '2026-12-31': 180, '2027-01-01': 155, '2027-01-02': 135, '2027-01-03': 105, '2027-01-04': 115, '2027-01-05': 145, '2027-01-06': 90, '2027-02-12': 145, '2027-02-13': 145, '2027-02-14': 125, '2027-03-26': 190, '2027-03-27': 190, '2027-03-28': 190, '2027-03-29': 110 };
ok(Object.keys(feste).every(g => pv(90, g) === feste[g]), 'Verona: Natale, Capodanno, Epifania, San Valentino e Pasqua ricalcano i prezzi di riferimento', Object.keys(feste).map(g => g + ' ' + pv(90, g)));
const d31 = G.prezzoDettaglio({ prezzoBase: 90 }, '2026-12-31', V.regole, V.eventi, og), d01 = G.prezzoDettaglio({ prezzoBase: 90 }, '2027-01-01', V.regole, V.eventi, og);
ok(d31.passi.length === 1 && d31.passi[0].t === 'Notte di San Silvestro' && d31.passi[0].perc === 100 && d01.passi.length === 1 && d01.passi[0].t === 'Primo dell\'anno' && d01.passi[0].perc === 70, 'Verona: dove due feste si sovrappongono vale la piu alta, non la somma, e la spiegazione nomina quella', [d31.passi, d01.passi]);
const chiaviEventi = V.eventi.map(e => e.nome + '|' + e.dal);
ok(new Set(chiaviEventi).size === chiaviEventi.length && ['Capodanno|2026-12-30', 'Epifania|2027-01-02', 'San Valentino|2027-02-12', 'Pasqua|2027-03-26', 'Capodanno|2027-12-30'].every(k => chiaviEventi.includes(k)), 'Verona: ogni evento ha nome e inizio suoi, e quelli delle versioni precedenti ci sono ancora (il pulsante non li aggiunge due volte)', chiaviEventi);

// password dimenticata: che cosa c'e nell'indirizzo che la persona incolla (chiavi di fantasia)
const lr = G.linkRecupero;
ok(JSON.stringify(lr(' http://localhost:3000/#access_token=AAA.BBB&expires_at=1&expires_in=3600&refresh_token=RRR&token_type=bearer&type=recovery ')) === JSON.stringify({ tipo: 'sessione', accesso: 'AAA.BBB', rinnovo: 'RRR' }) && lr('localhost:3000/#access_token=AAA&refresh_token=RRR').tipo === 'sessione' && lr('access_token=AAA&refresh_token=RRR&type=recovery').accesso === 'AAA', 'recupero: l\'indirizzo della pagina non caricata porta le due chiavi, anche copiato a meta', lr('localhost:3000/#access_token=AAA&refresh_token=RRR'));
ok(lr('http://localhost:3000/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired').tipo === 'scaduto' && lr('http://localhost:3000/?error=access_denied&error_code=otp_expired#error=access_denied').tipo === 'scaduto', 'recupero: un link gia usato o scaduto viene riconosciuto');
ok(JSON.stringify(lr('https://prova.supabase.co/auth/v1/verify?token=GGG&type=recovery&redirect_to=http://localhost:3000')) === JSON.stringify({ tipo: 'link', token: 'GGG' }) && lr('https://prova.supabase.co/auth/v1/verify?token=GGG&type=signup&redirect_to=x') === null, 'recupero: il link dell\'email non ancora aperto porta il suo gettone, e solo se e di recupero');
ok(lr('') === null && lr('ciao') === null && lr('https://example.com/gestionale/#oggi') === null && lr('http://localhost:3000/#access_token=AAA') === null && lr(null) === null, 'recupero: tutto il resto non viene preso per buono');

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
// Risposte agli ospiti: lingua e argomenti del messaggio, risposta composta con i dati della prenotazione e della casa
const R = G.risposte;
ok(R.lingua('Hello, what time can we check in? We will arrive by car.') === 'en' && R.lingua('Guten Tag, wir kommen um 22 Uhr an. Gibt es einen Parkplatz?') === 'de' && R.lingua('Bonjour, est-ce possible de laisser nos bagages le matin ?') === 'fr'
  && R.lingua('Hola, ¿podemos llegar a las 23:00? Gracias') === 'es' && R.lingua('Buongiorno, a che ora possiamo arrivare?') === 'it' && R.lingua('ok 123') === '', 'risposte: lingua riconosciuta in cinque lingue, vuota se non si capisce');
ok(R.argomenti('Can we have a late check-out?').join() === 'partenza' && R.argomenti('Possiamo lasciare le valigie la mattina prima del check-in?')[0] === 'anticipo' && R.argomenti('How much is the city tax?').join() === 'tassa'
  && R.argomenti('Guten Tag, wir kommen erst um 22 Uhr an').join() === 'tardi' && R.argomenti('Is breakfast included? And the wifi?').sort().join() === 'colazione,wifi' && R.argomenti('xyz').length === 0, 'risposte: argomenti riconosciuti, nessuno se il messaggio parla d\'altro');
// Messaggi tipici, inventati: [lingua, argomenti attesi (il primo, oppure tutti se sono più d'uno), testo]
const messaggi = [
 ['it', 'tardi', 'Buonasera, arriveremo verso le 23, è un problema?'],
 ['en', 'anticipo', 'Hi! Is it possible to leave our bags before check-in? We land at 9am.'],
 ['de', 'anticipo', 'Hallo, können wir früher einchecken?'],
 ['fr', 'parcheggio', 'Bonjour, y a-t-il un parking à proximité ? Nous arrivons en voiture.'],
 ['es', 'partenza', 'Hola, ¿a qué hora es el check-out? ¿Podemos salir más tarde?'],
 ['en', 'wifi', "What's the wifi password?"],
 ['en', 'tassa', 'Do we need to pay anything on arrival? City tax?'],
 ['en', 'documenti', 'Do you need our passports?'],
 ['en', 'colazione', 'Is breakfast included?'],
 ['en', 'grazie', 'Thank you for everything, we had a great stay!'],
 ['it', '', "Buongiorno, c'è l'ascensore?"],
 ['de', 'anticipo', 'Wir kommen mit dem Zug um 14 Uhr an, können wir das Gepäck abstellen?'],
 ['', '', 'Hallo, hoe laat kunnen we inchecken?'],
 ['it', '', 'ok grazie'],
 ['it', 'arrivo', 'A che ora si può fare il check-in?'],
 ['it', 'parcheggio', 'Salve, arriviamo in macchina, dove possiamo parcheggiare?'],
 ['it', 'tassa', 'La tassa di soggiorno è compresa?'],
 ['it', 'partenza', 'Possiamo lasciare la camera un po più tardi, verso le 12?'],
 ['it', 'anticipo', 'Arriviamo la mattina presto, possiamo lasciare le valigie?'],
 ['en', 'arrivo', 'Hello, how does the check-in work? Where do we get the keys?'],
 ['en', 'tardi', 'Our flight lands at 22:30 so we will be there around midnight, is late check in ok?'],
 ['en', 'partenza', 'Could we check out a bit later, around 1pm?'],
 ['en', 'parcheggio', 'Hi, we are coming by car. Where can we park?'],
 ['de', 'tassa', 'Ist die Kurtaxe im Preis enthalten?'],
 ['de', 'colazione', 'Guten Tag, gibt es Frühstück?'],
 ['de', 'wifi', 'Wie lautet das WLAN Passwort?'],
 ['de', 'partenza', 'Bis wann müssen wir auschecken?'],
 ['fr', 'tardi', 'Bonsoir, nous arriverons tard, vers 23h. Est-ce possible ?'],
 ['fr', 'colazione', 'Le petit-déjeuner est-il inclus ?'],
 ['fr', 'tassa', 'Faut-il payer la taxe de séjour sur place ?'],
 ['fr', 'anticipo', 'Pouvons-nous déposer nos bagages le matin avant le check-in ?'],
 ['es', 'tardi', 'Buenas noches, llegaremos tarde, sobre las 23:30. ¿Hay algún problema?'],
 ['es', 'parcheggio', '¿Hay aparcamiento cerca? Vamos en coche.'],
 ['es', 'documenti', '¿Necesitan nuestros pasaportes o DNI?'],
 ['es', 'wifi', '¿Cuál es la contraseña del wifi?'],
 ['en', '', 'Thanks a lot!'],
 ['it', 'documenti', 'Vi mando le foto delle carte di identità?'],
 ['en', '', 'Do you have a baby cot?'],
 ['it', 'colazione', 'Buongiorno, la colazione è inclusa nel prezzo?'],
 ['en', 'anticipo', 'Is early check-in possible? We arrive at 10 am'],
 ['en', 'arrivo,partenza', 'What time is check-in and check-out?'],
 ['it', 'arrivo,parcheggio', "Buongiorno, a che ora possiamo fare il check in? E c'è un parcheggio?"],
 ['en', 'partenza', 'Can we leave the luggage after check-out?'],
 ['es', 'tassa', 'Llegamos por la tarde, ¿hay que pagar la tasa turística?'],
 ['en', 'anticipo', 'We arrive tomorrow morning around 10, can we check in early?'],
 ['it', 'partenza', 'Domani mattina partiamo presto, a che ora dobbiamo lasciare la stanza?'],
 ['en', 'tardi', "Hello, we'll arrive at 2 am, is that ok?"],
 ['de', 'partenza', 'Wir reisen morgen ab, wann müssen wir das Zimmer verlassen?'],
 ['en', 'arrivo', "Where exactly is the apartment? What's the address?"],
 ['en', '', 'Is there an elevator?'],
 ['it', 'parcheggio', 'Avete un parcheggio privato? Quanto costa?'],
 ['it', 'tassa', 'Buongiorno, vorremmo sapere se la tassa di soggiorno si paga in contanti'],
 ['en', '', 'Do you offer airport transfer?'],
 ['en', 'colazione,wifi', 'What is the wifi password and is breakfast included?'],
 ['it', 'arrivo', 'Salve, a che ora è il check-in?'],
 ['de', 'arrivo', 'Guten Morgen, wann ist Check-in?'],
 ['es', 'arrivo', 'Hola buenas tardes, llegamos mañana'],
 ['fr', '', 'Merci beaucoup'], ['de', '', 'Danke schön'], ['en', '', 'Thank you'], ['it', '', 'Grazie mille'], ['es', '', 'Gracias'],
 ['en', '', 'Hi'], ['it', '', 'Ciao'], ['fr', '', 'Bonjour'], ['es', '', 'Hola'], ['de', '', 'Hallo'], ['en', 'arrivo', 'Check-in?'],
 ['fr', 'arrivo', 'Bonjour, nous arrivons le 23 décembre.'],
 ['en', 'arrivo', 'We arrive around 22 December, is the room ready?'],
 ['it', 'tardi', 'Arriveremo verso le 22 circa'],
 ['it', 'anticipo', 'Arriviamo domani mattina verso le 10, è possibile entrare prima?'],
 ['fr', 'anticipo', 'Nous arrivons le matin, peut-on laisser les valises ?'],
 ['de', 'tardi', 'Wir kommen leider erst spät an, gegen 23 Uhr.'],
 ['it', 'tardi', 'Purtroppo il treno è in ritardo, arriviamo alle 22'],
 ['en', 'documenti', 'Do you need a copy of our ID cards before arrival?'],
 ['it', 'wifi', 'Qual è la password del wifi?'],
 ['en', 'parcheggio', 'Is there parking available at the property?'],
 ['fr', 'partenza', 'À quelle heure faut-il libérer la chambre ?'],
 ['es', 'colazione', '¿El desayuno está incluido?'],
];
const sbagliati = messaggi.filter(([l, a, t]) => { const ta = R.argomenti(t); return R.lingua(t) !== l || !(a.includes(',') ? ta.slice().sort().join() === a : (ta[0] || '') === a && ta.length <= 1); }).map(x => x[2] + ' -> ' + R.lingua(x[2]) + ' ' + R.argomenti(x[2]).join());
ok(sbagliati.length === 0 && messaggi.length >= 80, 'risposte: lingua e argomento giusti su ' + messaggi.length + ' messaggi tipici', sbagliati);
const casa = { checkinDa: '15:00', checkinA: '20:00', checkoutEntro: '10:30', indirizzo: 'via di Prova 1, Verona', telefono: '+39 000 0000000', ingresso: 'autonomo', parcheggioNome: 'Parcheggio di Prova', parcheggioPrezzo: 15, ztl: true, bagagli: true, colazione: 'inclusa', wifiNome: 'Rete di prova', wifiPassword: 'prova1234', firma: 'PROVA Firma' };
const conPren = { pren: { referente: 'PROVA Uno', arrivo: '2026-12-11', partenza: '2026-12-16', adulti: 2, bambini: 0 }, unita: 'Camera 1', struttura: 'Residenza di prova', tassa: 3.5, tassaMaxNotti: 4, info: casa };
let tx = R.componi('tassa', 'it', conPren);
ok(tx.startsWith('Buongiorno PROVA Uno,\n') && tx.includes('3,50 € a persona a notte, per un massimo di 4 notti') && tx.includes('28,00 € in tutto') && tx.endsWith('Un caro saluto,\nPROVA Firma'), 'risposte: tassa di soggiorno con la tariffa, il massimo di notti e il totale del soggiorno', tx);
tx = R.componi('arrivo', 'en', conPren);
ok(tx.startsWith('Hello PROVA Uno,\nThank you for your message.') && tx.includes('from 15:00 to 20:00') && tx.includes('via di Prova 1, Verona') && tx.includes('self-service') && !tx.includes('in person'), 'risposte: arrivo in inglese con orari, indirizzo e ingresso autonomo', tx);
tx = R.componi(['parcheggio', 'tardi'], 'de', conPren);
ok(tx.includes('ZTL') && tx.includes('Parcheggio di Prova (ca. 15 € pro Tag)') && tx.includes('jederzeit anreisen') && tx.split('Guten Tag').length === 2 && tx.split('vielen Dank').length === 2 && tx.split('Viele Grüße').length === 2
  && tx.split('\n\n').length === 3 && tx.split('\n\n')[1].startsWith('Der Check-in erfolgt selbstständig'), 'risposte: due argomenti in una risposta sola, un capoverso per argomento e un saluto solo', tx);
ok(R.componi('benvenuto', 'it', conPren).includes('Vi aspettiamo dall\'11 dicembre al 16 dicembre.') && R.componi('benvenuto', 'it', { ...conPren, pren: { ...conPren.pren, arrivo: '2026-12-08', partenza: '2026-12-11' } }).includes('dall\'8 dicembre all\'11 dicembre')
  && R.componi('benvenuto', 'fr', conPren).includes('du 11 décembre au 16 décembre') && R.componi('benvenuto', 'de', conPren).includes('vom 11. Dezember bis zum 16. Dezember') && R.componi('benvenuto', 'es', conPren).includes('del 11 de diciembre al 16 de diciembre'), 'risposte: date del soggiorno scritte bene in ogni lingua');
ok(R.componi('wifi', 'it', {}).includes('Il Wi-Fi è gratuito: all\'arrivo vi diamo il nome della rete e la password.') && R.componi('tassa', 'en', {}).includes('We will shortly confirm the amount of the city tax and how it is paid.')
  && R.componi('arrivo', 'fr', {}).includes('votre heure d\'arrivée prévue') && !R.componi('arrivo', 'fr', {}).includes('en personne') && R.componi('colazione', 'de', {}).includes('bestätigen wir Ihnen in Kürze') && !R.componi('colazione', 'de', {}).includes('inbegriffen')
  && !R.componi('documenti', 'es', {}).includes('foto'), 'risposte: dove manca un\'informazione la risposta non afferma niente, resta sul generico');
// Come si paga la tassa dipende dal canale (su Airbnb spesso la incassa il portale): la risposta lo dice solo se è stato indicato
const paga = { ...casa, tassaPagamento: 'struttura', tassaAirbnb: 'compresa' }, rispAirbnb = { ...conPren, pren: { ...conPren.pren, canale: 'airbnb' }, info: paga };
ok(R.componi('tassa', 'it', { ...conPren, info: paga }).includes('Non è compresa nel prezzo della prenotazione e si paga in struttura.') && R.componi('tassa', 'it', rispAirbnb).includes('L\'avete già pagata insieme alla prenotazione: in struttura non c\'è altro da pagare.')
  && !R.componi('tassa', 'it', rispAirbnb).includes('si paga in struttura') && R.componi('tassa', 'it', conPren).includes('Vi confermiamo a breve come si paga.') && !R.componi('tassa', 'it', conPren).includes('si paga in struttura'), 'risposte: tassa pagata in struttura, già pagata sul portale oppure da confermare, secondo il canale');
ok(R.componi('tassa', 'en', { tassa: 3.5, tassaMaxNotti: 4, info: paga }).includes('We will shortly confirm how it is paid.') && R.componi('tassa', 'en', { tassa: 3.5, tassaMaxNotti: 4, info: { ...paga, tassaAirbnb: 'struttura' } }).includes('is paid at the property'), 'risposte: senza prenotazione il modo di pagare si dice solo se è uguale su tutti i canali');
ok(R.componi('benvenuto', 'it', { ...conPren, info: paga }).includes('Vi ricordiamo la tassa di soggiorno, 28,00 € in tutto, da pagare in struttura.') && !R.componi('benvenuto', 'it', rispAirbnb).includes('tassa') && !R.componi('benvenuto', 'it', conPren).includes('tassa'), 'risposte: il benvenuto ricorda la tassa solo quando si paga in struttura');
ok(!R.componi('tassa', 'it', { ...conPren, info: paga, pren: { ...conPren.pren, sync: { daCompletare: true } } }).includes('in tutto'), 'risposte: per una prenotazione ancora da completare non si calcola il totale della tassa');
ok(R.componi('colazione', 'it', { info: { colazione: 'inclusa' } }).includes('è compresa nel soggiorno') && R.componi('colazione', 'it', { info: { colazione: 'no' } }).includes('non è compresa') && R.componi('arrivo', 'it', { info: { ingresso: 'persona' } }).includes('Vi aspettiamo di persona')
  && R.componi('arrivo', 'it', { info: { ingresso: 'autonomo' } }).includes('L\'ingresso è autonomo') && R.componi('arrivo', 'it', {}).includes('così organizziamo al meglio il vostro arrivo') && R.componi('documenti', 'it', { info: { documentiFoto: true } }).includes('una foto dei documenti'), 'risposte: colazione, ingresso e foto dei documenti seguono le informazioni della casa');
tx = R.componi('arrivo', 'it', { ...conPren, pren: { ...conPren.pren, referente: 'Occupata su Booking', sync: { daCompletare: true } } });
ok(tx.startsWith('Buongiorno,\n'), 'risposte: una prenotazione ancora senza nome non mette il segnaposto nel saluto', tx.slice(0, 40));
let sporchi = [];
for (const [l] of R.LINGUE) for (const [a] of R.ARGOMENTI) for (const dati of [{}, conPren, rispAirbnb, { ...conPren, info: { ...paga, documentiFoto: true } }, { ...conPren, info: { ingresso: 'persona', colazione: 'no' } }]) { const t = R.componi(a, l, dati); if (/[{}]|<<|>>|undefined|null|NaN|  | [.,]|\n |[^.!?:»“"]\n\n/.test(t.replace(/\n\n[^\n]+(,\n[^\n]+)?$/, '')) || t.length < 40) sporchi.push(l + '/' + a); }
ok(sporchi.length === 0 && R.LINGUE.length === 5 && R.ARGOMENTI.length === 12, 'risposte: ogni argomento in ogni lingua esce pulito, con e senza dati', sporchi);
ok(R.componi('argomento che non esiste', 'xx', {}).startsWith('Hello,') && R.componi([], 'it', {}).includes('Vi rispondiamo al più presto'), 'risposte: lingua o argomento sconosciuti ripiegano su inglese e risposta di cortesia');
tx = R.richiesta('Haben Sie ein Babybett?', 'de', conPren);
ok(tx.includes('in tedesco') && tx.includes('«Haben Sie ein Babybett?»') && tx.includes('- Struttura: Residenza di prova') && tx.includes('- Ospite: PROVA Uno') && tx.includes('per questo soggiorno 28,00 € in tutto') && tx.includes('- Wi-Fi: Rete di prova, password prova1234') && R.richiesta('x', 'it', rispAirbnb).includes('in tutto; già pagata con la prenotazione') && R.richiesta('x', 'it', { ...conPren, info: paga }).includes('in tutto; si paga in struttura')
  && R.richiesta('x', '', {}).includes('nella stessa lingua in cui è scritto') && !R.richiesta('x', '', {}).includes('- Struttura'), 'risposte: la richiesta su misura porta messaggio, lingua e solo i dati che ci sono', tx);

// schedine di una prenotazione intera, pronte per l'invio alla Polizia
const ospCapo = { tipo: '17', cognome: 'Prova', nome: 'Uno', sesso: '1', nascita: '1980-05-17', comuneNascita: { c: '111111111', d: 'VERONA', p: 'VR' }, cittadinanza: { c: '222222222', d: 'ITALIA' }, docTipo: 'IDENT', docNumero: 'aa 123', docLuogo: { c: '111111111', d: 'VERONA', p: 'VR' } };
const ospFam = { tipo: '19', cognome: 'Prova', nome: 'Due', sesso: '2', nascita: '2015-02-01', natoItalia: false, statoNascita: { c: '222222224', d: 'GERMANIA' }, cittadinanza: { c: '222222224', d: 'GERMANIA' } };
let sp = G.schedinePren({ arrivo: '2026-12-10', partenza: '2026-12-12', ospiti: [ospFam, ospCapo] }, '222222222');
ok(sp.problemi.length === 0 && sp.righe.length === 2 && sp.righe.every(x => x.length === 168) && sp.righe[0].startsWith('1710/12/202602PROVA') && sp.righe[1].startsWith('1910/12/202602PROVA'), 'schedine di una prenotazione: una riga per ospite, il capofamiglia per primo');
sp = G.schedinePren({ arrivo: '2026-12-10', partenza: '2026-12-12', ospiti: [] }, '222222222');
ok(sp.righe.length === 0 && sp.problemi[0] === 'nessun ospite inserito', 'schedine di una prenotazione: senza ospiti lo dice');
sp = G.schedinePren({ arrivo: '2026-12-10', partenza: '2026-12-12', ospiti: [ospCapo, { ...ospFam, sesso: '' }] }, '222222222');
ok(sp.righe.length === 0 && sp.problemi.length === 1 && sp.problemi[0] === 'Prova Due: manca sesso', 'schedine di una prenotazione: se a uno manca un dato non esce nessuna riga, e dice a chi manca che cosa');
sp = G.schedinePren({ arrivo: '2026-12-10', partenza: '2026-12-12', ospiti: [ospFam] }, '222222222');
ok(sp.righe.length === 0 && /capofamiglia/.test(sp.problemi[0]), 'schedine di una prenotazione: serve un ospite singolo, capofamiglia o capogruppo');

// luoghi proposti mentre si scrive: è la stessa regola nel gestionale e nella pagina per gli ospiti
const luoghi = [['111111111', 'VERONA', 'VR'], ['111111112', 'VERONELLA', 'VR'], ['111111113', 'PAESE VECCHIO', 'VR', '1975-12-31'], ['111111114', 'PAESE NUOVO', 'MI', '1992-03-05'], ['111111115', 'PAESE NUOVO', 'LO'], ['111111116', 'ALTAVERONA', 'XX']];
const nomiL = (testo, campo, nascita) => G.suggerisciLuoghi(luoghi, testo, campo, nascita, '2026-12-08').map(x => x[1] + ' ' + x[2]).join(', ');
ok(nomiL('vero', 'comuneNascita', '') === 'VERONA VR, VERONELLA VR, ALTAVERONA XX', 'luoghi: prima quelli che cominciano così, poi quelli che lo contengono');
ok(nomiL('paese', 'comuneNascita', '1980-01-01') === 'PAESE NUOVO MI, PAESE NUOVO LO' && nomiL('paese', 'comuneNascita', '1995-01-01') === 'PAESE NUOVO LO', 'luoghi: per la nascita vale il comune valido in quella data, e quello cessato prima non compare');
ok(nomiL('paese', 'docLuogo', '1980-01-01') === 'PAESE NUOVO LO, PAESE NUOVO MI, PAESE VECCHIO VR' && nomiL('paese', 'cittadinanza', '') === 'PAESE NUOVO LO', 'luoghi: per il documento i cessati restano in fondo, per la cittadinanza non ci sono');
ok(G.suggerisciLuoghi(luoghi, '', 'comuneNascita', '', '2026-12-08').length === 0 && G.suggerisciLuoghi([], 'vero', 'comuneNascita', '', '2026-12-08').length === 0 && G.suggerisciLuoghi(luoghi, 'vero', 'comuneNascita', '', '2026-12-08', 1).length === 1, 'luoghi: niente testo o niente tabella, niente proposte; il numero massimo si può scegliere');

// check-in online: il codice del link, i tipi di alloggiato, quando il link è aperto, a che punto è
const CK = G.checkin, codice = 'AbCdEfGhJkLmNpQrStUvWxYz23456789';
ok(CK.codice(codice) && !CK.codice('corto') && !CK.codice(codice + '!') && !CK.codice('') && !CK.codice(null) && CK.MAX === 12, 'check-in: il codice è lungo e fatto solo di lettere e cifre');
ok(CK.tipi(1).join() === '16' && CK.tipi(3, 'famiglia').join() === '17,19,19' && CK.tipi(2, 'gruppo').join() === '18,20', 'check-in: da solo, in famiglia o in gruppo, il primo è sempre il capo');
const pck = { arrivo: '2026-12-10', partenza: '2026-12-12', stato: 'confermata', checkin: { codice } };
ok(CK.aperto(pck, '2026-12-01') === '' && CK.aperto(pck, '2026-12-12') === '' && CK.aperto(pck, '2026-12-13') === 'scaduto', 'check-in: il link vale fino al giorno della partenza');
ok(CK.aperto({ ...pck, stato: 'cancellata' }, '2026-12-01') === 'non-valido' && CK.aperto({ ...pck, checkin: { codice: 'x' } }, '2026-12-01') === 'non-valido' && CK.aperto({ ...pck, checkin: undefined }, '2026-12-01') === 'non-valido' && CK.aperto(null, '2026-12-01') === 'non-valido', 'check-in: senza codice o con la prenotazione cancellata il link non vale');
ok(CK.aperto({ ...pck, schedineInviate: 'x' }, '2026-12-10') === 'inviato' && CK.aperto({ ...pck, checkin: { codice, controllato: 'x' } }, '2026-12-10') === 'controllato', 'check-in: dopo il controllo dei documenti o l\'invio il link si chiude');
ok(CK.stato({}).k === 'nessuno' && CK.stato(pck).k === 'attesa' && CK.stato({ ...pck, checkin: { codice, compilato: '2026-12-08T10:00:00Z', n: 2 } }).n === 2 && CK.stato({ ...pck, ospiti: [{}, {}, {}], checkin: { codice, compilato: 'x' } }).n === 3
  && CK.stato({ ...pck, checkin: { codice, compilato: 'x', controllato: 'y' } }).k === 'controllato' && CK.stato({ ...pck, schedineInviate: 'z' }).k === 'inviato', 'check-in: a che punto è una prenotazione');
// l'invito da mandare all'ospite, in cinque lingue
const perInvito = { pren: { referente: 'PROVA Uno', arrivo: '2026-12-10', partenza: '2026-12-12', adulti: 2 }, struttura: 'Residenza di prova', info: { firma: 'Lo staff' } }, link = 'https://esempio.invalid/checkin.html#' + codice;
const inviti = ['it', 'en', 'de', 'fr', 'es'].map(l => CK.invito(l, perInvito, link));
ok(inviti.every(x => x.includes(link) && x.includes('PROVA Uno') && x.endsWith(',\nLo staff') && !/[{}<>]|undefined|null|  /.test(x)) && new Set(inviti).size === 5, 'check-in: l\'invito ha nome, link e firma in tutte e cinque le lingue, senza pezzi di modello');
ok(inviti[0].includes('(dal 10 dicembre al 12 dicembre)') && inviti[2].includes('Guten Tag PROVA Uno') && CK.invito('xx', perInvito, link) === inviti[1], 'check-in: l\'invito porta le date del soggiorno; una lingua sconosciuta ripiega sull\'inglese');
const anonimo = CK.invito('it', { pren: { referente: 'Occupata su Booking', arrivo: '2026-12-10', partenza: '2026-12-12', sync: { daCompletare: true } }, struttura: 'Residenza di prova' }, link);
ok(anonimo.startsWith('Buongiorno,\n') && anonimo.endsWith(',\nResidenza di prova'), 'check-in: per una prenotazione ancora senza nome l\'invito non inventa il nome, e firma con la struttura');

console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
process.exit(fail ? 1 : 0);
