/* ----- Email per gli ordini -----
   Con un tocco, dal foglio dell'ordine alla lavanderia, l'ordine parte da solo per email: lo manda la funzione del server "posta", con il
   servizio Resend e la chiave che il proprietario scrive qui (finisce cifrata nel deposito del database e da questa pagina non si può più
   rileggere). L'email parte da un indirizzo del suo dominio (mittente), va all'email della lavanderia scritta nel Magazzino, e le risposte
   e una copia di ogni ordine arrivano all'indirizzo che sceglie lui (risposte). Le impostazioni si leggono con G.magazzino.posta, la stessa
   regola che usa la funzione del server. Senza chiave, o con un'impostazione che manca, il foglio dell'ordine resta com'era: copia, WhatsApp,
   posta, «Segna come ordinato». */
let postaLetturaIl = 0;   /* quando è stato chiesto l'ultima volta al database se la chiave c'è */
const postaAzzera = () => { postaLetturaIl = 0; S.posta = { collegato: false, salvato: '', letto: false, fallita: false, manca: false }; ui.posta = { chiave: '', inCorso: '', esito: null }; };
postaAzzera();
const postaRegole = () => G.magazzino.posta(S.d.impostazioni.posta, S.d.impostazioni.magazzino);
/* Si può mandare con un tocco: c'è l'accesso, la chiave c'è e le impostazioni sono complete. */
/* L'indirizzo degli esempi di Resend non va: da lì le email arrivano solo al proprietario del conto, mai alla lavanderia. */
const postaEsempi = m => /@resend\.dev$/i.test(m || '');
const postaPronta = () => S.mode === 'cloud' && S.posta.collegato && !postaRegole().manca && !postaEsempi(postaRegole().mittente);
/* Chiede al database se la chiave c'è (mai la chiave). Come per l'assistente: entrando nelle Impostazioni o nel Magazzino e tornando sull'app,
   perché può essere stata scritta o tolta da un altro dispositivo; non più di una volta ogni venti secondi, se non è chiesto apposta. */
async function leggiPosta(subito) {
  if (S.mode !== 'cloud') return;
  if (!subito && Date.now() - postaLetturaIl < 20000) return;
  postaLetturaIl = Date.now();
  try {
    const { data, error } = await sb.rpc('posta_stato');
    if (!error && data && typeof data === 'object') S.posta = { collegato: data.collegato === true, salvato: data.salvato || '', letto: true, fallita: false, manca: false };
    /* PGRST202: il database non conosce ancora la funzione, cioè la parte che sta sul server non è stata attivata. */
    else if (error && error.code === 'PGRST202') S.posta = { collegato: false, salvato: '', letto: true, fallita: false, manca: true };
    else S.posta = { ...S.posta, fallita: true };
  } catch (e) { S.posta = { ...S.posta, fallita: true }; }
  chiediRender();
  /* Un foglio dell'ordine aperto cambia pulsanti se la chiave è arrivata o sparita. */
  postaControllaFoglio();
}
/* Chiama la funzione del server. Risponde sempre con un oggetto che ha ok vero o falso. Dopo un minuto senza risposta (la funzione ne
   impiega al massimo una trentina) smette di aspettare: l'esito è «scaduta», cioè incerto, e si può riprovare con lo stesso id. */
function chiamaPosta(corpo) {
  return Promise.race([chiamaPostaSenzaScadenza(corpo), new Promise(f => setTimeout(() => f({ ok: false, motivo: 'scaduta' }), window.__postaScadenza || 60000))]);
}
async function chiamaPostaSenzaScadenza(corpo) {
  try {
    const { data, error } = await sb.functions.invoke('posta', { body: corpo, region: 'eu-central-1' });
    if (!error) return data && typeof data === 'object' ? data : { ok: false, motivo: 'server' };
    try { const j = await error.context.json(); if (j && typeof j === 'object') return { motivo: 'server', ...j, ok: false }; } catch (e) { /* risposta non leggibile */ }
  } catch (e) { /* rete assente */ }
  return { ok: false, motivo: 'server' };
}
/* Gli esiti dopo i quali di sicuro non è partito niente: si può cambiare l'ordine e riprovare. Con tutti gli altri l'email potrebbe essere
   partita (il servizio o la rete non hanno dato una risposta certa): si riprova con lo stesso ordine, e se era già partita non ne parte un'altra. */
