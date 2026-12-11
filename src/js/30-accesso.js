/* ----- Accesso con email e password ----- */
function mostraAccesso(msg, modo) {
  S.mode = 'accesso'; ui.accesso = modo || 'entra';
  const nuova = ui.accesso === 'nuova', link = ui.accesso === 'link';
  $('#accesso').hidden = false;
  $('#acc-testo').textContent = nuova ? 'Scegli la nuova password.' : link ? 'Apri il link che ti è arrivato per email. Se compare una pagina che non si carica, copia il suo indirizzo e incollalo qui.' : 'Entra con la tua email e la tua password.';
  $('#acc-riga-email').hidden = nuova || link;
  $('#acc-riga-pass').hidden = link;
  $('#acc-riga-link').hidden = !link;
  $('#acc-entra').textContent = nuova ? 'Salva la nuova password' : link ? 'Continua' : 'Entra';
  $('#acc-altro').hidden = nuova || link;
  $('#acc-indietro').hidden = !link;
  $('#acc-pass').autocomplete = nuova ? 'new-password' : 'current-password';
  $('#acc-msg').textContent = msg || '';
}
const NON_ABILITATO = 'Questo indirizzo non è abilitato a usare il gestionale.';
const LINK_SCADUTO = 'Questo link è già stato usato o è scaduto. Torna all\'accesso e premi di nuovo Password dimenticata.';
function erroreAccesso(e) {
  const c = (e && (e.code || '')) + ' ' + String((e && e.message) || '');
  if (/invalid_credentials|Invalid login/i.test(c)) return 'Email o password non corretti.';
  if (/Database error saving new user|indirizzo non abilitato/i.test(c)) return NON_ABILITATO;
  if (/signup_disabled|Signups not allowed/i.test(c)) return 'Le nuove registrazioni sono chiuse.';
  if (/same_password|different from the old/i.test(c)) return 'La nuova password deve essere diversa da quella di prima.';
  if (/email_not_confirmed|not confirmed/i.test(c)) return 'Prima conferma l\'indirizzo: apri il link nell\'email che ti è arrivata.';
  if (/over_email_send_rate_limit|rate limit/i.test(c)) return 'Troppe richieste in poco tempo: riprova tra un\'ora.';
  if (/email_address_not_authorized/i.test(c)) return 'Questo indirizzo non può ancora ricevere l\'email di conferma: va prima abilitato.';
  if (/weak_password|at least/i.test(c)) return 'Password troppo corta: servono almeno 8 caratteri.';
  if (/user_already_exists|already registered/i.test(c)) return 'Questo indirizzo ha già una password: premi Entra.';
  return 'Non ci sono riuscito. Controlla la connessione e riprova.';
}
let attesaRete = false;
async function entra() {
  if (S.mode === 'cloud') { $('#accesso').hidden = true; return; }
  if (entrando) return;
  entrando = true;
  try {
    $('#accesso').hidden = true; S.mode = 'avvio'; render();
    const { data: abilitato, error } = await sb.rpc('e_membro');
    if (error) {
      /* Manca la rete o il server non risponde: l'accesso resta valido, riprovo da solo appena torna la connessione. */
      attesaRete = true; ascoltaRete();
      mostraAccesso('Non riesco a collegarmi. Controlla la connessione: riprovo da solo.'); return;
    }
    attesaRete = false;
    if (abilitato !== true) { await sb.auth.signOut(); mostraAccesso(NON_ABILITATO); return; }
    S.mode = 'cloud'; ui.accesso = 'entra'; $('#accesso').hidden = true;
    await caricaTutto(true); ascolta();
    render();
    leggiAlloggiati(); leggiAssistente(true); leggiPosta(true);
  } finally { entrando = false; }
}
let reteInAscolto = false;
function ascoltaRete() {
  if (reteInAscolto || inAscolto) return; reteInAscolto = true;
  window.addEventListener('online', riprovaAccesso);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) riprovaAccesso(); });
}
async function riprovaAccesso() {
  if (!attesaRete || S.mode === 'cloud' || entrando) return;
  const { data } = await sb.auth.getSession();
  if (data && data.session) { S.utente = data.session.user.email; entra(); } else attesaRete = false;
}
async function suAccesso(azione) {
  const email = $('#acc-email').value.trim(), pass = $('#acc-pass').value, qui = location.origin + location.pathname;
  const dici = t => { $('#acc-msg').textContent = t; };
  if (azione === 'link') {
    /* Il link dell'email porta su una pagina che non si carica finché il servizio di accesso non conosce l'indirizzo dell'app:
       la persona incolla qui l'indirizzo di quella pagina (o il link stesso) e si prosegue lo stesso. Quello che incolla non viene conservato. */
    const campo = $('#acc-link'), r = G.linkRecupero(campo.value);
    if (!r) { dici(campo.value.trim() ? 'Non riconosco questo indirizzo. Copialo tutto, dall\'inizio alla fine, e incollalo di nuovo.' : 'Incolla qui l\'indirizzo della pagina che non si è aperta.'); return; }
    campo.value = '';
    if (r.tipo === 'scaduto') { dici(LINK_SCADUTO); return; }
    dici('Un momento…');
    /* Finché ui.recupero è acceso, l'accesso che ne nasce non apre i dati: prima si sceglie la nuova password. */
    ui.recupero = true;
    let esito;
    try { esito = r.tipo === 'sessione' ? await sb.auth.setSession({ access_token: r.accesso, refresh_token: r.rinnovo }) : await sb.auth.verifyOtp({ token_hash: r.token, type: 'recovery' }); } catch (e) { esito = { error: e }; }
    ui.recupero = false;
    if (esito.error || !(esito.data && esito.data.session)) { dici(LINK_SCADUTO); return; }
    S.utente = esito.data.session.user ? esito.data.session.user.email : S.utente; mostraAccesso('', 'nuova');
    return;
  }
  if (azione !== 'nuova' && !/^\S+@\S+\.\S+$/.test(email)) { dici('Scrivi la tua email.'); return; }
  if (azione !== 'reset' && pass.length < 8) { dici('La password deve avere almeno 8 caratteri.'); return; }
  dici('Un momento…');
  if (azione === 'entra') {
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
    if (error) { dici(erroreAccesso(error)); return; }
    S.utente = data.user ? data.user.email : email; $('#acc-pass').value = ''; entra();
  } else if (azione === 'crea') {
    const { data, error } = await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: qui } });
    if (error) { dici(erroreAccesso(error)); return; }
    if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) { dici('Questo indirizzo ha già una password: scrivila e premi Entra. Se non la ricordi, premi Password dimenticata.'); return; }
    if (data.session) { S.utente = email; $('#acc-pass').value = ''; entra(); }
    else dici('Ti è arrivata un\'email di conferma. Apri il link che contiene, poi torna qui e premi Entra.');
  } else if (azione === 'reset') {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: qui });
    if (error) dici(erroreAccesso(error)); else mostraAccesso('Ti è arrivata un\'email.', 'link');
  } else if (azione === 'nuova') {
    const { error } = await sb.auth.updateUser({ password: pass });
    if (error) { dici(erroreAccesso(error)); return; }
    $('#acc-pass').value = ''; ui.accesso = 'entra'; toast('Password cambiata.'); entra();
  }
}
async function esci() { try { await sb.auth.signOut(); } catch (e) { /* si esce comunque da questo dispositivo */ } S.utente = ''; tabelleLette = false; if ($('#dlg').open) $('#dlg').close();   /* una finestra rimasta aperta resterebbe leggibile sopra la schermata di accesso */
  astAzzera(); postaAzzera(); S.alg = { stato: {}, letto: false }; ui.alg = { bozza: {}, esito: {}, inCorso: '', app: {}, aperto: {} }; ui.pw = { a: '', b: '' }; COLL.concat(['stato']).forEach(c => { S.d[c] = {}; S.pronto[c] = false; }); mostraAccesso(''); render(); /* i dati spariscono anche da dietro la schermata di accesso */ }

