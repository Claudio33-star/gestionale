/* ----- Assistente per gli ospiti -----
   Un assistente che risponde da solo, a ogni ora, alle domande che gli ospiti scrivono nella pagina pubblica della chat (chat.html),
   usando soltanto le "Informazioni per gli ospiti" della struttura. Le risposte le scrive Claude (Anthropic) attraverso la funzione
   del server "assistente", con la chiave del servizio che il proprietario scrive qui: finisce cifrata nel deposito del database e da
   questa pagina non si può più rileggere. Senza chiave, o con l'assistente spento, non parte nessuna richiesta e non si spende niente.
   Qui ci sono: il riquadro delle Impostazioni (chiave, qualità, tetto giornaliero, link della chat per ogni struttura), le conversazioni
   da rileggere nella sezione Risposte (quelle in cui serve una persona sono segnate) e la bozza di una risposta scritta dall'assistente
   per i messaggi arrivati altrove (WhatsApp, Booking, Airbnb), che poi copia e manda una persona. */
const AST_MODELLI = [['claude-opus-5-5', 'Massima qualità', 'circa 2 centesimi a risposta'], ['claude-sonnet-5-5', 'Equilibrata', 'circa 1 centesimo a risposta'], ['claude-haiku-5-5', 'Economica', 'meno di un centesimo ogni dieci risposte']];
/* Le regole dell'assistente (scheda impostazioni/assistente), con i valori di partenza. Sono le stesse della funzione del server (regole):
   test/allineamento.test.js controlla che per ogni valore diano lo stesso risultato, così lo schermo non dice una cosa e il server un'altra. */
function astRegole(d) {
  const r = (arguments.length ? d : S.d.impostazioni.assistente) || {}, n = Math.floor(Number(r.maxGiorno));
  return { attivo: r.attivo === true, modello: AST_MODELLI.some(m => m[0] === r.modello) ? r.modello : AST_MODELLI[0][0], maxGiorno: Number.isFinite(n) && n >= 1 ? Math.min(2000, n) : 150 };
}
let astLetturaIl = 0;   /* quando è stato chiesto l'ultima volta al database se la chiave c'è */
const astAzzera = () => { astLetturaIl = 0; S.ast = { collegato: false, salvato: '', letto: false, fallita: false, manca: false }; ui.ast = { chiave: '', inCorso: '', esito: null, aperta: '', disegnata: '', bozza: false, nota: null }; };
astAzzera();
/* Il link della chat di una struttura: come quello del check-in, il codice segreto sta dopo il # e non arriva a chi ospita la pagina. */
const linkChat = codice => new URL('chat.html', location.href).href.split('#')[0] + '#' + codice;
const astCodice = sid => { const c = infoOspiti(sid).chatCodice; return /^[A-Za-z0-9]{32}$/.test(c || '') ? c : ''; };
const astInvito = sid => 'Per qualsiasi domanda sul soggiorno c\'è il nostro assistente, che risponde subito a ogni ora:\n' + linkChat(astCodice(sid))
  + '\n\nFor any question about your stay, our assistant answers right away, at any time:\n' + linkChat(astCodice(sid));
/* Chiede al database se la chiave c'è (mai la chiave). Lo si rifà entrando nelle Impostazioni o nelle Risposte e tornando sull'app, perché
   la chiave può essere stata scritta o tolta da un altro dispositivo; non più di una volta ogni venti secondi, se non è chiesto apposta. */
async function leggiAssistente(subito) {
  if (S.mode !== 'cloud') return;
  if (!subito && Date.now() - astLetturaIl < 20000) return;
  astLetturaIl = Date.now();
  try {
    const { data, error } = await sb.rpc('assistente_stato');
    if (!error && data && typeof data === 'object') S.ast = { collegato: data.collegato === true, salvato: data.salvato || '', letto: true, fallita: false, manca: false };
    /* PGRST202: il database non conosce ancora la funzione. Vuol dire che la parte dell'assistente che sta sul server non è stata attivata:
       lo si dice chiaramente, invece di far scrivere una chiave che non si potrebbe salvare. */
    else if (error && error.code === 'PGRST202') S.ast = { collegato: false, salvato: '', letto: true, fallita: false, manca: true };
    else S.ast = { ...S.ast, fallita: true };
  } catch (e) { S.ast = { ...S.ast, fallita: true }; }   /* non si sa: resta quello che si sapeva, e si riprova alla prossima occasione */
  chiediRender();
}
/* Scrive uno o più campi di una scheda delle impostazioni partendo da quella che c'è adesso nel database, non dalla copia di questo
   dispositivo: così una modifica fatta altrove e non ancora arrivata qui (per esempio le informazioni per gli ospiti) non viene annullata. */