const POSTA_CERTI = ['impostazioni', 'non-collegato', 'chiave', 'dominio', 'quota', 'limite', 'rifiutata', 'struttura', 'troppe', 'non-autorizzato', 'richiesta'];
const postaIncerto = r => !r.ok && (r.daVerificare === true || !POSTA_CERTI.includes(r.motivo));
/* Quello che risponde la funzione, in parole semplici. */
function testoPosta(r) {
  switch (r && r.motivo) {
    case 'impostazioni': return r.manca === 'lavanderia' ? 'Manca l\'email della lavanderia: scrivila nel Magazzino, in «Lavanderia e regole».'
      : r.manca === 'risposte' ? 'Manca l\'indirizzo a cui arrivano le risposte: scrivilo nelle Impostazioni, riquadro «Email per gli ordini».'
      : 'Manca l\'indirizzo da cui partono gli ordini: scrivilo nelle Impostazioni, riquadro «Email per gli ordini».';
    case 'non-collegato': return 'Manca la chiave del servizio: scrivila nelle Impostazioni, riquadro «Email per gli ordini».';
    case 'chiave': return 'Il servizio non riconosce la chiave. Controlla di averla copiata tutta e che abbia il permesso di mandare email; se serve, creane una nuova su resend.com e riscrivila.';
    case 'dominio': return 'Il servizio non manda da questo indirizzo: il dominio non è ancora verificato su Resend, oppure l\'indirizzo da cui partono gli ordini non è di quel dominio. Controlla su resend.com, alla voce «Domains».';
    case 'quota': return 'Sono finite le email che il piano gratuito di Resend permette per oggi (o per questo mese). Per adesso manda l\'ordine con «Copia il messaggio».';
    case 'limite': return 'Il servizio ha ricevuto troppe richieste tutte insieme. Riprova tra un minuto.';
    case 'rifiutata': return 'Il servizio ha rifiutato l\'email. Controlla gli indirizzi: quello da cui partono gli ordini, quello delle risposte e l\'email della lavanderia.';
    case 'struttura': return 'Non trovo più questa struttura.';
    case 'troppe': return 'Troppi invii in poco tempo: aspetta un po\' e riprova.';
    case 'non-autorizzato': return 'L\'accesso al gestionale è scaduto: esci e rientra.';
    case 'richiesta': return 'Qualcosa nell\'ordine non va: chiudi il foglio, riaprilo e riprova.';
    case 'doppio': return 'Con questo stesso ordine era già partita un\'email, quando un nome o un indirizzo (nelle Impostazioni, o nel Magazzino in «Lavanderia e regole») era diverso da adesso. Guarda la copia nella tua posta: se è andata all\'indirizzo giusto della lavanderia, premi «La copia è arrivata»; se è andata a un indirizzo che non vale più, premi «Non è arrivata: lascia perdere» e prepara di nuovo l\'ordine.';
    case 'in-corso': return 'L\'invio di questo ordine è ancora in corso. Aspetta un minuto e premi di nuovo: non parte una seconda email.';
    default: return 'Il servizio non ha dato una risposta certa, quindi non so se l\'email è partita. Premi «Riprova a mandare»: se era già partita, non ne parte una seconda. Oppure guarda se ti è arrivata la copia: se c\'è, premi «La copia è arrivata».';
  }
}

