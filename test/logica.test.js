// Prove della logica pura (date, conflitti, prezzi, tassa di soggiorno, schedine, lettura dei calendari, risposte, check-in, magazzino).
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
ok(!G.chiusura({ referente: 'Chiusano Maria', totale: 300 }) && !G.chiusura({ referente: 'Chiusi Marco', telefono: '+39 333 0000000' }) && !G.chiusura({ referente: 'Chiusi Marco', email: 'ospite@example.com' }) && !G.chiusura({ referente: 'Chiusi Marco', ospiti: [{ cognome: 'PROVA' }] })
  && G.chiusura({ referente: 'Chiusi per lavori', totale: 0, ospiti: [], telefono: '', email: '' }) && G.chiusura({ referente: 'Chiusa', chiusa: true, totale: 5 }) && !G.chiusura({ referente: 'PROVA Uno', chiusa: true }) && G.chiusura({ referente: 'Chiusa su Booking', adulti: 2, sync: { daCompletare: false } })
  && !G.chiusura(null) && !G.chiusura(undefined) && G.chiusura({ referente: 'Chiusa', totale: '0' }) && G.chiusura({ referente: 'Chiusa', totale: '' }) && !G.chiusura({ referente: 'Chiusa', totale: '300' }),
  'una data chiusa si riconosce dal nome, ma solo senza importo, ospiti e contatti, oppure con il segno di «Chiudi queste date»: un ospite che si chiama Chiusano o Chiusi resta una prenotazione');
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

// Magazzino: biancheria e prodotti di consumo. Tutto di fantasia; il 2026-12-08 è martedì.
const M = G.magazzino, js = x => JSON.stringify(x), OGGI = '2026-12-08';
ok(M.ospitiDi({ adulti: 2, bambini: 1 }, { posti: 4 }) === 3 && M.ospitiDi({ adulti: '3' }, { posti: 5 }) === 3 && M.ospitiDi({ adulti: 0, bambini: 0 }, { posti: 4 }) === 4 && M.ospitiDi({}, { posti: 0 }) === 2 && M.ospitiDi({ adulti: 0 }, null) === 2, 'magazzino: gli ospiti di un soggiorno sono quelli scritti nella prenotazione; se mancano, i posti dell\'unità; altrimenti due');
// quanto usa un soggiorno: a ogni cambio, per ospite, per ospite a notte
const bi = (quanto, per) => ({ tipo: 'biancheria', quanto, per }), pr = (quanto, per) => ({ tipo: 'prodotto', quanto, per });
ok(M.uso(bi(1, 'cambio'), { ospiti: 4, notti: 7 }) === 1 && M.uso(bi(1, 'ospite'), { ospiti: 3, notti: 7 }) === 3 && M.uso(bi(1, 'notte'), { ospiti: 2, notti: 3 }) === 6 && M.uso(pr(2, 'notte'), { ospiti: 2, notti: 3 }) === 12 && M.uso(pr(2, 'cambio'), { ospiti: 5, notti: 5 }) === 2, 'magazzino: uso a ogni cambio, per ospite e per ospite a notte');
ok([1, 2, 3, 4, 5].map(n => M.uso(bi(0.5, 'ospite'), { ospiti: n, notti: 2 })).join() === '1,1,2,2,3' && M.uso(bi(0.1, 'notte'), { ospiti: 3, notti: 10 }) === 3, 'magazzino: la biancheria si conta a pezzi interi, per eccesso (mezzo a ospite: 1, 1, 2), senza farsi ingannare dai decimali');
ok(M.uso(pr(0.5, 'notte'), { ospiti: 3, notti: 3 }) === 4.5 && M.uso(pr(0.1, 'ospite'), { ospiti: 3 }) === 0.3 && M.uso(pr(0.05, 'cambio'), { ospiti: 9, notti: 9 }) === 0.05, 'magazzino: i prodotti tengono i decimali');
ok(M.uso(pr(-1, 'cambio'), {}) === 0 && M.uso(pr('x', 'ospite'), { ospiti: 2 }) === 0 && M.uso(pr(null, 'ospite'), { ospiti: 2 }) === 0 && M.uso(pr(true, 'ospite'), { ospiti: 2 }) === 0 && M.uso(bi(1, 'ospite'), {}) === 0 && M.uso(bi(1, 'ospite'), null) === 0 && M.uso(pr(1, 'notte'), { ospiti: 2, notti: 0 }) === 0 && M.uso(pr(1, 'notte'), { ospiti: -2, notti: 3 }) === 0, 'magazzino: una regola scritta male o un soggiorno senza ospiti non inventano consumi');
ok(M.uso(pr(3), { ospiti: 2, notti: 2 }) === 3 && M.uso(pr(3, 'boh'), { ospiti: 2, notti: 2 }) === 3 && M.uso(pr('0,5', 'ospite'), { ospiti: 3 }) === 1.5 && M.uso(bi(' 2 ', 'cambio'), {}) === 2, 'magazzino: senza dire per che cosa, la quantità vale a ogni cambio; un numero scritto con la virgola si legge lo stesso');
// i cambi: un soggiorno per riga nel giorno in cui finisce. u1 e u2 sono della struttura s1, u9 della s2
const mUnita = [{ id: 'u1', strutturaId: 's1', posti: 3 }, { id: 'u2', strutturaId: 's1', posti: 0 }, { id: 'u9', strutturaId: 's2', posti: 4 }];
const sog = (id, unitaId, arrivo, partenza, adulti, bambini, extra) => ({ id, unitaId, arrivo, partenza, adulti, bambini: bambini || 0, stato: 'confermata', referente: 'PROVA ' + id, ...extra });
const mPren = [
  sog('p1', 'u1', '2026-12-05', '2026-12-08', 2), sog('pA', 'u2', '2026-12-07', '2026-12-09', 2), sog('p3', 'u1', '2026-12-08', '2026-12-10', 1, 1), sog('pB', 'u2', '2026-12-10', '2026-12-13', 3), sog('p4', 'u1', '2026-12-10', '2026-12-14', 3),
  sog('pC', 'u2', '2026-12-13', '2026-12-16', 0, 0, { referente: 'Occupata su Booking', stato: 'opzione', sync: { daCompletare: true } }), sog('pD', 'u1', '2026-12-28', '2027-01-02', 2),
  sog('x1', 'u1', '2026-12-14', '2026-12-15', 2, 0, { stato: 'cancellata' }), sog('x2', 'u1', '2026-12-15', '2026-12-17', 0, 0, { referente: 'Chiusa su Booking' }), sog('x3', 'u9', '2026-12-07', '2026-12-10', 0), sog('x4', 'u0', '2026-12-07', '2026-12-10', 4),
];
let mc = M.cambi(mPren, mUnita, 's1', '2026-12-08', '2026-12-16');
ok(mc.map(c => c.prenId + ' ' + c.data.slice(8) + ' ' + c.ospiti + ' ' + c.notti).join(', ') === 'p1 08 2 3, pA 09 2 2, p3 10 2 2, pB 13 3 3, p4 14 3 4, pC 16 2 3' && js(mc[0]) === js({ data: '2026-12-08', unitaId: 'u1', prenId: 'p1', ospiti: 2, notti: 3 }), 'magazzino: i cambi di una struttura in ordine di data, con il primo e l\'ultimo giorno compresi', mc);
ok(M.cambi(mPren, mUnita, 's1', '2026-12-09', '2026-12-15').map(c => c.prenId).join() === 'pA,p3,pB,p4' && M.cambi(mPren, mUnita, 's1', '2026-12-11', '2026-12-12').length === 0 && M.cambi(mPren, mUnita, 's1', '2026-12-16', '2026-12-08').length === 0, 'magazzino: fuori dai due giorni non c\'è nessun cambio');
ok(!mc.some(c => ['x1', 'x2', 'x3', 'x4'].includes(c.prenId)) && M.cambi(mPren, mUnita, 's1', '2026-12-01', '2027-12-31').length === 7, 'magazzino: le prenotazioni cancellate, le date chiuse e gli alloggi di un\'altra struttura non fanno cambi');
ok(js(M.cambi(mPren, mUnita, 's2', '2026-12-01', '2026-12-31')) === js([{ data: '2026-12-10', unitaId: 'u9', prenId: 'x3', ospiti: 4, notti: 3 }]) && mc[5].ospiti === 2, 'magazzino: a una prenotazione arrivata dal portale senza ospiti si danno i posti dell\'unità, e due se mancano anche quelli');
ok(M.cambi([sog('b', 'u2', '2026-12-01', '2026-12-03', 2), sog('a', 'u1', '2026-12-01', '2026-12-03', 2), sog('c', 'u1', '2026-12-01', '2026-12-02', 2)], mUnita, 's1', '2026-12-01', '2026-12-05').map(c => c.prenId).join() === 'c,a,b' && M.cambi(null, null, 's1', '2026-12-01', '2026-12-05').length === 0, 'magazzino: nello stesso giorno i cambi escono sempre nello stesso ordine');
// la scorta di oggi: ultimo conteggio, più gli arrivi dei giorni dopo, meno i cambi dei giorni dopo
const contato = (a, q, quando, extra) => ({ ...a, scorte: { s1: { q, quando, ...extra } } });
const LEN = { id: 'len', nome: 'Lenzuolo matrimoniale', tipo: 'biancheria', ordine: 1, quanto: 1, per: 'ospite', minimo: 2 };
const mDati = { prenotazioni: mPren, unita: mUnita, ordini: [] }, sc = (a, oggi, ordini) => M.scorta(a, 's1', oggi, ordini ? { ...mDati, ordini } : mDati);
ok(sc(contato(LEN, 20, OGGI), OGGI).q === 20 && sc(contato(LEN, 20, OGGI), '2026-12-09').q === 18 && sc(contato(LEN, 20, '2026-12-07'), OGGI).q === 18, 'magazzino: il cambio del giorno del conteggio non si toglie, quello del giorno dopo sì');
ok(sc(contato(LEN, 20, OGGI), '2026-12-10').q === 16 && sc(contato(LEN, 20, OGGI), '2026-12-16').q === 8 && js(sc(contato(LEN, 20, OGGI), '2026-12-10')) === js({ q: 16, quando: OGGI, contati: 20, arrivati: 0, usati: 4 }), 'magazzino: la scorta scende con i cambi fino a oggi, non con quelli che devono ancora venire');
let nOrd = 0;
const ord = (stato, extra, righe) => ({ id: 'o' + (++nOrd), tipo: 'biancheria', strutturaId: 's1', creato: '2026-12-07T10:00:00.000Z', stato, righe: Object.entries(righe).map(([articoloId, q]) => ({ articoloId, nome: articoloId, q })), ...extra });
const mArrivi = [ord('arrivato', { arrivato: OGGI }, { len: 10 }), ord('arrivato', { arrivato: '2026-12-09' }, { len: 6, altro: 99 }), ord('inviato', { consegna: '2026-12-09', arrivato: '2026-12-09' }, { len: 50 }), ord('arrivato', { arrivato: '2026-12-09', strutturaId: 's2' }, { len: 7 }), ord('arrivato', {}, { len: 3 })];
ok(sc(contato(LEN, 20, OGGI), '2026-12-10', mArrivi).q === 22 && js(sc(contato(LEN, 20, OGGI), '2026-12-10', mArrivi)) === js({ q: 22, quando: OGGI, contati: 20, arrivati: 6, usati: 4 }) && sc(contato(LEN, 20, '2026-12-07'), '2026-12-09', mArrivi).q === 32, 'magazzino: sale solo con quello che è arrivato dopo il giorno del conteggio, in quella struttura; un ordine non ancora arrivato non è sullo scaffale');
ok(sc(contato(LEN, 20, OGGI, { ora: '2026-12-08T09:00:00.000Z' }), OGGI, [ord('arrivato', { arrivato: OGGI, arrivatoOra: '2026-12-08T15:00:00.000Z' }, { len: 10 })]).q === 30 && sc(contato(LEN, 20, OGGI, { ora: '2026-12-08T09:00:00.000Z' }), OGGI, [ord('arrivato', { arrivato: OGGI, arrivatoOra: '2026-12-08T08:00:00.000Z' }, { len: 10 })]).q === 20
  && sc(contato(LEN, 20, OGGI), OGGI, [ord('arrivato', { arrivato: OGGI, arrivatoOra: '2026-12-08T15:00:00.000Z' }, { len: 10 })]).q === 20 && sc(contato(LEN, 20, OGGI, { ora: '2026-12-08T09:00:00.000Z' }), OGGI, [ord('arrivato', { arrivato: OGGI }, { len: 10 })]).q === 20 && sc(contato(LEN, 20, OGGI, { ora: 'stamattina' }), OGGI, [ord('arrivato', { arrivato: OGGI, arrivatoOra: 'dopo' }, { len: 10 })]).q === 20, 'magazzino: nello stesso giorno un arrivo conta solo se conteggio e arrivo portano l\'ora, ed è stato segnato dopo il conteggio');
