/* ----- Magazzino -----
   La biancheria (a noleggio: la lavanderia porta quella pulita e ritira quella usata) e i prodotti di consumo, struttura per struttura.
   Di ogni articolo si conta quanti ce ne sono: da lì in poi i conti li fa G.magazzino (in 00-logica.js) con le prenotazioni,
   e dice quanti ne restano adesso e quando finiscono. Qui ci sono la sezione, con i suoi tre riquadri (l'ordine alla lavanderia, la lista
   della spesa, quello che deve arrivare) e i due elenchi, e i suoi fogli: contare, aggiungere o cambiare un articolo, la lavanderia e le regole,
   l'ordine da controllare e confermare, l'arrivo. Da qui escono anche il riquadro "Magazzino" di Oggi e la riga "Da portare" delle Pulizie.
   L'app non ordina e non compra niente: prepara, e poi fa tutto chi gestisce le case. */
const MAG_ORIZZONTE = 30; /* quanti giorni avanti si guarda per dire quanto dura un articolo */
const MAG_PER = { cambio: 'A ogni cambio', ospite: 'Per ogni ospite', notte: 'Per ogni ospite, ogni notte' };
const MAG_GIORNI = [['Lun', 'il lunedì'], ['Mar', 'il martedì'], ['Mer', 'il mercoledì'], ['Gio', 'il giovedì'], ['Ven', 'il venerdì'], ['Sab', 'il sabato'], ['Dom', 'la domenica']];
const MAG_TIPO = {
  biancheria: { ico: 'letto', col: 'ottanio', nota: 'La porta la lavanderia. Si conta a pezzi interi e finisce nell\'ordine per la lavanderia.', conf: 'La lavanderia consegna a pacchi da' },
  prodotto: { ico: 'magazzino', col: 'arancio', nota: 'Si compra. Quando sta per finire entra nella lista della spesa.', conf: 'Si compra in confezioni da' }
};

/* Quello che serve ai conti di G.magazzino: prenotazioni, unità e ordini, ognuno con il suo id. */
const magDati = () => ({ prenotazioni: arr('prenotazioni'), unita: arr('unita'), ordini: arr('ordini') });
/* La scheda impostazioni/magazzino, con i valori di partenza dove manca qualcosa. */
const magRegole = () => G.magazzino.regole(S.d.impostazioni.magazzino);
/* Il magazzino si tiene per le strutture che hanno almeno un'unità attiva. */
const magStrutture = () => { const attive = unitaAttive(); return struttureOrd().filter(s => attive.some(u => u.strutturaId === s.id)); };
/* La struttura scelta: l'ultima toccata, se c'è ancora, altrimenti la prima. */
function magSid(strutture) {
  const l = strutture || magStrutture();
  if (!l.some(s => s.id === ui.mag.str)) ui.mag.str = l.length ? l[0].id : '';
  return ui.mag.str;
}
/* Tutto quello che serve per disegnare il magazzino di una struttura (quella scelta, se non se ne indica una). */
function magContesto(sid) {
  const strutture = magStrutture();
  if (!sid) sid = magSid(strutture);
  return { oggi: G.todayStr(), sid, struttura: S.d.strutture[sid] || null, strutture, articoli: arr('articoli').sort(perNome), dati: magDati(), regole: magRegole() };
}

/* Un numero scritto in un campo, anche con la virgola: vuoto o non valido dà NaN. Valgono solo cifre, con la virgola (o il punto) dei decimali
   e un segno davanti: niente spazi in mezzo, niente «1e3». Niente punti delle migliaia: «1.200» scritto all'italiana è milleduecento, ma letto
   come un numero qualunque varrebbe 1,2 senza nessun errore (magPunti lo riconosce, per dirlo). I numeri dell'archivio passano così come sono. */
const magPunti = v => /^[+-]?\d{1,3}(\.\d{3})+$/.test(String(v ?? '').trim());
const magNum = v => {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  return /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s) && !magPunti(s) ? Number(s.replace(',', '.')) : NaN;
};
/* Che cosa dire di un campo che non è un numero: con i punti delle migliaia lo si dice, altrimenti il messaggio del campo. */
const magNonNumero = (v, altrimenti) => magPunti(v) ? 'Scrivi il numero senza il punto delle migliaia: per esempio 1200.' : altrimenti;
/* Un numero da leggere: al massimo due decimali, con la virgola. */
const magCifra = n => String(Math.round(n * 100) / 100).replace('.', ',');
/* Un numero da rimettere in un campo, con la virgola come lo scrive una persona: vuoto se non c'è.
   I campi numerici del magazzino sono campi di testo (con la tastiera dei numeri): un campo "number" lascerebbe decidere al browser,
   secondo la lingua del dispositivo, se la virgola vale, e con un browser in inglese «1,5» diventerebbe 15 senza nessun errore. */
const magVirgola = n => String(n).replace('.', ',');
const magInCampo = v => Number.isFinite(magNum(v)) ? magVirgola(magNum(v)) : '';
/* La scorta da leggere: i decimali non si mostrano ("circa 3"); sotto zero vuol dire che manca; mai contato non ha numero. */
function magQuanto(q) {
  if (q == null) return { pre: '', n: '', k: 'vuoto', t: 'Da contare' };
  let pre = '', n = q, k = '';
  if (q < 0) { n = Math.max(1, Math.round(-q)); pre = n === 1 ? 'manca' : 'mancano'; k = 'bad'; }
  else if (!Number.isInteger(q)) { pre = q < 0.5 ? 'meno di' : 'circa'; n = Math.max(1, Math.round(q)); }
  return { pre, n: String(n), k, t: (pre ? pre + ' ' : '') + n };
}
/* La regola a parole: "1 per ospite", "2 per ospite a notte", "1 a ogni cambio". Sotto l'uno si dice ogni quanti: "1 ogni 2 ospiti". */
function magRegola(a) {
  const per = MAG_PER[a.per] ? a.per : 'cambio';
  /* La biancheria a ogni cambio si conta a pezzi interi: 0,5 vuol dire comunque un pezzo a ogni cambio, ed è quello che dicono i conti. */
  let q = magNum(a.quanto);
  if (a.tipo === 'biancheria' && per === 'cambio' && q > 0) q = Math.ceil(q);
  if (!(q > 0)) return 'Quanto ne serve è da scrivere';
  const ogni = Math.round(1 / q);
  if (q >= 1 || ogni < 2) return magCifra(q) + ' ' + { cambio: 'a ogni cambio', ospite: 'per ospite', notte: 'per ospite a notte' }[per];
  return (Math.abs(1 / q - ogni) > 0.02 ? 'circa ' : '') + '1 ogni ' + ogni + ' ' + { cambio: 'cambi', ospite: 'ospiti', notte: 'notti, per ospite' }[per];
}
/* Un giorno dentro una frase: "il 3 dicembre", "l'8 dicembre", "il 1º gennaio". L'anno si aggiunge solo se il giorno è lontano
   più di dieci mesi da oggi: prima non serve a capire di quale dicembre si parla. */
function ilGiorno(s, oggi) {
  const d = G.toDate(s), n = d.getUTCDate(), lontano = Math.abs(G.diffDays(s, oggi || G.todayStr())) > 300;
  return (n === 8 || n === 11 ? 'l\'' + n : 'il ' + n + (n === 1 ? 'º' : '')) + ' ' + MESI_L[d.getUTCMonth()] + (lontano ? ' ' + d.getUTCFullYear() : '');
}
const magGiornoDetto = (g, oggi) => g === oggi ? 'oggi' : g === G.addDays(oggi, -1) ? 'ieri' : ilGiorno(g, oggi);
/* Quanto dura un articolo, da una previsione di G.magazzino: finito, finisce tra pochi giorni (si dice il giorno), oppure basta per un po'.
   Un prodotto che è nella lista della spesa (inLista) non è mai detto in verde: è sotto la scorta minima, o ci arriva presto. */
function magDurata(p, inLista, oggi) {
  if (!p || p.oggi == null) return null;
  if (p.oggi <= 0) return { k: 'bad', t: 'È finito' };
  if (p.finisce && p.giorni <= 1) return { k: 'warn', t: 'Finisce domani' };
  if (p.finisce && p.giorni <= 6) return { k: 'warn', t: 'Finisce ' + GIORNI_L[G.dow(p.finisce)] };
  /* Senza il giorno in cui scende sotto la scorta minima non si dice «Sotto la scorta minima»: sarebbe falso. */
  if (inLista) { const tra = p.sottoMinimo ? G.diffDays(oggi, p.sottoMinimo) : null; return { k: 'warn', t: tra > 1 ? 'Scorta bassa tra ' + tra + ' giorni' : tra === 1 ? 'Scorta bassa da domani' : tra === 0 ? 'Sotto la scorta minima' : 'Scorta bassa' }; }
  if (!p.finisce) return { k: 'ok', t: 'Basta per più di un mese' };
  return { k: 'ok', t: 'Basta per ' + p.giorni + ' giorni' };
}
/* Il contatto della lavanderia: un numero di WhatsApp (k 'whatsapp') oppure un indirizzo email (k 'email'). Vedi G.magazzino.contatto. */
const magContatto = v => G.magazzino.contatto(v);
/* A che punto è un articolo nella struttura del contesto: la scorta di adesso (s), la previsione (p), il numero da leggere (q), quanto dura (d).
   Spento: non in uso, oppure non si usa in questa struttura (altrove: si usa in un'altra). "inLista": gli articoli nella lista della spesa.
   Per i prodotti la previsione guarda almeno quanto la lista della spesa, così la pillola dice lo stesso giorno della lista. */
function magStato(a, c, inLista) {
  if (!G.magazzino.inUso(a, c.sid)) return { spento: true, altrove: a.attivo !== false, s: null, p: null, q: null, d: null };
  const giorni = a.tipo === 'prodotto' ? Math.max(MAG_ORIZZONTE, Number(c.regole.giorniSpesa) || 0) : MAG_ORIZZONTE;
  const s = G.magazzino.scorta(a, c.sid, c.oggi, c.dati), p = G.magazzino.previsione(a, c.sid, c.oggi, giorni, c.dati);
  return { spento: false, s, p, q: magQuanto(s.q), d: magDurata(p, !!(inLista && inLista.has(a.id)), c.oggi) };
}

/* ===== La sezione ===== */
function vMagazzino() {
  const strutture = magStrutture(), testa = { t: 'Magazzino', s: 'Biancheria e prodotti: quanti ce ne sono e quando finiscono' };
  if (!strutture.length) return { ...testa, h: `<div class="card">${vuotoG('magazzino', 'Non ci sono ancora unità attive', 'Il magazzino si tiene struttura per struttura: aggiungi prima camere e appartamenti.', '<a class="btn sm" href="#impostazioni">Apri le impostazioni</a>')}</div>` };
  const c = magContesto();
  if (!c.articoli.length) return { ...testa, h: magVuoto() };
  const lista = new Set(G.magazzino.listaSpesa(c.articoli, c.sid, c.oggi, c.regole, c.dati).righe.map(r => r.articoloId));
  const righe = c.articoli.map(a => ({ a, oggi: c.oggi, ...magStato(a, c, lista) })), attivi = righe.filter(r => !r.spento), daContare = attivi.filter(r => r.s.q == null).length;
  const scelta = strutture.length > 1 ? `<div class="chips mg-str" role="group" aria-label="Struttura">${strutture.map(s => `<button type="button" class="chip" data-act="mag-str" data-v="${esc(s.id)}" aria-pressed="${s.id === c.sid}">${esc(s.nome)}</button>`).join('')}</div>` : '';
  const sopra = magCardOrdine(c) + magCardSpesa(c);
  return { t: 'Magazzino', s: plur(attivi.length, 'articolo', 'articoli') + (!daContare ? '' : daContare === attivi.length ? ', ancora da contare' : ', ' + daContare + ' da contare'),
    h: `${scelta}${sopra ? `<div class="cols">${sopra}</div>` : ''}${magCardArrivo(c)}
  <div class="cols">${magElenco('biancheria', righe)}${magElenco('prodotto', righe)}</div>
  <p class="muted small mg-nota">Il numero grande è quanti dovrebbero essercene adesso: parte dall'ultimo conteggio e scende da solo a ogni partenza. Tocca il nome di un articolo per cambiarlo.</p>
  <div class="tools mg-fondo"><button type="button" class="btn" data-act="mag-nuovo">${icona('plus')}Aggiungi un articolo</button><button type="button" class="btn" data-act="mag-regole">${icona('impostazioni')}Lavanderia e regole</button></div>` };
}
/* La prima volta: che cosa fa la sezione, e un punto di partenza che si carica con un tocco. */
function magVuoto() {
  return `<section class="card"><div class="vuoto-g mg-vuoto"><span class="tile lg" style="--c:var(--terra)" aria-hidden="true">${icona('magazzino')}</span>
    <b>Il magazzino è ancora vuoto</b>
    <p>Dici quante lenzuola, asciugamani e prodotti ci sono: a ogni partenza il gestionale toglie da solo quello che è servito.</p>
    <p>Quando stanno per finire ti prepara l'ordine per la lavanderia e la lista della spesa. Niente parte da solo: confermi sempre tu.</p>
    <button type="button" class="btn primary" data-act="mag-consigliati">Parti dagli articoli consigliati</button>
    <small>Sono ${G.magazzino.ARTICOLI_CONSIGLIATI.length}, tra biancheria e prodotti: poi li cambi come vuoi.</small>
    <button type="button" class="testo-link" data-act="mag-nuovo">Aggiungi un articolo</button></div></section>`;
}

