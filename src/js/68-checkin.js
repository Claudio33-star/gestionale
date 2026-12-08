/* ----- Check-in online e invio alla Polizia -----
   Gli ospiti scrivono da soli i propri dati da una pagina pubblica (checkin.html), che si apre solo con il link della prenotazione.
   All'arrivo chi accoglie guarda i documenti e con un tocco invia le schedine ad Alloggiati Web, attraverso la funzione "alloggiati" del server.
   Utente, password e chiave del portale si scrivono nelle Impostazioni e finiscono cifrati nel database: da lì l'app non li rilegge mai,
   li usa solo il server al momento dell'invio. */

/* Il codice del link: 32 caratteri a caso, senza quelli che si confondono (0 e O, 1 e l). Chi non lo ha non può indovinarlo. */
function nuovoCodice() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', out = [];
  while (out.length < 32) { const b = new Uint8Array(48); crypto.getRandomValues(b); for (const x of b) if (x < 228 && out.length < 32) out.push(abc[x % 57]); }
  return out.join('');
}
const linkCheckin = codice => new URL('checkin.html', location.href).href.split('#')[0] + '#' + codice;
/* La lingua in cui scrivere all'ospite: quella in cui ha compilato, altrimenti la si indovina dal prefisso del telefono. */
function linguaOspite(p) {
  const gia = p.checkin && p.checkin.lingua;
  if (gia && G.risposte.LINGUE.some(x => x[0] === gia)) return gia;
  const tel = String(p.telefono || '').replace(/[\s().\-]/g, '').replace(/^00/, '+');
  if (!tel.startsWith('+')) return 'it';
  const pref = [['+39', 'it'], ['+49', 'de'], ['+43', 'de'], ['+41', 'de'], ['+33', 'fr'], ['+32', 'fr'], ['+34', 'es'], ['+52', 'es'], ['+54', 'es'], ['+57', 'es']].find(x => tel.startsWith(x[0]));
  return pref ? pref[1] : 'en';
}
function ckMessaggio(p) {
  const u = S.d.unita[p.unitaId] || {}, s = S.d.strutture[u.strutturaId] || {};
  return G.checkin.invito(ui.ck.lingua, { pren: p, unita: u.nome || '', struttura: s.nome || '', tassa: s.tassa, tassaMaxNotti: imp().tassaMaxNotti, info: infoOspiti(u.strutturaId || '') }, linkCheckin(p.checkin.codice));
}
const quandoBreve = v => { const d = new Date(v); return v && !isNaN(d) ? oraBreve(v) : ''; };