ok(sc(contato(LEN, 20, OGGI, { ora: '2026-12-08T23:00:00.000Z' }), '2026-12-09', [ord('arrivato', { arrivato: '2026-12-09', arrivatoOra: '2026-12-08T22:00:00.000Z' }, { len: 10 })]).q === 28 && sc(contato(LEN, 20, OGGI, { ora: '2026-12-08T09:00:00.000Z' }), OGGI, [ord('arrivato', { arrivato: '2026-12-07', arrivatoOra: '2026-12-08T15:00:00.000Z' }, { len: 10 })]).q === 20, 'magazzino: tra giorni diversi decide il giorno, non l\'ora');
ok(sc(LEN, OGGI).q === null && js(sc(LEN, OGGI)) === js({ q: null, quando: null, contati: null, arrivati: 0, usati: 0 }) && M.scorta(contato(LEN, 20, OGGI), 's2', OGGI, mDati).q === null && sc(contato(LEN, '', OGGI), OGGI).q === null && sc(contato(LEN, -1, OGGI), OGGI).q === null && sc(contato(LEN, null, OGGI), OGGI).q === null && sc(contato(LEN, 5, 'ieri'), OGGI).q === null && sc(contato(LEN, 5, '2026-13-45'), OGGI).q === null && sc(contato(LEN, 5), OGGI).q === null && sc(contato(LEN, 0, OGGI), OGGI).q === 0 && sc(contato(LEN, '12', OGGI), OGGI).q === 12 && M.scorta(contato(LEN, 5, OGGI), 's1', OGGI).q === 5, 'magazzino: un articolo mai contato in quella struttura ha la scorta sconosciuta, che è diversa da zero');
const SAP = { id: 'sap', nome: 'Sapone mani', tipo: 'prodotto', ordine: 11, quanto: 0.1, per: 'cambio', minimo: 1 };
ok(sc(contato(LEN, 1, '2026-12-07'), '2026-12-10').q === -5 && sc(contato(SAP, 0.3, '2026-12-07'), '2026-12-10').q === 0 && sc(contato(SAP, 1.2, '2026-12-07'), '2026-12-10').q === 0.9, 'magazzino: la scorta può scendere sotto zero (manca), e i decimali dei prodotti tornano giusti');
// la previsione: quando finisce e quando scende sotto la scorta minima
const CAF = { id: 'caf', nome: 'Cialde caffè', tipo: 'prodotto', ordine: 8, quanto: 2, per: 'notte', minimo: 20, confezione: 50, link: 'https://esempio.invalid/cialde' };
const pv2 = (a, giorni, ordini, oggi) => M.previsione(a, 's1', oggi || OGGI, giorni, ordini ? { ...mDati, ordini } : mDati);
ok(js(pv2(contato(CAF, 60, OGGI), 14)) === js({ oggi: 60, finisce: '2026-12-16', sottoMinimo: '2026-12-14', giorni: 8 }), 'magazzino: previsione giorno per giorno, con il primo giorno sotto la scorta minima e il primo sotto zero', pv2(contato(CAF, 60, OGGI), 14));
ok(js(pv2(contato(CAF, 60, OGGI), 7)) === js({ oggi: 60, finisce: null, sottoMinimo: '2026-12-14', giorni: null }) && js(pv2(contato(CAF, 60, OGGI), 5)) === js({ oggi: 60, finisce: null, sottoMinimo: null, giorni: null }), 'magazzino: la previsione guarda solo fin dove le si chiede');
ok(js(pv2(contato(CAF, 60, OGGI), 14, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-15' }, { caf: 50 })])) === js({ oggi: 60, finisce: null, sottoMinimo: '2026-12-14', giorni: null }) && js(pv2(contato(CAF, 60, OGGI), 14, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-17' }, { caf: 50 })])) === js({ oggi: 60, finisce: '2026-12-16', sottoMinimo: '2026-12-14', giorni: 8 }), 'magazzino: un ordine non ancora arrivato conta dal suo giorno di consegna, non prima');
ok(js(pv2(contato(CAF, 60, OGGI), 14, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-16' }, { caf: 50 })])) === js({ oggi: 60, finisce: null, sottoMinimo: '2026-12-14', giorni: null }) && pv2(contato(CAF, 60, OGGI), 14, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-16' }, { caf: 9 })]).finisce === '2026-12-16' && pv2(contato(CAF, 60, OGGI), 14, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-16' }, { caf: 10 })]).finisce === null, 'magazzino: quello che arriva il giorno di un cambio serve già per quel cambio');
ok(js(pv2(contato(CAF, 60, OGGI), 30, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-01' }, { caf: 50 })])) === js({ oggi: 60, finisce: null, sottoMinimo: null, giorni: null }) && pv2(contato(CAF, 60, OGGI), 30, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-01' }, { caf: 49 })]).sottoMinimo === '2027-01-02' && pv2(contato(CAF, 60, OGGI), 30, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-01', strutturaId: 's2' }, { caf: 50 })]).finisce === '2026-12-16', 'magazzino: un ordine in ritardo conta da oggi; arrivare giusti alla scorta minima non è scendere sotto');
ok(js(pv2(contato(CAF, 10, OGGI), 14, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-01' }, { caf: 50 })])) === js({ oggi: 10, finisce: '2026-12-16', sottoMinimo: '2026-12-14', giorni: 8 }) && js(pv2(contato(SAP, 0.3, OGGI), 5)) === js({ oggi: 0.3, finisce: null, sottoMinimo: OGGI, giorni: null }) && pv2(contato(SAP, 0.3, OGGI), 6).finisce === '2026-12-14', 'magazzino: un ordine in ritardo rialza la scorta già da oggi; arrivare giusti a zero non è ancora finire');
ok(js(pv2(contato(CAF, 10, OGGI), 14, null, '2026-12-10')) === js({ oggi: -6, finisce: '2026-12-10', sottoMinimo: '2026-12-10', giorni: 0 }) && js(pv2(CAF, 14)) === js({ oggi: null, finisce: null, sottoMinimo: null, giorni: null }) && pv2(contato(CAF, 19, OGGI), 0).sottoMinimo === OGGI && pv2(contato(CAF, 20, OGGI), 0).sottoMinimo === null, 'magazzino: quello che è già finito finisce oggi; di un articolo mai contato non si prevede niente');
// le consegne della lavanderia: giorni da 1 (lunedì) a 7 (domenica), preavviso in giorni
const cs = (giorni, anticipo, oggi) => { const c = M.consegne({ giorni, anticipo }, oggi || OGGI); return [c.prossima, c.successiva, c.entro].map(x => x.slice(5)).join(' ') + (c.suRichiesta ? ' su richiesta' : ''); };
ok(cs([1, 4], 1) === '12-10 12-14 12-09' && cs([1, 4], 1, '2026-12-09') === '12-10 12-14 12-09' && cs([1, 4], 1, '2026-12-10') === '12-14 12-17 12-13', 'magazzino: la prossima consegna è la prima che lascia il giorno di preavviso; nel giorno di consegna si guarda già alla successiva');
ok(cs([2], 1) === '12-15 12-22 12-14' && cs([1, 4], 3) === '12-14 12-17 12-11' && cs([7], 1) === '12-13 12-20 12-12' && cs([5, 2], 1, '2026-12-11') === '12-15 12-18 12-14' && cs([2], 0) === '12-08 12-15 12-08' && cs([1, 2, 3, 4, 5, 6, 7], 1) === '12-09 12-10 12-08', 'magazzino: consegne a cavallo della settimana, con più giorni di preavviso, di domenica, tutti i giorni, senza preavviso');
ok(js(M.consegne({ giorni: [1], anticipo: 1 }, '2026-12-30')) === js({ prossima: '2027-01-04', successiva: '2027-01-11', entro: '2027-01-03', suRichiesta: false }), 'magazzino: consegne a cavallo dell\'anno');
ok(cs([], 1) === '12-09 12-16 12-08 su richiesta' && cs([], 3) === '12-11 12-18 12-08 su richiesta' && cs([], 0) === '12-09 12-16 12-09 su richiesta' && cs([0, 8, 'x', null], 1) === '12-09 12-16 12-08 su richiesta' && js(M.consegne(null, OGGI)) === js(M.consegne({ giorni: [] }, OGGI)) && cs(undefined, 1) === '12-09 12-16 12-08 su richiesta', 'magazzino: senza giorni fissi la consegna è su richiesta, da domani o dopo il preavviso, e si ragiona a settimane');
ok(cs([4, '1', 4], undefined) === '12-10 12-14 12-09' && cs([1, 4], '') === '12-10 12-14 12-09' && cs([1, 4], 'x') === '12-10 12-14 12-09', 'magazzino: senza preavviso scritto vale un giorno');
ok(js(M.regole()) === js({ lavanderia: { nome: '', contatto: '', giorni: [], anticipo: 1 }, giorniSpesa: 14, copertura: 30 }) && js(M.regole({ lavanderia: { nome: ' Lavanderia Prova ', contatto: ' lavanderia@example.com', giorni: [4, '1', 9, 0, 4], anticipo: '2' }, giorniSpesa: '7', copertura: 0 })) === js({ lavanderia: { nome: 'Lavanderia Prova', contatto: 'lavanderia@example.com', giorni: [1, 4], anticipo: 2 }, giorniSpesa: 7, copertura: 1 })
  && js(M.regole(M.regole({ lavanderia: { giorni: [3] }, copertura: 45 }))) === js(M.regole({ lavanderia: { giorni: [3] }, copertura: 45 })), 'magazzino: le regole hanno i valori di partenza dove manca qualcosa (preavviso 1 giorno, spesa a 14 giorni, acquisti per 30)');
// l'ordine per la lavanderia: consegne lunedì e giovedì, un giorno di preavviso. Oggi è martedì: consegna giovedì 10, la successiva lunedì 14
const REG = { lavanderia: { nome: 'Lavanderia Prova', giorni: [1, 4], anticipo: 1 } };
const FED = { id: 'fed', nome: 'Federa', tipo: 'biancheria', ordine: 2, quanto: 1, per: 'ospite' }, COP = { id: 'cop', nome: 'Copripiumino', tipo: 'biancheria', ordine: 3, quanto: 0.5, per: 'ospite', confezione: 5 }, TAP = { id: 'tap', nome: 'Tappetino bagno', tipo: 'biancheria', ordine: 7, quanto: 1, per: 'cambio' };
const mBiancheria = [TAP, contato(COP, 0, OGGI), contato({ ...LEN, id: 'vec', nome: 'Lenzuolo vecchio', attivo: false }, 0, OGGI), contato(CAF, 0, OGGI), contato(FED, 30, OGGI), contato(LEN, 5, OGGI)];
const ob = (articoli, ordini, regole, oggi) => M.ordineBiancheria(articoli, 's1', oggi || OGGI, regole || REG, ordini ? { ...mDati, ordini } : mDati), righeB = o => o.righe.map(r => r.articoloId + ' ' + r.q + (r.daContare ? ' da contare' : '')).join(', ');
let po = ob(mBiancheria);
ok(po.consegna === '2026-12-10' && po.entro === '2026-12-09' && po.fino === '2026-12-14' && po.gia === false && po.suRichiesta === false && Object.keys(po).join() === 'consegna,entro,fino,gia,suRichiesta,righe,aggiunta,prima' && po.aggiunta === null && js(po.prima) === js([{ articoloId: 'cop', nome: 'Copripiumino', finisce: '2026-12-09' }]) && js(po.righe[0]) === js({ articoloId: 'len', nome: 'Lenzuolo matrimoniale', q: 4, daContare: false }), 'magazzino: la proposta per la lavanderia dice consegna, ultimo giorno per ordinare e fin dove copre', po);
ok(righeB(po) === 'len 4, cop 5, tap 3 da contare', 'magazzino: si ordina quello che serve dai cambi del giorno di consegna alla consegna dopo (esclusa), più la scorta minima, meno quello che ci sarà sullo scaffale; a confezioni intere', righeB(po));
ok(righeB(ob(mBiancheria.map(a => a.id === 'len' ? contato(LEN, 6, OGGI) : a))) === 'len 3, cop 5, tap 3 da contare' && righeB(ob(mBiancheria.map(a => a.id === 'len' ? contato(LEN, 9, OGGI) : a))) === 'cop 5, tap 3 da contare' && righeB(ob([contato(FED, 30, OGGI), contato(LEN, 99, OGGI)])) === '', 'magazzino: la proposta cambia con il conteggio, e le righe a zero non ci sono');
ok(righeB(ob([contato(TAP, 0, OGGI)])) === 'tap 3' && righeB(ob([TAP])) === 'tap 3 da contare' && righeB(ob([contato({ ...TAP, confezione: 2 }, 0, OGGI)])) === 'tap 4' && righeB(ob([contato({ ...TAP, minimo: 1.5 }, 0, OGGI)])) === 'tap 5', 'magazzino: un articolo mai contato si propone come se lo scaffale fosse vuoto, e lo si dice; pezzi interi e confezioni intere per eccesso');
const giaOrdinato = ord('inviato', { consegna: '2026-12-10' }, { len: 4, cop: 5, tap: 3 });
po = ob(mBiancheria, [giaOrdinato]);
ok(po.gia === true && po.consegna === '2026-12-14' && po.entro === '2026-12-13' && po.fino === '2026-12-17' && righeB(po) === 'len 5, cop 5, tap 2 da contare' && po.aggiunta === null, 'magazzino: se per la prossima consegna l\'ordine è già partito la proposta passa alla consegna dopo, e quello che è stato ordinato non si ordina due volte', po);
ok(righeB(ob(mBiancheria, [giaOrdinato, ord('inviato', { consegna: '2026-12-14' }, { len: 5, cop: 5, tap: 2 })])) === '' && ob(mBiancheria, [giaOrdinato, ord('inviato', { consegna: '2026-12-14' }, { len: 5, cop: 5, tap: 2 })]).consegna === '2026-12-14' && righeB(ob(mBiancheria, [giaOrdinato, ord('inviato', { consegna: '2026-12-14' }, { len: 3 })])) === 'len 2, cop 5, tap 2 da contare', 'magazzino: un ordine che arriva proprio il giorno della consegna proposta conta; con due consegne già ordinate non resta niente da ordinare');
ok(righeB(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-07' }, { len: 4 })])) === 'cop 5, tap 3 da contare' && ob(mBiancheria, [ord('inviato', { consegna: '2026-12-07' }, { len: 4 })]).gia === false && righeB(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-11' }, { len: 4 })])) === 'len 1, cop 5, tap 3 da contare' && righeB(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-14' }, { len: 4 })])) === 'len 4, cop 5, tap 3 da contare', 'magazzino: un ordine in ritardo conta come scorta alla consegna; uno che arriva dopo la consegna conta dal suo giorno (qui manca solo quello che serve il 10, prima che arrivi); uno che arriva alla consegna dopo non c\'entra');
ok([ord('arrivato', { consegna: '2026-12-10', arrivato: OGGI }, { len: 4 }), ord('inviato', { consegna: '2026-12-10', strutturaId: 's2' }, { len: 4 }), ord('inviato', { consegna: '2026-12-10', tipo: 'prodotti' }, { caf: 50 })].every(o => { const p = ob(mBiancheria, [o]); return p.gia === false && p.consegna === '2026-12-10' && righeB(p) === 'len 4, cop 5, tap 3 da contare'; }), 'magazzino: solo un ordine di biancheria non ancora arrivato, della stessa struttura e per quella consegna, sposta la proposta');
po = ob(mBiancheria, null, { lavanderia: { giorni: [], anticipo: 1 } });
ok(po.suRichiesta === true && po.consegna === '2026-12-09' && po.entro === OGGI && po.fino === '2026-12-16' && righeB(po) === 'len 7, cop 10, tap 4 da contare' && ob(mBiancheria, [ord('inviato', { consegna: '2026-12-09' }, { len: 7 })], { lavanderia: { giorni: [] } }).consegna === '2026-12-16', 'magazzino: senza giorni fissi la proposta copre la settimana che comincia dalla prima consegna possibile', po);
ok(righeB(ob(mBiancheria, null, REG, '2026-12-10')) === 'len 9, cop 10, tap 3 da contare' && ob(mBiancheria, null, REG, '2026-12-10').consegna === '2026-12-14' && righeB(M.ordineBiancheria(mBiancheria, 's2', OGGI, REG, mDati)) === 'len 6 da contare, fed 4 da contare, cop 5 da contare, tap 1 da contare' && M.ordineBiancheria(null, 's1', OGGI, null, null).righe.length === 0, 'magazzino: la proposta vale per la struttura e per il giorno che le si chiede');
const REG0 = { lavanderia: { giorni: [2], anticipo: 0 } };
po = ob([contato(LEN, 5, OGGI)], null, REG0);
ok(po.consegna === OGGI && po.entro === OGGI && po.fino === '2026-12-15' && righeB(po) === 'len 7' && righeB(ob([contato(LEN, 5, '2026-12-07')], null, REG0)) === 'len 9' && ob([contato(LEN, 5, OGGI)], [ord('inviato', { consegna: OGGI }, { len: 7 })], REG0).consegna === '2026-12-15' && righeB(ob([contato(LEN, 5, OGGI)], [ord('inviato', { consegna: OGGI }, { len: 7 })], REG0)) === 'len 2', 'magazzino: senza preavviso, nel giorno di consegna si ordina ancora per oggi, e i cambi di oggi si contano una volta sola', po);
ok(sc(contato(LEN, 1, '2026-12-07'), OGGI).q === -1 && righeB(ob([contato(LEN, 1, '2026-12-07')])) === 'len 10' && righeB(ob([contato(LEN, 1, '2026-12-07')], [ord('inviato', { consegna: '2026-12-10' }, { len: 10 })])) === 'len 5' && righeB(ob([contato(LEN, 1, '2026-12-07')], [ord('inviato', { consegna: '2026-12-10' }, { len: 10 }), ord('inviato', { consegna: '2026-12-14' }, { len: 5 })])) === '', 'magazzino: quello che manca già oggi entra nell\'ordine, una volta sola');
// l'ordine già mandato per la prossima consegna non basta: quello che manca fino alla consegna dopo è un'aggiunta, ancora in tempo
po = ob(mBiancheria, [ord('inviato', { consegna: '2026-12-10' }, { len: 2, cop: 5, tap: 3 })]);
ok(po.gia === true && po.consegna === '2026-12-14' && js(po.aggiunta) === js({ consegna: '2026-12-10', entro: '2026-12-09', fino: '2026-12-14', righe: [{ articoloId: 'len', nome: 'Lenzuolo matrimoniale', q: 2, daContare: false }] }) && righeB(po) === 'len 5, cop 5, tap 2 da contare',
  'magazzino: se l\'ordine già mandato per la prossima consegna non basta, quello che manca diventa un\'aggiunta per la stessa consegna (in tempo: entro la vigilia), e la proposta per la consegna dopo la conta come già mandata', po);
ok(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-10' }, { len: 2, cop: 5, tap: 3 }), ord('inviato', { consegna: '2026-12-10' }, { len: 2 })]).aggiunta === null && righeB(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-10' }, { len: 2, cop: 5, tap: 3 }), ord('inviato', { consegna: '2026-12-10' }, { len: 2 })])) === 'len 5, cop 5, tap 2 da contare',
  'magazzino: segnata l\'aggiunta, non c\'è più niente da aggiungere e la proposta per la consegna dopo resta la stessa');