/* ===== Impostazioni: collegare l'email per gli ordini ===== */
function postaHtml() {
  const testa = { ico: 'invia', col: 'ottanio', t: 'Email per gli ordini', s: 'L\'ordine della biancheria parte con un tocco, dal foglio dell\'ordine' };
  if (S.mode !== 'cloud') return `<div id="posta">${card({ ...testa, h: '<p class="muted small">L\'email per gli ordini si imposta dopo l\'accesso.</p>' })}</div>`;
  if (S.posta.manca) return `<div id="posta">${card({ ...testa, az: pill('Ultimo passo da fare', 'warn'),
    h: `<p class="small">Con l'email collegata, l'ordine alla lavanderia parte da solo con un tocco: le risposte e una copia arrivano a te.</p>
      <div class="avviso info">${icona('allerta')}<span><b>È pronta, ma manca l'ultimo passo sul server.</b> Per farlo serve un tuo sì mentre sei collegato: apri la chat con Claude e scrivi «attiva l'email per gli ordini». Poi qui compare il campo per la chiave.</span></div>
      <p class="muted small">Fino ad allora l'ordine si manda come adesso: con «Copia il messaggio», WhatsApp o la tua posta.</p>` })}</div>`;
  const reg = postaRegole(), p = S.d.impostazioni.posta || {}, inCorso = ui.posta.inCorso, es = ui.posta.esito, ignoto = !S.posta.letto;
  const stato = ignoto ? (S.posta.fallita ? pill('Da verificare', 'warn') : pill('Un attimo…')) : !S.posta.collegato ? pill('Da collegare', 'warn') : reg.manca || postaEsempi(reg.mittente) ? pill('Da completare', 'warn') : pill('Pronta', 'ok');
  /* Un indirizzo scritto ma che non va bene: si tiene quello che è stato scritto e lo si dice sotto il campo. */
  const storto = k => k === 'nome' || !String(p[k] || '').trim() ? '' : !G.magazzino.email(p[k]) ? `<p class="mg-err">Questo indirizzo non va bene: scrivilo intero, senza spazi e senza nome (per esempio ordini@nomedellestrutture.it).</p>`
    /* L'indirizzo degli esempi di Resend: con quello le email arrivano solo al proprietario del conto, mai alla lavanderia. */
    : k === 'mittente' && /@resend\.dev$/i.test(G.magazzino.email(p[k])) ? `<p class="mg-err">Questo è l'indirizzo degli esempi di Resend: da lì le email arrivano solo a te, mai alla lavanderia. Usa un indirizzo del tuo dominio.</p>` : '';
  const campo = (k, etichetta, segnaposto, tipo) => `<div class="f"><label for="posta-${k}">${etichetta}</label><input id="posta-${k}" type="${tipo || 'email'}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" data-edit="impostazioni:posta:${k}" placeholder="${esc(segnaposto)}" value="${esc(p[k] || '')}">${storto(k)}</div>`;
  const lav = reg.lavanderia.email ? `<p class="small">Gli ordini vanno a <b>${esc(reg.lavanderia.email)}</b>${reg.lavanderia.nome ? ' (' + esc(reg.lavanderia.nome) + ')' : ''}, l'email della lavanderia scritta nel Magazzino.</p>`
    : `<p class="mg-avv">${icona('allerta')}<span>Manca l'email della lavanderia: scrivila nel Magazzino, in «Lavanderia e regole». <a href="#magazzino">Vai al Magazzino</a>.</span></p>`;
  const indirizzi = `<div class="alg-str"><div class="alg-t"><b>1. Da dove parte e dove arrivano le risposte</b></div>
      <div class="grid due">${campo('mittente', 'Indirizzo da cui partono gli ordini', 'ordini@nomedellestrutture.it')}${campo('risposte', 'Le risposte e una copia arrivano a', 'la tua email')}</div>
      ${campo('nome', 'Il nome che vede la lavanderia', 'Ordini biancheria', 'text')}
      <p class="muted small">L'indirizzo da cui partono deve essere del tuo dominio, quello verificato su Resend: non serve che sia una casella vera, perché le risposte arrivano all'altro indirizzo.</p>${lav}</div>`;
  const chiave = `<div class="alg-str"><div class="alg-t"><b>2. La chiave del servizio</b>${ignoto ? (S.posta.fallita ? pill('Da verificare', 'warn') : '') : S.posta.collegato ? pill('Collegata', 'ok') : pill('Da collegare', 'warn')}</div>
      ${ignoto && S.posta.fallita ? `<div class="avviso">${icona('allerta')}<span>Non riesco a sapere se la chiave c'è già: controlla la connessione. <button type="button" class="testo-link" data-act="posta-rileggi">Riprova</button></span></div>` : ''}
      ${S.posta.collegato ? `<p class="small">La chiave è nel database, cifrata${quandoBreve(S.posta.salvato) ? ', dal ' + esc(quandoBreve(S.posta.salvato)) : ''}. Da qui non si può rileggere.</p>`
        : `<p class="small">Le email partono con Resend, un servizio fatto apposta. Serve una chiave che puoi creare solo tu: entra in <b>resend.com</b>, verifica il tuo dominio, poi alla voce «API Keys» crea una chiave con il permesso «Sending access». Comincia con <b>re_</b>.</p>`}
      ${es ? esitoInvioHtml(es) : ''}
      <div class="f"><label for="posta-chiave">${S.posta.collegato ? 'Cambia la chiave' : 'Incolla qui la chiave'}</label><input id="posta-chiave" type="password" readonly autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="re_…" value="${esc(ui.posta.chiave)}"></div>
      <div class="tools"><button class="btn primary" data-act="posta-salva"${inCorso ? ' disabled' : ''}>${icona('scudo')}${inCorso === 'salva' ? 'Un attimo…' : 'Salva e manda una prova'}</button>
        ${S.posta.collegato ? `<button class="btn" data-act="posta-prova"${inCorso ? ' disabled' : ''}>${icona('invia')}${inCorso === 'prova' ? 'Invio in corso…' : 'Manda una prova'}</button><button class="btn danger" data-act="posta-togli">Togli la chiave</button>` : ''}</div>
      <p class="muted small">La prova arriva solo a te, all'indirizzo delle risposte: alla lavanderia non va niente. La chiave la scrivi solo qui: non mandarla a nessuno, nemmeno in una chat.</p></div>`;
  return `<div id="posta">${card({ ...testa, az: stato, flush: true,
    h: `<div class="card-b"><p class="small">Con l'email collegata, nel foglio dell'ordine alla lavanderia compare «Manda l'ordine»: un tocco e l'email parte, con lo stesso testo che vedi nel foglio. Le risposte della lavanderia e una copia di ogni ordine arrivano a te.</p></div>
      ${indirizzi}${chiave}`,
    f: 'Le email partono con Resend, una società americana: il testo degli ordini resta sui loro server per 30 giorni. Negli ordini non ci sono dati degli ospiti.' })}</div>`;
}
async function postaProva() {
  ui.posta.inCorso = ui.posta.inCorso || 'prova'; render();
  const r = await chiamaPosta({ a: 'prova' });
  ui.posta.inCorso = '';
  /* La prova non ha la protezione contro i doppioni degli ordini: con un esito incerto, premendo di nuovo può arrivarne una seconda. Va solo a te. */
  const manca = postaRegole().manca, esempi = /@resend\.dev$/i.test(postaRegole().mittente);
  ui.posta.esito = r.ok ? { ok: true, testo: 'Email di prova mandata a ' + (r.a || 'te') + ': guarda nella posta, anche tra lo spam. '
      + (esempi ? 'Attenzione: l\'indirizzo da cui partono è quello degli esempi di Resend, e da lì gli ordini non arriverebbero alla lavanderia. Usa un indirizzo del tuo dominio.'
        : manca === 'lavanderia' ? 'Se è arrivata, manca solo l\'email della lavanderia: scrivila nel Magazzino, in «Lavanderia e regole».' : 'Se è arrivata, è tutto pronto.') }
    : { ok: false, testo: postaIncerto(r) ? 'Non so se la prova è partita: il servizio non ha dato una risposta certa. Guarda nella tua posta tra qualche minuto, anche tra lo spam, prima di riprovare.' : testoPosta(r) };
  render();
}
/* La chiave va dal campo alla funzione del database che la cifra: qui non resta scritta da nessuna parte. */
async function postaSalva() {
  const campo = $('#posta-chiave'), chiave = String((campo ? campo.value : ui.posta.chiave) || '').trim();
  if (!chiave) { toast('Incolla prima la chiave.'); return; }
  if (chiave.length < 20 || !/^[\x21-\x7E]+$/.test(chiave)) { toast('Questa non sembra una chiave completa: copiala di nuovo, tutta.'); return; }
  if (!/^re_/.test(chiave)) { toast('Le chiavi di Resend cominciano con re_: controlla di aver copiato quella giusta.'); return; }
  ui.posta.inCorso = 'salva'; ui.posta.esito = null; render();
  let ok = false;
  try { const { data, error } = await sb.rpc('posta_salva', { chiave }); ok = !error && data === true; } catch (e) { ok = false; }
  if (!ok) { ui.posta.inCorso = ''; ui.posta.esito = { ok: false, testo: 'Non sono riuscito a salvare la chiave. Controlla la connessione e riprova.' }; render(); return; }
  ui.posta.chiave = '';
  await leggiPosta(true);
  const manca = postaRegole().manca;
  /* Per la prova servono il mittente e l'indirizzo delle risposte; l'email della lavanderia no. */
  if (manca === 'mittente' || manca === 'risposte') { ui.posta.inCorso = ''; ui.posta.esito = { ok: true, testo: 'Chiave salvata. Scrivi ' + (manca === 'mittente' ? 'l\'indirizzo da cui partono gli ordini' : 'l\'indirizzo a cui arrivano le risposte') + ', poi premi «Manda una prova».' }; render(); return; }
  await postaProva();
}
async function postaTogli() {
  let ok = false;
  try { const { data, error } = await sb.rpc('posta_togli'); ok = !error && data === true; } catch (e) { ok = false; }
  ui.posta.esito = null;
  toast(ok ? 'Chiave tolta: gli ordini si mandano come prima, con il messaggio da copiare.' : 'Non sono riuscito a togliere la chiave. Riprova.');
  await leggiPosta(true); render();
}