/* Nella scheda della prenotazione: il link da mandare agli ospiti e a che punto sono. */
function checkinHtml() {
  const b = draft, st = G.checkin.stato(b);
  /* Dal giorno dopo la partenza il server non apre più il link: qui lo si dice, invece di proporre un link che non funziona. */
  const finito = /^\d{4}-\d{2}-\d{2}$/.test(b.partenza || '') && G.todayStr() > b.partenza;
  if (b.stato === 'cancellata') return '<p class="muted small">La prenotazione è cancellata: il check-in online non serve.</p>';
  if (G.chiusura(b)) return '<p class="muted small">È una data chiusa, non una prenotazione: il check-in online non serve.</p>';
  if (!b.id) return '<p class="muted small">Salva la prenotazione: poi qui trovi il link da mandare agli ospiti, che scrivono da soli i propri dati dal telefono.</p>';
  if (st.k === 'nessuno' && finito) return '<p class="muted small">Il soggiorno è già finito: il check-in online non serve più.</p>';
  if (st.k === 'nessuno') return `<p class="small">Gli ospiti scrivono da soli i propri dati, dal telefono, prima di arrivare. All'arrivo tu guardi i documenti e invii alla Polizia con un tocco.</p>
    <div class="tools"><button type="button" class="btn" data-act="ck-crea">${icona('link')}Crea il link per gli ospiti</button></div>`;
  if (st.k === 'inviato' || st.k === 'controllato') return `<div class="tools">${pill(st.k === 'inviato' ? 'Schedine inviate' : 'Documenti controllati', 'ok')}<span class="muted small">Il link è chiuso: gli ospiti non possono più cambiare i dati.</span></div>`;
  const quando = st.k === 'compilato' ? quandoBreve(st.quando) : '';
  if (finito) return `<div class="tools">${st.k === 'compilato' ? pill('Compilato: ' + plur(st.n, 'ospite', 'ospiti'), 'ok') : pill('Link scaduto')}<span class="muted small">Il soggiorno è finito (partenza ${esc(dataBreve(b.partenza))}): il link non si apre più.</span></div>`;
  return `<div class="tools">${st.k === 'compilato' ? pill('Compilato: ' + plur(st.n, 'ospite', 'ospiti'), 'ok') : pill('In attesa degli ospiti', 'warn')}${quando ? `<span class="muted small">${esc(quando)}</span>` : ''}</div>
    <div class="f"><label for="ck-link">Link da mandare agli ospiti</label><div class="ck-link"><input id="ck-link" readonly data-act="ck-copia-link" title="Premi per copiare il link" value="${esc(linkCheckin(b.checkin.codice))}"><button type="button" class="btn" data-act="ck-copia-link">${icona('copia')}Copia</button></div></div>
    <div class="f"><label id="ck-l-et">Messaggio già pronto, nella lingua dell'ospite</label><div class="chips" role="group" aria-labelledby="ck-l-et">${G.risposte.LINGUE.map(([v, l]) => `<button type="button" class="chip" data-act="ck-lingua" data-v="${v}" aria-pressed="${v === ui.ck.lingua}">${esc(l)}</button>`).join('')}</div>
      <textarea id="ck-msg" rows="7" readonly aria-label="Messaggio di invito al check-in online">${esc(ckMessaggio(b))}</textarea></div>
    <div class="tools"><button type="button" class="btn primary" data-act="ck-copia-msg">${icona('copia')}Copia il messaggio</button>${navigator.share ? `<button type="button" class="btn" data-act="ck-condividi">${icona('condividi')}Condividi</button>` : ''}<span class="spazio"></span><button type="button" class="testo-link" data-act="ck-rinnova">Crea un link nuovo</button></div>
    <p class="muted small">Incollalo nella chat di Booking o di Airbnb, in un'email o su WhatsApp. Per vedere la pagina come la vedono gli ospiti, incolla il link nel browser. ${st.k === 'compilato' ? 'Se gli ospiti compilano di nuovo, i dati nuovi prendono il posto dei vecchi.' : 'Quando gli ospiti compilano, i loro dati compaiono qui sotto da soli.'}</p>`;
}
const esitoInvioHtml = e => `<div class="avviso ${e.ok ? 'ok' : 'bad'}">${icona(e.ok ? 'check' : 'allerta')}<span>${esc(e.testo)}${e.dettaglio && e.dettaglio.length ? `<ul class="lista">${e.dettaglio.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</span></div>`;
/* Nella scheda della prenotazione: le schedine sono pronte? Il pulsante che le manda alla Polizia. */
function invioHtml() {
  const b = draft, oggi = G.todayStr(), ieri = G.addDays(oggi, -1), a = b.alloggiati;
  if (b.stato === 'cancellata') return '<p class="muted small">Prenotazione cancellata: non c\'è niente da inviare.</p>';
  if (G.chiusura(b) && !(b.ospiti || []).length) return '<p class="muted small">È una data chiusa: non c\'è niente da inviare.</p>';
  if (b.schedineInviate) return `<div class="tools">${pill('Inviate alla Polizia', 'ok')}<span class="muted small">${a && a.esito === 'ok' ? 'Con Alloggiati Web' + (quandoBreve(a.inviato) ? ', ' + esc(quandoBreve(a.inviato)) : '') + ', ' + plur(Number(a.righe) || 0, 'schedina', 'schedine') : 'Segnate a mano' + (quandoBreve(b.schedineInviate) ? ', ' + esc(quandoBreve(b.schedineInviate)) : '')}</span></div>`;
  const s = G.schedinePren(b, codItalia()), e = ui.ck.esito && ui.ck.esito.id === b.id ? ui.ck.esito : null, sid = (S.d.unita[b.unitaId] || {}).strutturaId || '', inCorso = ui.ck.inCorso === b.id;
  let h = '';
  if (a && a.esito === 'parziale') h += `<div class="avviso bad">${icona('allerta')}<span>Il portale ha registrato solo ${Number(a.valide) || 0} schedine su ${Number(a.righe) || 0}. Guarda sul portale Alloggiati Web quali mancano prima di inviare di nuovo.</span></div>`;
  if (e) h += esitoInvioHtml(e);
  h += s.problemi.length ? `<div><b class="small">Da completare prima dell'invio</b><ul class="lista">${s.problemi.slice(0, 6).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`
    : `<div class="tools">${pill(plur(s.righe.length, 'schedina pronta', 'schedine pronte'), 'ok')}</div>`;
  if (!b.id) return h + '<p class="muted small">Salva la prenotazione per poter inviare.</p>';
  if (S.mode !== 'cloud') return h + '<p class="muted small">L\'invio alla Polizia da qui funziona dopo l\'accesso.</p>';
  if (!algCollegata(sid)) return h + `<p class="small">Per inviare da qui con un tocco, collega una volta Alloggiati Web.</p><div class="tools"><button type="button" class="btn" data-act="vai-alloggiati">${icona('chiave')}Collega Alloggiati Web</button></div>`;
  if (b.arrivo > oggi) return h + `<p class="muted small">Si inviano dal giorno dell'arrivo (${esc(dataBreve(b.arrivo))}), dopo aver visto i documenti dal vivo: lo chiede la legge, e il portale accetta solo gli arrivi di oggi e di ieri.</p>`;
  return h + (b.arrivo < ieri ? '<p class="small">L\'arrivo è di più di un giorno fa: di solito il portale non lo accetta più. Puoi provare: se lo rifiuta non viene registrato niente.</p>' : '')
    + `<div class="tools"><button type="button" class="btn primary" data-act="ck-invia"${s.problemi.length || inCorso ? ' disabled' : ''}>${icona('invia')}${inCorso ? 'Invio in corso…' : 'Documenti visti: invia alla Polizia'}</button></div>
    <p class="muted small">Premi dopo aver guardato i documenti degli ospiti. Il portale controlla tutto prima di registrare: se trova un errore non registra niente e te lo dico qui.</p>`;
}
function aggiornaInvio() { const el = $('#dlg-invio'); if (el && draft) el.innerHTML = invioHtml(); }
function aggiornaBlocchi() { const el = $('#dlg-checkin'); if (el && draft) el.innerHTML = checkinHtml(); aggiornaInvio(); }