ok(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-10' }, { len: 4, cop: 5 })]).aggiunta === null && righeB(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-10' }, { len: 4, cop: 5 })])).includes('tap 5 da contare'),
  'magazzino: l\'aggiunta è solo per la biancheria contata: quella mai contata (qui il tappetino, non ordinato) resta nella proposta per la consegna dopo, come se lo scaffale fosse vuoto', righeB(ob(mBiancheria, [ord('inviato', { consegna: '2026-12-10' }, { len: 4, cop: 5 })])));
// senza giorni fissi: un ordine che arriva in mezzo alla settimana proposta conta dal suo giorno, così non si riordina quello che arriva già
const REGsr = { lavanderia: { giorni: [], anticipo: 1 } };
ok(righeB(ob([contato(LEN, 5, OGGI)], null, REGsr)) === 'len 7' && righeB(ob([contato(LEN, 5, OGGI)], [ord('inviato', { consegna: '2026-12-13' }, { len: 10 })], REGsr)) === 'len 1' && righeB(ob([contato(LEN, 5, OGGI)], [ord('inviato', { consegna: '2026-12-16' }, { len: 10 })], REGsr)) === 'len 7',
  'magazzino: si ordina la mancanza più grande dei giorni coperti, contando ogni arrivo nel suo giorno (un ordine della settimana dopo non si riordina)');
