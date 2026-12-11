async function avvia() {
  render();
  S.dl = { save: async ({ filename, data }) => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type: 'text/plain;charset=utf-8' })); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); } };
  if (!window.supabase || !/^https:/.test(CONFIG.url)) { S.mode = 'locale'; caricaLocale(); render(); return; }
  /* Chi arriva dal link "password dimenticata" deve prima scegliere la nuova password. */
  const recupero = /[#&]type=recovery(&|$)/.test(location.hash);
  sb = window.supabase.createClient(CONFIG.url, CONFIG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } });
  sb.auth.onAuthStateChange((ev, sess) => {
    if (ev === 'PASSWORD_RECOVERY') { if (sess && sess.user) S.utente = sess.user.email; if (S.mode !== 'cloud') mostraAccesso('', 'nuova'); else { ui.accesso = 'nuova'; S.mode = 'accesso'; mostraAccesso('', 'nuova'); } return; }
    if (ev === 'SIGNED_IN' && sess && S.mode === 'accesso' && ui.accesso !== 'nuova' && !ui.recupero) { S.utente = sess.user.email; setTimeout(entra, 0); }
    if (ev === 'SIGNED_OUT' && S.mode === 'cloud') { tabelleLette = false; if ($('#dlg').open) $('#dlg').close(); astAzzera(); postaAzzera(); S.alg = { stato: {}, letto: false }; ui.alg = { bozza: {}, esito: {}, inCorso: '', app: {}, aperto: {} }; COLL.concat(['stato']).forEach(c => { S.d[c] = {}; S.pronto[c] = false; }); mostraAccesso('Sei uscito da questo dispositivo.'); render(); }
  });
  const { data } = await sb.auth.getSession();
  if (data && data.session) { S.utente = data.session.user.email; if (recupero) mostraAccesso('', 'nuova'); else entra(); }
  else if (S.mode !== 'accesso') mostraAccesso(recupero ? 'Il link per la nuova password non è più valido: premi di nuovo Password dimenticata.' : '');
}