/* Che cosa ha risposto il server, in parole semplici. n è il numero di schedine mandate. */
function testoAlloggiati(r, n) {
  const t = r && r.testo ? ': ' + String(r.testo).replace(/[.\s]+$/, '') : '';
  switch (r && r.motivo) {
    case 'non-collegata': return 'Alloggiati Web non è ancora collegato per questa struttura: collegalo nelle Impostazioni.';
    case 'accesso': return 'Alloggiati Web non ha accettato l\'accesso' + t + '. Controlla utente, password e chiave nelle Impostazioni.';
    case 'righe': return 'Il portale ha trovato degli errori e non ha registrato niente. Correggi i dati e riprova.';
    case 'servizio': return r.daVerificare ? 'L\'invio è partito ma il portale non ha confermato' + t + '. Prima di riprovare guarda sul portale Alloggiati Web se le schedine ci sono già.'
      : 'Il portale della Polizia ha risposto con un errore' + t + '. Non è stato registrato niente: riprova tra poco.';
    case 'rete': return 'Il portale della Polizia non risponde. Non è stato registrato niente: riprova tra poco.';
    case 'parziale': return 'Il portale ha registrato solo ' + (Number(r.valide) || 0) + ' schedine su ' + n + '. Guarda sul portale Alloggiati Web quali mancano.';
    case 'gia-inviata': return 'Queste schedine risultano già inviate.';
    case 'cancellata': return 'La prenotazione è cancellata: non c\'è niente da inviare.';
    case 'prenotazione': return 'Non trovo più questa prenotazione.';
    case 'appartamento': return 'Per questa unità manca il numero dell\'appartamento su Alloggiati Web: scrivilo nelle Impostazioni.';
    case 'righe-non-valide': return 'I dati degli ospiti non sono completi.';
    case 'struttura': return 'Questa unità non è assegnata a una struttura.';
    case 'non-autorizzato': return 'L\'accesso al gestionale è scaduto: esci e rientra.';
    default: return 'Non riesco a raggiungere il server. Controlla la connessione e riprova.';
  }
}
/* La struttura è collegata ad Alloggiati Web? Finché non si sa (lo stato non è ancora arrivato) si risponde di sì: lo dirà il server. */
const algCollegata = sid => !S.alg.letto || !!S.alg.stato[sid];
/* Chiama la funzione del server. Risponde sempre con un oggetto che ha ok vero o falso. */
async function chiamaAlloggiati(corpo) {
  try {
    /* La funzione gira a Francoforte, accanto al database: da lì il portale della Polizia risponde. */
    const { data, error } = await sb.functions.invoke('alloggiati', { body: corpo, region: 'eu-central-1' });
    if (!error) return data && typeof data === 'object' ? data : { ok: false, motivo: 'server' };
    /* Quando il server rifiuta, il motivo sta nella risposta. */
    try { const j = await error.context.json(); if (j && typeof j === 'object') return { motivo: 'server', ...j, ok: false }; } catch (e) { /* risposta non leggibile */ }
  } catch (e) { /* rete assente */ }
  return { ok: false, motivo: 'server' };
}
/* Invia alla Polizia le schedine di una prenotazione già salvata. Chi preme dichiara di aver visto i documenti:
   da quel momento il link degli ospiti si chiude. Il server prima fa controllare tutto al portale, poi invia, poi segna la prenotazione. */