// la biancheria che finisce prima della prossima consegna possibile: nessun ordine arriva in tempo, e va detto
ok(js(ob([contato(LEN, 2, '2026-12-10')], null, REG, '2026-12-10').prima) === js([{ articoloId: 'len', nome: 'Lenzuolo matrimoniale', finisce: '2026-12-13' }]) && js(ob([contato(LEN, 3, '2026-12-10')], null, REG, '2026-12-10').prima) === '[]' && js(ob([LEN], null, REG, '2026-12-10').prima) === '[]'
  && js(ob([contato(LEN, 2, '2026-12-10')], null, REG0, '2026-12-08').prima) === '[]' && js(ob([contato(LEN, -1, '2026-12-08')], null, REG, '2026-12-08').prima) === '[]',
  'magazzino: si dice la biancheria contata che finisce (scende sotto zero) prima della prossima consegna; arrivare giusti a zero non è finire; con la consegna di oggi non c\'è un prima');
// articoli che non si usano in una struttura, scorta minima diversa da una struttura all'altra
ok(M.inUso({ attivo: true }, 's1') && !M.inUso({ strutture: { s1: false } }, 's1') && M.inUso({ strutture: { s1: false } }, 's2') && M.inUso({ strutture: { s1: false } }) && !M.inUso({ attivo: false }, 's2') && M.inUso({ strutture: 'boh' }, 's1') && M.inUso({ strutture: { s1: 0 } }, 's1') && !M.inUso(null, 's1'),
  'magazzino: un articolo si usa ovunque, tranne dove è segnato che non si usa');
ok(M.minimo({ minimo: 2, minimi: { s1: 5 } }, 's1') === 5 && M.minimo({ minimo: 2, minimi: { s1: 5 } }, 's2') === 2 && M.minimo({ minimo: 2, minimi: { s1: '' } }, 's1') === 2 && M.minimo({ minimo: 2, minimi: { s1: 0 } }, 's1') === 0 && M.minimo({ minimo: 2, minimi: { s1: -3 } }, 's1') === 0 && M.minimo({ minimo: 2, minimi: 'x' }, 's1') === 2 && M.minimo({}, 's1') === 0,
  'magazzino: la scorta minima di una struttura vince su quella dell\'articolo; vuota vale quella dell\'articolo');