/* ===== Il foglio dell'ordine: «Manda l'ordine» =====
   Ogni invio ha un id (f.invio.id), scelto al primo tocco confermato: è l'id dell'ordine che la funzione segna e la chiave contro i doppioni
   che va al servizio. Prima ancora di chiamare la funzione l'invio si scrive tra gli invii da ricordare (ui.mag.invii, e in questo dispositivo
   anche nella memoria del browser: una ricarica della pagina, o un'altra scheda, lo ritrovano), così si ritrova anche chiudendo il foglio a metà.
   Se l'esito non è certo, l'invio resta «in dubbio»: le quantità si bloccano e si può solo riprovare con lo stesso id e le stesse righe
   (se l'email era già partita, non ne parte un'altra), oppure, vista la copia nella propria posta, segnarlo come ordinato con lo stesso id,
   oppure, se la copia non c'è, lasciarlo perdere. Un invio in dubbio si dimentica solo quando arriva una risposta buona, l'ordine compare
   segnato o lo si lascia perdere. Dopo un esito certo del primo tentativo (non è partito niente) l'id si butta e le quantità si sbloccano. */
const POSTA_DURA = 20 * 3600 * 1000;   /* quanto si ricorda un invio in dubbio: il servizio riconosce i doppioni per 24 ore */
const POSTA_VIAGGIO = 90 * 1000;       /* oltre questo tempo senza notizie un invio «in viaggio» non lo è più (la pagina aspetta al massimo un minuto) */
const POSTA_MEMORIA = 'gestionale-invii';
/* Gli invii in corso o in dubbio, per id: { id, sid, consegna, aggiunta, righe, stato ('invio' o 'dubbio'), viaggio (una richiesta è partita e
   non è ancora tornata), noti (gli ordini già segnati per quella consegna quando l'invio è nato), quando, toccato }. Niente dati degli ospiti. */