async function inviaPolizia(id) {
  const p = S.d.prenotazioni[id], esito = (ok, testo, dettaglio) => ({ id, ok, testo, dettaglio: dettaglio || [] });
  if (!p) return esito(false, 'Non trovo più questa prenotazione.');
  if (p.schedineInviate) return esito(false, 'Queste schedine risultano già inviate.');
  if (S.mode !== 'cloud') return esito(false, 'L\'invio alla Polizia funziona dopo l\'accesso.');
  const u = S.d.unita[p.unitaId] || {}, s = G.schedinePren(p, codItalia());
  if (s.problemi.length) return esito(false, 'Mancano dei dati.', s.problemi);
  /* Se l'invio non può partire lo si dice subito, prima di chiudere il link degli ospiti. */
  if (p.arrivo > G.todayStr()) return esito(false, 'Le schedine si inviano dal giorno dell\'arrivo, dopo aver visto i documenti.');
  if (!algCollegata(u.strutturaId)) return esito(false, testoAlloggiati({ motivo: 'non-collegata' }, 0));
  if (p.checkin && G.checkin.codice(p.checkin.codice) && !p.checkin.controllato && !await salva('prenotazioni', id, { ...p, checkin: { ...p.checkin, controllato: new Date().toISOString() } })) return esito(false, 'Non sono riuscito a salvare. Controlla la connessione e riprova.');
  const corpo = { a: 'invia', struttura: u.strutturaId || '', righe: s.righe, prenotazione: id };
  if (Number(u.alloggiatiId) > 0) corpo.idAppartamento = Number(u.alloggiatiId);
  const r = await chiamaAlloggiati(corpo);
  await caricaTutto(false);
  if (r.ok) return esito(true, plur(s.righe.length, 'schedina inviata', 'schedine inviate') + ' alla Polizia.');
  /* Gli errori del portale arrivano riga per riga, nello stesso ordine: il nome si legge dalla riga (cognome e nome hanno posto fisso). */
  const righe = Array.isArray(r.dettaglio) ? r.dettaglio.map((d, i) => d && !d.ok && s.righe[i] ? (s.righe[i].slice(14, 64).trim() + ' ' + s.righe[i].slice(64, 94).trim()).trim() + ': ' + (d.testo || 'riga non accettata') : '').filter(Boolean) : [];
  return esito(false, testoAlloggiati(r, s.righe.length), righe);
}