// due settimane seguendo le proposte: si ordina l'ultimo giorno utile e la consegna arriva nel suo giorno
const simOrdini = [], simArticoli = [contato(LEN, 5, OGGI), contato(COP, 0, OGGI), contato(TAP, 0, OGGI), contato(FED, 30, OGGI)], simPassi = [], simSotto = [];
for (let g = OGGI; g <= '2026-12-22'; g = G.addDays(g, 1)) {
  const d = { ...mDati, ordini: simOrdini };
  simOrdini.forEach(o => { if (o.stato === 'inviato' && o.consegna === g) Object.assign(o, { stato: 'arrivato', arrivato: g }); });
  const p = M.ordineBiancheria(simArticoli, 's1', g, REG, d);
  if (p.aggiunta && p.aggiunta.entro === g) { simOrdini.push(ord('inviato', { consegna: p.aggiunta.consegna }, Object.fromEntries(p.aggiunta.righe.map(r => [r.articoloId, r.q])))); simPassi.push(g.slice(8) + ' aggiunta per il ' + p.aggiunta.consegna.slice(8)); }
  if (p.entro === g && p.righe.length) { simOrdini.push(ord('inviato', { consegna: p.consegna }, Object.fromEntries(p.righe.map(r => [r.articoloId, r.q])))); simPassi.push(g.slice(8) + ' per il ' + p.consegna.slice(8) + ': ' + righeB(p)); }
  if (g >= '2026-12-10') simArticoli.forEach(a => { if (M.scorta(a, 's1', g, d).q < (a.minimo || 0)) simSotto.push(a.id + ' ' + g); });
}
ok(simPassi.join('; ') === '09 per il 10: len 4, cop 5, tap 3; 13 per il 14: len 5, cop 5, tap 2' && simSotto.length === 0 && simOrdini.every(o => o.stato === 'arrivato') && simArticoli.map(a => M.scorta(a, 's1', '2026-12-22', { ...mDati, ordini: simOrdini }).q).join() === '2,3,0,18', 'magazzino: seguendo le proposte per due settimane si ordina una volta per consegna e la biancheria non scende mai sotto la scorta minima', simPassi.concat(simSotto));
// la lista della spesa: guarda avanti 14 giorni, compra per 30
const CAR = { id: 'car', nome: 'Carta igienica', tipo: 'prodotto', ordine: 9, quanto: 0.5, per: 'notte', minimo: 8, confezione: 10 }, DET = { id: 'det', nome: 'Detersivo lavatrice', tipo: 'prodotto', ordine: 12, quanto: 0.05, per: 'cambio', minimo: 1, link: 'javascript:alert(1)' };
const SAC = { id: 'sac', nome: 'Sacchi spazzatura', tipo: 'prodotto', ordine: 15, quanto: 2, per: 'cambio', minimo: 10, confezione: 20 }, SPU = { id: 'spu', nome: 'Spugne', tipo: 'prodotto', ordine: 16, quanto: 0.1, per: 'cambio', minimo: 2, confezione: 3 };
const mProdotti = [contato(SPU, 2, OGGI), SAC, contato(DET, 0, OGGI), contato({ ...SAP, link: 'http://esempio.invalid/sapone' }, 1.2, OGGI), contato(CAR, 40, OGGI), contato(CAF, 60, OGGI), contato({ ...CAF, id: 'dec', nome: 'Cialde decaffeinato', attivo: false }, 0, OGGI), contato(LEN, 0, OGGI)];
const ls = (articoli, ordini, regole, oggi) => M.listaSpesa(articoli, 's1', oggi || OGGI, regole, ordini ? { ...mDati, ordini } : mDati), righeS = l => l.righe.map(r => r.articoloId + ' ' + r.q).join(', ');
let sp2 = ls(mProdotti);
ok(righeS(sp2) === 'caf 50, sap 1, det 2, spu 3' && js(sp2.daContare) === js([{ articoloId: 'sac', nome: 'Sacchi spazzatura' }]) && Object.keys(sp2).join() === 'righe,daContare', 'magazzino: in lista i prodotti che entro 14 giorni scendono sotto la scorta minima o ci sono già; quelli mai contati a parte; biancheria e articoli spenti mai', sp2);
ok(js(sp2.righe[0]) === js({ articoloId: 'caf', nome: 'Cialde caffè', resta: 60, finisce: '2026-12-16', giorni: 8, q: 50, link: 'https://esempio.invalid/cialde' }) && js(sp2.righe[1]) === js({ articoloId: 'sap', nome: 'Sapone mani', resta: 1.2, finisce: null, giorni: null, q: 1, link: '' })
  && js(sp2.righe[2]) === js({ articoloId: 'det', nome: 'Detersivo lavatrice', resta: 0, finisce: '2026-12-09', giorni: 1, q: 2, link: '' }), 'magazzino: ogni riga dice quanto resta, quando finisce, quanto comprare (per 30 giorni più la scorta minima, a confezioni intere) e il link, solo se è https', sp2.righe);