/* ===== I tre riquadri in cima: l'ordine alla lavanderia, la lista della spesa, quello che deve arrivare =====
   Ognuno riceve il contesto (vedi magContesto) e restituisce il suo riquadro già pronto, oppure '' quando non c'è niente da mostrare.
   Da qui non parte niente: l'ordine lo manda chi gestisce le case e poi lo segna, la spesa la fa lei e poi la segna. Un ordine segnato
   è una scheda della raccolta "ordini" con stato "inviato": i conti lo considerano in arrivo, così niente viene proposto due volte.
   Quando arriva diventa "arrivato", con le quantità arrivate davvero, e da lì fa salire la scorta (vedi G.magazzino.scorta). */
const magNomeArt = a => String((a && a.nome) || '').trim() || 'Senza nome';
const magConf = a => Math.max(1, Math.floor(magNum(a && a.confezione)) || 1);
const magLino = c => c.articoli.filter(a => a.tipo === 'biancheria' && G.magazzino.inUso(a, c.sid));
/* Un elenco detto a parole: "A", "A e B", "A, B e C". */
const magElenca = v => v.length > 1 ? v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1] : v[0] || '';
/* Un giorno vicino, come lo si dice a voce: oggi, domani, il giorno della settimana se manca meno di una settimana, altrimenti la data per intero. */
function magQuando(g, oggi) {
  const tra = G.diffDays(oggi, g);
  return tra === 0 ? 'oggi' : tra === 1 ? 'domani' : tra > 1 && tra < 7 ? GIORNI_L[G.dow(g)] : dataLunga(g);
}
const magGiornoValido = g => typeof g === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g) && !isNaN(G.toDate(g));
/* Una riga calma, con il segno di spunta: quando non c'è niente da fare. */
const magCalmo = t => `<p class="mg-calmo">${icona('check')}<span>${t}</span></p>`;
/* Una nota che chiede attenzione, senza alzare la voce. */
const magAvv = t => `<p class="mg-avv">${icona('allerta')}<span>${t}</span></p>`;
/* L'ordine alla lavanderia non può aspettare domani? Con i giorni di consegna fissi: oggi è l'ultimo giorno utile per la prossima consegna.
   Senza giorni fissi un ultimo giorno non c'è: conta solo se, aspettando, qualcosa finisce prima di poterlo ricevere.
   È quello che fa comparire il magazzino in Oggi e che mette in evidenza la scadenza nel riquadro dell'ordine. */
function magOrdineOggi(c, o) {
  /* Una proposta fatta solo di biancheria mai contata non è un promemoria: prima va contata. */
  if (!o.righe.some(r => !r.daContare)) return false;
  if (!o.suRichiesta) return o.entro === c.oggi;
  if (o.gia) return false;
  const giorni = G.diffDays(c.oggi, o.consegna);
  return magLino(c).some(a => G.magazzino.previsione(a, c.sid, c.oggi, giorni, c.dati).finisce);
}
/* Lo stesso per l'aggiunta all'ordine già mandato (vedi G.magazzino.ordineBiancheria): con i giorni fissi, oggi è l'ultimo giorno per mandarla;
   senza giorni fissi è urgente solo se qualcosa finisce entro il giorno di quella consegna (altrimenti, aspettando, entra nel prossimo ordine). */
function magAggiuntaOggi(c, o) {
  const ag = o.aggiunta;
  if (!ag || !ag.righe.some(r => !r.daContare)) return false;
  if (!o.suRichiesta) return ag.entro === c.oggi;
  const giorni = G.diffDays(c.oggi, ag.consegna);
  return magLino(c).some(a => G.magazzino.previsione(a, c.sid, c.oggi, giorni, c.dati).finisce);
}
/* La biancheria che finisce prima della prossima consegna possibile, detta in una frase: nessun ordine nuovo arriva in tempo, e va saputo.
   Una consegna in più l'app non la sa segnare: per questo si dice di contare quando arriva (contando, i conti la vedono e la proposta
   per la prossima consegna, che mette già nel conto i pezzi che mancano, non li chiede di nuovo). */
function magPrimaParole(prima, prossima, oggi, suRichiesta) {
  const quando = g => g <= oggi ? 'manca già oggi' : 'finisce ' + magQuando(g, oggi);
  return 'Prima della ' + (suRichiesta ? 'consegna più vicina' : 'prossima consegna') + ' (' + dataLunga(prossima) + '): ' + magElenca(prima.map(x => magNomeArt(x) + ' ' + quando(x.finisce)))
    + '. Nessun ordine nuovo arriva in tempo: se serve, chiedi alla lavanderia una consegna in più. Quando arriva, conta la biancheria: così i conti la vedono e la proposta non la chiede di nuovo.';
}
/* La biancheria mai contata, detta in una frase: con una proposta sul tavolo si avverte che parte da uno scaffale vuoto. */
function magMaiContati(mai, tutti, conProposta) {
  if (tutti) return 'La biancheria non è ancora stata contata: ' + (conProposta ? 'la proposta parte da uno scaffale vuoto. Conta prima di ordinare.' : 'conta quanta ce n\'è, così le proposte saranno giuste.');
  const uno = mai.length === 1, chi = mai.length > 3 ? mai.length + ' articoli non sono mai stati contati' : (uno ? 'Mai contato: ' : 'Mai contati: ') + magElenca(mai);
  if (!conProposta) return chi + (mai.length > 3 ? ': contali' : uno ? '. Contalo' : '. Contali') + ', così le proposte saranno giuste.';
  return chi + (mai.length > 3 ? ': per loro' : uno ? '. Per questo articolo' : '. Per loro') + ' la proposta parte da uno scaffale vuoto. Conta prima di ordinare.';
}
/* "Ordine alla lavanderia": la prossima consegna e l'ultimo giorno per ordinare, che cosa ordinare, il pulsante "Controlla e conferma".
   Sopra, quando serve: la biancheria che finisce prima della prossima consegna, e l'aggiunta all'ordine già mandato che non basta. */
function magCardOrdine(c) {
  const M = G.magazzino, lino = magLino(c);
  if (!lino.length) return '';
  const o = M.ordineBiancheria(c.articoli, c.sid, c.oggi, c.regole, c.dati), l = c.regole.lavanderia, ultimo = G.addDays(o.fino, -1), prossima = M.consegne(l, c.oggi).prossima;
  const mai = lino.filter(a => M.scorta(a, c.sid, c.oggi, c.dati).q == null).map(magNomeArt), tutti = mai.length === lino.length;
  const ag = o.aggiunta, urgente = magOrdineOggi(c, o), aggUrgente = magAggiuntaOggi(c, o);
  const voce = r => `<div class="mg-v"><span><b>${esc(magNomeArt(r))}</b>${r.daContare && !tutti ? '<small>mai contato</small>' : ''}</span><b class="mg-n">${r.q}</b></div>`;
  const gia = o.gia && !ag ? magCalmo('Per ' + esc(dataLunga(prossima)) + ' l\'ordine è già partito') : '';
  const prima = o.prima.length ? magAvv(esc(magPrimaParole(o.prima, prossima, c.oggi, o.suRichiesta))) : '';
  const fino = ag && (o.suRichiesta ? 'per le partenze fino a ' + dataLunga(G.addDays(ag.fino, -1)) : 'fino alla consegna dopo, ' + dataLunga(ag.fino));
  const aggiunta = !ag ? '' : `<div class="card-b mg-agg">${magAvv(esc('L\'ordine per ' + dataLunga(ag.consegna) + ' è già partito, ma non basta ' + fino + ': ' + (ag.righe.length === 1 ? 'c\'è un articolo da aggiungere.' : 'ci sono ' + ag.righe.length + ' articoli da aggiungere.')))}
      <p class="mg-cons"><b>Da aggiungere per ${esc(dataLunga(ag.consegna))}</b><span${aggUrgente ? ' class="oggi"' : ''}>${o.suRichiesta ? (aggUrgente ? 'Da mandare oggi' : 'Non è urgente: se non la mandi, domani entra nella proposta') : 'Da mandare entro ' + esc(magQuando(ag.entro, c.oggi))}</span></p></div>
    <div class="mg-voci">${ag.righe.map(voce).join('')}</div>
    <div class="card-b"><div class="tools"><button type="button" class="btn primary" data-act="mag-ordine" data-v="aggiunta">Prepara l'aggiunta</button><span class="muted small">La proposta qui sotto la conta già come mandata.</span></div></div>`;
  /* Un invio per email di cui non si sa se è partito: lo si ricorda qui, finché non lo si chiarisce dal foglio dell'ordine. */
  const sospeso = postaPendenti().filter(x => x.sid === c.sid).sort((a, b) => b.quando - a.quando)[0];
  const dubbio = sospeso ? magAvv(esc((sospeso.aggiunta ? 'L\'aggiunta' : 'L\'ordine') + ' per ' + dataLunga(sospeso.consegna) + ' ' + (postaInViaggio(sospeso.id) ? 'sta partendo per email.' : 'è ' + (sospeso.aggiunta ? 'partita' : 'partito') + ' per email senza una risposta certa: apri «Controlla e conferma» per chiarirlo.'))) : '';
  const sopra = gia || prima || dubbio ? `<div class="card-b">${dubbio}${gia}${prima}</div>` : '';
  const quando = o.suRichiesta
    ? `<p class="mg-cons"><b>Nessun giorno di consegna fisso</b><span${urgente ? ' class="oggi"' : ''}>${urgente ? 'Da ordinare oggi: quella sullo scaffale non basta fino alla prossima consegna' : 'La proposta copre una settimana, da ' + esc(magQuando(o.consegna, c.oggi))}</span></p>
      <div><button type="button" class="testo-link" data-act="mag-regole">Scrivi i giorni della lavanderia</button></div>`
    : `<p class="mg-cons"><b>${o.gia ? 'Consegna dopo: ' : 'Consegna '}${esc(dataLunga(o.consegna))}</b><span${urgente ? ' class="oggi"' : ''}>Da ordinare entro ${esc(magQuando(o.entro, c.oggi))}</span></p>`;
  const nota = mai.length ? magAvv(esc(magMaiContati(mai, tutti, o.righe.length > 0 || !!ag))) : '';
  const testa = { cls: 'mg-ordine', ico: 'nota', col: 'ottanio', t: 'Ordine alla lavanderia', s: l.nome ? esc(l.nome) : 'Biancheria pulita da farsi portare', flush: true };
  if (!o.righe.length) {
    /* "C'è abbastanza" si dice solo quando è vero: niente che finisce prima della prossima consegna e niente da aggiungere. */
    const cambi = M.cambi(c.dati.prenotazioni, c.dati.unita, c.sid, G.addDays(c.oggi, 1), ultimo).length, tranquillo = !o.prima.length && !ag;
    const basta = cambi ? 'c\'è abbastanza per ' + (cambi === 1 ? 'la partenza' : 'le ' + cambi + ' partenze') + ' fino a ' + dataLunga(ultimo) : 'fino a ' + dataLunga(ultimo) + ' non ci sono partenze';
    const frase = !tranquillo ? '' : `<p class="muted small">${esc(o.suRichiesta ? maiuscola(basta) + '. Non c\'è un giorno di consegna fisso: la proposta guarda una settimana alla volta.' : (o.gia ? 'Consegna dopo: ' : 'Consegna ') + dataLunga(o.consegna) + ': ' + basta + '.')}</p>`;
    return card({ ...testa, h: `${sopra}${aggiunta}<div class="card-b">${magCalmo(o.gia ? (o.suRichiesta ? 'Per la settimana dopo, per ora, non serve altro' : 'Per la consegna dopo (' + dataLunga(o.consegna) + '), per ora, non serve altro') : !tranquillo ? 'Per la prossima consegna, per ora, non serve altro' : cambi ? 'Per la prossima consegna c\'è già tutto' : 'Per ora non c\'è niente da ordinare')}
      ${frase}${nota}<div class="tools">${o.suRichiesta ? '<button type="button" class="testo-link" data-act="mag-regole">Scrivi i giorni della lavanderia</button>' : ''}<button type="button" class="testo-link" data-act="mag-ordine">Prepara un ordine lo stesso</button></div></div>` });
  }
  return card({ ...testa,
    h: `${sopra}${aggiunta}<div class="card-b">${quando}${tutti ? nota : ''}</div>
      <div class="mg-voci">${o.righe.map(voce).join('')}</div>
      <div class="card-b">${tutti ? '' : nota}<div class="tools"><button type="button" class="btn${ag ? '' : ' primary'}" data-act="mag-ordine">Controlla e conferma</button><span class="muted small">${postaPronta() ? 'Controlli le quantità e l\'ordine parte per email con un tocco.' : 'Trovi il messaggio già pronto: lo mandi tu.'}</span></div></div>` });
}
/* "Lista della spesa": i prodotti che stanno per finire, quanti comprarne, il link per aprirne la pagina, il pulsante "Segna come comprati".
   All'inizio sono tutti scelti: quelli a cui si toglie il segno restano in lista (ui.mag.spesa, struttura per struttura). */