function postaInvii() {
  if (!ui.mag.invii) { try { ui.mag.invii = JSON.parse(localStorage.getItem(POSTA_MEMORIA) || '{}') || {}; } catch (e) { ui.mag.invii = {}; } }
  return ui.mag.invii;
}
/* Scrive gli invii anche nella memoria del browser e ridisegna la pagina sotto (il riquadro del Magazzino li ricorda; la finestra non si tocca). */
const postaScriviInvii = () => { try { localStorage.setItem(POSTA_MEMORIA, JSON.stringify(ui.mag.invii || {})); } catch (e) { /* memoria del browser piena o chiusa: resta quella della pagina */ } chiediRender(); };
const postaTogliInvio = id => { const t = postaInvii(); if (t[id]) { delete t[id]; postaScriviInvii(); } };
/* Un'altra scheda del browser ha cambiato gli invii: si riparte dai suoi. */
window.addEventListener('storage', e => { if (e.key === POSTA_MEMORIA) { ui.mag.invii = null; chiediRender(); } });
/* L'invio ha una richiesta in viaggio adesso (da questo foglio, da uno chiuso, da un'altra scheda). */
const postaInViaggio = id => { const x = postaInvii()[id]; return !!(x && x.viaggio && Date.now() - (x.toccato || 0) < POSTA_VIAGGIO); };
/* Gli invii ancora da chiarire, tolti quelli che risultano segnati o troppo vecchi. */
function postaPendenti() {
  const tutti = postaInvii(); let tolti = false;
  for (const [id, x] of Object.entries(tutti)) if (!x || S.d.ordini[id] || Date.now() - (x.quando || 0) > POSTA_DURA) { delete tutti[id]; tolti = true; }
  if (tolti) postaScriviInvii();
  return Object.values(tutti);
}
/* L'invio da riprendere per l'ordine che si sta aprendo. Prima quello dello stesso ordine; altrimenti uno qualunque della stessa struttura:
   nel frattempo il giorno di consegna proposto può essere cambiato (a mezzanotte, o passato l'ultimo giorno utile), e un invio di cui non si sa
   se è partito va chiarito prima di prepararne un altro. */
function postaDaRiprendere(sid, consegna, aggiunta) {
  const di = postaPendenti().filter(x => x.sid === sid).sort((a, b) => b.quando - a.quando);
  return di.find(x => x.consegna === consegna && x.aggiunta === !!aggiunta) || di[0] || null;
}
/* Gli ordini segnati per la stessa consegna dopo che l'invio è nato (da questo o da un altro dispositivo): la copia che si trova nella posta
   potrebbe essere di uno di quelli. */