ok(righeS(ls(mProdotti, null, { giorniSpesa: 14, copertura: 3 })) === 'caf 50, sap 1, det 2, spu 3' && righeS(ls(mProdotti, null, { giorniSpesa: 3, copertura: 30 })) === 'det 2, spu 3' && righeS(ls([contato(CAF, 150, OGGI), contato(CAR, 40, OGGI)])) === '' && ls(mProdotti, null, { giorniSpesa: 3, copertura: 30 }).righe.every(r => r.q >= 1 && Number.isInteger(r.q)), 'magazzino: si compra a confezioni intere, mai meno di una; fuori dai giorni guardati non si compra ancora niente');
const inS2 = (det, spu) => M.listaSpesa([{ ...DET, scorte: { s2: { q: det, quando: OGGI } } }, { ...SPU, scorte: { s2: { q: spu, quando: OGGI } } }], 's2', '2026-12-11', null, mDati).righe;
ok(js(inS2(0.5, 2.1)) === js([{ articoloId: 'det', nome: 'Detersivo lavatrice', resta: 0.45, finisce: null, giorni: null, q: 1, link: '' }]) && js(inS2(1.05, 2)) === js([{ articoloId: 'spu', nome: 'Spugne', resta: 1.9, finisce: null, giorni: null, q: 3, link: '' }]) && inS2(1.05, 2.1).length === 0, 'magazzino: un prodotto già sotto la scorta minima è in lista anche se nei prossimi giorni non lo usa nessuno; uno che ci arriva giusto no', inS2(0.5, 2.1));
const comprati = ord('inviato', { tipo: 'prodotti', consegna: '2026-12-11' }, { caf: 50, det: 2, sap: 1, spu: 3 });
ok(righeS(ls(mProdotti, [comprati])) === '' && righeS(ls(mProdotti, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-11' }, { caf: 10 })])) === 'caf 50, sap 1, det 2, spu 3' && righeS(ls(mProdotti, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-11', strutturaId: 's2' }, { caf: 50, det: 2, sap: 1, spu: 3 })])) === 'caf 50, sap 1, det 2, spu 3', 'magazzino: quello che è stato comprato e deve ancora arrivare non torna in lista, nemmeno se intanto lo scaffale è vuoto');
ok(js(ls(mProdotti, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-11' }, { caf: 10 })]).righe[0]) === js({ articoloId: 'caf', nome: 'Cialde caffè', resta: 60, finisce: '2027-01-02', giorni: 25, q: 50, link: 'https://esempio.invalid/cialde' }) && righeS(ls([contato({ ...CAF, confezione: 1 }, 60, OGGI)], [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-11' }, { caf: 10 })])) === 'caf 40', 'magazzino: se quello che è stato comprato non basta, in lista torna solo la differenza');
const dopoLaSpesa = (articoli, regole) => righeS(ls(articoli, [ord('inviato', { tipo: 'prodotti', consegna: '2026-12-11' }, Object.fromEntries(ls(articoli, null, regole).righe.map(r => [r.articoloId, r.q])))], regole));
const CAF1 = contato({ ...CAF, confezione: 1 }, 60, OGGI);
ok(dopoLaSpesa(mProdotti) === '' && dopoLaSpesa(mProdotti, { giorniSpesa: 14, copertura: 3 }) === '' && dopoLaSpesa(mProdotti, { giorniSpesa: 30, copertura: 1 }) === '' && righeS(ls([CAF1], null, { giorniSpesa: 14, copertura: 3 })) === 'caf 30' && dopoLaSpesa([CAF1], { giorniSpesa: 14, copertura: 3 }) === '' && righeS(ls([CAF1], null, { giorniSpesa: 14, copertura: 14 })) === 'caf 30', 'magazzino: comprato quello che dice la lista, la lista si svuota: un acquisto copre almeno i giorni che la lista guarda');
ok(righeB(ob([contato({ ...LEN, strutture: { s1: false } }, 0, OGGI), contato(TAP, 0, OGGI)])) === 'tap 3' && righeB(ob([contato({ ...LEN, minimi: { s1: 6 } }, 5, OGGI)])) === 'len 8' && righeB(ob([contato({ ...LEN, minimi: { s2: 6 } }, 5, OGGI)])) === 'len 4'
  && ls([contato({ ...DET, strutture: { s1: false } }, 0, OGGI), { ...SAC, strutture: { s1: false } }]).righe.length === 0 && ls([contato({ ...DET, strutture: { s1: false } }, 0, OGGI), { ...SAC, strutture: { s1: false } }]).daContare.length === 0
  && js(M.corredo([LEN, { ...TAP, strutture: { s1: false } }], { ospiti: 2, notti: 1 }, 's1')) === js([{ nome: 'Lenzuolo matrimoniale', q: 2 }]) && M.corredo([LEN, { ...TAP, strutture: { s1: false } }], { ospiti: 2, notti: 1 }, 's2').length === 2,
  'magazzino: un articolo che non si usa in una struttura non entra lì nell\'ordine, nella lista della spesa, tra i da contare e in «Da portare»; la scorta minima della struttura conta nella proposta');
const SAPm = { ...SAP, minimo: 0, confezione: 1 };
ok(righeS(ls([contato({ ...SAPm, minimi: { s1: 10 } }, 4, OGGI)])) === 'sap 7' && righeS(ls([contato({ ...SAPm, minimi: { s2: 10 } }, 4, OGGI)])) === '' && righeS(ls([contato({ ...SAPm, minimo: 10, minimi: { s1: 0 } }, 4, OGGI)])) === ''
  && pv2(contato({ ...SAPm, minimi: { s1: 10 } }, 4, OGGI), 14).sottoMinimo === OGGI && pv2(contato({ ...SAPm, minimi: { s2: 10 } }, 4, OGGI), 14).sottoMinimo === null && pv2(contato({ ...SAPm, minimo: 10, minimi: { s1: 0 } }, 4, OGGI), 14).sottoMinimo === null,
  'magazzino: la scorta minima della struttura conta anche nella lista della spesa e nella previsione (quella dell\'articolo vale dove la struttura non ne ha una sua)', righeS(ls([contato({ ...SAPm, minimi: { s1: 10 } }, 4, OGGI)])));
// la biancheria di un cambio, il messaggio per la lavanderia, gli articoli consigliati, i link
ok(js(M.corredo(mBiancheria, { ospiti: 3, notti: 2 })) === js([{ nome: 'Lenzuolo matrimoniale', q: 3 }, { nome: 'Federa', q: 3 }, { nome: 'Copripiumino', q: 2 }, { nome: 'Tappetino bagno', q: 1 }]) && js(M.corredo(mBiancheria, { ospiti: 0, notti: 2 })) === js([{ nome: 'Tappetino bagno', q: 1 }]) && M.corredo(mProdotti.slice(0, 7), { ospiti: 2, notti: 2 }).length === 0 && M.corredo(null, {}).length === 0, 'magazzino: la biancheria da portare per un cambio, solo gli articoli attivi e solo quelli che servono');
// quanti pezzi, a parole: serve alla riga "Da portare" delle pulizie
const pz = (q, n) => M.pezzi(q, n), daPortare = M.corredo(M.ARTICOLI_CONSIGLIATI, { ospiti: 2, notti: 3 }).map(x => pz(x.q, x.nome)).join(', ');
ok(daPortare === '2 lenzuola matrimoniali, 2 federe, 1 copripiumino, 2 teli doccia, 2 asciugamani viso, 2 asciugamani ospite, 1 tappetino bagno', 'magazzino: la biancheria da portare detta a parole, con il plurale dove serve', daPortare);
ok(pz(1, 'Lenzuolo matrimoniale') === '1 lenzuolo matrimoniale' && pz(3, 'Copripiumino') === '3 copripiumini' && pz(4, 'Tappetino bagno') === '4 tappetini bagno' && pz('3', '  Telo   mare ') === '3 teli mare' && pz(0, 'Telo doccia') === '0 teli doccia', 'magazzino: uno resta al singolare, più di uno va al plurale; la parola che specifica ("doccia", "bagno") non cambia');
ok(pz(2, 'Federa grande') === '2 federe grandi' && pz(2, 'Lenzuolo singolo') === '2 lenzuola singole' && pz(2, 'Coperta singola') === '2 coperte singole' && pz(2, 'Asciugamano bianco') === '2 asciugamani bianchi' && pz(2, 'Telo doccia grande') === '2 teli doccia grandi' && pz(2, 'Piumone invernale') === '2 piumoni invernali', 'magazzino: gli aggettivi più comuni seguono il nome, anche con "lenzuola" che è femminile');
ok(pz(2, 'Tovaglia') === '2 tovaglie' && pz(2, 'Accappatoio') === '2 accappatoi' && pz(2, 'Strofinaccio') === '2 strofinacci' && pz(2, 'Sacco biancheria') === '2 sacchi biancheria' && pz(2, 'Guanciale') === '2 guanciali' && pz(2, 'Camicia') === '2 camicie' && pz(2, 'Fascia') === '2 fasce', 'magazzino: i plurali che non finiscono semplicemente in -i e in -e');
ok(pz(2, 'Federe') === '2 federe' && pz(2, 'Lenzuola matrimoniali') === '2 lenzuola matrimoniali' && pz(2, 'Asciugamani') === '2 asciugamani' && pz(2, 'Set cortesia') === '2 set cortesia' && pz(2, 'Plaid') === '2 plaid' && pz(2, 'Federa 50x80') === '2 federe 50x80' && pz(2, 'PROVA Tovaglia') === '2 PROVA Tovaglia' && pz(1, 'PROVA Tovaglia') === '1 PROVA Tovaglia',
  'magazzino: un nome già al plurale, una parola straniera o una sigla restano come sono: nel dubbio non si inventa un plurale');
ok(pz(2, '') === '2' && pz(2, null) === '2' && pz(null, 'Telo') === '0 teli' && pz(2.5, 'Telo') === '2,5 teli' && !/undefined|null|NaN/.test(pz(undefined, undefined)), 'magazzino: senza nome resta il numero, e il numero ha la virgola');
const msg = M.messaggioOrdine('Lavanderia Prova', 'Residenza di prova', '2026-12-10', [{ articoloId: 'len', nome: 'Lenzuolo matrimoniale', q: 12 }, { articoloId: 'fed', nome: 'Federa', q: 0 }, { articoloId: 'cop', nome: ' Copripiumino ', q: 6 }]);
ok(msg === 'Buongiorno Lavanderia Prova,\nvi mando l\'ordine della biancheria per Residenza di prova, da consegnare giovedì 10 dicembre:\n\n12 x Lenzuolo matrimoniale\n6 x Copripiumino\n\nGrazie e buona giornata.', 'magazzino: il messaggio per la lavanderia, una riga per articolo e il giorno di consegna scritto per intero', msg);
ok(M.messaggioOrdine('', '', '2027-01-01', [{ nome: 'Federa', q: 2 }]) === 'Buongiorno,\nvi mando l\'ordine della biancheria, da consegnare venerdì 1 gennaio:\n\n2 x Federa\n\nGrazie e buona giornata.' && M.messaggioOrdine('Lavanderia Prova', 'Residenza di prova', '2026-12-10', [{ nome: 'Federa', q: 0 }]) === '' && M.messaggioOrdine('x', 'y', '2026-12-10', null) === ''
  && M.messaggioOrdine(null, null, 'boh', [{ nome: 'Federa', q: 2 }]).startsWith('Buongiorno,\nvi mando l\'ordine della biancheria:\n\n2 x Federa') && !/undefined|null|NaN|  /.test(M.messaggioOrdine(undefined, undefined, undefined, [{ q: 2 }, { nome: 'Federa', q: 1 }])), 'magazzino: il messaggio resta pulito anche senza nomi, e senza righe non c\'è nessun messaggio');
ok(M.messaggioOrdine(' Lavanderia  Prova ', '', '2026-13-45', [{ nome: 'Federa', q: 2.2 }, { nome: 'Telo  doccia', q: '3' }, null, { q: 1 }, { nome: 'Niente', q: 'x' }, { nome: 'Meno', q: -2 }]) === 'Buongiorno Lavanderia Prova,\nvi mando l\'ordine della biancheria:\n\n3 x Federa\n3 x Telo doccia\n1 x\n\nGrazie e buona giornata.' && M.messaggioOrdine('', '', '2026-12-10', 'boh') === '', 'magazzino: nel messaggio le quantità sono intere, per eccesso; un giorno che non esiste non si scrive');
ok(M.messaggioOrdine('Lavanderia Prova', 'Residenza di prova', '2026-12-10', [{ nome: 'Lenzuolo matrimoniale', q: 2 }], true) === 'Buongiorno Lavanderia Prova,\nall\'ordine della biancheria per Residenza di prova da consegnare giovedì 10 dicembre vi chiedo di aggiungere:\n\n2 x Lenzuolo matrimoniale\n\nGrazie e buona giornata.'
  && M.messaggioOrdine('', '', 'boh', [{ nome: 'Federa', q: 1 }], true) === 'Buongiorno,\nall\'ordine della biancheria vi chiedo di aggiungere:\n\n1 x Federa\n\nGrazie e buona giornata.' && M.messaggioOrdine('x', 'y', '2026-12-10', [], true) === '', 'magazzino: il messaggio di un\'aggiunta dice che va aggiunta all\'ordine già mandato, non che lo sostituisce');
/* L'email per la lavanderia: oggetto, contatto, indirizzi, impostazioni. Le stesse funzioni sono copiate nella funzione del server "posta". */
ok(M.oggettoOrdine('Residenza  di prova', '2026-12-10', false) === 'Ordine della biancheria per giovedì 10 dicembre, Residenza di prova' && M.oggettoOrdine('', '2026-12-10', true) === 'Aggiunta all\'ordine della biancheria per giovedì 10 dicembre'
  && M.oggettoOrdine(null, 'boh', false) === 'Ordine della biancheria' && M.oggettoOrdine('Casa', '2027-01-01', true) === 'Aggiunta all\'ordine della biancheria per venerdì 1 gennaio, Casa', 'magazzino: l\'oggetto dell\'email dice il giorno di consegna, la struttura, e se è un\'aggiunta');
ok(JSON.stringify(M.contatto(' ordini@lavanderia.example.com ')) === '{"k":"email","v":"ordini@lavanderia.example.com"}' && JSON.stringify(M.contatto('+39 333 123 4567')) === '{"k":"whatsapp","v":"393331234567"}'
  && M.contatto('0039 (333) 123-4567').v === '393331234567' && M.contatto('').k === '' && M.contatto('333 1234567').k === 'errore' && /prefisso/.test(M.contatto('333 1234567').t) && M.contatto('ordini@').k === 'errore' && M.contatto('lavanderia').k === 'errore',
  'magazzino: il contatto della lavanderia è un numero WhatsApp con il prefisso oppure un\'email');
const buoneE = ['ordini@lavanderia.example.com', ' Titolare.Prova+ordini@sub.example.it ', 'a_b-c%d@x-y.example.co'], storteE = ['', null, 'ordini@', '@example.com', 'ordini@example', 'a b@example.com', 'a@example.com, b@example.com', 'Nome <a@example.com>',
  'a@example.com\nBcc: b@example.com', 'a@@example.com', '.a@example.com', 'a..b@example.com', 'a.@example.com', 'a@example..com', 'a@-.com', 'a"b@example.com', 'a@exa_mple.com', 'x'.repeat(65) + '@example.com', 'a@' + 'b'.repeat(250) + '.com', 'a@example.c'];
ok(buoneE.every(v => M.email(v) === v.trim()) && storteE.every(v => M.email(v) === ''), 'magazzino: un indirizzo a cui mandare da soli ha solo lettere, cifre e pochi segni: niente spazi, virgole, nomi, a capo o secondi indirizzi', storteE.filter(v => M.email(v) !== ''));
const MP = (p, l) => M.posta(p, l === undefined ? { lavanderia: { nome: ' Lavanderia  Prova ', contatto: 'ordini@lavanderia.example.com' } } : l);
ok(JSON.stringify(MP({ mittente: 'ordini@ordini.example.com', risposte: 'titolare@example.com', nome: ' Palazzo  di Prova ' })) === JSON.stringify({ mittente: 'ordini@ordini.example.com', nome: 'Palazzo di Prova', risposte: 'titolare@example.com', lavanderia: { nome: 'Lavanderia Prova', email: 'ordini@lavanderia.example.com' }, manca: '' }),
  'magazzino: le impostazioni dell\'email, tutte scritte: pronta');
ok(MP({}).manca === 'mittente' && MP({ mittente: 'ordini@ordini.example.com' }).manca === 'risposte' && MP({ mittente: 'x@example.com', risposte: 'y@example.com' }, { lavanderia: { contatto: '+39 333 1234567' } }).manca === 'lavanderia'
  && MP({ mittente: 'x@example.com', risposte: 'y@example.com' }, null).manca === 'lavanderia' && MP(null, 'boh').manca === 'mittente' && MP({ mittente: 'x@example.com', risposte: 'y@example.com' }, { lavanderia: 'boh' }).manca === 'lavanderia'
  && MP({ mittente: 'Nome <x@example.com>', risposte: 'y@example.com' }).manca === 'mittente', 'magazzino: che cosa manca, nell\'ordine in cui lo si scrive; i valori strani non rompono niente');
ok(MP({ nome: 'Palazzo "Prova" <altro@example.com>, ordini; (x) [y]\n:z' }).nome === 'Palazzo Prova altro example.com ordini x y z', 'magazzino: il nome del mittente non può contenere un indirizzo né i segni che lo separano', MP({ nome: 'Palazzo "Prova" <altro@example.com>, ordini; (x) [y]\n:z' }).nome);
const AC = M.ARTICOLI_CONSIGLIATI, voce = a => [a.nome, a.quanto, a.per, a.confezione, a.minimo].join(' ');
ok(AC.filter(a => a.tipo === 'biancheria').map(voce).join(', ') === 'Lenzuolo matrimoniale 1 ospite 1 0, Federa 1 ospite 1 0, Copripiumino 0.5 ospite 1 0, Telo doccia 1 ospite 1 0, Asciugamano viso 1 ospite 1 0, Asciugamano ospite 1 ospite 1 0, Tappetino bagno 1 cambio 1 0', 'magazzino: la biancheria consigliata', AC.filter(a => a.tipo === 'biancheria').map(voce));
ok(AC.filter(a => a.tipo === 'prodotto').map(voce).join(', ') === 'Cialde caffè 2 notte 50 20, Carta igienica 0.5 notte 10 8, Bagnoschiuma monodose 1 ospite 50 10, Sapone mani 0.1 cambio 1 1, Detersivo lavatrice 0.05 cambio 1 1, Detersivo pavimenti 0.03 cambio 1 1, Sgrassatore 0.03 cambio 1 1, Sacchi spazzatura 2 cambio 20 10, Spugne 0.1 cambio 3 2', 'magazzino: i prodotti consigliati', AC.filter(a => a.tipo === 'prodotto').map(voce));
ok(AC.length === 16 && new Set(AC.map(a => a.nome)).size === 16 && AC.every((a, i) => a.ordine === i + 1 && a.attivo === true && a.quanto > 0 && ['cambio', 'ospite', 'notte'].includes(a.per) && Number.isInteger(a.confezione) && a.confezione >= 1 && a.minimo >= 0 && !('id' in a) && !('scorte' in a)), 'magazzino: gli articoli consigliati sono ben formati e pronti da salvare (senza id e senza conteggi)');
ok(M.link(' https://esempio.invalid/cialde?x=1 ') === 'https://esempio.invalid/cialde?x=1' && M.link('http://esempio.invalid/') === '' && M.link('javascript:alert(1)') === '' && M.link('esempio.invalid') === '' && M.link('') === '' && M.link(null) === '' && M.link('data:text/html,ciao') === '', 'magazzino: un link per comprare è buono solo se è https');
const primaA = js(mProdotti), primaD = js(mDati);
ls(mProdotti.slice().reverse(), [comprati]); ob(mBiancheria.slice().reverse(), [giaOrdinato]); M.corredo(mBiancheria, { ospiti: 2, notti: 1 });
ok(js(mProdotti) === primaA && js(mDati) === primaD && righeS(ls(mProdotti.slice().reverse())) === righeS(sp2) && righeB(ob(mBiancheria.slice().reverse())) === 'len 4, cop 5, tap 3 da contare', 'magazzino: i conti non toccano i dati che ricevono e non dipendono dall\'ordine in cui arrivano');

/* Tre confini dei conti del magazzino, trovati rompendo apposta le regole una alla volta: senza queste prove l'errore non si vedeva. */
ok(M.uso(bi(0.4, 'ospite'), { ospiti: 3, notti: 1 }) === 2 && M.uso(bi(0.3, 'cambio'), { ospiti: 2, notti: 2 }) === 1 && M.uso(bi(0.34, 'ospite'), { ospiti: 1, notti: 1 }) === 1 && M.uso(bi(0.55, 'ospite'), { ospiti: 2, notti: 1 }) === 2,
  'magazzino: per la biancheria anche poco più di un pezzo intero vale un pezzo in più (1,2 fa 2; 0,3 fa 1), non il pezzo più vicino');
const uConf = [{ id: 'uc', strutturaId: 'sc', posti: 2 }], artConf = [{ id: 'ac', nome: 'PROVA Cialde', tipo: 'prodotto', ordine: 1, attivo: true, quanto: 4, per: 'cambio', minimo: 0, confezione: 1, scorte: { sc: { q: 3, quando: OGGI } } }];
const listaConf = (partenze, regole) => M.listaSpesa(artConf, 'sc', OGGI, regole, { unita: uConf, ordini: [], prenotazioni: partenze.map((n, i) => ({ id: 'pc' + i, unitaId: 'uc', arrivo: G.addDays(OGGI, n - 1), partenza: G.addDays(OGGI, n), adulti: 2, stato: 'confermata', referente: 'PROVA Confine ' + i })) }).righe;
ok(listaConf([7], { giorniSpesa: 7, copertura: 30 }).length === 1 && listaConf([8], { giorniSpesa: 7, copertura: 30 }).length === 0 && listaConf([8], { giorniSpesa: 8, copertura: 30 }).length === 1,
  'magazzino, lista della spesa: guarda fino all\'ultimo dei giorni indicati, compreso, e non un giorno oltre');
ok(listaConf([7, 10], { giorniSpesa: 7, copertura: 10 })[0].q === 5 && listaConf([7, 11], { giorniSpesa: 7, copertura: 10 })[0].q === 1 && listaConf([7, 11], { giorniSpesa: 7, copertura: 11 })[0].q === 5,
  'magazzino, lista della spesa: un acquisto copre fino all\'ultimo giorno di copertura, compreso, e non un giorno oltre');

/* --- il numero che compone il pulsante «Chiama» della chat (il campo del telefono è testo libero) --- */
{
  const casiTel = {
 '+39 045 000000': '+39045000000', '045 8000000 (9-20)': '0458000000', '333 1234567 - 24h': '3331234567', '+39 333 1234567 ore 9-20': '+393331234567', '045/8000000': '0458000000',
 'Chiara 333 1234567': '3331234567', '045 8000000 / 333 1234567': '0458000000', '0039 045 8000000': '+390458000000', 'Interno 2: 045 8000000': '0458000000', '12345': '', '': '', 'chiedi in portineria': '',
 '+39 333 1234567 24h': '+393331234567', '045 8001234 9-18': '0458001234', '345 1234567 7 giorni su 7': '3451234567', '(+39) 345 1234567': '+393451234567', '+39 (0)45 8001234': '+390458001234',
 '+1 (212) 555-0100': '+12125550100', '045 800 12 34': '0458001234', '333 1234567, ore 9-20': '3331234567', '333 1234567 Chiara': '3331234567', '045.8001234': '0458001234', '045-8001234': '0458001234',
 'Tel. 333 1234567 (Chiara)': '3331234567', '333 1234567 o 045 8000000': '3331234567', '+39 333 1234567 +39 045 8000000': '+393331234567',
 '045 8001234, 333 1234567': '0458001234', '045 8001234; 333 1234567': '0458001234', '045 8001234 (333 1234567)': '0458001234', '+39 333 123 45 67 WhatsApp': '+393331234567', '+39 045 800 12 34 dalle 9 alle 18': '+390458001234',
 'Tel.333 1234567': '3331234567', 'Chiara:333 1234567': '3331234567', 'tel:045 8001234': '0458001234', 'Cell:3331234567': '3331234567', '333 1234567 (9 - 20)': '3331234567', '333 1234567 24/7': '3331234567', '333 1234567 7/7': '3331234567',
 '045 8000000/333 1234567': '0458000000', '333 1234567/045 8000000': '3331234567', '333 1234567 oppure 045 8000000': '3331234567', '333 123 4567 / 045 800 0000': '3331234567', '333 1234567 - 045 8000000': '3331234567', '333 1234567 – 045 8000000': '3331234567',
 '333-1234567': '3331234567', '333 1234567 dalle 9.00 alle 18.00': '3331234567', '333 1234567 9:00-18:00': '3331234567', '333 1234567 h24': '3331234567', '333 1234567 24h/24': '3331234567', '333 1234567 24 ore su 24': '3331234567',
 '+39 333 1234567 7/7': '+393331234567', '045 800 1234 24/7': '0458001234', '045 8001234 24 ore': '0458001234', 'Chiara: 333 1234567': '3331234567', 'Chiara +39 333 1234567': '+393331234567', '+39 333 123 4567': '+393331234567',
 '+44 20 7946 0958': '+442079460958', '+49 30 12345678': '+493012345678', '+33 1 23 45 67 89': '+33123456789', '+1 212 555 0100': '+12125550100', '+1-212-555-0100': '+12125550100', '0039 333 1234567': '+393331234567', '00 39 333 1234567': '+393331234567',
 '+39 045 8001234 int. 2': '+390458001234', '045 8001234 int 2': '0458001234', '045 8001234 interno 2': '0458001234', '045 8001234 ext 12': '0458001234', '333 1234567 (WhatsApp)': '3331234567', 'WhatsApp 333 1234567': '3331234567',
 '333.123.4567': '3331234567', '333 12 34 567': '3331234567', '3 3 3 1 2 3 4 5 6 7': '3331234567', '+39 3331234567 / +39 3339876543': '+393331234567', '+393331234567 o +393339876543': '+393331234567',
 '333 1234567 o 333 7654321': '3331234567', '333 1234567 e 333 7654321': '3331234567', '333 1234567 Chiara, 333 7654321 Marco': '3331234567', 'Chiara 333 1234567 Marco 333 7654321': '3331234567',
 '333 1234567 2 linee': '3331234567', '045 8000000 2 linee': '0458000000', '045 8000000 int. 12': '0458000000', '333 1234567 ore 9 - 18': '3331234567', '333 1234567 ore 9 – 18': '3331234567', '333 1234567 9 - 18': '3331234567',
 '333 1234567 (9 - 18)': '3331234567', '333 1234567 dalle 8 alle 20': '3331234567', '045 8000000 8-20': '0458000000', '045 8000000 08:00-20:00': '0458000000', '045 8000000 8.30-19.30': '0458000000', '045 8000000 8.30 - 19.30': '0458000000',
 '333 1234567 tutti i giorni': '3331234567', '333 1234567 1 persona': '3331234567', '045 800 00 00 dalle 9': '0458000000', '045 8000000 Lun-Ven 9-18': '0458000000', '045 8000000 lun-ven': '0458000000', '045 8000000 (lun–ven 9–18)': '0458000000',
 '045 8000000 9–18': '0458000000', '045 8000000 9—18': '0458000000', '+39 045 8000000 9-18': '+390458000000', '+39 045 800 0000 h 9-18': '+390458000000', '+39 333 1234567 (24h)': '+393331234567', '3331234567 24h': '3331234567',
 '3331234567 / 24h': '3331234567', '333 1234567 - 24/24': '3331234567', '333 1234567 - 24 su 24': '3331234567', '333 1234567 sempre': '3331234567', '333 1234567 2': '3331234567', '045 8000000 3': '0458000000', '045 8000000 15': '0458000000',
 '045 800 0000 15': '0458000000', '045 8000 000 15 giorni': '0458000000', '333 123 4567 12 ore': '3331234567', '+39 045 800 0000 12 h': '+390458000000', '045 80 00 000 12h': '0458000000',
 '112': '', '800 123456': '800123456', '+39 112': '', 'solo WhatsApp': '', '333': '', '+39': '', '++39 333 1234567': '3331234567', '333 1234567 +': '3331234567', 'n. 333 1234567': '3331234567', '333 1234567.': '3331234567',
}

  const sbagliati = Object.entries(casiTel).filter(([c, atteso]) => { const r = G.numeroDaChiamare(c); return (r ? r.n : '') !== atteso; });
  ok(!sbagliati.length, 'telefono: ' + Object.keys(casiTel).length + ' modi di scriverlo, ognuno con il numero giusto o senza pulsante' + (sbagliati.length ? ': ' + JSON.stringify(sbagliati.slice(0, 4).map(([c]) => [c, G.numeroDaChiamare(c)])) : ''));
  const r1 = G.numeroDaChiamare('+39 (0)45 8001234 dalle 9 alle 18'), r2 = G.numeroDaChiamare('Tel.333 1234567 (Chiara)');
  ok(r1.t === '+39 045 8001234' && r2.t === '333 1234567', 'telefono: sul pulsante si legge il numero come è scritto, senza orari né nomi', [r1, r2]);
  /* Un numero vero, con davanti e dietro quello che una persona può scriverci: il pulsante compone quel numero, oppure non compare. Mai un altro. */
  const numeri = [['333 1234567', '3331234567'], ['3331234567', '3331234567'], ['333 123 4567', '3331234567'], ['333 12 34 567', '3331234567'], ['333-1234567', '3331234567'], ['333.123.4567', '3331234567'],
    ['+39 333 1234567', '+393331234567'], ['+39 333 123 45 67', '+393331234567'], ['0039 333 1234567', '+393331234567'], ['(+39) 333 1234567', '+393331234567'],
    ['045 8001234', '0458001234'], ['045 800 1234', '0458001234'], ['045 800 12 34', '0458001234'], ['045/8001234', '0458001234'], ['045-8001234', '0458001234'], ['+39 045 8001234', '+390458001234'], ['+39 (0)45 8001234', '+390458001234'],
    ['06 12345678', '0612345678'], ['+44 20 7946 0958', '+442079460958'], ['+49 30 12345678', '+493012345678'], ['+1 212 555 0100', '+12125550100']];
  const prima = ['', 'Tel. ', 'Tel.', 'tel:', 'Chiara ', 'Chiara: ', 'Cell:', 'WhatsApp ', 'Interno 2: ', 'n. ', 'Numero: '];
  const dopo = ['', '.', ',', ' 24h', ' h24', ' 24/7', ' 7/7', ' 24 ore su 24', ' 7 giorni su 7', ' dalle 9 alle 18', ' 9-18', ' 9 - 18', ' (9-18)', ' (9 - 20)', ' 8.30-19.30', ' 08:00-20:00', ' ore 9-20',
    ' (WhatsApp)', ' WhatsApp', ' Chiara', ' (Chiara)', ', 333 7654321', '; 045 8000000', ' / 333 7654321', ' o 045 8000000', ' oppure 333 7654321', ' e 333 7654321', ' - 333 7654321', '/333 7654321', ' (333 7654321)',
    ' 2 linee', ' int. 2', ' interno 12', ' ext 12', ' 1', ' 2', ' 15', ' sempre', ' tutti i giorni', ' lun-ven', ' Lun-Ven 9-18', ' (lun–ven 9–18)', ' 9–18', ' - 24h', ' / 24h', ' 12 h', ' 12h'];
  let tot = 0, nulli = 0; const altri = [];
  for (const [scritto, giusto] of numeri) for (const p of prima) for (const d of dopo) {
    tot++; const r = G.numeroDaChiamare(p + scritto + d);
    if (!r) nulli++; else if (r.n !== giusto) altri.push([p + scritto + d, r.n]);
  }
  ok(!altri.length && nulli < tot / 100, 'telefono: su ' + tot + ' combinazioni il pulsante non compone mai un numero diverso (' + nulli + ' senza pulsante)' + (altri.length ? ': ' + JSON.stringify(altri.slice(0, 4)) : ''));
}

console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
process.exit(fail ? 1 : 0);