function magCardSpesa(c) {
  const prodotti = c.articoli.filter(a => a.tipo === 'prodotto' && G.magazzino.inUso(a, c.sid));
  if (!prodotti.length) return '';
  const l = G.magazzino.listaSpesa(c.articoli, c.sid, c.oggi, c.regole, c.dati), tolti = ui.mag.spesa[c.sid] || {}, scelti = l.righe.filter(r => !tolti[r.articoloId]).length;
  const n = l.daContare.length, testa = { cls: 'mg-spesa', ico: 'carrello', col: 'arancio', t: 'Lista della spesa', flush: true };
  const nota = n ? magAvv(esc((n > 3 ? n + ' prodotti non sono ancora stati contati' : 'Da contare: ' + magElenca(l.daContare.map(magNomeArt))) + (n === 1 ? '. Finché non lo conti non può entrare in lista.' : (n > 3 ? ': finché' : '. Finché') + ' non li conti non possono entrare in lista.'))) : '';
  if (!l.righe.length) return card({ ...testa, s: 'Quello che sta per finire', h: `<div class="card-b">${n === prodotti.length
    ? '<p class="mg-cons"><b>I prodotti non sono ancora stati contati</b></p><p class="muted small">Conta quanti ce ne sono: qui compare che cosa comprare, e quando.</p>'
    : magCalmo('Per ora non manca niente') + `<p class="muted small">${c.regole.giorniSpesa > 1 ? 'Nei prossimi ' + c.regole.giorniSpesa + ' giorni nessun prodotto scende' : c.regole.giorniSpesa === 1 ? 'Da qui a domani nessun prodotto scende' : 'Nessun prodotto è'} sotto la sua scorta minima.</p>` + nota}</div>` });
  const riga = r => {
    const nome = magNomeArt(r), conf = magConf(S.d.articoli[r.articoloId]), q = magQuanto(r.resta);
    const resta = r.resta > 0 ? (q.n === '1' ? 'ne resta ' : 'ne restano ') + q.t : 'non ne restano più';
    /* Finisce, e fra quanto; oppure non finisce ma scende sotto la sua scorta minima: subito, o fra qualche giorno. */
    const a = S.d.articoli[r.articoloId], sotto = a ? G.magazzino.previsione({ ...a, id: r.articoloId }, c.sid, c.oggi, c.regole.giorniSpesa, c.dati).sottoMinimo : null, tra = sotto ? G.diffDays(c.oggi, sotto) : 0;
    const dura = r.resta <= 0 ? pill('È finito', 'bad') : pill(r.giorni != null ? (r.giorni <= 1 ? 'Finisce domani' : 'Finisce tra ' + r.giorni + ' giorni') : tra > 1 ? 'Scorta bassa tra ' + tra + ' giorni' : tra === 1 ? 'Scorta bassa da domani' : 'Scorta bassa', 'warn');
    return `<div class="mg-sp${r.link ? '' : ' senza'}"><label class="check mg-sp-chi"><input type="checkbox" data-act="mag-spunta" data-id="${esc(r.articoloId)}"${tolti[r.articoloId] ? '' : ' checked'}><span><b>${esc(nome)}</b><small>${esc(resta)}</small></span></label>
      <div class="mg-q"><p><b>${r.q}</b></p><small>${conf > 1 ? plur(Math.round(r.q / conf), 'confezione', 'confezioni') + ' da ' + conf : 'da comprare'}</small></div>
      <div class="mg-d">${dura}</div>${r.link ? `<div class="mg-az"><a class="btn" href="${esc(r.link)}" target="_blank" rel="noopener" aria-label="Apri la pagina di ${esc(nome)}">${icona('link')}Apri</a></div>` : ''}</div>`;
  };
  return card({ ...testa, s: plur(l.righe.length, 'prodotto sta per finire', 'prodotti stanno per finire'),
    h: `<div class="righe">${l.righe.map(riga).join('')}</div>
      <div class="card-b">${nota}<div class="tools"><button type="button" class="btn primary" data-act="mag-comprati"${scelti ? '' : ' disabled'}>Segna come comprati</button>
        <span class="muted small">${scelti === l.righe.length ? 'Li compri tu: qui segni che stanno arrivando.' : scelti ? scelti + ' su ' + l.righe.length + ' scelti' : 'Metti il segno su quelli che hai comprato.'}</span></div></div>` });
}
/* "In arrivo": gli ordini confermati e non ancora arrivati, dal più vicino. "È arrivato" apre il foglio per dire quanti pezzi sono arrivati davvero. */
function magCardArrivo(c) {
  const ordini = c.dati.ordini.filter(o => o.stato === 'inviato' && o.strutturaId === c.sid)
    .sort((x, y) => String(x.consegna || '').localeCompare(String(y.consegna || '')) || String(x.creato || '').localeCompare(String(y.creato || '')));
  if (!ordini.length) return '';
  const riga = o => {
    const lino = o.tipo === 'biancheria', g = magGiornoValido(o.consegna) ? o.consegna : '', tardi = !!g && g < c.oggi, id = esc(o.id);
    const righe = (Array.isArray(o.righe) ? o.righe : []).filter(r => r && magNum(r.q) > 0);
    const quando = !g ? 'Senza un giorno di arrivo' : tardi ? (lino ? 'Doveva arrivare ' : 'Dovevano arrivare ') + magGiornoDetto(g, c.oggi) : (lino ? 'Arriva ' : 'Arrivano ') + magQuando(g, c.oggi);
    return `<div class="mg-ord"><div class="mg-ord-t"><p class="mg-ord-h"><b>${lino ? 'Biancheria dalla lavanderia' : 'Prodotti comprati'}</b>${tardi ? pill('In ritardo', 'warn') : ''}</p><small>${esc(quando)}</small>
      <p class="mg-ord-c">${esc(righe.map(r => magCifra(magNum(r.q)) + ' × ' + magNomeArt(r)).join(', ') || 'Senza articoli')}</p></div>
      <div class="mg-ord-az"><button type="button" class="testo-link" data-act="mag-annulla" data-id="${id}">Annulla l'ordine</button><button type="button" class="btn" data-act="mag-arrivato" data-id="${id}">È arrivato</button></div></div>`;
  };
  return card({ cls: 'mg-arrivo', ico: 'furgone', col: 'indaco', t: 'In arrivo', s: ordini.length === 1 ? 'Un ordine confermato: quando arriva, segnalo qui' : ordini.length + ' ordini confermati: quando arrivano, segnali qui', flush: true,
    h: `<div class="righe">${ordini.map(riga).join('')}</div>` });
}
/* "Segna come comprati": un solo ordine di prodotti per quelli scelti nella lista, atteso fra tre giorni. */
async function magComprati() {
  if (ui.mag.occupato) return;
  const c = magContesto(), tolti = ui.mag.spesa[c.sid] || {};
  const righe = G.magazzino.listaSpesa(c.articoli, c.sid, c.oggi, c.regole, c.dati).righe.filter(r => !tolti[r.articoloId]).map(r => ({ articoloId: r.articoloId, nome: magNomeArt(r), q: r.q }));
  if (!righe.length) { toast('Metti il segno su almeno un prodotto della lista.'); return; }
  ui.mag.occupato = true;
  try {
    if (await salva('ordini', nuovoId(), { tipo: 'prodotti', strutturaId: c.sid, creato: new Date().toISOString(), consegna: G.addDays(c.oggi, 3), righe, stato: 'inviato' })) {
      delete ui.mag.spesa[c.sid];
      toast((righe.length === 1 ? '1 prodotto segnato come comprato' : righe.length + ' prodotti segnati come comprati') + '. Quando ' + (righe.length === 1 ? 'arriva' : 'arrivano') + ', premi «È arrivato».');
    }
  } finally { ui.mag.occupato = false; }
  render();
}
/* "Annulla l'ordine": lo toglie, dopo il secondo tocco di conferma. Quello che era stato ordinato torna nelle proposte.
   Prima di toglierlo si rilegge: da un altro dispositivo può essere già stato segnato come arrivato (e allora non si toglie: i pezzi arrivati
   uscirebbero dai conti), oppure già annullato. */
async function magAnnulla(btn) {
  const id = btn.dataset.id; if (!S.d.ordini[id]) return;
  if (!confermaDue(btn, 'mag-annulla:' + id, 'Sì, annulla l\'ordine')) return;
  await rileggi('ordini', id);
  const o = S.d.ordini[id];
  if (!o) toast('Questo ordine non c\'è più: è già stato annullato.');
  else if (o.stato !== 'inviato') toast('Questo ordine risulta già arrivato: non lo annullo.');
  else if (await elimina('ordini', id)) toast(o.tipo === 'biancheria' ? 'Ordine annullato. Se lo avevi già mandato, avvisa tu la lavanderia.' : 'Ordine annullato: i prodotti tornano nella lista della spesa.');
  render();
}
/* In Oggi: il magazzino compare solo quando c'è qualcosa da fare. Un ordine (o un'aggiunta all'ordine già mandato) alla lavanderia che non può
   aspettare domani, la biancheria che finisce prima della prossima consegna, i prodotti che stanno per finire, un ordine che doveva già essere
   arrivato. Una riga per cosa e per struttura: toccandola si apre lì. */
function magCardOggi() {
  if (!Object.keys(S.d.articoli).length && !Object.keys(S.d.ordini).length) return '';
  const M = G.magazzino, strutture = magStrutture(), voci = [];
  for (const s of strutture) {
    const c = magContesto(s.id), dove = strutture.length > 1 ? s.nome + ': ' : '', voce = (ico, col, t, sotto) => voci.push({ sid: s.id, ico, col, t, s: maiuscola(dove + sotto) });
    const o = M.ordineBiancheria(c.articoli, c.sid, c.oggi, c.regole, c.dati), spesa = M.listaSpesa(c.articoli, c.sid, c.oggi, c.regole, c.dati).righe.map(magNomeArt);
    const tardi = c.dati.ordini.filter(x => x && x.stato === 'inviato' && x.strutturaId === s.id && magGiornoValido(x.consegna) && x.consegna < c.oggi).sort((x, y) => x.consegna.localeCompare(y.consegna));
    if (o.prima.length) voce('allerta', 'rosso', 'Biancheria che finisce prima della consegna', magElenca(o.prima.map(magNomeArt)) + ', prima della consegna di ' + dataLunga(M.consegne(c.regole.lavanderia, c.oggi).prossima));
    if (magAggiuntaOggi(c, o)) voce('nota', 'ottanio', o.suRichiesta ? 'Biancheria da aggiungere oggi all\'ordine' : 'Aggiunta all\'ordine della lavanderia da mandare entro oggi', 'l\'ordine per ' + dataLunga(o.aggiunta.consegna) + ' non basta: ' + plur(o.aggiunta.righe.length, 'articolo', 'articoli') + ' da aggiungere');
    if (magOrdineOggi(c, o)) {
      if (o.suRichiesta) voce('nota', 'ottanio', 'Biancheria da ordinare oggi', 'quella sullo scaffale non basta fino alla prossima consegna');
      else voce('nota', 'ottanio', 'Ordine alla lavanderia da mandare entro oggi', 'consegna ' + dataLunga(o.consegna) + ', ' + plur(o.righe.length, 'articolo', 'articoli'));
    }
    /* Fino a quattro nomi si dicono tutti; oltre, i primi tre e quanti altri ("e altri 2": mai "e altri 1"). */
    if (spesa.length) voce('carrello', 'arancio', spesa.length === 1 ? '1 prodotto sta per finire' : spesa.length + ' prodotti stanno per finire', spesa.length > 4 ? spesa.slice(0, 3).join(', ') + ' e altri ' + (spesa.length - 3) : magElenca(spesa));
    if (tardi.length) voce('furgone', 'indaco', tardi.length === 1 ? 'Un ordine è in ritardo' : tardi.length + ' ordini sono in ritardo',
      (tardi[0].tipo === 'biancheria' ? 'la biancheria doveva arrivare ' : 'i prodotti comprati dovevano arrivare ') + magGiornoDetto(tardi[0].consegna, c.oggi) + (tardi.length > 1 ? ', e non è il solo' : ''));
  }
  if (!voci.length) return '';
  return card({ cls: 'c-magazzino', ico: 'magazzino', col: 'terra', t: 'Magazzino', s: voci.length === 1 ? 'Una cosa da guardare' : voci.length + ' cose da guardare', flush: true,
    h: voci.map(v => `<button type="button" class="todo" data-act="mag-vai" data-v="${esc(v.sid)}"><span class="tile" style="--c:var(--${v.col})">${icona(v.ico)}</span><span><b>${esc(v.t)}</b><small>${esc(v.s)}</small></span><span class="freccia">${icona('dx')}</span></button>`).join(''),
    f: `<button type="button" class="btn" data-act="mag-vai" data-v="${esc(voci[0].sid)}">${icona('magazzino')}Apri il magazzino</button>` });
}
/* In Pulizie, sotto ogni cambio: la biancheria da portare per rifare la camera. La camera si prepara per chi arriva dopo, quando si sa già
   chi è (pross: la prossima prenotazione dell'unità); senza arrivi in vista si rimette quella di chi parte. Il numero degli ospiti è detto,
   così chi prepara vede su che cosa è fatto il conto. I conti della scorta restano quelli di G.magazzino (ogni soggiorno usa i suoi pezzi
   il giorno in cui finisce): fra due soggiorni con un numero diverso di ospiti la differenza si pareggia al cambio dopo.
   Senza articoli di biancheria non c'è niente da dire. */