const postaAltri = f => !f.invio ? [] : arr('ordini').filter(o => o.stato === 'inviato' && o.tipo === 'biancheria' && o.strutturaId === f.sid && o.consegna === f.consegna && o.id !== f.invio.id && !(f.invio.noti || []).includes(o.id));
/* Le parole per l'ordine e per l'aggiunta, che è femminile. */
const postaParole = f => f.aggiunta ? { cosa: 'l\'aggiunta', Cosa: 'L\'aggiunta', partito: 'partita', segnato: 'segnata' } : { cosa: 'l\'ordine', Cosa: 'L\'ordine', partito: 'partito', segnato: 'segnato' };
/* «Non è arrivata: lascia perdere»: chi ha guardato nella sua posta e la copia non c'è, dimentica l'invio in dubbio e può prepararne un altro. */
function postaLascia(f) {
  if (f.invio && postaInViaggio(f.invio.id)) { toast('L\'invio è ancora in corso: aspetta la risposta.'); return; }
  if (f.invio) postaTogliInvio(f.invio.id);
  f.fatto = true; chiudiDlg();
  toast('Invio lasciato perdere. Se serve, prepara di nuovo l\'ordine.');
}
/* Porta in vista l'esito, che sta in cima al foglio: il foglio può essere scorso in fondo, dove c'è il pulsante. Torna in cima quello che scorre
   (sul computer il corpo del foglio, sul telefono tutto il foglio). */