async function astScrivi(id, cambi) {
  await rileggi('impostazioni', id);
  return salva('impostazioni', id, { ...(S.d.impostazioni[id] || {}), ...cambi });
}
/* Chiama la funzione del server. Risponde sempre con un oggetto che ha ok vero o falso. */
async function chiamaAssistente(corpo) {
  try {
    const { data, error } = await sb.functions.invoke('assistente', { body: corpo, region: 'eu-central-1' });
    if (!error) return data && typeof data === 'object' ? data : { ok: false, motivo: 'server' };
    try { const j = await error.context.json(); if (j && typeof j === 'object') return { motivo: 'server', ...j, ok: false }; } catch (e) { /* risposta non leggibile */ }
  } catch (e) { /* rete assente */ }
  return { ok: false, motivo: 'server' };
}
/* Quello che risponde la funzione, in parole semplici. */
function testoAssistente(r) {
  switch (r && r.motivo) {
    case 'non-collegato': return 'Manca la chiave del servizio: scrivila nelle Impostazioni, riquadro «Assistente per gli ospiti».';
    case 'chiave': return 'Il servizio non riconosce la chiave. Controlla di averla copiata tutta; se serve, creane una nuova e riscrivila.';
    case 'credito': return 'Sul conto del servizio non c\'è credito. Aggiungilo dal sito di Anthropic, poi riprova.';
    case 'modello': return 'Con questa chiave la qualità scelta non è disponibile: scegline un\'altra e riprova.';
    case 'limite': return 'Il servizio ha ricevuto troppe richieste tutte insieme. Riprova tra qualche minuto.';
    case 'tetto': return 'È stato raggiunto il tetto di spesa del tuo conto Anthropic: l\'assistente resta fermo finché il tetto non si rinnova, oppure finché non lo alzi sul sito di Anthropic.';
    case 'rifiutata': return 'Il servizio ha rifiutato la richiesta. Se sul sito di Anthropic hai fissato un limite di spesa, guarda se è stato raggiunto; altrimenti scrivimelo, perché va controllato il programma.';
    case 'rete': return 'Il servizio non risponde in questo momento. Riprova tra poco.';
    case 'pieno': return 'Per oggi l\'assistente ha raggiunto il numero massimo di risposte che hai fissato.';
    case 'vuoto': return 'Scrivi o incolla prima il messaggio dell\'ospite.';
    case 'lungo': return 'Il messaggio è troppo lungo: accorcialo e riprova.';
    case 'struttura': return 'Non trovo più questa struttura.';
    case 'non-autorizzato': return 'L\'accesso al gestionale è scaduto: esci e rientra.';
    case 'servizio': return 'Il servizio non è riuscito a rispondere. Riprova tra poco.';
    default: return 'Non riesco a raggiungere il server. Controlla la connessione e riprova.';
  }
}