function magDaPortare(p, pross) {
  const chi = pross || p, u = S.d.unita[chi.unitaId], ospiti = G.magazzino.ospitiDi(chi, u);
  /* Solo la biancheria che si usa nella struttura di quella camera. */
  const pezzi = G.magazzino.corredo(arr('articoli'), { ospiti, notti: notti(chi) }, u ? u.strutturaId : undefined);
  return pezzi.length ? `<p class="mg-porta">Da portare per ${plur(ospiti, 'ospite', 'ospiti')}: ${esc(pezzi.map(x => G.magazzino.pezzi(x.q, x.nome)).join(', '))}</p>` : '';
}

/* Una riga per articolo: nome e regola (toccandoli si cambia l'articolo), quanti ce ne sono, quanto dura, il pulsante per contare. */
function magRiga(r) {
  const a = r.a, id = esc(a.id), nome = String(a.nome || '').trim() || 'Senza nome';
  const chi = `<button type="button" class="mg-nome" data-act="mag-articolo" data-id="${id}" title="Cambia questo articolo"><b>${esc(nome)}</b><small>${esc(magRegola(a))}</small></button>`;
  if (r.spento) return `<div class="mg-riga spento">${chi}<div class="mg-q"><span>${r.altrove ? 'Non si usa qui' : 'Non in uso'}</span></div></div>`;
  const q = r.q, numero = q.n ? `<p>${q.pre ? `<i>${q.pre}</i>` : ''}<b>${q.n}</b></p><small>contato ${esc(magGiornoDetto(r.s.quando, r.oggi))}</small>` : `<span>${q.t}</span>`;
  return `<div class="mg-riga${r.d ? '' : ' senza'}">${chi}<div class="mg-q ${q.k}">${numero}</div>${r.d ? `<div class="mg-d">${pill(r.d.t, r.d.k)}</div>` : ''}
    <div class="mg-az"><button type="button" class="btn" data-act="mag-conta" data-id="${id}" aria-label="Conta ${esc(nome)}">Conta</button></div></div>`;
}
/* L'elenco di un tipo di articoli ('biancheria' o 'prodotto'): prima quelli in uso, in fondo quelli spenti. */
function magElenco(tipo, righe) {
  const lino = tipo === 'biancheria', mie = righe.filter(r => (r.a.tipo === 'biancheria') === lino).sort((x, y) => x.spento - y.spento), daContare = mie.filter(r => !r.spento && r.s.q == null).length;
  return card({ cls: 'mg-elenco', ico: MAG_TIPO[tipo].ico, col: MAG_TIPO[tipo].col, t: lino ? 'Biancheria' : 'Prodotti', s: lino ? 'Pulita, sullo scaffale' : 'Quello che si consuma', flush: true,
    az: daContare ? pill(daContare + ' da contare', 'warn') : '',
    h: mie.length ? `<div class="righe">${mie.map(magRiga).join('')}</div>`
      : `<div class="card-b"><p class="muted small">${lino ? 'Nessun articolo di biancheria.' : 'Nessun prodotto.'}</p><div><button type="button" class="btn sm" data-act="mag-nuovo" data-v="${tipo}">${icona('plus')}${lino ? 'Aggiungi la biancheria' : 'Aggiungi un prodotto'}</button></div></div>` });
}
/* "Parti dagli articoli consigliati": aggiunge quelli che non ci sono già (per nome), tutti insieme, in una scrittura sola che riesce o
   fallisce tutta. Ognuno ha un id fisso, ricavato dal nome: premuto due volte, anche da due dispositivi nello stesso momento, non crea doppioni. */
const magIdConsigliato = nome => 'consigliato-' + String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
async function magConsigliati() {
  if (ui.mag.occupato) return;
  ui.mag.occupato = true;
  try {
    const ci = new Set(arr('articoli').map(a => String(a.nome || '').trim().toLowerCase()));
    const nuovi = G.magazzino.ARTICOLI_CONSIGLIATI.filter(a => !ci.has(a.nome.toLowerCase()));
    const fatti = nuovi.length ? await aggiungiNuove('articoli', nuovi.map(a => ({ id: magIdConsigliato(a.nome), data: { ...a } }))) : 0;
    if (fatti > 0) toast(plur(fatti, 'articolo aggiunto', 'articoli aggiunti') + '. Ora conta quanti ce ne sono.');
  } finally { ui.mag.occupato = false; }
  render();
}

/* ===== I fogli =====
   Si aprono nella finestra (#dlg), come il foglio di un prezzo. Quello che si scrive sta in ui.mag.foglio: { tipo, b (i campi, così come sono
   scritti), err (gli errori, campo per campo), base (i valori all'apertura) }. Il foglio si può ridisegnare in ogni momento senza perdere niente,
   e un aggiornamento che arriva da un altro dispositivo ridisegna la pagina sotto ma non lo tocca.
   Ogni foglio è una voce di MAG_FOGLI: html(f) lo disegna; salva(f) lo salva (il pulsante in fondo, o Invio) e risponde true quando ha finito
   e il foglio si può chiudere; vivo(f) aggiorna i testi che cambiano mentre si scrive; fuoco(f) dice dove mettere il cursore all'apertura. */
const MAG_FOGLI = {};
function magFoglio() { const f = ui.mag.foglio, k = f && MAG_FOGLI[f.tipo]; return k ? k.html(f) : ''; }
function magApri(f) {
  draft = null; draftBase = null; ui.conferma = ''; ui.prezzi.aperto = null; ui.mag.foglio = f;
  riempiDlg(magFoglio());
  dlgMostra();
  const corpo = $('#dlg .dlg-b'), k = MAG_FOGLI[f.tipo], dove = k.fuoco ? k.fuoco(f) : '', campo = dove ? $(dove) : null;
  if (corpo) corpo.scrollTop = 0;
  if (campo) { campo.focus(); campo.select(); }
}
/* Il guscio comune: in alto il titolo, in fondo Annulla e il pulsante che salva. */
function magGuscio(o) {
  return `<form id="mag-form" class="dlg-foglio" novalidate>
  <div class="dlg-h"><div class="dlg-h-top"><span class="tile lg" id="mg-tile" style="--c:var(--${o.col})" aria-hidden="true">${icona(o.ico)}</span><div><h2 id="dlg-t">${o.t}</h2><div class="tools">${o.s || ''}</div></div><button type="button" class="btn icona" data-act="dlg-chiudi" aria-label="Chiudi">${icona('chiudi')}</button></div></div>
  <div class="dlg-b">${o.h}</div>
  <div class="dlg-f"><div>${o.sx || ''}</div><div class="tools"><button type="button" class="btn" data-act="dlg-chiudi">Annulla</button><button type="submit" class="btn primary"${o.spento ? ' disabled' : ''}>${o.salva}</button></div></div></form>`;
}
/* Il posto dell'errore di un campo, subito sotto: vuoto finché non serve. Il campo "x" ha id mg-x, il suo errore mg-e-x. */
const magErr = (f, campo) => `<p class="mg-err" id="mg-e-${esc(campo)}" role="alert">${esc((f.err || {})[campo] || '')}</p>`;
/* Scrive gli errori accanto ai campi e porta il cursore sul primo che non va, nell'ordine in cui sono nella pagina (non in quello in cui
   sono stati trovati). Per «Dove si usa», che non è un campo, sulla prima casella. Poi si assicura che il messaggio si veda. */
function magErrori(f) {
  let primo = null;
  document.querySelectorAll('#mag-form .mg-err').forEach(el => { const t = (f.err || {})[el.id.slice(5)] || ''; el.textContent = t; if (t && !primo) primo = el; });
  if (!primo) return;
  const k = primo.id.slice(5), campo = document.getElementById('mg-' + k) || (k === 'dove' ? document.querySelector('#mag-form [data-mag^="u-"]') : null);
  if (campo) { campo.focus(); if (campo.select) campo.select(); }
  if (primo.scrollIntoView) primo.scrollIntoView({ block: 'nearest' });
}
/* Mentre si scrive in un campo del foglio (data-mag): il valore finisce in ui.mag.foglio e il suo errore sparisce.
   Con soloSeNuovo (all'uscita dal campo) non fa niente se il valore è già quello: così un errore appena mostrato resta finché non si corregge. */
function magCampo(el, soloSeNuovo) {
  const f = ui.mag.foglio, k = el.dataset.mag, v = el.type === 'checkbox' ? el.checked : el.value;
  if (!f || !f.b || !el.closest('#mag-form') || (soloSeNuovo && f.b[k] === v)) return;
  f.b[k] = v;
  if (f.err && f.err[k]) { delete f.err[k]; const e = document.getElementById('mg-e-' + k); if (e) e.textContent = ''; }
  const fg = MAG_FOGLI[f.tipo];
  if (fg && fg.vivo) fg.vivo(f);
}
/* Meno e più accanto a un numero: uno alla volta, mai sotto zero. Vale per qualunque campo dentro un .mg-passo.
   Dove un articolo va a confezioni (data-passo) si passa alla confezione intera prima o dopo. */
function magPasso(btn, di) {
  const campo = btn.parentElement.querySelector('input'); if (!campo || campo.readOnly) return;
  const v = magNum(campo.value), ora = Number.isFinite(v) ? v : 0, passo = Number(btn.parentElement.dataset.passo) || 1;
  const nuovo = passo > 1 ? (di > 0 ? Math.floor(ora / passo) + 1 : Math.ceil(ora / passo) - 1) * passo : ora + di;
  campo.value = magVirgola(Math.round(Math.min(9999, Math.max(0, nuovo)) * 100) / 100);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
}
/* cls "stretto" è la misura per le righe di un elenco; passo è la confezione, quando è più di un pezzo. */
function magPassoHtml(campo, valore, attr, etichetta, cls, passo) {
  const p = passo > 1 ? passo : 1;
  return `<div class="mg-passo${cls ? ' ' + cls : ''}"${p > 1 ? ` data-passo="${p}"` : ''}><button type="button" class="mg-pm" data-act="mag-meno" aria-label="${p > 1 ? p + ' in meno' : 'Uno in meno'}">${icona('meno')}</button>
    <input id="mg-${esc(campo)}" class="mg-num" data-mag="${esc(campo)}" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="${esc(etichetta)}" value="${esc(valore)}" placeholder="0" ${attr || ''}>
    <button type="button" class="mg-pm" data-act="mag-piu" aria-label="${p > 1 ? p + ' in più' : 'Uno in più'}">${icona('plus')}</button></div>`;
}
/* Quello che si salva da un foglio: i campi cambiati qui prendono il valore scritto, gli altri restano come sono nell'archivio adesso
   (nel frattempo qualcuno può averli cambiati da un altro dispositivo).
   Un campo che è un oggetto (dove si usa, le scorte minime per struttura) si unisce voce per voce: due dispositivi che cambiano due strutture
   diverse non si scrivono sopra. */
const magOggetto = x => !!x && typeof x === 'object' && !Array.isArray(x);
function magUnisci(adesso, base, scritto) {
  const out = { ...adesso };
  for (const k of Object.keys(scritto)) {
    const v = scritto[k], b = (base || {})[k];
    if (stesso(v, b)) continue;
    if (!magOggetto(v) || !(b == null || magOggetto(b))) { out[k] = v; continue; }
    const o = { ...(magOggetto(out[k]) ? out[k] : {}) };
    for (const kk of new Set(Object.keys(v).concat(Object.keys(b || {})))) if (!stesso(v[kk], (b || {})[kk])) { if (v[kk] === undefined) delete o[kk]; else o[kk] = v[kk]; }
    out[k] = o;
  }
  return out;
}
/* Salva il foglio aperto e, se è andata, lo chiude. Un secondo tocco mentre sta salvando, o mentre il foglio si chiude, non fa niente. */
async function magSalva(modo) {
  const f = ui.mag.foglio, k = f && MAG_FOGLI[f.tipo];
  if (!k || f.inCorso || f.fatto) return;
  const b = $('#mag-form [type=submit]');
  f.inCorso = true; if (b) b.disabled = true;
  try { f.fatto = await k.salva(f, modo, b) === true; } finally { f.inCorso = false; if (b && b.isConnected && !f.fatto) b.disabled = false; }
  if (f.fatto && ui.mag.foglio === f) chiudiDlg();
}
/* L'articolo del foglio è stato eliminato altrove mentre il foglio era aperto: lo si dice e si chiude, senza rimetterlo nell'archivio. */
const magSparito = () => { toast('Questo articolo non c\'è più: è stato eliminato.'); return true; };