/* ----- Impostazioni: collegare Alloggiati Web, una struttura alla volta ----- */
async function leggiAlloggiati() {
  if (S.mode !== 'cloud') return;
  try { const { data, error } = await sb.rpc('alloggiati_stato'); if (!error && data && typeof data === 'object') { S.alg.stato = data; S.alg.letto = true; } } catch (e) { /* si riprova alla prossima apertura */ }
  chiediRender();
}
function alloggiatiHtml() {
  const strutture = struttureOrd(), unita = unitaOrd(), collegate = strutture.filter(s => S.alg.stato[s.id]).length;
  if (S.mode !== 'cloud') return `<div id="alloggiati">${card({ ico: 'scudo', tono: 'neutro', t: 'Alloggiati Web', s: 'Per inviare le schedine alla Polizia con un tocco', h: '<p class="muted small">Il collegamento con Alloggiati Web si imposta dopo l\'accesso.</p>' })}</div>`;
  const blocco = s => {
    const id = esc(s.id), st = S.alg.stato[s.id], bz = ui.alg.bozza[s.id] || {}, es = ui.alg.esito[s.id], tipo = bz.tipo || (st && st.tipo) || 'struttura', aperto = !!ui.alg.aperto[s.id], inCorso = ui.alg.inCorso === s.id;
    const us = unita.filter(u => u.strutturaId === s.id), app = ui.alg.app[s.id];
    const campo = (k, etichetta, attr) => `<div class="f"><label for="alg-${k}-${id}">${etichetta}</label><input id="alg-${k}-${id}" data-alg="${k}" data-sid="${id}" value="${esc(bz[k] || '')}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" ${attr || ''}></div>`;
    const modulo = `<div class="grid due">${campo('utente', 'Utente di Alloggiati Web')}${campo('password', 'Password di Alloggiati Web', 'type="password" readonly')}${campo('wskey', 'Chiave Web Service (WSKEY)', 'type="password" readonly')}
        <div class="f"><label for="alg-tipo-${id}">Tipo di utenza</label><select id="alg-tipo-${id}" data-alg="tipo" data-sid="${id}"><option value="struttura"${tipo === 'struttura' ? ' selected' : ''}>Struttura: albergo, B&amp;B, affittacamere</option><option value="appartamenti"${tipo === 'appartamenti' ? ' selected' : ''}>Appartamenti: più alloggi con un solo accesso</option></select></div></div>
      <div class="tools"><button class="btn primary" data-act="alg-salva" data-sid="${id}"${inCorso ? ' disabled' : ''}>${icona('scudo')}${inCorso ? 'Verifica in corso…' : 'Salva e verifica'}</button><button class="btn" data-act="alg-annulla" data-sid="${id}">Annulla</button></div>`;
    const collegata = st ? `<p class="small">Collegata con l'utente <b>${esc(st.utente)}</b>${quandoBreve(st.salvato) ? ', dal ' + esc(quandoBreve(st.salvato)) : ''}.</p>
      ${aperto ? '' : `<div class="tools"><button class="btn" data-act="alg-prova" data-sid="${id}"${inCorso ? ' disabled' : ''}>${icona('sync')}${inCorso ? 'Verifica in corso…' : 'Verifica il collegamento'}</button><button class="btn" data-act="alg-cambia" data-sid="${id}">Cambia credenziali</button><button class="btn danger" data-act="alg-togli" data-sid="${id}">Scollega</button></div>`}` : '';
    const appartamenti = st && st.tipo === 'appartamenti' ? `<div class="alg-app"><b class="small">Numero di ogni alloggio sul portale</b>
        ${us.map(u => `<div class="f"><label for="alg-n-${esc(u.id)}">${esc(u.nome)}</label><input id="alg-n-${esc(u.id)}" type="number" min="1" step="1" inputmode="numeric" data-edit="unita:${esc(u.id)}:alloggiatiId" data-type="num" value="${Number(u.alloggiatiId) || ''}" placeholder="Numero"></div>`).join('')}
        <div class="tools"><button class="btn sm" data-act="alg-app" data-sid="${id}"${inCorso ? ' disabled' : ''}>Mostra gli alloggi registrati sul portale</button></div>
        ${app ? (app.length ? `<ul class="lista">${app.map(x => `<li><b class="num">${x.id}</b> ${esc(x.nome)}</li>`).join('')}</ul>` : '<p class="muted small">Il portale non ha restituito nessun alloggio.</p>') : ''}</div>` : '';
    const daCollegare = !st && !aperto ? `<div class="tools"><button class="btn" data-act="alg-cambia" data-sid="${id}">${icona('chiave')}Collega questa struttura</button></div>` : '';
    return `<div class="alg-str"><div class="alg-t"><b>${esc(s.nome)}</b>${st ? pill('Collegata', 'ok') : pill('Da collegare', 'warn')}</div>${collegata}${es ? esitoInvioHtml(es) : ''}${daCollegare}${aperto ? modulo : ''}${appartamenti}</div>`;
  };
  return `<div id="alloggiati">${card({ ico: 'scudo', tono: collegate ? 'ok' : 'warn', t: 'Alloggiati Web', s: 'Per inviare le schedine alla Polizia con un tocco, senza entrare nel portale', az: collegate ? pill(collegate === strutture.length ? 'Collegato' : collegate + ' di ' + strutture.length, 'ok') : pill('Da collegare', 'warn'), flush: true,
    h: `<div class="card-b"><p class="small">Servono tre cose del portale Alloggiati Web: l'utente e la password con cui entri, e la chiave del servizio. La chiave si crea sul portale: entra, apri il menu con il tuo nome in alto a destra, scegli «Chiave Web Service» e premi «Genera Nuovo Codice».</p>
      <p class="muted small">Li scrivi tu qui sotto. Restano cifrati nel database: dopo il salvataggio nessuno può più leggerli, nemmeno da questa pagina. Se cambi la password del portale, la chiave va generata di nuovo e riscritta qui.</p></div>
      ${strutture.map(blocco).join('') || '<div class="card-b"><p class="muted small">Aggiungi prima una struttura.</p></div>'}`,
    f: 'L\'invio parte solo quando lo chiedi tu, dalla prenotazione o dalla sezione Schedine, dopo aver visto i documenti. Il portale accetta gli arrivi di oggi e di ieri.' })}</div>`;
}
/* Quello che si scrive nei campi resta in memoria finché non si salva (la pagina può ridisegnarsi nel frattempo); non viene mai scritto altrove. */
function algBozza(sid) {
  const b = ui.alg.bozza[sid] || (ui.alg.bozza[sid] = {});
  document.querySelectorAll('[data-alg]').forEach(el => { if (el.dataset.sid === sid) b[el.dataset.alg] = el.value; });
  return b;
}
async function algProva(sid) {
  ui.alg.inCorso = sid; render();
  const r = await chiamaAlloggiati({ a: 'prova', struttura: sid });
  ui.alg.inCorso = '';
  ui.alg.esito[sid] = r.ok ? { ok: true, testo: 'Collegamento riuscito: il portale ha riconosciuto l\'utente ' + (r.utente || '') + '.' } : { ok: false, testo: testoAlloggiati(r, 0) };
  render();
}
async function algSalva(sid) {
  const b = algBozza(sid), utente = String(b.utente || '').trim(), password = String(b.password || '').trim(), wskey = String(b.wskey || '').trim(), tipo = b.tipo === 'appartamenti' ? 'appartamenti' : 'struttura';
  if (!utente || !password || !wskey) { toast('Servono tutti e tre: utente, password e chiave.'); return; }
  ui.alg.inCorso = sid; delete ui.alg.esito[sid]; render();
  let ok = false;
  try { const { data, error } = await sb.rpc('alloggiati_salva', { struttura: sid, utente, password, wskey, tipo }); ok = !error && data === true; } catch (e) { ok = false; }
  if (!ok) { ui.alg.inCorso = ''; ui.alg.esito[sid] = { ok: false, testo: 'Non sono riuscito a salvare. Controlla la connessione e riprova.' }; render(); return; }
  delete ui.alg.bozza[sid]; ui.alg.aperto[sid] = false;
  await leggiAlloggiati();
  await algProva(sid);
}
async function algTogli(sid) {
  let ok = false;
  try { const { data, error } = await sb.rpc('alloggiati_togli', { struttura: sid }); ok = !error && data === true; } catch (e) { ok = false; }
  delete ui.alg.esito[sid]; delete ui.alg.app[sid];
  if (!ok) toast('Non sono riuscito a scollegare. Riprova.'); else toast('Scollegata: le credenziali non sono più nel database.');
  await leggiAlloggiati(); render();
}
async function algAppartamenti(sid) {
  ui.alg.inCorso = sid; render();
  const r = await chiamaAlloggiati({ a: 'appartamenti', struttura: sid });
  ui.alg.inCorso = '';
  if (r.ok && Array.isArray(r.appartamenti)) { ui.alg.app[sid] = r.appartamenti.map(x => ({ id: Number(x.id) || 0, nome: String(x.nome || '') })); delete ui.alg.esito[sid]; }
  else ui.alg.esito[sid] = { ok: false, testo: testoAlloggiati(r, 0) };
  render();
}