function postaMostraEsito() {
  for (const s of [$('#dlg .dlg-b'), $('#dlg .dlg-foglio')]) if (s && s.scrollHeight > s.clientHeight + 1) s.scrollTop = 0;
}
const postaBase = f => f.aggiunta ? 'Manda l\'aggiunta' : 'Manda l\'ordine';
/* Il foglio aperto adesso è un altro foglio dello stesso invio (riaperto mentre questo aspettava la risposta). */
const postaAltroAperto = (f, id) => { const g = ui.mag.foglio; return g && g !== f && g.tipo === 'ordine' && g.invio && g.invio.id === id && !g.inCorso && !g.inviando && $('#dlg').open ? g : null; };
async function magMandaOrdine(f, btn) {
  const dubbio = !!(f.invio && f.invio.dubbio);
  let righe;
  if (dubbio) {
    righe = f.invio.righe;   /* si riprova esattamente quello che è stato mandato, con lo stesso id */
    if (postaInViaggio(f.invio.id)) { toast('L\'invio è ancora in corso: aspetta la risposta.'); return false; }
    /* Per lo stesso giorno risulta intanto un altro ordine: la copia nella posta potrebbe essere di quello. Riprovare chiede un secondo tocco. */
    if (postaAltri(f).length && btn && !confermaDue(btn, 'mag-riprova:' + f.invio.id, 'Sì, riprova lo stesso')) return false;
  } else {
    const r = magLeggiRighe(f, true);
    if (Object.keys(r.err).length) { f.err = r.err; magErrori(f); return false; }
    if (!r.righe.length) { toast('Non c\'è niente da ordinare: scrivi almeno una quantità.'); return false; }
    if (f.consegna < G.todayStr()) { toast('Questa proposta è di qualche giorno fa: chiudila e riaprila, così le date sono giuste.'); return false; }
    const doppio = arr('ordini').some(o => o.stato === 'inviato' && o.tipo === 'biancheria' && o.strutturaId === f.sid && o.consegna === f.consegna && !f.noti.includes(o.id));
    if (doppio && !f.doppio) { f.doppio = true; toast('Per questa consegna c\'è già un ordine, segnato poco fa da un altro dispositivo. Per mandarne un altro premi di nuovo.'); return false; }
    /* Un tocco solo non basta: il primo prepara, il secondo manda. Un ordine partito per sbaglio arriverebbe davvero. */
    /* Sul telefono la conferma è corta (a chi va lo dice la riga sopra il pulsante): un nome lungo la farebbe uscire dallo schermo. */
    const corto = window.matchMedia && matchMedia('(max-width: 640px)').matches, nomeL = postaRegole().lavanderia.nome;
    if (btn && !confermaDue(btn, 'mag-manda:' + f.consegna, corto ? 'Sì, manda' : 'Sì, manda ' + (f.aggiunta ? 'l\'aggiunta' : 'l\'ordine') + (nomeL ? ' a ' + nomeL : ''))) return false;
    righe = r.righe;
    /* noti: gli ordini già segnati in quel momento, compresi quelli per la stessa consegna che chi manda ha visto e confermato. */
    f.invio = { id: nuovoId(), righe, dubbio: false, noti: arr('ordini').filter(o => o.stato === 'inviato').map(o => o.id) };
  }
  const id = f.invio.id, p = postaParole(f), eraDubbio = dubbio;
  postaRicorda(f, dubbio ? 'dubbio' : 'invio', true);
  f.esito = null; f.inviando = true; if (ui.mag.foglio === f) magRidisegnaFoglio();
  const ris = await chiamaPosta({ a: 'manda', id, sid: f.sid, consegna: f.consegna, righe, aggiunta: !!f.aggiunta });
  f.inviando = false;
  const aperto = ui.mag.foglio === f;
  if (ris.ok) {
    const o = ris.ordine && typeof ris.ordine === 'object' ? ris.ordine : { tipo: 'biancheria', strutturaId: f.sid, creato: new Date().toISOString(), consegna: f.consegna, righe, stato: 'inviato' };
    /* Se la funzione non è riuscita a segnarlo, lo segna questo dispositivo: l'email è partita, la biancheria è in arrivo. Se non ci riesce
       nemmeno lui, l'invio resta in dubbio: «Riprova a mandare» con lo stesso id non manda un'altra email, e la funzione lo segna. */
    if (ris.segnato === false && !await salva('ordini', id, o)) {
      f.invio.dubbio = true; postaRicorda(f, 'dubbio', false);
      f.esito = { ok: false, testo: 'L\'email è partita, ma non sono riuscito a segnare ' + p.cosa + ' nel gestionale. Premi «Riprova a mandare»: non parte un\'altra email, e ' + p.cosa + ' viene ' + p.segnato + '.' };
      if (aperto) { magRidisegnaFoglio(); postaMostraEsito(); }
      else { const g = postaAltroAperto(f, id); if (g) { g.esito = f.esito; magRidisegnaFoglio(); postaMostraEsito(); } else toast(p.Cosa + ' per ' + dataLunga(f.consegna) + ' è ' + p.partito + ', ma non è ' + p.segnato + ': riapri il foglio e premi «Riprova a mandare».'); }
      return false;
    }
    postaTogliInvio(id);
    if (ris.segnato !== false && !stesso(S.d.ordini[id], o)) { applica('ordini', id, o); chiediRender(); }
    toast((f.aggiunta ? 'Aggiunta mandata' : 'Ordine mandato') + (ris.a ? ' a ' + ris.a : '') + (ris.gia ? ' (era già ' + p.partito + ')' : '') + '. Una copia arriva nella tua posta. Quando la biancheria arriva, premi «È arrivato».');
    return true;
  }
  /* Una volta incerto, resta incerto finché non arriva una risposta buona o l'ordine non compare segnato: un tentativo dopo che fallisce di
     sicuro (per esempio senza chiave) dice solo che quel tentativo non è partito, non che non sia partito il primo. */
  f.invio.dubbio = f.invio.dubbio || postaIncerto(ris);
  /* La risposta non è certa, ma l'ordine risulta già segnato (lo segna la funzione solo dopo che l'email è partita, e l'aggiornamento dal
     vivo può arrivare prima della risposta): è partito. */
  if (f.invio.dubbio && S.d.ordini[id]) {
    postaTogliInvio(id);
    toast(p.Cosa + ' è ' + p.partito + ' e risulta ' + p.segnato + '. Una copia arriva nella tua posta. Quando la biancheria arriva, premi «È arrivato».');
    return true;
  }
  if (f.invio.dubbio) postaRicorda(f, 'dubbio', false); else { postaTogliInvio(id); f.invio = null; }
  /* Un tentativo che fallisce di sicuro dopo uno incerto: prima di tutto si ricorda che il primo potrebbe essere partito. Con le email del giorno
     finite non si consiglia di mandarlo a mano, che è proprio il modo di farlo arrivare due volte. */
  f.esito = { ok: false, testo: eraDubbio && !postaIncerto(ris) ? 'Questo tentativo non è partito, ma il primo potrebbe esserlo: prima di fare altro guarda nella tua posta, anche nello spam, se è arrivata la copia. '
    + (ris.motivo === 'quota' ? 'Il motivo: sono finite le email che il piano gratuito di Resend permette per oggi (o per questo mese).' : 'Il motivo: ' + testoPosta(ris)) : testoPosta(ris) };
  if (aperto) { magRidisegnaFoglio(); postaMostraEsito(); }
  else {
    /* Il foglio è stato chiuso mentre l'email partiva, e magari riaperto (fermo su «Invio in corso…» con questo stesso invio): il foglio riaperto
       prende l'esito; se non è partito niente torna normale. Altrimenti l'esito si dice con un avviso. */
    const g = postaAltroAperto(f, id);
    if (g) { if (!f.invio) g.invio = null; g.esito = f.esito; magRidisegnaFoglio(); postaMostraEsito(); }
    else toast(f.invio && f.invio.dubbio ? 'Non so se ' + p.cosa + ' per ' + dataLunga(f.consegna) + ' è ' + p.partito + ': riapri il foglio, oppure guarda nella tua posta, anche nello spam, se è arrivata la copia.' : p.Cosa + ' per ' + dataLunga(f.consegna) + ' non è ' + p.partito + '. ' + testoPosta(ris));
  }
  /* Senza chiave, o con un'impostazione che manca, il foglio deve tornare quello di prima: si richiede subito lo stato. */
  if (ris.motivo === 'non-collegato' || ris.motivo === 'impostazioni') leggiPosta(true);
  return false;
}
/* Scrive (o riscrive) l'invio del foglio tra quelli da ricordare. Si riscrive intero perché nel frattempo può essere stato tolto: per esempio
   l'ordine scritto da questo dispositivo compare (e l'invio si dimentica) e poi la scrittura fallisce e l'ordine sparisce di nuovo. */