/* ===== Impostazioni: collegare l'assistente, scegliere qualità e tetto, creare il link della chat ===== */
function assistenteHtml() {
  const testa = { ico: 'risposte', col: 'rosa', t: 'Assistente per gli ospiti', s: 'Risponde da solo alle domande degli ospiti, a ogni ora, nella loro lingua' };
  if (S.mode !== 'cloud') return `<div id="assistente">${card({ ...testa, h: '<p class="muted small">L\'assistente si imposta dopo l\'accesso.</p>' })}</div>`;
  if (S.ast.manca) return `<div id="assistente">${card({ ...testa, az: pill('Ultimo passo da fare', 'warn'),
    h: `<p class="small">Dai agli ospiti il link di una chat: l'assistente risponde subito, con le informazioni che hai scritto tu, e quando non sa una cosa lo dice e ti segnala la conversazione.</p>
      <div class="avviso info">${icona('allerta')}<span><b>È pronto, ma manca l'ultimo passo sul server.</b> Per farlo serve un tuo sì mentre sei collegato: apri la chat con Claude e scrivi «attiva l'assistente». Ci vogliono pochi minuti. Poi qui compare il campo per la chiave del servizio, e da lì lo accendi tu quando vuoi.</span></div>
      <p class="muted small">Fino ad allora l'assistente è spento: non risponde a nessuno e non si spende niente.</p>` })}</div>`;
  const reg = astRegole(), strutture = struttureOrd(), inCorso = ui.ast.inCorso, es = ui.ast.esito, st = S.d.stato.assistente || {}, oggi = st.giorno === G.todayStr() ? Number(st.n) || 0 : 0;
  const ignoto = !S.ast.letto;   /* non si è ancora riusciti a sapere dal database se la chiave c'è */
  const stato = ignoto ? (S.ast.fallita ? pill('Da verificare', 'warn') : pill('Un attimo…')) : !S.ast.collegato ? pill('Da collegare', 'warn') : reg.attivo ? pill('Acceso', 'ok') : pill('Spento');
  const chiave = `<div class="alg-str"><div class="alg-t"><b>1. La chiave del servizio</b>${ignoto ? (S.ast.fallita ? pill('Da verificare', 'warn') : '') : S.ast.collegato ? pill('Collegato', 'ok') : pill('Da collegare', 'warn')}</div>
      ${ignoto && S.ast.fallita ? `<div class="avviso">${icona('allerta')}<span>Non riesco a sapere se la chiave c'è già: controlla la connessione. <button type="button" class="testo-link" data-act="ast-rileggi">Riprova</button></span></div>` : ''}
      ${S.ast.collegato ? `<p class="small">La chiave è nel database, cifrata${quandoBreve(S.ast.salvato) ? ', dal ' + esc(quandoBreve(S.ast.salvato)) : ''}. Da qui non si può rileggere.</p>` : `<p class="small">Le risposte le scrive Claude, di Anthropic. Serve una chiave del loro servizio, che puoi creare solo tu: entra in <b>console.anthropic.com</b>, aggiungi un credito (bastano pochi euro) e crea una chiave dalla voce «API keys». Comincia con <b>sk-ant-</b>.</p>`}
      ${es ? esitoInvioHtml(es) : ''}
      <div class="f"><label for="ast-chiave">${S.ast.collegato ? 'Cambia la chiave' : 'Incolla qui la chiave'}</label><input id="ast-chiave" type="password" readonly autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="sk-ant-…" value="${esc(ui.ast.chiave)}"></div>
      <div class="tools"><button class="btn primary" data-act="ast-salva"${inCorso ? ' disabled' : ''}>${icona('scudo')}${inCorso === 'salva' ? 'Verifica in corso…' : 'Salva e verifica'}</button>
        ${S.ast.collegato ? `<button class="btn" data-act="ast-prova"${inCorso ? ' disabled' : ''}>${icona('sync')}${inCorso === 'prova' ? 'Verifica in corso…' : 'Verifica'}</button><button class="btn danger" data-act="ast-togli">Togli la chiave</button>` : ''}</div>
      <p class="muted small">La chiave la scrivi solo qui: non mandarla a nessuno, nemmeno in una chat. Si paga a consumo, sul tuo conto di Anthropic: finché l'assistente è spento non si spende niente.</p></div>`;
  const qualita = `<div class="alg-str"><div class="alg-t"><b>2. Qualità, costo e limite</b></div>
      <div class="grid due"><div class="f"><label for="ast-modello">Qualità delle risposte</label><select id="ast-modello" data-edit="impostazioni:assistente:modello">${AST_MODELLI.map(([v, l, c]) => `<option value="${v}"${v === reg.modello ? ' selected' : ''}>${l}: ${c}</option>`).join('')}</select></div>
        <div class="f"><label for="ast-max">Risposte al giorno, al massimo</label><input id="ast-max" type="number" min="1" max="2000" step="1" inputmode="numeric" data-edit="impostazioni:assistente:maxGiorno" data-type="num" value="${reg.maxGiorno}"></div></div>
      <p class="muted small">I costi sono stime: quello vero lo vedi nel tuo conto di Anthropic. Il limite al giorno ti protegge da una spesa imprevista: raggiunto quello, l'assistente rimanda gli ospiti ai tuoi contatti fino al giorno dopo.${oggi ? ' Oggi ha risposto ' + plur(oggi, 'volta', 'volte') + '.' : ''}</p>
      <label class="check"><input type="checkbox" id="ast-attivo" data-edit="impostazioni:assistente:attivo" ${reg.attivo ? 'checked' : ''}${S.ast.collegato || reg.attivo ? '' : ' disabled'}> L'assistente risponde agli ospiti</label>
      ${S.ast.collegato ? '' : '<p class="muted small">Si accende dopo aver scritto la chiave.</p>'}</div>`;
  const blocco = s => {
    const id = esc(s.id), cod = astCodice(s.id), info = infoOspiti(s.id), scritte = ['checkinDa', 'checkoutEntro', 'indirizzo', 'telefono', 'wifiNome', 'parcheggioNome', 'altro'].filter(k => String(info[k] || '').trim()).length;
    return `<div class="alg-str"><div class="alg-t"><b>${esc(s.nome)}</b>${cod ? pill('Link pronto', 'ok') : pill('Senza link')}</div>
      ${cod ? `<div class="f"><label for="ast-link-${id}">Link della chat, da dare agli ospiti</label><div class="ck-link"><input id="ast-link-${id}" readonly data-act="ast-copia-link" data-sid="${id}" title="Premi per copiare il link" value="${esc(linkChat(cod))}"><button class="btn" data-act="ast-copia-link" data-sid="${id}">${icona('copia')}Copia</button></div></div>
        <div class="tools"><button class="btn" data-act="ast-copia-invito" data-sid="${id}">${icona('risposte')}Copia l'invito per gli ospiti</button><button class="testo-link" data-act="ast-link-nuovo" data-sid="${id}">Crea un link nuovo</button></div>`
        : `<div class="tools"><button class="btn" data-act="ast-link" data-sid="${id}">${icona('link')}Crea il link della chat</button></div>`}
      <label class="check"><input type="checkbox" data-edit="impostazioni:ospiti-${id}:chatWifi" ${info.chatWifi === true ? 'checked' : ''}> L'assistente può dire la password del Wi-Fi</label>
      <div class="f"><label for="ast-note-${id}">Altre cose che l'assistente deve sapere, se vuoi</label><textarea id="ast-note-${id}" rows="3" maxlength="2000" data-edit="impostazioni:ospiti-${id}:chatNote" placeholder="Per esempio: dove si buttano i rifiuti, come funziona il riscaldamento, il bar per la colazione qui sotto.">${esc(info.chatNote || '')}</textarea></div>
      ${scritte < 3 ? `<p class="mg-avv">${icona('allerta')}<span>Le informazioni per gli ospiti di questa struttura sono quasi vuote: l'assistente può dire solo quello che trova scritto. <a href="#risposte">Scrivile nella sezione Risposte</a>.</span></p>` : ''}</div>`;
  };
  return `<div id="assistente">${card({ ...testa, az: stato, flush: true,
    h: `<div class="card-b"><p class="small">Dai agli ospiti il link della chat, in un messaggio o su un cartoncino in camera: l'assistente risponde subito, con le informazioni che hai scritto tu, e non inventa. Quando non sa una cosa lo dice, e ti segnala la conversazione nella sezione Risposte.</p>
      <p class="muted small">Gli ospiti vengono avvisati che parlano con un assistente automatico. Nelle chat di Booking e di Airbnb e su WhatsApp un programma non può rispondere da solo: per quei messaggi l'assistente ti scrive la bozza della risposta, nella sezione Risposte, e la mandi tu.</p></div>
      ${chiave}${qualita}
      <div class="alg-str"><div class="alg-t"><b>3. Il link della chat, struttura per struttura</b></div><p class="muted small">Chi ha il link può fare domande all'assistente, quindi dallo solo ai tuoi ospiti. Con «Crea un link nuovo» quello vecchio smette di funzionare.</p></div>
      ${strutture.map(blocco).join('') || '<div class="card-b"><p class="muted small">Aggiungi prima una struttura.</p></div>'}`,
    f: 'Le domande degli ospiti e le informazioni della struttura vengono mandate al servizio di Anthropic per scrivere la risposta. Le conversazioni restano nel gestionale finché non le elimini.' })}</div>`;
}
async function astProva() {
  ui.ast.inCorso = ui.ast.inCorso || 'prova'; render();
  const r = await chiamaAssistente({ a: 'prova' });
  ui.ast.inCorso = '';
  ui.ast.esito = r.ok ? { ok: true, testo: 'Collegamento riuscito: il servizio ha risposto.' } : { ok: false, testo: testoAssistente(r) };
  render();
}
/* La chiave va dal campo alla funzione del database che la cifra: qui non resta scritta da nessuna parte. */
async function astSalva() {
  const campo = $('#ast-chiave'), chiave = String((campo ? campo.value : ui.ast.chiave) || '').trim();
  if (!chiave) { toast('Incolla prima la chiave.'); return; }
  if (chiave.length < 20 || /\s/.test(chiave)) { toast('Questa non sembra una chiave completa: copiala di nuovo, tutta.'); return; }
  ui.ast.inCorso = 'salva'; ui.ast.esito = null; render();
  const cera = S.ast.collegato;
  let ok = false;
  try { const { data, error } = await sb.rpc('assistente_salva', { chiave }); ok = !error && data === true; } catch (e) { ok = false; }
  if (!ok) { ui.ast.inCorso = ''; ui.ast.esito = { ok: false, testo: 'Non sono riuscito a salvare la chiave. Controlla la connessione e riprova.' }; render(); return; }
  ui.ast.chiave = '';
  /* Scrivere una chiave non accende l'assistente: se la spunta era rimasta accesa da prima, senza chiave, la si spegne. Lo accende una persona. */
  if (!cera) { await rileggi('impostazioni', 'assistente'); if (astRegole().attivo) await astScrivi('assistente', { attivo: false }); }
  await leggiAssistente(true);
  await astProva();
}
async function astTogli() {
  let ok = false;
  try { const { data, error } = await sb.rpc('assistente_togli'); ok = !error && data === true; } catch (e) { ok = false; }
  ui.ast.esito = null;
  /* Senza chiave l'assistente è spento, e spento resta anche quando ne verrà scritta un'altra: riaccenderlo è una scelta di chi gestisce le case. */
  if (ok) { await rileggi('impostazioni', 'assistente'); if (astRegole().attivo) await astScrivi('assistente', { attivo: false }); }
  toast(ok ? 'Chiave tolta: l\'assistente è spento.' : 'Non sono riuscito a togliere la chiave. Riprova.');
  await leggiAssistente(true); render();
}
/* Crea il link della chat di una struttura (o lo cambia: il vecchio smette di funzionare). */
async function astCreaLink(sid, nuovo) {
  if (!S.d.strutture[sid]) return;
  if (await astScrivi('ospiti-' + sid, { chatCodice: nuovoCodice() })) toast(nuovo ? 'Link nuovo creato: quello vecchio non funziona più.' : 'Link creato: dallo agli ospiti.');
}
async function astCopia(sid, invito) {
  if (!astCodice(sid)) return;
  if (await copiaTesto(invito ? astInvito(sid) : linkChat(astCodice(sid)))) toast(invito ? 'Invito copiato: incollalo nel messaggio per gli ospiti.' : 'Link copiato.');
  else toast('Da qui non riesco a copiare: seleziona il link e copialo a mano.');
}

/* ===== Risposte: le conversazioni con l'assistente e la bozza di una risposta ===== */
/* Le conversazioni, dalla più recente. Una conversazione è "da guardare" quando l'assistente ha segnalato che serve una persona e nessuno l'ha ancora vista. */
const astConversazioni = () => arr('conversazioni').filter(c => Array.isArray(c.messaggi) && c.messaggi.length).sort((a, b) => String(b.aggiornata || '').localeCompare(String(a.aggiornata || '')));
const astAttesa = c => c.daGuardare === true && c.vista !== true;
const astDaGuardare = () => arr('conversazioni').filter(astAttesa).length;
const astUltima = c => { const m = (c.messaggi || []).filter(x => x && x.d === 'o').pop(); return m ? String(m.t || '') : ''; };
function conversazioniHtml() {
  /* Prima tutte quelle in cui serve una persona, per quante siano: una richiesta in attesa non deve mai finire fuori dall'elenco. Poi le più recenti. */
  const tutte = astConversazioni(), attese = tutte.filter(astAttesa), attesa = attese.length, piu = struttureOrd().length > 1;
  const mostrate = attese.concat(tutte.filter(c => !astAttesa(c)).slice(0, Math.max(0, 30 - attese.length)));
  if (!tutte.length && !(S.ast.collegato && astRegole().attivo)) return '';
  const riga = c => `<button type="button" class="todo" data-act="ast-apri" data-id="${esc(c.id)}"><span class="tile${astAttesa(c) ? '' : ' spento'}" style="--c:var(--rosa)">${icona('risposte')}</span>
    <span><b>${esc(astUltima(c).slice(0, 90) || 'Conversazione')}</b><small>${esc([piu ? (S.d.strutture[c.strutturaId] || {}).nome : '', quandoBreve(c.aggiornata), plur(Number(c.n) || 0, 'domanda', 'domande')].filter(Boolean).join(' · '))}</small></span>
    ${astAttesa(c) ? pill('Serve una persona', 'warn') : ''}<span class="freccia">${icona('dx')}</span></button>`;
  return card({ cls: 'c-chat', ico: 'risposte', col: 'rosa', t: 'Chat con gli ospiti', s: 'Le domande a cui ha risposto l\'assistente', az: attesa ? pill(attesa === 1 ? '1 da guardare' : attesa + ' da guardare', 'warn') : '', flush: true,
    h: tutte.length ? mostrate.map(riga).join('') : '<div class="card-b"><p class="muted small">Ancora nessuna domanda. Quando un ospite scrive all\'assistente, la conversazione compare qui.</p></div>',
    f: tutte.length > mostrate.length ? 'Si vedono quelle in cui serve una persona e le più recenti: ' + mostrate.length + ' su ' + tutte.length + '.' : '' });
}
/* Una conversazione nella finestra: i messaggi, perché serve una persona, e i pulsanti per segnarla come vista o eliminarla. */
function astConversazioneHtml(id) {
  const c = S.d.conversazioni[id]; if (!c) return '';
  const s = S.d.strutture[c.strutturaId] || {}, msg = (c.messaggi || []).filter(m => m && typeof m.t === 'string'), attesa = astAttesa({ ...c });
  return `<div class="dlg-foglio">
  <div class="dlg-h"><div class="dlg-h-top"><span class="tile lg" style="--c:var(--rosa)" aria-hidden="true">${icona('risposte')}</span><div><h2 id="dlg-t">Chat con un ospite</h2><div class="tools">${s.nome ? pill(s.nome) : ''}<span class="muted small">${esc(quandoBreve(c.aggiornata))}</span></div></div><button type="button" class="btn icona" data-act="dlg-chiudi" aria-label="Chiudi">${icona('chiudi')}</button></div></div>
  <div class="dlg-b">${attesa ? `<div class="avviso">${icona('allerta')}<span><b>Serve una persona.</b> ${esc(c.motivo || 'L\'assistente non aveva l\'informazione per rispondere.')} L'assistente non può scrivere all'ospite per conto tuo: rispondigli tu, da dove ti ha scritto o al telefono.</span></div>` : ''}
    <div class="ch-msg">${msg.map(m => `<div class="ch-m ${m.d === 'o' ? 'ch-o' : 'ch-a'}"><small>${m.d === 'o' ? 'Ospite' : 'Assistente'}${quandoBreve(m.q) ? ' · ' + esc(quandoBreve(m.q)) : ''}</small><p>${esc(m.t)}</p></div>`).join('')}</div></div>
  <div class="dlg-f"><div><button type="button" class="btn danger" data-act="ast-elimina" data-id="${esc(id)}">Elimina</button></div><div class="tools">${attesa ? `<button type="button" class="btn primary" data-act="ast-vista" data-id="${esc(id)}">Segna come vista</button>` : '<button type="button" class="btn" data-act="dlg-chiudi">Chiudi</button>'}</div></div></div>`;
}
function astApri(id) {
  if (!S.d.conversazioni[id]) return;
  draft = null; draftBase = null; ui.conferma = ''; ui.prezzi.aperto = null; ui.mag.foglio = null; ui.ast.aperta = id; ui.ast.disegnata = JSON.stringify(S.d.conversazioni[id]);
  riempiDlg(astConversazioneHtml(id));
  dlgMostra();
  const s = astScorre(); if (s) s.scrollTop = s.scrollHeight;   /* si apre sull'ultimo messaggio */
}
/* La parte della finestra che scorre davvero: sul computer il corpo, sul telefono tutto il foglio. */
function astScorre() { const b = $('#dlg .dlg-b'), f = $('#dlg .dlg-foglio'); return b && b.scrollHeight > b.clientHeight + 1 ? b : (f || b); }
/* Se arriva un messaggio mentre la conversazione è aperta, la finestra si aggiorna (non ci sono campi da perdere). Se la conversazione non
   è cambiata la finestra resta com'è: gli altri aggiornamenti dei dati non devono riportare in cima chi sta leggendo. */
function astRidisegna() {
  const id = ui.ast.aperta; if (!id || !$('#dlg').open) return;
  const c = S.d.conversazioni[id]; if (!c) { chiudiDlg(); return; }
  const adesso = JSON.stringify(c); if (adesso === ui.ast.disegnata) return;
  const s = astScorre(), dove = s ? s.scrollTop : 0, giu = s ? s.scrollHeight - s.scrollTop - s.clientHeight < 60 : true;
  ui.ast.disegnata = adesso; ui.conferma = '';   /* i pulsanti vengono rifatti: una conferma a metà (Elimina) riparte da capo */
  riempiDlg(astConversazioneHtml(id));
  const n = astScorre(); if (n) n.scrollTop = giu ? n.scrollHeight : dove;
}
/* "Segna come vista" cambia due soli campi, e solo se la conversazione è ancora quella che si sta guardando: la scrive anche il server, a ogni
   domanda dell'ospite, e una scrittura fatta dalla copia di questo dispositivo cancellerebbe i messaggi arrivati nel frattempo. */
async function astVista(id) {
  const vista = S.d.conversazioni[id]; if (!vista) return;
  const quando = String(vista.aggiornata || ''), quanti = (vista.messaggi || []).length, dopo = c => ({ ...c, vista: true, daGuardare: false });
  if (S.mode !== 'cloud') { if (await salva('conversazioni', id, dopo(vista))) { toast('Segnata come vista.'); chiudiDlg(); } return; }
  const sparita = () => { applica('conversazioni', id, null); chiediRender(); toast('Questa conversazione non c\'è più.'); chiudiDlg(); };
  const nuovi = c => { if (!stesso(c, S.d.conversazioni[id])) { applica('conversazioni', id, c); chiediRender(); } astRidisegna(); toast('Sono arrivati altri messaggi: leggili prima di segnarla come vista.'); };
  try {
    const letta = await sb.from('docs').select('coll,id,data').eq('coll', 'conversazioni').eq('id', id).limit(1);
    if (letta.error) { toast(erroreScrittura()); return; }
    const c = letta.data && letta.data[0] ? letta.data[0].data : null;
    if (!c) { sparita(); return; }
    if (String(c.aggiornata || '') !== quando || (c.messaggi || []).length !== quanti) { nuovi(c); return; }
    const scritta = await sb.from('docs').update({ data: dopo(c) }).eq('coll', 'conversazioni').eq('id', id).eq('data->>aggiornata', quando).select('id');
    if (scritta.error) { toast(erroreScrittura()); return; }
    if (!(scritta.data || []).length) {   /* tra la lettura e la scrittura è cambiata ancora, oppure è stata eliminata */
      const ora = await sb.from('docs').select('coll,id,data').eq('coll', 'conversazioni').eq('id', id).limit(1);
      if (!ora.error && !(ora.data && ora.data[0])) sparita(); else nuovi(ora.error ? c : ora.data[0].data);
      return;
    }
    applica('conversazioni', id, dopo(c)); chiediRender();
    toast('Segnata come vista.'); chiudiDlg();
  } catch (e) { toast(erroreScrittura()); }
}
async function astElimina(id) {
  chiudiDlg();
  if (await elimina('conversazioni', id)) toast('Conversazione eliminata.');
}
/* "Scrivi con l'assistente": la bozza di una risposta al messaggio incollato. Finisce nel riquadro della risposta, dove si può ritoccare;
   la manda sempre una persona. Della prenotazione scelta passano solo nome, date, alloggio, numero di ospiti e canale. */
async function astBozza() {
  if (ui.ast.bozza) return;
  const k = rispCalcola(), c = k.c, p = c.pren, msg = String(ui.risp.msg || '').trim();
  if (!msg) { toast('Incolla prima il messaggio dell\'ospite.'); return; }
  if (!c.sid) { toast('Scegli prima la struttura.'); return; }
  /* Per che cosa viene chiesta: se quando arriva il messaggio, la struttura, la prenotazione, la lingua scelta o il testo della risposta (ritoccato
     a mano nel frattempo) sono cambiati, non prende il posto di niente. */
  const perChe = kk => JSON.stringify([String(ui.risp.msg || '').trim(), kk.c.sid, kk.c.pren ? kk.c.pren.id : '', ui.risp.manL ? kk.lingua : '', ui.risp.ritocco ? ui.risp.ritocco.testo : '']), chiesta = perChe(k);
  ui.ast.bozza = true; ui.ast.nota = null; render();
  const vera = p && String(p.referente || '').trim() && !(p.sync && p.sync.daCompletare) && !G.chiusura(p);
  const r = await chiamaAssistente({ a: 'bozza', struttura: c.sid, testo: msg, lingua: ui.risp.manL ? k.lingua : '',
    pren: p ? { nome: vera ? String(p.referente).trim() : '', arrivo: p.arrivo, partenza: p.partenza, unita: c.o.unita, ospiti: persone(p), canale: p.canale } : null });
  ui.ast.bozza = false;
  const ora = rispCalcola();
  /* Anche chi sta scrivendo nel riquadro della risposta: la bozza andrebbe sotto il cursore e il prossimo tasto la cancellerebbe. */
  if (r.ok && r.risposta && (perChe(ora) !== chiesta || document.activeElement === $('#risp-testo'))) ui.ast.nota = { k: '', t: 'Nel frattempo il messaggio o la risposta sono cambiati: premi di nuovo «Scrivi con l\'assistente».' };
  else if (r.ok && r.risposta) {
    /* La bozza prende il posto della risposta pronta, come un ritocco fatto a mano: resta finché messaggio e scelte non cambiano. */
    ui.risp.ritocco = { base: ora.testo, testo: r.risposta, nota: r.controlla ? { k: '', t: 'Prima di mandarla controlla: ' + (r.motivo || 'manca un\'informazione.') } : { k: 'ok', t: 'Bozza scritta dall\'assistente: rileggila prima di mandarla.' } };
    ui.ast.nota = null;
  } else ui.ast.nota = { k: 'bad', t: testoAssistente(r) };
  if (vistaCorrente() !== 'risposte') ui.ast.nota = null;
  chiediRender();   /* se intanto si sta scrivendo in un campo, la pagina si ridisegna quando si esce dal campo */
}