/* ----- Contare: "Quanti ce ne sono adesso?" ----- */
function magApriConta(id) {
  const a = S.d.articoli[id], sid = magSid(); if (!a || !sid) return;
  const q = G.magazzino.scorta({ ...a, id }, sid, G.todayStr(), magDati()).q;
  /* Si parte da quello che dicono i conti: spesso basta confermare, o ritoccare con meno e più. */
  const v = q == null ? '' : magVirgola(Math.max(0, a.tipo === 'biancheria' ? Math.round(q) : Math.round(q * 10) / 10));
  magApri({ tipo: 'conta', id, sid, b: { v }, err: {} });
}
/* Com'è andata dall'ultimo conteggio, in una frase. */
function magStoria(s, oggi) {
  if (s.q == null) return 'Qui non è ancora stato contato. Dopo il primo conteggio il gestionale lo tiene aggiornato da solo: a ogni partenza toglie quello che è servito.';
  const mov = [], q = magQuanto(s.q);
  if (s.usati) mov.push((s.usati === 1 ? 'ne è servito ' : 'ne sono serviti ') + magCifra(s.usati));
  if (s.arrivati) mov.push((s.arrivati === 1 ? 'ne è arrivato ' : 'ne sono arrivati ') + magCifra(s.arrivati));
  const adesso = s.q < 0 ? (q.n === '1' ? 'ne manca ' : 'ne mancano ') + q.n : s.q === 0 ? 'dovrebbero essere finiti' : (s.q === 1 ? 'dovrebbe essercene ' : 'dovrebbero essercene ') + q.t;
  return 'Ultimo conteggio: ' + magCifra(s.contati) + ', ' + magGiornoDetto(s.quando, oggi) + '. ' + (mov.length ? 'Da allora ' + mov.join(' e ') + ': adesso ' + adesso + '.' : 'Da allora non è cambiato niente.');
}
MAG_FOGLI.conta = {
  fuoco: f => f.b.v === '' || matchMedia('(pointer:fine)').matches ? '#mg-v' : '',
  html(f) {
    const a = { ...S.d.articoli[f.id], id: f.id }, lino = a.tipo === 'biancheria', k = MAG_TIPO[lino ? 'biancheria' : 'prodotto'], oggi = G.todayStr(), dati = magDati();
    const cambi = G.magazzino.cambi(dati.prenotazioni, dati.unita, f.sid, oggi, oggi).length, piu = magStrutture().length > 1 && S.d.strutture[f.sid];
    /* Il conteggio vale come fatto a fine giornata: se oggi ci sono camere da rifare, va fatto dopo averle preparate. */
    const consiglio = (lino ? 'Conta i pezzi puliti e pronti sullo scaffale.' : 'Conta quelli che ci sono adesso. Per un flacone aperto va bene anche la virgola, per esempio 1,5.')
      + (cambi ? ' Oggi qui ' + (cambi === 1 ? 'c\'è una partenza' : 'ci sono ' + cambi + ' partenze') + ': conta dopo aver preparato le camere.' : '');
    /* Quello che è stato ordinato e non è ancora segnato come arrivato: se è già sullo scaffale, contandolo adesso e segnando l'arrivo dopo finirebbe nei conti due volte. */
    const inArrivo = dati.ordini.filter(o => o.stato === 'inviato' && o.strutturaId === f.sid).reduce((t, o) => t + (Array.isArray(o.righe) ? o.righe : []).reduce((x, r) => x + (r && r.articoloId === f.id ? Math.max(0, magNum(r.q) || 0) : 0), 0), 0);
    return magGuscio({ ico: k.ico, col: k.col, t: esc(String(a.nome || '').trim() || 'Senza nome'), s: (piu ? pill(piu.nome) : '') + `<span class="muted small${piu ? ' solo-largo' : ''}">${esc(magRegola(a))}</span>`, salva: 'Salva il conteggio',
      h: bloccoDlg('check', 'Quanti ce ne sono adesso?', `${magPassoHtml('v', f.b.v, lino ? 'inputmode="numeric"' : 'inputmode="decimal"', 'Quanti ce ne sono adesso')}${magErr(f, 'v')}<p class="muted small mg-centro">${esc(consiglio)}</p>`)
        + bloccoDlg('nota', 'Che cosa dicono i conti', `<p class="small">${esc(magStoria(G.magazzino.scorta(a, f.sid, oggi, dati), oggi))}</p>`
          + (inArrivo ? `<p class="small muted">${inArrivo === 1 ? 'Ce n\'è 1 in arrivo, non ancora segnato come arrivato. Se è' : 'Ce ne sono ' + magCifra(inArrivo) + ' in arrivo, non ancora segnati come arrivati. Se sono'} già sullo scaffale, chiudi e segna prima l'arrivo: così non ${inArrivo === 1 ? 'finisce' : 'finiscono'} nei conti due volte.</p>` : '')) });
  },
  async salva(f) {
    const v = magNum(f.b.v), lino = (S.d.articoli[f.id] || {}).tipo === 'biancheria';
    const err = !Number.isFinite(v) ? magNonNumero(f.b.v, 'Scrivi quanti ce ne sono: va bene anche zero.') : v < 0 ? 'Il numero non può essere sotto zero.' : v > 9999 ? 'Sembra troppo: controlla il numero.' : lino && !Number.isInteger(v) ? 'La biancheria si conta a pezzi interi, senza virgola.' : '';
    if (err) { f.err = { v: err }; magErrori(f); return false; }
    /* Prima di scrivere si rilegge: l'articolo può essere cambiato altrove (un altro conteggio, un'altra struttura) e non gli si scrive sopra. */
    await rileggi('articoli', f.id);
    if (ui.mag.foglio !== f) return false;
    const a = S.d.articoli[f.id], q = Math.round(v * 100) / 100;
    if (!a) return magSparito();
    /* Con il giorno si salva anche l'istante: serve a contare un arrivo segnato lo stesso giorno, dopo il conteggio (vedi G.magazzino.scorta). */
    if (!await salva('articoli', f.id, { ...a, scorte: { ...(a.scorte || {}), [f.sid]: { q, quando: G.todayStr(), ora: new Date().toISOString() } } })) return false;
    toast('Conteggio salvato: ' + (String(a.nome || '').trim() || 'articolo') + ', ' + magCifra(q) + '.');
    return true;
  }
};

/* ----- Aggiungere o cambiare un articolo ----- */
/* Il foglio di un articolo. Le strutture (ss) si fissano all'apertura. Con più strutture si sceglie dove l'articolo si usa (u-<struttura>)
   e, se serve, una scorta minima diversa per una struttura (m-<struttura>: vuota vuol dire quella dell'articolo). */
function magApriArticolo(id, tipo) {
  const a = id ? S.d.articoli[id] : null; if (id && !a) return;
  const ss = magStrutture().map(s => ({ id: s.id, nome: String(s.nome || '').trim() || 'Struttura' }));
  const b = a ? { nome: String(a.nome || ''), tipo: a.tipo === 'biancheria' ? 'biancheria' : 'prodotto', quanto: magInCampo(a.quanto), per: MAG_PER[a.per] ? a.per : 'cambio', minimo: magInCampo(a.minimo ?? 0), confezione: magInCampo(a.confezione ?? 1), link: String(a.link || ''), attivo: a.attivo !== false }
    : { nome: '', tipo: tipo === 'biancheria' ? 'biancheria' : 'prodotto', quanto: '1', per: tipo === 'biancheria' ? 'ospite' : 'cambio', minimo: '0', confezione: '1', link: '', attivo: true };
  const proprio = sid => a && magOggetto(a.minimi) && Number.isFinite(magNum(a.minimi[sid])) ? a.minimi[sid] : null;
  /* «Dove si usa» c'è con più strutture. Con una sola c'è soltanto se lì l'articolo risulta non usato (segnato quando le strutture erano di più):
     altrimenti non si potrebbe più rimetterlo. */
  const uno = ss.length === 1 ? ss[0].id : '', dove = ss.length > 1 || !!(uno && a && magOggetto(a.strutture) && a.strutture[uno] === false);
  if (dove) for (const s of ss) { b['u-' + s.id] = a ? G.magazzino.inUso({ ...a, attivo: true }, s.id) : true; b['m-' + s.id] = proprio(s.id) == null ? '' : magInCampo(proprio(s.id)); }
  /* Con una struttura sola la scorta minima è un campo solo: se quella struttura ne aveva una sua, è quella che si vede, e si cambia solo quella
     (la scorta minima dell'articolo resta com'è: vale per le strutture che oggi non ci sono, quando torneranno). */
  const solo = !dove && uno && proprio(uno) != null ? uno : '';
  if (solo) b.minimo = magInCampo(proprio(solo));
  const nome = a ? String(a.nome || '').trim() : '';
  magApri({ tipo: 'articolo', id: id || '', nome, ss, dove, solo, b, base: a ? magLeggiArticolo(b, id, ss, nome, solo, dove).doc : {}, err: {} });
}
/* Controlla quello che è scritto nel foglio di un articolo: restituisce gli errori, campo per campo, e l'articolo com'è da salvare.
   "nomePrima" è il nome all'apertura: un nome già usato da un altro articolo si segnala solo se lo si sta cambiando (così un doppione,
   comunque sia nato, resta modificabile). "solo": con una struttura sola che ha una scorta minima sua, il campo della scorta minima è quella,
   e si scrive solo quella. "dove": c'è il riquadro «Dove si usa» (con più strutture; con una sola, se lì l'articolo risultava non usato). */
