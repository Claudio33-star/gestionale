// Controllo incrociato dei conti del magazzino: duemila magazzini generati a caso (sempre gli stessi: il caso parte da un numero fisso),
// con prenotazioni, conteggi, ordini e regole di fantasia. Per ognuno si rifà a mano la scorta giorno per giorno, dalle regole scritte, e si
// controlla che le proposte tengano: date giuste, confezioni intere, niente sotto la scorta minima fino alla consegna dopo, niente di troppo,
// niente proposto due volte, e una lista della spesa che si svuota dopo l'acquisto. Dove logica.test.js prova una regola alla volta con un
// caso scelto, qui si cercano le combinazioni a cui nessuno ha pensato.
// Uso: node test/magazzino-casi.test.js   (prima: python3 build.py)
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
const G = new Function(html.match(/<script id="logica">([\s\S]*?)<\/script>/)[1] + '; return G;')(), M = G.magazzino;
/* Un generatore di numeri a caso che parte sempre dallo stesso punto (mulberry32): i casi sono tanti e diversi, ma a ogni lancio sono gli stessi.
   Va fatto con Math.imul: moltiplicando numeri grandi con * si perde precisione e la serie si ripete dopo poche decine di valori. */
let seme = 20261209;
const caso = () => { seme = (seme + 0x6D2B79F5) | 0; let t = Math.imul(seme ^ (seme >>> 15), 1 | seme); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const tra = (a, b) => a + Math.floor(caso() * (b - a + 1)), scegli = v => v[tra(0, v.length - 1)];
const OGGI = '2027-03-10', g = n => G.addDays(OGGI, n), clona = o => JSON.parse(JSON.stringify(o));
const problemi = {}; const nota = (k, d) => { (problemi[k] = problemi[k] || []).push(d); };
function mondo() {
  const unita = [{ id: 'u1', strutturaId: 's1', posti: tra(1, 4) }, { id: 'u2', strutturaId: 's1', posti: tra(1, 4) }, { id: 'u3', strutturaId: 's1', posti: 2 }, { id: 'x1', strutturaId: 's2', posti: 2 }];
  const prenotazioni = []; let n = 0;
  for (const u of unita) { let giorno = tra(-12, -2);
    while (giorno < 40) { const notti = tra(1, 5), arrivo = giorno, partenza = giorno + notti;
      if (caso() < 0.75) prenotazioni.push({ id: 'p' + (++n), unitaId: u.id, arrivo: g(arrivo), partenza: g(partenza), adulti: caso() < 0.15 ? 0 : tra(1, 4), bambini: caso() < 0.2 ? 1 : 0,
        stato: caso() < 0.08 ? 'cancellata' : caso() < 0.1 ? 'opzione' : 'confermata', ...scegli([{ referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'PROVA ' + n }, { referente: 'Chiusa' }, { referente: 'Chiusano PROVA', totale: 300 }]) });   /* una data chiusa, e un ospite che si chiama Chiusano */
      giorno = partenza + tra(0, 3); } }
  const articoli = [];
  /* Dove si usa e la scorta minima della struttura: di solito niente (vale per tutte), a volte spento qui o altrove, a volte una scorta minima sua. */
  const dove = () => scegli([{}, {}, {}, {}, { strutture: { s1: false } }, { strutture: { s2: false } }, { minimi: { s1: scegli([0, 3, 8]) } }, { minimi: { s2: 9 } }]);
  for (let i = 0; i < 5; i++) articoli.push({ id: 'b' + i, nome: 'Biancheria ' + i, tipo: 'biancheria', ordine: i, attivo: caso() < 0.9, ...dove(), quanto: scegli([1, 1, 0.5, 2, 1]), per: scegli(['ospite', 'ospite', 'cambio', 'notte']), minimo: scegli([0, 0, 2, 5]), confezione: scegli([1, 1, 1, 5, 10]),
    scorte: caso() < 0.8 ? { s1: { q: tra(0, 30), quando: g(tra(-8, 0)), ...scegli([{}, { ora: '2027-03-01T08:00:00.000Z' }, { ora: '2027-03-20T08:00:00.000Z' }]) } } : {} });   /* l'istante del conteggio a volte manca, a volte viene prima degli arrivi, a volte dopo */
  for (let i = 0; i < 5; i++) articoli.push({ id: 'c' + i, nome: 'Prodotto ' + i, tipo: 'prodotto', ordine: 10 + i, attivo: true, ...dove(), quanto: scegli([2, 0.5, 1, 0.1, 0.05]), per: scegli(['notte', 'ospite', 'cambio']), minimo: scegli([0, 1, 8, 20]), confezione: scegli([1, 3, 10, 50]),
    scorte: caso() < 0.85 ? { s1: { q: scegli([0, 1.5, 4, 12, 40, 100]), quando: g(tra(-8, 0)) } } : {} });
  const giorni = caso() < 0.2 ? [] : [...new Set(Array.from({ length: tra(1, 3) }, () => tra(1, 7)))];
  const regole = { lavanderia: { nome: 'Lavanderia Prova', giorni, anticipo: tra(0, 3) }, giorniSpesa: scegli([7, 14, 21]), copertura: scegli([10, 30, 45]) };
  const ordini = [];
  if (caso() < 0.4) ordini.push({ id: 'o1', tipo: 'biancheria', strutturaId: 's1', stato: 'arrivato', arrivato: g(tra(-6, 0)), ...(caso() < 0.8 ? { arrivatoOra: '2027-03-09T10:00:00.000Z' } : {}), consegna: g(-3), righe: [{ articoloId: 'b0', q: tra(1, 8) }, { articoloId: 'b1', q: tra(1, 8) }] });
  if (caso() < 0.3) ordini.push({ id: 'o2', tipo: 'prodotti', strutturaId: 's1', stato: 'inviato', consegna: g(tra(-2, 5)), righe: [{ articoloId: 'c0', q: 50 }] });
  if (caso() < 0.2) ordini.push({ id: 'o3', tipo: 'biancheria', strutturaId: 's2', stato: 'inviato', consegna: g(1), righe: [{ articoloId: 'b0', q: 99 }] });
  /* Biancheria già ordinata e non ancora arrivata: in ritardo (conta da oggi), oppure attesa proprio alla prossima consegna (la proposta passa a quella dopo). */
  const inViaggio = caso();
  if (inViaggio < 0.2) ordini.push({ id: 'o4', tipo: 'biancheria', strutturaId: 's1', stato: 'inviato', consegna: g(tra(-3, 0)), righe: [{ articoloId: 'b0', q: tra(1, 12) }, { articoloId: 'b2', q: tra(1, 12) }] });
  else if (inViaggio < 0.4) ordini.push({ id: 'o5', tipo: 'biancheria', strutturaId: 's1', stato: 'inviato', consegna: M.consegne(regole.lavanderia, OGGI).prossima, righe: [{ articoloId: 'b1', q: tra(1, 12) }, { articoloId: 'b3', q: tra(1, 12) }, { articoloId: 'b0', q: tra(0, 4) }] });
  /* e a volte un ordine che arriva più avanti, anche in mezzo ai giorni che la proposta copre (succede soprattutto senza giorni fissi) */
  if (caso() < 0.3) ordini.push({ id: 'o6', tipo: 'biancheria', strutturaId: 's1', stato: 'inviato', consegna: G.addDays(M.consegne(regole.lavanderia, OGGI).prossima, tra(1, 9)), righe: [{ articoloId: 'b0', q: tra(1, 10) }, { articoloId: 'b2', q: tra(1, 10) }] });
  return { unita, prenotazioni, articoli, regole, dati: { prenotazioni, unita, ordini } };
}
// La scorta giorno per giorno, rifatta qui a mano dalle regole scritte. Non usa le funzioni che si stanno controllando, tranne uso e ospitiDi
// (quanto usa un soggiorno e quanti ospiti contare): quelle due le prova logica.test.js, un caso alla volta.
function simula(a, w, finoA) {
  const c = (a.scorte || {}).s1; if (!c) return null;
  const mie = new Set(w.unita.filter(u => u.strutturaId === 's1').map(u => u.id)), chiusa = p => /^(chius|doppione)/i.test(String(p.referente || '')) && !(p.totale > 0);
  const usoIl = giorno => w.prenotazioni.filter(p => p.partenza === giorno && mie.has(p.unitaId) && p.stato !== 'cancellata' && !chiusa(p))
    .reduce((t, p) => t + M.uso(a, { ospiti: M.ospitiDi(p, w.unita.find(u => u.id === p.unitaId)), notti: G.diffDays(p.arrivo, p.partenza) }), 0);
  const pezziDi = o => (o.righe || []).filter(r => r.articoloId === a.id).reduce((t, r) => t + r.q, 0);
  /* Si parte dal conteggio, più un arrivo segnato quello stesso giorno ma dopo. Se il conteggio è di oggi, la biancheria ordinata e in ritardo
     (che conta "da oggi") va aggiunta subito: il giro dei giorni qui sotto comincia da domani. */
  let q = c.q + w.dati.ordini.filter(x => x.strutturaId === 's1' && x.stato === 'arrivato' && x.arrivato === c.quando && Date.parse(x.arrivatoOra) > Date.parse(c.ora)).reduce((t, x) => t + pezziDi(x), 0);
  if (c.quando >= OGGI) q += w.dati.ordini.filter(x => x.strutturaId === 's1' && x.stato === 'inviato' && x.consegna <= OGGI).reduce((t, x) => t + pezziDi(x), 0);
  const serie = {};
  if (c.quando === OGGI) serie[OGGI] = Math.round(q * 1e6) / 1e6;   /* contato oggi: la scorta di oggi è questa, e la finestra di una consegna di oggi comincia qui */
  for (let giorno = G.addDays(c.quando, 1); giorno <= finoA; giorno = G.addDays(giorno, 1)) {
    for (const o of w.dati.ordini) {
      if (o.strutturaId !== 's1') continue;
      const pezzi = (o.righe || []).filter(r => r.articoloId === a.id).reduce((t, r) => t + r.q, 0);
      if (o.stato === 'arrivato' && o.arrivato === giorno) q += pezzi;
      if (o.stato === 'inviato' && (o.consegna > OGGI ? o.consegna : OGGI) === giorno && giorno >= OGGI) q += pezzi;
    }
    q -= usoIl(giorno); serie[giorno] = Math.round(q * 1e6) / 1e6;
  }
  /* un ordine in arrivo "oggi" quando il conteggio è di oggi */
  return { serie, usoIl };
}
/* La scorta minima e l'uso nella struttura s1, rifatti qui dalle regole scritte. */
const minimoS1 = a => (a.minimi && a.minimi.s1 != null ? a.minimi.s1 : a.minimo) || 0, inUsoS1 = a => a.attivo !== false && !(a.strutture && a.strutture.s1 === false);
const stessoGiornoDi = (a, w) => { const c = a.scorte.s1; return w.dati.ordini.filter(x => x.strutturaId === 's1' && x.stato === 'arrivato' && x.arrivato === c.quando && Date.parse(x.arrivatoOra) > Date.parse(c.ora)).reduce((t, x) => t + (x.righe || []).filter(r => r.articoloId === a.id).reduce((u, r) => u + r.q, 0), 0); };
let casi = 0, proposte = 0, liste = 0, sottoGiaOggi = 0; const diversi = new Set();
for (let k = 0; k < 2000; k++) {
  const w = mondo(), prima = JSON.stringify(w);
  casi++; diversi.add(prima);
  const o = M.ordineBiancheria(w.articoli, 's1', OGGI, w.regole, w.dati);
  if (JSON.stringify(w) !== prima) nota('ordineBiancheria cambia i dati ricevuti', k);
  const cons = M.consegne(w.regole.lavanderia, OGGI);
  if (!(o.consegna >= OGGI && o.fino > o.consegna && o.entro >= OGGI && o.entro <= o.consegna)) nota('date della proposta fuori posto', { k, o: [o.entro, o.consegna, o.fino] });
  if (!o.suRichiesta && !w.regole.lavanderia.giorni.includes(G.dow(o.consegna) || 7)) nota('consegna in un giorno in cui la lavanderia non consegna', { k, consegna: o.consegna, giorni: w.regole.lavanderia.giorni });
  if (G.diffDays(OGGI, cons.prossima) < w.regole.lavanderia.anticipo) nota('la prossima consegna non lascia il preavviso', { k, cons, ant: w.regole.lavanderia.anticipo });
  for (const r of o.righe) {
    proposte++;
    const a = w.articoli.find(x => x.id === r.articoloId);
    if (!(r.q > 0) || !Number.isInteger(r.q) || r.q % Math.max(1, a.confezione) !== 0) nota('quantità non intera o non a confezioni', { k, r, conf: a.confezione });
    if (a.tipo !== 'biancheria' || !inUsoS1(a)) nota('nella proposta c\'è un articolo che non doveva esserci', { k, r });
  }
  for (const r of (o.aggiunta || { righe: [] }).righe) {
    const a = w.articoli.find(x => x.id === r.articoloId);
    if (!(r.q > 0) || !Number.isInteger(r.q) || r.q % Math.max(1, a.confezione) !== 0 || a.tipo !== 'biancheria' || !inUsoS1(a)) nota('aggiunta: riga non a confezioni o articolo che non doveva esserci', { k, r });
  }
  if (o.aggiunta && !(o.gia && o.aggiunta.consegna === cons.prossima && o.aggiunta.entro >= OGGI && o.aggiunta.fino === o.consegna)) nota('aggiunta senza un ordine già mandato, o con le date fuori posto', { k, aggiunta: o.aggiunta, gia: o.gia, cons });
  // Con l'ordine proposto segnato, per tutta la finestra coperta (dalla consegna alla vigilia della consegna dopo) la biancheria contata non scende sotto la scorta minima.
  /* Si segnano la proposta e, se c'è, l'aggiunta alla prossima consegna: da lì (dalla prossima consegna, se l'ordine era già mandato) alla vigilia
     della consegna dopo, la biancheria contata non deve scendere sotto la scorta minima. */
  const conOrdine = clona(w); conOrdine.dati.ordini.push({ id: 'nuovo', tipo: 'biancheria', strutturaId: 's1', stato: 'inviato', consegna: o.consegna, righe: o.righe.map(r => ({ articoloId: r.articoloId, q: r.q })) }); conOrdine.dati.prenotazioni = conOrdine.prenotazioni; conOrdine.dati.unita = conOrdine.unita;
  if (o.aggiunta) conOrdine.dati.ordini.push({ id: 'aggiunta', tipo: 'biancheria', strutturaId: 's1', stato: 'inviato', consegna: o.aggiunta.consegna, righe: o.aggiunta.righe.map(r => ({ articoloId: r.articoloId, q: r.q })) });
  const dal = o.gia ? cons.prossima : o.consegna;
  const sottoIl = (a, mondo, da, a2) => Object.entries(simula(a, mondo, G.addDays(o.fino, -1)).serie).filter(([giorno]) => giorno >= da && giorno < a2).find(([, q]) => q < minimoS1(a) - 1e-6);
  for (const a of w.articoli.filter(x => x.tipo === 'biancheria' && inUsoS1(x) && (x.scorte || {}).s1)) {
    const s = simula(a, conOrdine, G.addDays(o.fino, -1)); if (!s) continue;
    const sotto = sottoIl(a, conOrdine, dal, o.fino);
    if (sotto) nota('con l\'ordine proposto (e l\'aggiunta) la biancheria scende sotto la scorta minima prima della consegna dopo', { k, art: a.id, giorno: sotto[0], q: sotto[1], minimo: minimoS1(a), proposta: (o.righe.find(r => r.articoloId === a.id) || {}).q || 0, aggiunta: o.aggiunta, consegna: o.consegna, fino: o.fino });
    // e non se ne ordina più di quanto serve: togliendo una confezione dalla proposta (o dall'aggiunta), nei giorni che copre si scende sotto il minimo
    for (const [chi, da, a2, righe] of [['nuovo', o.consegna, o.fino, o.righe], ['aggiunta', cons.prossima, o.consegna, (o.aggiunta || { righe: [] }).righe]]) {
      const riga = righe.find(r => r.articoloId === a.id); if (!riga) continue;
      const meno = clona(conOrdine); meno.dati.prenotazioni = meno.prenotazioni; meno.dati.unita = meno.unita; meno.dati.ordini.find(x => x.id === chi).righe.find(r => r.articoloId === a.id).q -= Math.max(1, a.confezione);
      if (!sottoIl(a, meno, da, a2)) nota('la proposta (' + chi + ') è più alta del necessario di almeno una confezione', { k, art: a.id, q: riga.q, conf: a.confezione });
    }
    // "prima": finisce (scende sotto zero) prima della prossima consegna possibile, secondo la scorta rifatta a mano senza ordini nuovi
    const giu = Object.entries(simula(a, w, G.addDays(cons.prossima, -1)).serie).filter(([giorno]) => giorno >= OGGI).find(([, q]) => q < -1e-6);
    const detto = (o.prima || []).find(x => x.articoloId === a.id);
    if (!!giu !== !!detto || (giu && detto.finisce !== giu[0])) nota('«prima» non dice la biancheria che finisce prima della prossima consegna', { k, art: a.id, giu, detto });
    // la scorta di oggi calcolata dalla funzione è quella rifatta a mano
    const mia = simula(a, w, OGGI), sua = M.scorta(a, 's1', OGGI, w.dati).q, c = a.scorte.s1;
    /* La serie rifatta a mano conta da oggi anche la biancheria ordinata e in ritardo, che nella scorta di oggi non c'è ancora: la si toglie.
       Con il conteggio fatto oggi la serie non ha giorni: vale il conteggio, più un arrivo segnato oggi dopo il conteggio. */
    const inRitardo = w.dati.ordini.filter(x => x.strutturaId === 's1' && x.stato === 'inviato' && x.consegna <= OGGI).reduce((t, x) => t + (x.righe || []).filter(r => r.articoloId === a.id).reduce((u, r) => u + r.q, 0), 0);
    const attesa = c.quando === OGGI ? c.q + stessoGiornoDi(a, w) : mia.serie[OGGI] - inRitardo;
    if (Math.abs(sua - attesa) > 1e-6) nota('scorta di oggi diversa da quella rifatta a mano', { k, art: a.id, sua, attesa, inRitardo, quando: c.quando });
  }
  // Segnato l'ordine, la proposta passa alla consegna dopo e non ripropone le stesse cose per la stessa consegna.
  const o2 = M.ordineBiancheria(conOrdine.articoli, 's1', OGGI, conOrdine.regole, conOrdine.dati);
  if (o.righe.length && o.consegna === cons.prossima && !(o2.gia && o2.consegna === cons.successiva)) nota('dopo aver segnato l\'ordine la proposta non passa alla consegna dopo', { k, o: o.consegna, o2: [o2.gia, o2.consegna], cons });
  // Lista della spesa
  const l = M.listaSpesa(w.articoli, 's1', OGGI, w.regole, w.dati);
  for (const r of l.righe) {
    liste++;
    const a = w.articoli.find(x => x.id === r.articoloId), conf = Math.max(1, a.confezione);
    if (!(r.q >= conf) || !Number.isInteger(r.q) || r.q % conf !== 0) nota('lista della spesa: quantità non a confezioni', { k, r, conf });
    if (!(a.scorte || {}).s1) nota('lista della spesa: c\'è un prodotto mai contato', { k, r });
    if (!inUsoS1(a)) nota('lista della spesa: c\'è un prodotto che qui non si usa', { k, r });
  }
  for (const x of l.daContare) if ((w.articoli.find(a => a.id === x.articoloId).scorte || {}).s1) nota('lista della spesa: segnato da contare un prodotto contato', { k, x });
  /* Un prodotto contato che qui è già sotto la sua scorta minima (quella della struttura, se ne ha una) e che nessuno ha già comprato è in lista,
     e la previsione lo dice sotto la scorta minima da oggi. */
  for (const a of w.articoli.filter(x => x.tipo === 'prodotto' && inUsoS1(x) && (x.scorte || {}).s1)) {
    const s = M.scorta(a, 's1', OGGI, w.dati).q, comprato = w.dati.ordini.some(x => x.strutturaId === 's1' && x.stato === 'inviato' && (x.righe || []).some(r => r.articoloId === a.id));
    if (comprato || !(s < minimoS1(a) - 1e-6)) continue;
    sottoGiaOggi++;
    if (!l.righe.some(r => r.articoloId === a.id)) nota('lista della spesa: manca un prodotto già sotto la sua scorta minima', { k, art: a.id, s, minimo: minimoS1(a), minimi: a.minimi });
    if (M.previsione(a, 's1', OGGI, 30, w.dati).sottoMinimo !== OGGI) nota('previsione: un prodotto già sotto la scorta minima non lo è da oggi', { k, art: a.id, s, minimo: minimoS1(a) });
  }
  // Comprato quello che dice la lista, niente resta in lista.
  if (l.righe.length) { const comprato = clona(w); comprato.dati.prenotazioni = comprato.prenotazioni; comprato.dati.unita = comprato.unita; comprato.dati.ordini.push({ id: 'spesa', tipo: 'prodotti', strutturaId: 's1', stato: 'inviato', consegna: g(3), righe: l.righe.map(r => ({ articoloId: r.articoloId, q: r.q })) });
    const l2 = M.listaSpesa(comprato.articoli, 's1', OGGI, comprato.regole, comprato.dati);
    if (l2.righe.length) nota('dopo «Segna come comprati» resta qualcosa in lista', { k, restano: l2.righe.map(r => [r.articoloId, r.q, r.resta]), copertura: w.regole.copertura, giorniSpesa: w.regole.giorniSpesa }); }
  // previsione coerente con la scorta
  for (const a of w.articoli.filter(x => (x.scorte || {}).s1 && x.attivo !== false)) { const p = M.previsione(a, 's1', OGGI, 30, w.dati), s = M.scorta(a, 's1', OGGI, w.dati).q;
    if (p.oggi !== s) nota('previsione: la scorta di oggi non è quella di scorta()', { k, art: a.id, p: p.oggi, s });
    if (p.finisce && (p.giorni !== G.diffDays(OGGI, p.finisce) || p.finisce < OGGI)) nota('previsione: giorni e data di fine non tornano', { k, p }); }
}
console.log('casi:', casi, '(tutti diversi: ' + (diversi.size === casi ? 'sì' : 'NO') + ') · righe di proposta controllate:', proposte, '· righe di lista controllate:', liste, '· prodotti già sotto la scorta minima:', sottoGiaOggi);
const chiavi = Object.keys(problemi);
for (const c of chiavi) console.log('FAIL ' + problemi[c].length + ' casi: ' + c + ' -> per esempio ' + JSON.stringify(problemi[c][0]).slice(0, 500));
if (!(proposte > 3000 && liste > 3000 && sottoGiaOggi > 300 && diversi.size === casi)) { console.log('FAIL i casi generati non bastano: ' + diversi.size + ' diversi su ' + casi + ', ' + proposte + ' proposte, ' + liste + ' righe di lista'); process.exitCode = 1; }
if (chiavi.length) process.exitCode = 1;
console.log(process.exitCode ? 'QUALCOSA NON TORNA' : 'TUTTO OK');