function postaRicorda(f, stato, viaggio) {
  const prima = postaInvii()[f.invio.id];
  postaInvii()[f.invio.id] = { id: f.invio.id, sid: f.sid, consegna: f.consegna, aggiunta: !!f.aggiunta, righe: f.invio.righe, stato, viaggio: !!viaggio,
    noti: (prima && prima.noti) || f.invio.noti || [], quando: prima ? prima.quando : Date.now(), toccato: Date.now() };
  postaScriviInvii();
}
/* «La copia è arrivata: segna come ordinato», per un invio in dubbio: lo si segna con lo stesso id e le stesse righe, senza mandare niente. */
async function magSegnaInvio(f) {
  const id = f.invio.id;
  if (postaInViaggio(id)) { toast('L\'invio è ancora in corso: aspetta la risposta.'); return false; }
  if (!S.d.ordini[id] && !await salva('ordini', id, { tipo: 'biancheria', strutturaId: f.sid, creato: new Date().toISOString(), consegna: f.consegna, righe: f.invio.righe, stato: 'inviato' })) return false;
  postaTogliInvio(id);
  toast((f.aggiunta ? 'Segnata come aggiunta.' : 'Segnato come ordinato.') + ' Quando la biancheria arriva, premi «È arrivato».');
  return true;
}
/* Un ordine compare segnato. Se è quello di un invio in corso o in dubbio, l'email è partita (lo segna la funzione del server dopo che è
   partita): si dimentica l'invio, così anche se poi l'ordine viene annullato, riaprendo il foglio non si «riprova» un ordine che la lavanderia
   ha già; e un foglio aperto su quell'invio si chiude dicendolo. Se invece è un altro ordine per la stessa consegna di un invio in dubbio aperto,
   il foglio si ridisegna per dirlo (vedi postaAltri). */
function postaPartito(id) {
  postaTogliInvio(id);
  const f = ui.mag.foglio;
  if (!f || f.tipo !== 'ordine' || !f.invio || !f.invio.dubbio || f.inCorso || f.inviando || !$('#dlg').open) return;
  if (f.invio.id === id) {
    const p = postaParole(f);
    f.fatto = true; chiudiDlg();
    toast(p.Cosa + ' risulta ' + p.partito + ' e ' + p.segnato + '. Quando la biancheria arriva, premi «È arrivato».');
  } else if (postaAltri(f).some(o => o.id === id)) magRidisegnaFoglio();
}
/* Le impostazioni dell'email sono cambiate (qui o da un altro dispositivo): un foglio dell'ordine aperto cambia pulsanti, senza perdere quello
   che c'è scritto. Non mentre manda e non se c'è un invio in dubbio, che si finisce comunque con «Riprova a mandare». */
function postaControllaFoglio() {
  const f = ui.mag.foglio;
  if (f && f.tipo === 'ordine' && !(f.invio && f.invio.dubbio) && !f.inCorso && !f.inviando && $('#dlg').open && f.pronta !== postaPronta()) magRidisegnaFoglio();
}
/* Ridisegna il foglio aperto tenendo quello che c'è scritto (sta in ui.mag.foglio) e la posizione. */
function magRidisegnaFoglio() {
  const corpo = $('#dlg .dlg-b'), dove = corpo ? corpo.scrollTop : 0;
  riempiDlg(magFoglio());
  const n = $('#dlg .dlg-b'); if (n) n.scrollTop = dove;
}