function magLeggiArticolo(b, id, ss, nomePrima, solo, dove) {
  const err = {}, nome = String(b.nome || '').replace(/\s+/g, ' ').trim(), tipo = b.tipo === 'biancheria' ? 'biancheria' : 'prodotto', per = MAG_PER[b.per] ? b.per : 'cambio';
  const quanto = magNum(b.quanto), minimo = b.minimo === '' ? 0 : magNum(b.minimo), confezione = b.confezione === '' ? 1 : magNum(b.confezione), strutture = ss || [], piu = dove ?? strutture.length > 1;
  /* Le scorte minime delle strutture: vuote valgono quella dell'articolo. */
  const minimi = {};
  if (piu) for (const s of strutture) {
    const k = 'm-' + s.id, t = String(b[k] ?? '').trim(), v = t === '' ? undefined : magNum(t);
    if (v === undefined) minimi[s.id] = undefined;
    else if (!Number.isFinite(v)) err[k] = magNonNumero(t, 'Scrivi un numero, oppure lascia vuoto: vale quella qui sopra.');
    else if (v < 0) err[k] = 'La scorta minima non può essere sotto zero.'; else if (v > 9999) err[k] = 'Sembra troppo: controlla il numero.'; else minimi[s.id] = v;
  }
  /* Un indirizzo scritto senza "https://" davanti (www.esempio.it/…) lo si completa; tutto quello che non è https non diventa un link. */
  const scritto = String(b.link || '').trim(), link = tipo === 'prodotto' ? G.magazzino.link(/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(scritto) ? 'https://' + scritto : scritto) : '';
  if (!nome) err.nome = 'Scrivi il nome dell\'articolo.';
  else if ((!id || nome.toLowerCase() !== String(nomePrima || '').trim().toLowerCase()) && arr('articoli').some(a => a.id !== id && String(a.nome || '').trim().toLowerCase() === nome.toLowerCase())) err.nome = 'C\'è già un articolo con questo nome.';
  if (!(quanto > 0)) err.quanto = magNonNumero(b.quanto, 'Scrivi quanti ne servono: un numero più grande di zero.' + (tipo === 'biancheria' && per === 'cambio' ? '' : ' Va bene anche 0,5.'));
  else if (quanto > 999) err.quanto = 'Sembra troppo: controlla il numero.';
  /* La biancheria a ogni cambio si porta a pezzi interi: "mezzo a ogni cambio" i conti lo leggerebbero come uno a ogni cambio. */
  else if (tipo === 'biancheria' && per === 'cambio' && !Number.isInteger(quanto)) err.quanto = 'A ogni cambio la biancheria si porta a pezzi interi: scrivi 1, 2, 3…';
  if (!Number.isFinite(minimo)) err.minimo = magNonNumero(b.minimo, 'Scrivi un numero: va bene anche zero.');
  else if (minimo < 0) err.minimo = 'La scorta minima non può essere sotto zero.';
  else if (minimo > 9999) err.minimo = 'Sembra troppo: controlla il numero.';
  const spenti = piu ? strutture.filter(s => b['u-' + s.id] === false).map(s => s.id) : [];
  /* Con una struttura sola si può lasciarla senza segno: l'articolo può essere di una struttura che oggi è chiusa. */
  if (strutture.length > 1 && b.attivo !== false && spenti.length === strutture.length) err.dove = id ? 'Scegli almeno una struttura, oppure togli il segno da «Questo articolo si usa».' : 'Scegli almeno una struttura.';
  if (!(confezione >= 1) || !Number.isInteger(confezione)) err.confezione = magNonNumero(b.confezione, 'Una confezione ha almeno un pezzo: scrivi un numero intero, senza virgola.');
  else if (confezione > 9999) err.confezione = 'Sembra troppo: controlla il numero.';
  if (tipo === 'prodotto' && scritto && !link) err.link = 'Il link deve cominciare con https://';
  const doc = { nome, tipo, quanto, per, minimo, confezione, link, attivo: b.attivo !== false };
  if (piu) { doc.minimi = minimi; doc.strutture = Object.fromEntries(strutture.map(s => [s.id, spenti.includes(s.id) ? false : undefined])); }
  else if (solo) { doc.minimi = { [solo]: minimo }; delete doc.minimo; }
  return { err, doc };
}
/* La regola che si sta scrivendo, detta a parole e con un esempio. */
function magEsempio(b) {
  const quanto = magNum(b.quanto), a = { tipo: b.tipo, quanto, per: b.per };
  if (!(quanto > 0)) return 'Da qui il gestionale calcola quando finisce: scrivi quanti ne servono.';
  return 'In parole: ' + magRegola(a) + '. Per esempio, due ospiti che restano tre notti ne usano ' + magCifra(G.magazzino.uso(a, { ospiti: 2, notti: 3 })) + '.';
}
MAG_FOGLI.articolo = {
  fuoco: f => f.id ? '' : '#mg-nome',
  html(f) {
    const b = f.b, k = MAG_TIPO[b.tipo], ss = f.ss || [];
    /* In un articolo nuovo Invio porta al campo dopo (vedi 80-azioni.js): salvare con i valori di partenza, prima di aver scelto il tipo, sarebbe un errore. */
    const invio = f.id ? 'done' : 'next';
    /* Con più strutture: dove si usa, e una scorta minima diversa dove serve (vuota: quella qui sopra). */
    const dove = !(f.dove ?? ss.length > 1) ? '' : bloccoDlg('casa', 'Dove si usa', `<div class="mg-dove">${ss.map(s => `<div class="mg-dove-r"><label class="check"><input type="checkbox" id="mg-u-${esc(s.id)}" data-mag="u-${esc(s.id)}"${b['u-' + s.id] !== false ? ' checked' : ''}> ${esc(s.nome)}</label>
          <div class="f"><label for="mg-m-${esc(s.id)}">Scorta minima qui</label><input id="mg-m-${esc(s.id)}" class="mg-min" data-mag="m-${esc(s.id)}" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="${invio}" value="${esc(b['m-' + s.id])}" placeholder="${esc(magInCampo(b.minimo) || '0')}">${magErr(f, 'm-' + s.id)}</div></div>`).join('')}</div>${magErr(f, 'dove')}
        <p class="muted small">Togli il segno dove questo articolo non c'è: lì non entra negli ordini, nella lista della spesa e in «Da portare». La scorta minima di una struttura, se la scrivi, vale lì al posto di quella qui sopra.</p>`);
    return magGuscio({ ico: k.ico, col: k.col, t: f.id ? esc(f.nome || 'Senza nome') : 'Nuovo articolo', s: `<span class="muted small">${f.id ? 'Cambia quello che serve, poi salva' : 'Biancheria della lavanderia o un prodotto da comprare'}</span>`,
      sx: f.id ? '<button type="button" class="btn danger" data-act="mag-elimina">Elimina</button>' : '',
      salva: f.id ? '<span class="t-lunga">Salva articolo</span><span class="t-corta">Salva</span>' : '<span class="t-lunga">Aggiungi articolo</span><span class="t-corta">Aggiungi</span>',
      h: bloccoDlg('nota', 'Che cos\'è', `<div class="f"><label for="mg-nome">Nome</label><input id="mg-nome" data-mag="nome" maxlength="60" autocomplete="off" enterkeyhint="${invio}" value="${esc(b.nome)}" placeholder="Per esempio Telo doccia">${magErr(f, 'nome')}</div>
          <div class="f"><label id="mg-tipo-et">Che tipo di articolo</label><div class="seg mg-seg" role="group" aria-labelledby="mg-tipo-et">${['biancheria', 'prodotto'].map(v => `<button type="button" data-act="mag-tipo" data-v="${v}" aria-pressed="${v === b.tipo}">${v === 'biancheria' ? 'Biancheria' : 'Prodotto'}</button>`).join('')}</div>
            <p class="muted small" id="mg-tipo-nota">${k.nota}</p></div>`)
        + bloccoDlg('utenti', 'Quanto ne serve', `<div class="grid due mg-campi"><div class="f"><label for="mg-quanto">Quanti ne servono</label><input id="mg-quanto" data-mag="quanto" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="${invio}" value="${esc(b.quanto)}" placeholder="1">${magErr(f, 'quanto')}</div>
            <div class="f"><label for="mg-per">Ogni quanto</label><select id="mg-per" data-mag="per">${Object.entries(MAG_PER).map(([v, l]) => `<option value="${v}"${v === b.per ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
          <p class="muted small" id="mg-esempio">${esc(magEsempio(b))}</p>`)
        + bloccoDlg('magazzino', 'Scorta e confezioni', `<div class="grid due mg-campi"><div class="f"><label for="mg-minimo">Scorta minima</label><input id="mg-minimo" data-mag="minimo" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="${invio}" value="${esc(b.minimo)}" placeholder="0">${magErr(f, 'minimo')}</div>
            <div class="f"><label for="mg-confezione" id="mg-conf-et">${k.conf}</label><input id="mg-confezione" data-mag="confezione" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="${invio}" value="${esc(b.confezione)}" placeholder="1">${magErr(f, 'confezione')}</div></div>
          <p class="muted small">Sotto la scorta minima non si deve scendere mai: prima di arrivarci il gestionale propone di prenderne ancora, sempre a confezioni intere.</p>`)
        + `<div class="blocco" id="mg-link-b"${b.tipo === 'prodotto' ? '' : ' hidden'}><h3>${ico('link')}Dove si compra</h3><div class="f"><label for="mg-link">Link alla pagina del prodotto, se vuoi</label><input id="mg-link" data-mag="link" type="url" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" enterkeyhint="${invio}" value="${esc(b.link)}" placeholder="https://…">${magErr(f, 'link')}</div>
          <p class="muted small">Serve ad aprire la pagina dalla lista della spesa. Il gestionale non compra niente.</p></div>`
        + dove
        + (f.id ? bloccoDlg('check', 'In uso', `<label class="check"><input type="checkbox" id="mg-attivo" data-mag="attivo" ${b.attivo ? 'checked' : ''}> Questo articolo si usa</label><p class="muted small">Se togli il segno resta in elenco, ma non entra più negli ordini, nella lista della spesa e in «Da portare», in nessuna struttura.</p>`) : '') });
  },
  vivo(f) {
    const b = f.b, k = MAG_TIPO[b.tipo], metti = (s, t) => { const el = $(s); if (el) el.textContent = t; }, tile = $('#mg-tile'), link = $('#mg-link-b');
    document.querySelectorAll('#mag-form [data-act=mag-tipo]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === b.tipo)));
    metti('#mg-tipo-nota', k.nota); metti('#mg-conf-et', k.conf); metti('#mg-esempio', magEsempio(b));
    if (link) link.hidden = b.tipo !== 'prodotto';
    if (tile) { tile.style.setProperty('--c', 'var(--' + k.col + ')'); tile.innerHTML = icona(k.ico); }
    /* Una scorta minima di struttura lasciata vuota vale quella dell'articolo: il campo la mostra come suggerimento. */
    document.querySelectorAll('#mag-form .mg-min').forEach(x => { x.placeholder = magInCampo(b.minimo) || '0'; });
  },
  async salva(f) {
    const r = magLeggiArticolo(f.b, f.id, f.ss, f.nome, f.solo, f.dove);
    if (Object.keys(r.err).length) { f.err = r.err; magErrori(f); return false; }
    if (f.id) await rileggi('articoli', f.id);
    if (ui.mag.foglio !== f) return false;
    const adesso = f.id ? S.d.articoli[f.id] : {};
    if (!adesso) return magSparito();
    const doc = magUnisci(adesso, f.base, r.doc);
    /* Tipo e "ogni quanto" devono essere tra quelli che i conti conoscono, anche se nell'archivio c'era scritto altro. */
    if (!MAG_TIPO[doc.tipo]) doc.tipo = r.doc.tipo;
    if (!MAG_PER[doc.per]) doc.per = r.doc.per;
    if (!doc.link) delete doc.link;
    if (!f.id) doc.ordine = arr('articoli').reduce((m, a) => Math.max(m, Number(a.ordine) || 0), 0) + 1;
    if (!await salva('articoli', f.id || nuovoId(), doc)) return false;
    toast(f.id ? 'Articolo salvato.' : 'Articolo aggiunto: ora conta quanti ce ne sono.');
    return true;
  }
};
/* Il tipo si sceglie con due pulsanti: cambia anche che cosa chiede il foglio (il link serve solo ai prodotti). */
function magTipo(v) {
  const f = ui.mag.foglio; if (!f || f.tipo !== 'articolo') return;
  f.b.tipo = v === 'biancheria' ? 'biancheria' : 'prodotto';
  MAG_FOGLI.articolo.vivo(f);
}
/* Elimina l'articolo del foglio aperto, dopo il secondo tocco di conferma. */
async function magElimina(btn) {
  const f = ui.mag.foglio; if (!f || f.tipo !== 'articolo' || !f.id) return;
  if (!confermaDue(btn, 'mag-elimina:' + f.id, 'Sì, elimina')) return;
  chiudiDlg();
  if (await elimina('articoli', f.id)) toast('Articolo eliminato.');
}

/* ----- Lavanderia e regole (scheda impostazioni/magazzino: vale per tutte le strutture) ----- */
function magApriRegole() {
  const r = magRegole(), l = r.lavanderia;
  const b = { nome: l.nome, contatto: l.contatto, giorni: l.giorni.slice(), anticipo: String(l.anticipo), giorniSpesa: String(r.giorniSpesa), copertura: String(r.copertura) };
  magApri({ tipo: 'regole', b, base: magLeggiRegole(b).doc, err: {} });
}
function magLeggiRegole(b) {
  const err = {}, c = magContatto(b.contatto);
  const giorni = (campo, min, max, seVuoto) => { const v = b[campo] === '' ? seVuoto : magNum(b[campo]); if (!Number.isInteger(v) || v < min || v > max) err[campo] = 'Scrivi un numero intero di giorni, da ' + min + ' a ' + max + '.'; return v; };
  if (c.k === 'errore') err.contatto = c.t;
  return { err, doc: { nome: String(b.nome || '').replace(/\s+/g, ' ').trim(), contatto: String(b.contatto || '').trim(), giorni: [...new Set(b.giorni)].sort((x, y) => x - y), anticipo: giorni('anticipo', 0, 30, 1), giorniSpesa: giorni('giorniSpesa', 0, 365, 14), copertura: giorni('copertura', 1, 365, 30) } };
}
/* I giorni di consegna scelti, a parole, con la prossima consegna e l'ultimo giorno per ordinare. */
function magConsegnaParole(b) {
  const oggi = G.todayStr(), a = magNum(b.anticipo), anticipo = Number.isInteger(a) && a >= 0 && a <= 30 ? a : 1;
  if (!b.giorni.length) return 'Nessun giorno fisso: la lavanderia consegna quando glielo chiedi.';
  const nomi = b.giorni.slice().sort((x, y) => x - y).map(g => MAG_GIORNI[g - 1][1]), elenco = nomi.length === 7 ? 'tutti i giorni' : nomi.length > 1 ? nomi.slice(0, -1).join(', ') + ' e ' + nomi[nomi.length - 1] : nomi[0];
  const c = G.magazzino.consegne({ giorni: b.giorni, anticipo }, oggi), entro = c.entro === oggi ? 'oggi' : c.entro === G.addDays(oggi, 1) ? 'domani' : dataLunga(c.entro);
  return 'Consegna ' + elenco + '. La prossima è ' + dataLunga(c.prossima) + ': l\'ordine va mandato entro ' + entro + '.';
}
MAG_FOGLI.regole = {
  html(f) {
    const b = f.b, giorni = (campo, etichetta) => `<div class="f"><label for="mg-${campo}">${etichetta}</label><input id="mg-${campo}" data-mag="${campo}" type="text" inputmode="numeric" autocomplete="off" value="${esc(b[campo])}">${magErr(f, campo)}</div>`;
    return magGuscio({ ico: 'impostazioni', col: 'indaco', t: 'Lavanderia e regole', s: '<span class="muted small">Valgono per tutte le strutture</span>', salva: '<span class="t-lunga">Salva le regole</span><span class="t-corta">Salva</span>',
      h: bloccoDlg('letto', 'La lavanderia', `<div class="grid due mg-campi"><div class="f"><label for="mg-nome">Nome</label><input id="mg-nome" data-mag="nome" maxlength="60" autocomplete="off" value="${esc(b.nome)}" placeholder="Per esempio Lavanderia del centro"></div>
            <div class="f"><label for="mg-contatto">WhatsApp o email, se vuoi</label><input id="mg-contatto" data-mag="contatto" maxlength="120" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(b.contatto)}" placeholder="+39… oppure nome@esempio.it">${magErr(f, 'contatto')}</div></div>
          <p class="muted small">Con il contatto, il messaggio dell'ordine si apre già pronto su WhatsApp o nella posta. Lo mandi sempre tu.</p>`)
        + bloccoDlg('planning', 'Quando consegna', `<div class="f"><label id="mg-g-et">Giorni di consegna</label><div class="mg-giorni" role="group" aria-labelledby="mg-g-et">${MAG_GIORNI.map(([corto, lungo], i) => `<button type="button" class="chip" data-act="mag-giorno" data-v="${i + 1}" aria-pressed="${b.giorni.includes(i + 1)}" aria-label="${lungo.replace(/^\S+ /, '')}">${corto}</button>`).join('')}</div></div>
          ${giorni('anticipo', 'Giorni di anticipo per mandare l\'ordine')}<p class="muted small" id="mg-consegna">${esc(magConsegnaParole(b))}</p>`)
        + bloccoDlg('magazzino', 'La lista della spesa', `<div class="grid due mg-campi">${giorni('giorniSpesa', 'Quanti giorni avanti guarda la lista')}${giorni('copertura', 'Per quanti giorni deve bastare un acquisto')}</div>
          <p class="muted small">In lista entrano i prodotti che in quei giorni scendono sotto la scorta minima, con quanti comprarne per stare tranquilli.</p>`) });
  },
  vivo(f) { const el = $('#mg-consegna'); if (el) el.textContent = magConsegnaParole(f.b); },
  async salva(f) {
    const r = magLeggiRegole(f.b);
    if (Object.keys(r.err).length) { f.err = r.err; magErrori(f); return false; }
    await rileggi('impostazioni', 'magazzino');
    if (ui.mag.foglio !== f) return false;
    const adesso = S.d.impostazioni.magazzino || {}, ora = G.magazzino.regole(adesso);
    const n = magUnisci({ ...ora.lavanderia, giorniSpesa: ora.giorniSpesa, copertura: ora.copertura }, f.base, r.doc);
    if (!await salva('impostazioni', 'magazzino', { ...adesso, lavanderia: { ...(adesso.lavanderia || {}), nome: n.nome, contatto: n.contatto, giorni: n.giorni, anticipo: n.anticipo }, giorniSpesa: n.giorniSpesa, copertura: n.copertura })) return false;
    toast('Regole salvate.');
    return true;
  }
};
/* Un giorno di consegna si accende e si spegne con un tocco. */
function magGiorno(btn) {
  const f = ui.mag.foglio, g = Number(btn.dataset.v); if (!f || f.tipo !== 'regole' || !(g >= 1 && g <= 7)) return;
  const acceso = f.b.giorni.includes(g);
  f.b.giorni = acceso ? f.b.giorni.filter(x => x !== g) : f.b.giorni.concat(g).sort((x, y) => x - y);
  btn.setAttribute('aria-pressed', String(!acceso));
  MAG_FOGLI.regole.vivo(f);
}

/* ----- Fogli con una riga per articolo: l'ordine alla lavanderia e un arrivo -----
   Le righe si fissano all'apertura (f.righe: k è il nome del campo, poi l'articolo, il nome, la confezione e la riga piccola sotto il nome);
   le quantità scritte stanno in f.b, come in ogni foglio. */
/* Mentre l'ordine parte per email, e dopo un invio dall'esito incerto (f.invio.dubbio), le quantità non si cambiano: il foglio mostra quello
   che è partito (o che si sta riprovando). */
const magRigaQta = (f, r, interi) => `<div class="mg-qr${magNum(f.b[r.k]) > 0 ? '' : ' zero'}" data-k="${esc(r.k)}"><span><b>${esc(r.nome)}</b><small>${esc(r.sotto)}</small></span>
  ${magPassoHtml(r.k, f.b[r.k], (interi ? 'inputmode="numeric"' : 'inputmode="decimal"') + (f.inviando || (f.invio && f.invio.dubbio) ? ' readonly' : ''), r.nome + ', quanti', 'stretto', r.conf)}${magErr(f, r.k)}</div>`;
/* Legge le quantità: gli errori campo per campo, e le righe con più di zero così come vanno salvate. Un campo lasciato vuoto vale zero. */
function magLeggiRighe(f, interi) {
  const err = {}, righe = [];
  for (const r of f.righe) {
    const s = String(f.b[r.k] ?? '').trim(), v = s === '' ? 0 : magNum(s);
    const e = !Number.isFinite(v) ? magNonNumero(s, 'Scrivi un numero: va bene anche zero.') : v < 0 ? 'Il numero non può essere sotto zero.' : v > 9999 ? 'Sembra troppo: controlla il numero.' : interi && !Number.isInteger(v) ? 'La biancheria si conta a pezzi interi, senza virgola.' : '';
    if (e) err[r.k] = e; else if (v > 0) righe.push({ articoloId: r.articoloId, nome: r.nome, q: Math.round(v * 100) / 100 });
  }
  return { err, righe };
}
/* I pezzi in tutto, in una riga sotto l'elenco. */
function magTotale(f, interi) {
  const n = Math.round(magLeggiRighe(f, interi).righe.reduce((t, r) => t + r.q, 0) * 100) / 100;
  return n ? 'In tutto ' + (n === 1 ? '1 pezzo' : magCifra(n) + ' pezzi') + '.' : 'Tutte le quantità sono a zero.';
}
/* Mentre si scrive: le righe a zero si spengono e il totale si aggiorna. */
function magRigheVive(f, interi) {
  document.querySelectorAll('#mag-form .mg-qr').forEach(el => el.classList.toggle('zero', !(magNum(f.b[el.dataset.k]) > 0)));
  const tot = $('#mg-tot'); if (tot) tot.textContent = magTotale(f, interi);
}

/* ----- L'ordine alla lavanderia: "Controlla e conferma" -----
   Tutta la biancheria in uso, con le quantità proposte (zero dove non serve). Si correggono, si manda il messaggio (copiato, oppure già pronto
   su WhatsApp o nella posta: lo manda sempre chi usa l'app) e si segna l'ordine come fatto.
   Con tipo 'aggiunta' il foglio è quello dell'aggiunta all'ordine già mandato per la prossima consegna (vedi G.magazzino.ordineBiancheria). */
function magApriOrdine(tipo) {
  const c = magContesto(), M = G.magazzino, tutto = M.ordineBiancheria(c.articoli, c.sid, c.oggi, c.regole, c.dati), aggiunta = tipo === 'aggiunta' && !!tutto.aggiunta;
  const o = aggiunta ? tutto.aggiunta : tutto, proposti = {};
  o.righe.forEach(r => { proposti[r.articoloId] = r.q; });
  const righe = magLino(c).map(a => {
    const q = proposti[a.id] || 0, mai = M.scorta(a, c.sid, c.oggi, c.dati).q == null;
    return { k: 'q-' + a.id, articoloId: a.id, nome: magNomeArt(a), conf: magConf(a), sotto: q ? (mai ? 'mai contato, proposti ' : 'proposti ') + q : mai ? 'mai contato' : 'non ne servono' };
  });
  if (!c.sid || !righe.length) return;
  const b = {}; righe.forEach(r => { b[r.k] = String(proposti[r.articoloId] || 0); });
  /* Gli ordini che ci sono già adesso: serve a riconoscere, al momento di salvare, uno segnato nel frattempo da un altro dispositivo. */
  const f = { tipo: 'ordine', sid: c.sid, consegna: o.consegna, fino: o.fino, aggiunta, suRichiesta: tutto.suRichiesta, righe, b, err: {}, noti: c.dati.ordini.filter(x => x.stato === 'inviato').map(x => x.id) };
  /* Un invio per email di questo stesso ordine finito senza una risposta certa, con il foglio poi chiuso: si riparte da lì, con le stesse
     quantità e lo stesso id, così riprovando non può partire una seconda email (vedi magMandaOrdine). Se nel frattempo risulta segnato, è partito. */
  const d = postaDaRiprendere(f.sid, f.consegna, f.aggiunta);
  if (d) {
    /* Anche per un altro giorno di consegna, o per un'aggiunta: il foglio è quello dell'invio da chiarire, con il suo giorno e le sue righe. */
    const stesso = d.consegna === f.consegna && d.aggiunta === f.aggiunta;
    f.consegna = d.consegna; f.aggiunta = d.aggiunta;
    righe.forEach(r => { const x = d.righe.find(y => y.articoloId === r.articoloId); b[r.k] = String(x ? x.q : 0); });
    f.invio = { id: d.id, righe: d.righe, dubbio: true, noti: d.noti || [] };
    const p = postaParole(f);
    f.esito = postaInViaggio(d.id) ? null : { ok: false, testo: stesso ? 'L\'ultimo invio ' + (f.aggiunta ? 'di questa aggiunta' : 'di questo ordine') + ' non ha avuto una risposta certa: premi «Riprova a mandare». Se era già ' + p.partito + ', non ne parte un\'altra email.'
      : 'Prima di preparare un ordine nuovo: ' + p.cosa + ' per ' + dataLunga(d.consegna) + ' è ' + p.partito + ' senza una risposta certa. Guarda nella tua posta, anche nello spam, se è arrivata la copia.' };
  }
  magApri(f);
  leggiPosta();
}
/* Il messaggio del foglio. Per un invio in dubbio, quello che è partito (o che si riprova), non quello che dicono i campi. */
const magOrdineMsg = f => G.magazzino.messaggioOrdine(magRegole().lavanderia.nome, (S.d.strutture[f.sid] || {}).nome, f.consegna, f.invio && f.invio.dubbio ? f.invio.righe : magLeggiRighe(f, true).righe, f.aggiunta);
/* Dove aprire il messaggio già pronto: WhatsApp se il contatto della lavanderia è un numero, la posta se è un indirizzo.
   È un link normale: lo apre chi lo tocca, e il messaggio lo manda lei. Nell'oggetto dell'email il giorno di consegna, e per un'aggiunta
   che è un'aggiunta: nell'elenco della posta della lavanderia non deve sembrare un doppione dell'ordine di prima. */
function magLinkMessaggio(msg, f) {
  const ct = magContatto(magRegole().lavanderia.contatto), oggetto = G.magazzino.oggettoOrdine((S.d.strutture[f.sid] || {}).nome, f.consegna, f.aggiunta);
  if (ct.k === 'whatsapp') return { t: 'Apri WhatsApp', ico: 'risposte', href: 'https://wa.me/' + ct.v + '?text=' + encodeURIComponent(msg), nuova: true };
  if (ct.k === 'email') return { t: 'Scrivi un\'email', ico: 'invia', nuova: false,
    href: 'mailto:' + encodeURIComponent(ct.v).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(oggetto) + '&body=' + encodeURIComponent(msg.replace(/\n/g, '\r\n')) };
  return null;
}
MAG_FOGLI.ordine = {
  html(f) {
    const s = S.d.strutture[f.sid] || {}, msg = magOrdineMsg(f), k = magLinkMessaggio(msg, f), piu = magStrutture().length > 1 && s.nome;
    /* Con l'email collegata il pulsante in fondo manda l'ordine (vedi 697-posta.js); senza, lo segna come mandato a mano. */
    const pronta = f.pronta = postaPronta(), reg = postaRegole(), dubbio = !!(f.invio && f.invio.dubbio), segna = f.aggiunta ? 'Segna come aggiunta' : 'Segna come ordinato';
    /* viaggio: l'email di questo invio sta partendo da un foglio chiuso (o da un'altra scheda); la risposta arriva qui da sola. */
    const viaggio = dubbio && !f.inviando && postaInViaggio(f.invio.id), altri = dubbio && !viaggio ? postaAltri(f) : [], pp = postaParole(f);
    const salva = f.inviando || viaggio ? 'Invio in corso…' : dubbio ? 'Riprova a mandare' : pronta ? postaBase(f) : segna;
    /* Che cosa copre la proposta: senza giorni fissi una settimana (non c'è una "consegna dopo"), con un'aggiunta quello che manca oltre all'ordine già mandato. */
    const passato = dubbio && f.consegna < G.todayStr();
    const copre = dubbio ? `Le quantità ${f.aggiunta ? 'dell\'aggiunta' : 'dell\'ordine'} per ${dataLunga(f.consegna)}, ${viaggio ? 'che sta partendo' : pp.partito + ' senza una risposta certa'}.` : f.aggiunta ? `Quello che manca, oltre all'ordine già mandato, per le partenze da ${dataLunga(f.consegna)} ${f.suRichiesta ? 'a ' + dataLunga(G.addDays(f.fino, -1)) : 'fino alla consegna dopo, ' + dataLunga(f.fino)}.`
      : f.suRichiesta ? `Quello che serve per una settimana di partenze, da ${dataLunga(f.consegna)} a ${dataLunga(G.addDays(f.fino, -1))}.`
      : `Quello che serve per le partenze da ${dataLunga(f.consegna)} fino alla consegna dopo, ${dataLunga(f.fino)}.`;
    /* Con l'email: a chi va, da dove parte, dove arriva la copia; e, per chi l'ha già mandato in un altro modo, «… senza mandare». */
    const manda = viaggio ? '<p class="muted small">L\'email sta partendo: aspetta qualche secondo, l\'esito compare qui.</p>'
      : dubbio ? `<p class="muted small">Prima di riprovare, guarda nella tua posta, anche nello spam, se è arrivata la copia ${f.aggiunta ? 'dell\'aggiunta' : 'dell\'ordine'}: se c'è (o se l'hai mandato tu in un altro modo), ${pp.cosa} è ${pp.partito} e basta segnarlo.</p>`
      : `<p class="muted small">Con «${esc(postaBase(f))}» l'email parte subito a ${esc(reg.lavanderia.email)}, da ${esc(reg.mittente)}, con questo testo. Le risposte e una copia arrivano a ${esc(reg.risposte)}.</p>`;
    return magGuscio({ ico: 'nota', col: 'ottanio', t: f.aggiunta ? 'Aggiunta all\'ordine' : 'Ordine alla lavanderia', s: (piu ? pill(s.nome) : '') + `<span class="muted small">Consegna ${esc(dataLunga(f.consegna))}</span>`, salva: esc(salva), spento: f.inviando || viaggio || passato,
      h: (altri.length ? esitoInvioHtml({ ok: false, testo: 'Per ' + dataLunga(f.consegna) + ' risulta già un altro ordine, segnato dopo questo invio (da qui o da un altro dispositivo). La copia che trovi nella posta potrebbe essere di quello: controlla le quantità. Se è così, lascia perdere questo invio.' }) : '')
        + (passato ? esitoInvioHtml({ ok: false, testo: 'Il giorno di consegna di questo invio è passato: non si può più riprovare. Guarda nella tua posta se è arrivata la copia: se c\'è, segnalo come ordinato; se non c\'è, lascialo perdere.' }) : f.esito ? esitoInvioHtml(f.esito) : '') + bloccoDlg('letto', f.aggiunta ? 'Che cosa aggiungere' : 'Che cosa ordinare', `<p class="muted small">${esc(copre)}${dubbio ? ' Le quantità restano queste finché non si sa se ' + pp.cosa + ' è ' + pp.partito + '.' : ' Correggi i numeri se vuoi.'}</p>
          <div class="mg-qta">${f.righe.map(r => magRigaQta(f, r, true)).join('')}</div><p class="muted small" id="mg-tot">${esc(magTotale(f, true))}</p>`)
        + bloccoDlg('risposte', 'Il messaggio per la lavanderia', `<textarea id="mg-msg" class="mg-msg" rows="10" readonly aria-label="Messaggio per la lavanderia" placeholder="Scrivi almeno una quantità: il messaggio compare qui.">${esc(msg)}</textarea>
          ${pronta || dubbio ? `<div class="tools mg-manda"><button type="button" class="btn" data-act="mag-copia">${icona('copia')}Copia il messaggio</button>${viaggio ? '' : `<button type="button" class="testo-link" data-act="mag-segna">${dubbio ? 'La copia è arrivata: ' + esc(segna.toLowerCase()) : esc(segna) + ' senza mandare'}</button>`}${dubbio && !viaggio ? '<button type="button" class="testo-link" data-act="mag-lascia">Non è arrivata: lascia perdere</button>' : ''}</div>${manda}`
            : `<div class="tools mg-manda"><button type="button" class="btn" data-act="mag-copia">${icona('copia')}Copia il messaggio</button>${k ? `<a class="btn${msg ? '' : ' spento'}" id="mg-apri"${msg ? ` href="${esc(k.href)}"` : ''}${k.nuova ? ' target="_blank" rel="noopener"' : ''}>${icona(k.ico)}${k.t}</a>` : ''}</div>
          <p class="muted small">Il messaggio lo mandi tu. Poi premi «${segna}», così la biancheria risulta in arrivo e non viene proposta di nuovo.${k ? '' : ' Se in «Lavanderia e regole» scrivi il numero WhatsApp o l\'email della lavanderia, qui trovi anche il pulsante per aprirlo già pronto.'}${S.mode === 'cloud' && reg.lavanderia.email && !S.posta.collegato && !S.posta.manca ? ' Per mandarlo da qui con un tocco, collega l\'email nelle Impostazioni, riquadro «Email per gli ordini».' : ''}</p>`}`) });
  },
  vivo(f) {
    const msg = magOrdineMsg(f), t = $('#mg-msg'), a = $('#mg-apri'), k = a && magLinkMessaggio(msg, f);
    if (t) t.value = msg;
    if (k) { if (msg) a.setAttribute('href', k.href); else a.removeAttribute('href'); a.classList.toggle('spento', !msg); }
    magRigheVive(f, true);
  },
  async salva(f, modo, btn) {
    /* Con l'email collegata (o dopo un invio incerto, da finire) il pulsante in fondo manda; «… senza mandare» segna soltanto. Decide quello che
       il foglio mostra (f.pronta): se nel frattempo le impostazioni sono cambiate, il foglio si ridisegna e quel tocco non fa niente. */
    const dubbio = !!(f.invio && f.invio.dubbio);
    if (dubbio && postaInViaggio(f.invio.id)) { toast('L\'invio è ancora in corso: aspetta la risposta.'); return false; }
    if (modo === 'segna' && dubbio) return magSegnaInvio(f);
    if (modo !== 'segna' && !dubbio && !!f.pronta !== postaPronta()) { magRidisegnaFoglio(); toast('Le impostazioni dell\'email sono cambiate: controlla il pulsante e premi di nuovo.'); return false; }
    if (modo !== 'segna' && dubbio && f.consegna < G.todayStr()) { toast('Il giorno di consegna di questo invio è passato: segnalo come ordinato se la copia è arrivata, altrimenti lascialo perdere.'); return false; }
    if (modo !== 'segna' && (f.pronta || dubbio)) return magMandaOrdine(f, btn);
    const r = magLeggiRighe(f, true);
    if (Object.keys(r.err).length) { f.err = r.err; magErrori(f); return false; }
    if (!r.righe.length) { toast('Non c\'è niente da ordinare: scrivi almeno una quantità.'); return false; }
    if (f.consegna < G.todayStr()) { toast('Questa proposta è di qualche giorno fa: chiudila e riaprila, così le date sono giuste.'); return false; }
    /* Nel frattempo, da un altro dispositivo, qualcuno può avere segnato l'ordine per la stessa consegna: lo si dice, e solo un secondo tocco ne aggiunge un altro. */
    const doppio = arr('ordini').some(o => o.stato === 'inviato' && o.tipo === 'biancheria' && o.strutturaId === f.sid && o.consegna === f.consegna && !f.noti.includes(o.id));
    if (doppio && !f.doppio) { f.doppio = true; toast('Per questa consegna c\'è già un ordine, segnato poco fa da un altro dispositivo. Per aggiungerne un altro premi di nuovo.'); return false; }
    if (!await salva('ordini', nuovoId(), { tipo: 'biancheria', strutturaId: f.sid, creato: new Date().toISOString(), consegna: f.consegna, righe: r.righe, stato: 'inviato' })) return false;
    toast((f.aggiunta ? 'Aggiunta segnata.' : 'Segnato come ordinato.') + ' Quando la biancheria arriva, premi «È arrivato».');
    return true;
  }
};
/* "Copia il messaggio": negli appunti. Dove il browser non lo permette il testo resta selezionato, da copiare a mano. */
async function magCopiaMsg() {
  const f = ui.mag.foglio; if (!f || f.tipo !== 'ordine') return;
  const msg = magOrdineMsg(f);
  if (!msg) { toast('Non c\'è ancora niente da ordinare: scrivi almeno una quantità.'); return; }
  if (await copiaTesto(msg)) toast('Messaggio copiato: incollalo dove scrivi alla lavanderia.');
  else { toast('Da qui non riesco a copiare: il testo è selezionato, copialo a mano.'); const m = $('#mg-msg'); if (m) { m.focus(); m.select(); } }
}

/* La riga in fondo al foglio dell'arrivo: da adesso i pezzi contano, tranne quelli di articoli mai contati in questa struttura.
   Guarda le righe che non sono a zero (si aggiorna mentre si scrive). */
function magArrivoNota(f) {
  const vive = f.righe.filter(r => magNum(f.b[r.k]) > 0), righe = vive.length ? vive : f.righe, mai = magMaiQui(f, righe), uno = mai.length === 1;
  if (!mai.length) return '<p class="muted small mg-centro">Da adesso questi pezzi contano nella scorta: non serve contare di nuovo.</p>';
  const chi = magElenca(mai) + (uno ? ' qui non è mai stato contato' : ' qui non sono mai stati contati');
  return magAvv(esc(mai.length === righe.length ? maiuscola(chi) + ': questi pezzi entrano nei conti solo dopo che ' + (uno ? 'lo' : 'li') + ' conti. Mettili sullo scaffale, poi conta' + (uno ? 'lo' : 'li') + '.'
    : 'Da adesso questi pezzi contano nella scorta, tranne quelli di ' + magElenca(mai) + ': ' + (uno ? 'qui non è mai stato contato, ed entra' : 'qui non sono mai stati contati, ed entrano') + ' nei conti solo dopo che ' + (uno ? 'lo' : 'li') + ' conti.'));
}
/* ----- "È arrivato": quanti pezzi sono arrivati davvero -----
   Si parte dalle quantità ordinate: se è arrivato tutto basta confermare. L'ordine diventa "arrivato", con il giorno e l'istante di adesso:
   da lì la scorta sale da sola nei conti, senza toccare i conteggi. */
function magApriArrivo(id) {
  const o = S.d.ordini[id]; if (!o || o.stato !== 'inviato') return;
  const lino = o.tipo === 'biancheria';
  const righe = (Array.isArray(o.righe) ? o.righe : []).map((r, i) => {
    const q = magNum(r && r.q), a = r && S.d.articoli[r.articoloId];
    return q > 0 ? { k: 'q-' + i, articoloId: r.articoloId, nome: magNomeArt(a || r), conf: magConf(a), chiesti: q, sotto: (lino ? 'ordinati ' : 'comprati ') + magCifra(q) } : null;
  }).filter(Boolean);
  if (!righe.length) { toast('Questo ordine è vuoto: puoi solo annullarlo.'); return; }
  const b = {}; righe.forEach(r => { b[r.k] = magVirgola(r.chiesti); });
  const consegna = magGiornoValido(o.consegna) ? o.consegna : '', fatto = new Date(o.creato), comprato = isNaN(fatto) ? '' : fatto.getFullYear() + '-' + G.pad2(fatto.getMonth() + 1) + '-' + G.pad2(fatto.getDate());
  /* "dal": il giorno da cui un conteggio può avere già dentro questi pezzi. La biancheria arriva nel giorno di consegna; i prodotti comprati in negozio sono sullo scaffale già il giorno dell'acquisto. */
  magApri({ tipo: 'arrivo', id, sid: o.strutturaId, lino, consegna, dal: lino ? consegna : comprato, righe, b, err: {} });
}
/* Gli articoli di un arrivo che in quella struttura non sono mai stati contati: i loro pezzi non entrano nei conti finché non li si conta
   (la scorta parte sempre da un conteggio), e va detto invece di promettere che la scorta è salita. */
const magMaiQui = (f, righe) => righe.filter(r => S.d.articoli[r.articoloId] && G.magazzino.scorta({ ...S.d.articoli[r.articoloId], id: r.articoloId }, f.sid, G.todayStr(), magDati()).q == null).map(r => r.nome);
MAG_FOGLI.arrivo = {
  html(f) {
    const s = S.d.strutture[f.sid] || {}, oggi = G.todayStr(), piu = magStrutture().length > 1 && s.nome;
    /* Chi ha contato oggi, o comunque da quando questi pezzi potevano essere già sullo scaffale, può averli già contati: segnandoli qui finirebbero nei conti due volte. */
    const conteggio = r => ((S.d.articoli[r.articoloId] || {}).scorte || {})[f.sid] || {}, dopo = f.righe.filter(r => { const q = conteggio(r).quando; return magGiornoValido(q) && (q === oggi || (f.dal && q >= f.dal)); });
    const contati = dopo.map(r => r.nome), tuttiOggi = dopo.every(r => conteggio(r).quando === oggi);
    const attesa = !f.consegna ? '' : f.consegna < oggi ? (f.lino ? 'Doveva arrivare ' : 'Dovevano arrivare ') + magGiornoDetto(f.consegna, oggi) : (f.lino ? 'Attesa per ' : 'Attesi per ') + magQuando(f.consegna, oggi);
    return magGuscio({ ico: 'furgone', col: 'indaco', t: f.lino ? 'Biancheria arrivata' : 'Prodotti arrivati', s: (piu ? pill(s.nome) : '') + `<span class="muted small">${esc(attesa)}</span>`, salva: 'Segna come arrivato',
      h: (contati.length ? `<div class="avviso">${icona('allerta')}<span>${tuttiOggi ? 'Oggi hai già contato ' : f.lino ? 'Dal giorno in cui questo ordine era atteso hai già contato ' : 'Dopo l\'acquisto hai già contato '}${esc(magElenca(contati))}. Se nel conteggio c'erano già i pezzi arrivati, qui scrivi zero: altrimenti finirebbero nei conti due volte.</span></div>` : '')
        + bloccoDlg('check', 'Quanti ne sono arrivati', `<p class="muted small">Se è arrivato tutto basta confermare. Se manca qualcosa, correggi il numero.</p>
          <div class="mg-qta">${f.righe.map(r => magRigaQta(f, r, f.lino)).join('')}</div><p class="muted small" id="mg-tot">${esc(magTotale(f, f.lino))}</p>`)
        + `<div id="mg-arr-nota">${magArrivoNota(f)}</div>` });
  },
  vivo(f) { magRigheVive(f, f.lino); const n = $('#mg-arr-nota'); if (n) n.innerHTML = magArrivoNota(f); },
  async salva(f) {
    const r = magLeggiRighe(f, f.lino), mai = magMaiQui(f, r.righe);
    if (Object.keys(r.err).length) { f.err = r.err; magErrori(f); return false; }
    if (!r.righe.length) { f.err = { [f.righe[0].k]: 'Se non è arrivato niente, chiudi e premi «Annulla l\'ordine».' }; magErrori(f); return false; }
    /* Prima di scrivere si rilegge: da un altro dispositivo l'ordine può essere già stato segnato come arrivato, oppure annullato. */
    await rileggi('ordini', f.id);
    if (ui.mag.foglio !== f) return false;
    const o = S.d.ordini[f.id];
    if (!o) { toast('Questo ordine non c\'è più: è stato annullato.'); return true; }
    if (o.stato !== 'inviato') { toast('Questo ordine risulta già arrivato: non lo conto una seconda volta.'); return true; }
    if (!await salva('ordini', f.id, { ...o, stato: 'arrivato', arrivato: G.todayStr(), arrivatoOra: new Date().toISOString(), righe: r.righe })) return false;
    const uno = mai.length === 1;
    toast(!mai.length ? 'Segnato come arrivato: la scorta è salita.'
      : mai.length === r.righe.length ? 'Segnato come arrivato. Ora conta ' + magElenca(mai) + ': prima del conteggio ' + (uno ? 'non entra' : 'non entrano') + ' nei conti.'
      : 'Segnato come arrivato: la scorta è salita. Conta anche ' + magElenca(mai) + ', ' + (uno ? 'che qui non è mai stato contato.' : 'che qui non sono mai stati contati.'));
    return true;
  }
};
