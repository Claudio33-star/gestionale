/* ----- Azioni ----- */
async function importaTabelle(files) {
  for (const f of files) {
    let r = null;
    try { r = G.leggiTabella(f.name, await f.text()); } catch (e) { r = null; }
    if (!r) { toast('Non riconosco il file ' + f.name + '.'); continue; }
    if (r.tipo === 'tipi') { toast('La tabella dei tipi di alloggiato non serve: è già inclusa.'); continue; }
    const pezzi = []; for (let i = 0; i < r.righe.length; i += 2000) pezzi.push(r.righe.slice(i, i + 2000));
    let ok = true;
    for (let i = 0; i < pezzi.length && ok; i++) ok = await salva('tabelle', r.tipo + '-' + i, { tipo: r.tipo, righe: pezzi[i].map(x => x.join('|')) });
    for (const id of Object.keys(S.d.tabelle)) { const m = id.match(/^([a-z]+)-(\d+)$/); if (ok && m && m[1] === r.tipo && Number(m[2]) >= pezzi.length) await elimina('tabelle', id); }
    if (ok) toast('Tabella ' + r.tipo + ': ' + r.righe.length + ' righe caricate.');
  }
  chiediRender();
}
async function segnaInviate(lista) {
  const cancella = imp().cancellaDoc, ora = new Date().toISOString();
  for (const p of lista) {
    const cur = S.d.prenotazioni[p.id]; if (!cur) continue;
    const doc = clona(cur); doc.schedineInviate = ora;
    if (cancella) (doc.ospiti || []).forEach(o => { o.docNumero = ''; });
    await salva('prenotazioni', p.id, doc);
  }
  toast(lista.length === 1 ? 'Segnata come inviata.' : lista.length + ' prenotazioni segnate come inviate.');
}
/* Le azioni che non si possono annullare chiedono un secondo tocco. Un doppio clic fatto per sbaglio non vale come conferma. */
function confermaDue(btn, chiave, testo) {
  if (ui.conferma === chiave) { if (Date.now() - ui.confermaDa < 350) return false; ui.conferma = ''; return true; }
  const da = ui.confermaDa = Date.now(); ui.conferma = chiave; const prima = btn.textContent; btn.textContent = testo || 'Conferma eliminazione';
  /* Dopo quattro secondi la conferma scade. Solo la sua: il timer di una conferma di prima, con lo stesso nome, non annulla quella nuova. */
  setTimeout(() => { if (ui.conferma === chiave && ui.confermaDa === da) { ui.conferma = ''; if (btn.isConnected) btn.textContent = prima; } }, 4000);
  return false;
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const act = t.dataset.act, oggi = G.todayStr();
  if (act === 'risp-lingua') { ui.risp.lingua = t.dataset.v; ui.risp.manL = true; rispAggiorna(); return; }
  if (act === 'risp-arg') { const v = t.dataset.v, ora = rispCalcola().arg, dopo = ora.includes(v) ? ora.filter(x => x !== v) : ora.filter(x => x !== 'generica').concat(v); ui.risp.arg = dopo.length ? dopo : [v]; ui.risp.manA = true; rispAggiorna(); return; }
  if (act === 'risp-copia' || act === 'risp-claude') {
    const k = rispCalcola(), suMisura = act === 'risp-claude';
    if (suMisura && !ui.risp.msg.trim()) { e.preventDefault(); toast('Incolla prima il messaggio dell\'ospite.'); return; }
    const testo = suMisura ? G.risposte.richiesta(ui.risp.msg, G.risposte.lingua(ui.risp.msg) || (ui.risp.manL ? ui.risp.lingua : ''), k.c.o) : (($('#risp-testo') || {}).value || k.testo);
    if (await copiaTesto(testo)) toast(suMisura ? 'Richiesta copiata: incollala in Claude.' : 'Risposta copiata: incollala nel messaggio per l\'ospite.');
    else toast('Da qui non riesco a copiare: seleziona il testo e copialo a mano.');
    return;
  }
  if (act === 'ck-crea' || act === 'ck-rinnova') {
    if (!draft || !draft.id || !S.d.prenotazioni[draft.id]) return;
    if (act === 'ck-rinnova' && !confermaDue(t, 'ck-rinnova:' + draft.id, 'Conferma: il link vecchio smette di funzionare')) return;
    const id = draft.id, prima = S.d.prenotazioni[id], checkin = { codice: nuovoCodice(), creato: new Date().toISOString() };
    draft.checkin = checkin;
    /* Il link deve funzionare subito, anche se poi la scheda viene chiusa senza salvare: nella prenotazione si scrive solo questo. */
    if (await salva('prenotazioni', id, { ...prima, checkin })) toast(act === 'ck-crea' ? 'Link creato: mandalo agli ospiti.' : 'Link nuovo creato: quello vecchio non funziona più.');
    else if (draft && draft.id === id) { if (prima.checkin) draft.checkin = clona(prima.checkin); else delete draft.checkin; }
    if (draft && draft.id === id) aggiornaBlocchi();
    return;
  }
  if (act === 'ck-lingua') { ui.ck.lingua = t.dataset.v; aggiornaBlocchi(); return; }
  if (act === 'ck-copia-link' || act === 'ck-copia-msg' || act === 'ck-condividi') {
    if (!draft || !draft.checkin) return;
    const soloLink = act === 'ck-copia-link', testo = soloLink ? linkCheckin(draft.checkin.codice) : ckMessaggio(draft);
    if (act === 'ck-condividi') { try { await navigator.share({ text: testo }); } catch (err) { /* chiusa senza condividere */ } return; }
    if (await copiaTesto(testo)) toast(soloLink ? 'Link copiato: ora puoi incollarlo.' : 'Messaggio copiato: incollalo nella chat con l\'ospite.');
    else { toast('Da qui non riesco a copiare: il testo è selezionato, copialo a mano.'); const m = $(soloLink ? '#ck-link' : '#ck-msg'); if (m) { m.focus(); m.select(); } }
    return;
  }
  if (act === 'ck-invia') {
    if (!draft || !draft.id) return;
    const id = draft.id;
    if (!confermaDue(t, 'ck-invia:' + id, 'Conferma: invia alla Polizia')) return;
    ui.ck.inCorso = id; ui.ck.esito = null; aggiornaInvio();
    /* Prima si salva quello che c'è nella scheda, poi si invia quello che è stato salvato. */
    const e = await salvaPren(true) ? await inviaPolizia(id) : null;
    ui.ck.inCorso = '';
    if (e) { ui.ck.esito = e; toast(e.ok ? 'Schedine inviate alla Polizia.' : 'Invio non riuscito: il motivo è scritto nella scheda.'); }
    if (draft && draft.id === id) aggiornaBlocchi();
    return;
  }
  if (act === 'alg-invia') {
    const id = t.dataset.id;
    if (!confermaDue(t, 'alg-invia:' + id, 'Documenti visti? Conferma')) return;
    ui.ck.inCorso = id; ui.ck.esito = null; render();
    const e = await inviaPolizia(id);
    ui.ck.inCorso = ''; ui.ck.esito = e;
    toast(e.ok ? 'Schedine inviate alla Polizia.' : 'Invio non riuscito: il motivo è scritto qui sopra.'); render();
    return;
  }
  if (act === 'vai-alloggiati') { chiudiDlg(); location.hash = '#impostazioni'; setTimeout(() => { const el = $('#alloggiati'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 140); return; }
  if (act === 'alg-salva') { await algSalva(t.dataset.sid); return; }
  if (act === 'alg-prova') { delete ui.alg.esito[t.dataset.sid]; await algProva(t.dataset.sid); return; }
  if (act === 'alg-cambia') { ui.alg.aperto[t.dataset.sid] = true; delete ui.alg.esito[t.dataset.sid]; render(); return; }
  if (act === 'alg-annulla') { ui.alg.aperto[t.dataset.sid] = false; delete ui.alg.bozza[t.dataset.sid]; render(); return; }
  if (act === 'alg-togli') { if (confermaDue(t, 'alg-togli:' + t.dataset.sid, 'Conferma: scollega')) await algTogli(t.dataset.sid); return; }
  if (act === 'alg-app') { await algAppartamenti(t.dataset.sid); return; }
  /* Assistente per gli ospiti: la chiave del servizio, il link della chat, le conversazioni, la bozza di una risposta. */
  if (act === 'ast-salva') { await astSalva(); return; }
  if (act === 'ast-prova') { ui.ast.esito = null; await astProva(); return; }
  if (act === 'ast-rileggi') { await leggiAssistente(true); return; }
  if (act === 'ast-togli') { if (confermaDue(t, 'ast-togli', 'Conferma: togli la chiave')) await astTogli(); return; }
  if (act === 'posta-salva') { await postaSalva(); return; }
  if (act === 'posta-prova') { ui.posta.esito = null; await postaProva(); return; }
  if (act === 'posta-rileggi') { await leggiPosta(true); return; }
  if (act === 'posta-togli') { if (confermaDue(t, 'posta-togli', 'Conferma: togli la chiave')) await postaTogli(); return; }
  if (act === 'ast-link') { await astCreaLink(t.dataset.sid, false); return; }
  if (act === 'ast-link-nuovo') { if (confermaDue(t, 'ast-link-nuovo:' + t.dataset.sid, 'Conferma: il vecchio link non funzionerà più')) await astCreaLink(t.dataset.sid, true); return; }
  if (act === 'ast-copia-link' || act === 'ast-copia-invito') { await astCopia(t.dataset.sid, act === 'ast-copia-invito'); return; }
  if (act === 'ast-apri') { astApri(t.dataset.id); return; }
  if (act === 'ast-vista') { await astVista(t.dataset.id); return; }
  if (act === 'ast-elimina') { if (confermaDue(t, 'ast-elimina:' + t.dataset.id, 'Sì, elimina')) await astElimina(t.dataset.id); return; }
  if (act === 'ast-bozza') { await astBozza(); return; }
  if (act === 'pz-apri') { apriPrezzo(t.dataset.unita, t.dataset.data); return; }
  if (act === 'pz-giorni') { ui.prezzi.giorni = Number(t.dataset.v); render(); return; }
  if (act === 'pz-vista') { ui.prezzi.vista = t.dataset.v; render(); return; }
  if (act === 'pz-fissa') { const v = Math.round(Number(String($('#pz-fisso').value).replace(',', '.')) || 0); if (v <= 0) { toast('Scrivi il prezzo che vuoi per questa notte.'); $('#pz-fisso').focus(); return; } await fissaPrezzo(v); return; }
  if (act === 'pz-libera') { await fissaPrezzo(0); return; }
  if (act === 'pz-regole') {
    /* Se ci sono già regole scritte a mano, si chiede conferma prima di sostituirle. */
    if (!prezziSenzaRegole(imp()) && !confermaDue(t, 'pz-regole', 'Conferma: sostituisci le regole')) return;
    if (await salva('impostazioni', 'generale', { ...(S.d.impostazioni.generale || {}), ...clona(G.PREZZI_VERONA.regole) })) toast('Regole consigliate applicate. Cambiale quando vuoi.');
    render(); return;
  }
  if (act === 'pz-eventi') {
    const ci = new Set(arr('eventi').map(e => e.nome + '|' + e.dal)), nuovi = G.PREZZI_VERONA.eventi.filter(e => e.al >= oggi && !ci.has(e.nome + '|' + e.dal));
    let fatti = 0; for (const e of nuovi) if (await salva('eventi', nuovoId('eventi'), { ...e })) fatti++;
    if (!nuovi.length) toast('Gli eventi di Verona ci sono già tutti.'); else if (fatti) toast(plur(fatti, 'evento aggiunto', 'eventi aggiunti') + '. Controlla le percentuali.');
    render(); return;
  }
  /* Magazzino: la struttura, gli articoli consigliati, i fogli (contare, articolo, lavanderia e regole) e i loro pulsanti. */
  if (act === 'mag-str') { ui.mag.str = t.dataset.v; render(); return; }
  if (act === 'mag-consigliati') { await magConsigliati(); return; }
  if (act === 'mag-nuovo') { magApriArticolo('', t.dataset.v); return; }
  if (act === 'mag-articolo') { magApriArticolo(t.dataset.id); return; }
  if (act === 'mag-conta') { magApriConta(t.dataset.id); return; }
  if (act === 'mag-regole') { magApriRegole(); return; }
  if (act === 'mag-meno' || act === 'mag-piu') { magPasso(t, act === 'mag-piu' ? 1 : -1); return; }
  if (act === 'mag-tipo') { magTipo(t.dataset.v); return; }
  if (act === 'mag-giorno') { magGiorno(t); return; }
  if (act === 'mag-elimina') { await magElimina(t); return; }
  /* L'ordine alla lavanderia, la lista della spesa, quello che deve arrivare; da Oggi, il magazzino della struttura che ha qualcosa da fare. */
  if (act === 'mag-ordine') { magApriOrdine(t.dataset.v); return; }
  if (act === 'mag-copia') { await magCopiaMsg(); return; }
  if (act === 'mag-segna') {
    /* Un invio in dubbio, con un altro ordine segnato intanto per lo stesso giorno: la copia nella posta potrebbe essere di quello. Secondo tocco. */
    const f = ui.mag.foglio; if (f && f.invio && f.invio.dubbio && postaAltri(f).length && !confermaDue(t, 'mag-segna:' + f.invio.id, 'Sì, segnalo lo stesso')) return;
    await magSalva('segna'); return;
  }
  if (act === 'mag-lascia') { const f = ui.mag.foglio; if (f && f.invio && f.invio.dubbio && !f.inCorso && confermaDue(t, 'mag-lascia', 'Sì, lascia perdere')) postaLascia(f); return; }
  if (act === 'mag-spunta') { const sid = magSid(); (ui.mag.spesa[sid] || (ui.mag.spesa[sid] = {}))[t.dataset.id] = !t.checked; render(); return; }
  if (act === 'mag-comprati') { await magComprati(); return; }
  if (act === 'mag-arrivato') { magApriArrivo(t.dataset.id); return; }
  if (act === 'mag-annulla') { await magAnnulla(t); return; }
  if (act === 'mag-vai') { if (S.d.strutture[t.dataset.v]) ui.mag.str = t.dataset.v; if (vistaCorrente() === 'magazzino') render(); else location.hash = '#magazzino'; return; }
  if (act === 'nuova') apriPren('', { unitaId: t.dataset.unita, arrivo: t.dataset.data });
  else if (act === 'apri') apriPren(t.dataset.id);
  else if (act === 'plan-prev') { ui.planStart = G.addDays(ui.planStart, -14); render(); }
  else if (act === 'plan-next') { ui.planStart = G.addDays(ui.planStart, 14); render(); }
  else if (act === 'plan-oggi') { ui.planStart = G.addDays(oggi, -2); render(); const sc = $('.plan-scroll'); if (sc) sc.scrollLeft = 0; }
  else if (act === 'filtro') { ui.filtro = t.dataset.v; render(); }
  else if (act === 'vai-filtro') { ui.filtro = t.dataset.v; ui.cerca = ''; $('#cerca-g').value = ''; if (vistaCorrente() === 'prenotazioni') render(); else location.hash = '#prenotazioni'; }
  else if (act === 'plan-zoom') { ui.planZoom = t.dataset.v; render(); }
  else if (act === 'tema') { ui.tema = t.dataset.v; try { localStorage.setItem('gestionale-tema', ui.tema); } catch (err) { /* la scelta vale fino alla chiusura della pagina */ } applicaTema(); render(); }
  else if (act === 'sync-ora') sincronizza(true);
  else if (act === 'esci') esci();
  else if (act === 'acc-crea') suAccesso('crea');
  else if (act === 'acc-reset') suAccesso('reset');
  else if (act === 'acc-link') { mostraAccesso('', 'link'); $('#acc-link').focus(); }
  else if (act === 'acc-indietro') mostraAccesso('');
  else if (act === 'pulizia') { const cur = S.d.prenotazioni[t.dataset.id]; if (cur) await salva('prenotazioni', t.dataset.id, { ...cur, puliziaFatta: t.checked }); }
  else if (act === 'sch-inviata') { const cur = S.d.prenotazioni[t.dataset.id]; if (cur) await segnaInviate([{ id: t.dataset.id }]); }
  else if (act === 'sch-scarica' || act === 'sch-copia' || act === 'sch-segna') {
    const dati = schedineDati(ui.sch.str, ui.sch.data), testo = dati.righe.join('\r\n');
    if (act === 'sch-segna') await segnaInviate(dati.pronte);
    else if (act === 'sch-copia') toast(await copiaTesto(testo) ? 'Testo copiato: incollalo in un file .txt.' : 'Da qui non riesco a copiare: usa Scarica il file.');
    else if (S.dl) { try { await S.dl.save({ filename: 'schedine-' + ui.sch.data + '.txt', data: testo }); toast('File salvato.'); } catch (err) { if (!err || err.code !== 'declined') toast('Non riesco a salvare il file qui: usa Copia il testo.'); } }
  }
  else if (act === 'ev-add') {
    const nome = $('#ev-nome').value.trim(), dal = $('#ev-dal').value, al = $('#ev-al').value, perc = Number($('#ev-perc').value) || 0;
    if (!nome || !dal || !al || al < dal) { toast('Servono nome, data di inizio e data di fine, non prima dell\'inizio.'); return; }
    await salva('eventi', nuovoId('eventi'), { nome, dal, al, perc }); render();
  }
  else if (act === 'str-add') { const nome = $('#str-nome').value.trim(); if (!nome) { toast('Scrivi il nome della struttura.'); return; } await salva('strutture', nuovoId('strutture'), { nome, tassa: 0, ordine: struttureOrd().length + 1 }); render(); }
  else if (act === 'un-add') {
    const nome = $('#un-nome').value.trim(), strutturaId = $('#un-str').value, posti = Number($('#un-posti').value) || 2;
    if (!nome || !strutturaId) { toast('Servono il nome dell\'unità e una struttura.'); return; }
    await salva('unita', nuovoId('unita'), { nome, strutturaId, posti, prezzoBase: 0, ordine: arr('unita').filter(u => u.strutturaId === strutturaId).length + 1, attiva: true }); render();
  }
  else if (act === 'elimina') { if (confermaDue(t, t.dataset.coll + ':' + t.dataset.id)) { await elimina(t.dataset.coll, t.dataset.id); render(); } }
  else if (act === 'dlg-chiudi') chiudiDlg();
  else if (act === 'dlg-chiudi-date') {
    /* Una data chiusa è una scheda senza ospiti che si chiama "Chiusa", con il segno "chiusa": occupa la camera e basta (vedi G.chiusura). */
    if (!draft || draft.id) return;
    const prima = { referente: draft.referente, adulti: draft.adulti, bambini: draft.bambini, totale: draft.totale, canale: draft.canale, telefono: draft.telefono, email: draft.email };
    Object.assign(draft, { referente: 'Chiusa', chiusa: true, adulti: 0, bambini: 0, totale: 0, canale: 'altro', telefono: '', email: '' });
    const u = draft.unitaId;
    if (await salvaPren(true)) { chiudiDlg(); toast('Date chiuse nel gestionale. Ricorda di chiuderle anche su Booking e Airbnb.'); }
    else if (draft && draft.unitaId === u) { Object.assign(draft, prima); delete draft.chiusa; }
  }
  else if (act === 'pw-cambia') {
    const a = $('#pw-nuova'), b = $('#pw-conferma');
    if (!a || S.mode !== 'cloud') return;
    if (a.value.length < 8) { toast('La password deve avere almeno 8 caratteri.'); a.focus(); return; }
    if (a.value !== b.value) { toast('Le due password non sono uguali: riscrivile.'); b.focus(); return; }
    t.disabled = true;
    let errore = null;
    try { errore = (await sb.auth.updateUser({ password: a.value })).error; } catch (err) { errore = err; }
    t.disabled = false;
    if (errore) { toast(erroreAccesso(errore)); return; }
    a.value = ''; b.value = ''; ui.pw = { a: '', b: '' }; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    toast('Password cambiata. Sugli altri dispositivi rientra con quella nuova.');
  }
  else if (act === 'dlg-elimina') { if (draft && draft.id && confermaDue(t, 'pren:' + draft.id)) { const id = draft.id; chiudiDlg(); if (await elimina('prenotazioni', id)) toast('Prenotazione eliminata.'); } }
  else if (act === 'calcola') {
    if (!draft) return; const u = { ...S.d.unita[draft.unitaId], id: draft.unitaId }, L = listino(); let tot = 0, senza = false;
    if (!(draft.arrivo && draft.partenza && draft.partenza > draft.arrivo)) { toast('Imposta prima arrivo e partenza.'); return; }
    for (let g = draft.arrivo; g < draft.partenza; g = G.addDays(g, 1)) { const p = L.notte(u, g); if (!p) senza = true; tot += p; }
    if (senza) { toast('Questa unità non ha un prezzo base: impostalo in Prezzi.'); return; }
    draft.totale = tot; $('#b-tot').value = tot; aggiornaCalcoli();
  }
  else if (act === 'osp-add') {
    if (!draft) return; const n = draft.ospiti.length;
    if (n === 1 && draft.ospiti[0].tipo === '16') draft.ospiti[0].tipo = '17';
    draft.ospiti.push({ tipo: n ? '19' : '16', cognome: '', nome: '', sesso: '', nascita: '', natoItalia: true });
    draftAperti.add(n); $('#dlg-ospiti').innerHTML = ospitiHtml();
  }
  else if (act === 'osp-del') {
    if (!draft) return; draft.ospiti.splice(Number(t.dataset.i), 1); draftAperti = new Set();
    if (draft.ospiti.length === 1 && G.CAPI.includes(draft.ospiti[0].tipo)) draft.ospiti[0].tipo = '16';
    $('#dlg-ospiti').innerHTML = ospitiHtml();
  }
});
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.sugg button'); if (!b || !draft) return;
  e.preventDefault();
  const input = b.closest('.pick').querySelector('input'), o = draft.ospiti[Number(input.dataset.g)]; if (!o) return;
  o[input.dataset.f] = { c: b.dataset.c, d: b.dataset.d, p: b.dataset.p };
  if (b.dataset.x) o[input.dataset.f].fine = b.dataset.x;
  input.value = b.dataset.d + (b.dataset.p ? ' (' + b.dataset.p + ')' : ''); input.classList.add('cod-ok');
  b.closest('.sugg').hidden = true;
  const pl = $('#osp-p-' + input.dataset.g); if (pl) pl.innerHTML = ospPill(o);
});
/* I campi con le credenziali di Alloggiati Web nascono bloccati, così il browser non ci scrive da solo la password del gestionale: si sbloccano al primo tocco. */
const sbloccaCampo = e => { const el = e.target; if (el && el.dataset && (el.dataset.alg || el.id === 'ast-chiave' || el.id === 'posta-chiave') && el.hasAttribute('readonly')) el.removeAttribute('readonly'); };
document.addEventListener('pointerdown', sbloccaCampo, true);
document.addEventListener('focusin', sbloccaCampo);
/* Finché il tasto è giù il ridisegno aspetta (vedi chiediRender); al rilascio parte dopo che il clic è stato gestito. */
document.addEventListener('pointerdown', e => { if (e.button === 0) premuto = Date.now(); }, true);
function rilascia() { premuto = 0; if (inSospeso) { inSospeso = false; setTimeout(chiediRender, 0); } }
document.addEventListener('pointerup', rilascia, true);
document.addEventListener('pointercancel', rilascia, true);
document.addEventListener('focusout', e => {
  if (e.target.dataset && e.target.dataset.pick) { const box = e.target.parentElement.querySelector('.sugg'); setTimeout(() => { if (box) box.hidden = true; }, 150); }
  if (inSospeso) { inSospeso = false; setTimeout(chiediRender, 0); }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.id === 'sync-link') { ui.linkAperti = d.open; return; } if (d.classList && d.classList.contains('osp')) { const i = Number(d.dataset.i); if (d.open) draftAperti.add(i); else draftAperti.delete(i); } }, true);
document.addEventListener('input', e => {
  const c = e.target;
  if (c.dataset && c.dataset.alg) { (ui.alg.bozza[c.dataset.sid] || (ui.alg.bozza[c.dataset.sid] = {}))[c.dataset.alg] = c.value; return; }
  if (c.dataset && c.dataset.pw) { ui.pw[c.dataset.pw] = c.value; return; }
  if (c.id === 'ast-chiave') { ui.ast.chiave = c.value; return; }
  if (c.id === 'posta-chiave') { ui.posta.chiave = c.value; return; }
  if (c.dataset && c.dataset.mag) { magCampo(c); return; }
  if (c.id === 'risp-msg') { ui.risp.msg = c.value; ui.risp.manL = ui.risp.manA = false; rispAggiorna(); return; }
  if (c.id === 'risp-testo') { const prima = ui.risp.ritocco; ui.risp.ritocco = { base: rispCalcola().testo, testo: c.value, nota: prima && prima.nota }; return; }
  if (c.id === 'cerca' || c.id === 'cerca-g') {
    ui.cerca = c.value;
    if (c.id === 'cerca') $('#cerca-g').value = c.value;
    else if (vistaCorrente() !== 'prenotazioni') { if (c.value) { ui.filtro = 'tutte'; location.hash = '#prenotazioni'; } return; }
    else if (c.value && ui.filtro !== 'tutte') { ui.filtro = 'tutte'; render(); return; }
    const tb = $('#pren-body'); if (tb) tb.innerHTML = prenRighe(); return;
  }
  suCampo(e, false);
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset && t.dataset.alg) { (ui.alg.bozza[t.dataset.sid] || (ui.alg.bozza[t.dataset.sid] = {}))[t.dataset.alg] = t.value; return; }
  if (t.dataset && t.dataset.pw) return;
  if (t.dataset && t.dataset.mag) { magCampo(t, true); return; }
  if (t.id === 'sch-str') { ui.sch.str = t.value; render(); return; }
  if (t.id === 'risp-pren' || t.id === 'risp-str') { ui.risp[t.id === 'risp-pren' ? 'pren' : 'str'] = t.value; render(); return; }
  if (t.id === 'sch-data') { if (t.value) ui.sch.data = t.value; render(); return; }
  if (t.id === 'tab-file') { const fs = Array.from(t.files || []); t.value = ''; await importaTabelle(fs); return; }
  if (t.dataset && t.dataset.mese != null) {
    const cur = { ...(S.d.impostazioni.generale || {}) }, mesi = Array.from({ length: 12 }, (_, i) => Number((cur.mesi || [])[i]) || 0);
    mesi[Number(t.dataset.mese)] = Number(String(t.value).replace(',', '.')) || 0; cur.mesi = mesi;
    await salva('impostazioni', 'generale', cur); return;
  }
  if (t.dataset && t.dataset.edit) {
    const [c, id, f] = t.dataset.edit.split(':'), cur = { ...(S.d[c][id] || {}) };
    cur[f] = t.type === 'checkbox' ? t.checked : t.dataset.type === 'num' ? (Number(String(t.value).replace(',', '.')) || 0) : t.value.trim();
    if (f === 'nome' && !cur[f] && !(c === 'impostazioni' && id === 'posta')) { toast('Il nome non può essere vuoto.'); render(); return; }   /* il nome che vede la lavanderia è facoltativo */
    if ((f === 'icalBooking' || f === 'icalAirbnb') && cur[f] && !G.linkValido(cur[f], f === 'icalBooking' ? 'booking' : 'airbnb')) { toast('Questo non sembra un link calendario di ' + (f === 'icalBooking' ? 'Booking' : 'Airbnb') + '.'); render(); return; }
    /* Il limite di risposte al giorno protegge dalla spesa: un campo vuoto, uno zero o un numero scritto male non si salvano. */
    if (c === 'impostazioni' && id === 'assistente' && f === 'maxGiorno') {
      const v = String(t.value).trim(), n = Number(v);   /* solo cifre: «1.000» scritto all'italiana varrebbe 1 */
      if (!/^\d+$/.test(v) || n < 1 || n > 2000) { toast('Scrivi il numero senza punti né virgole, da 1 a 2000.'); render(); return; }
      cur[f] = n;
    }
    /* Le schede dell'assistente si scrivono un campo alla volta, partendo da quello che c'è nel database (vedi astScrivi). */
    if (c === 'impostazioni' && (id === 'assistente' || (id.startsWith('ospiti-') && (f === 'chatWifi' || f === 'chatNote')))) { await astScrivi(id, { [f]: cur[f] }); return; }
    /* Gli indirizzi dell'email per gli ordini: un campo alla volta, partendo dal database. Anche un indirizzo che non va si tiene (non si perde
       quello che è stato scritto): il riquadro lo dice sotto il campo, e finché non va l'ordine non parte con l'email. */
    if (c === 'impostazioni' && id === 'posta') { await astScrivi(id, { [f]: cur[f] }); chiediRender(); return; }   /* chiediRender: chi sta già scrivendo nel campo dopo non perde niente */
    await salva(c, id, cur); return;
  }
  suCampo(e, true);
});
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'dlg-form' && draft) salvaPren(); else if (e.target.id === 'mag-form') magSalva(); else if (e.target.id === 'acc-form') suAccesso(ui.accesso === 'nuova' ? 'nuova' : ui.accesso === 'link' ? 'link' : 'entra'); });
/* Nei fogli con una riga per articolo (l'ordine alla lavanderia, un arrivo) Invio conferma solo il numero che si sta scrivendo:
   segnare l'ordine come mandato o come arrivato si fa con il pulsante, mai per sbaglio dalla tastiera. */
/* Invio nei fogli del magazzino. Nelle righe di un ordine o di un arrivo chiude la tastiera e basta. In un articolo nuovo porta al campo dopo:
   il foglio parte con dei valori di partenza (prodotto, uno a ogni cambio) e salvarlo appena scritto il nome sarebbe un errore. */
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || !e.target.closest) return;
  if (e.target.closest('.mg-qr')) { e.preventDefault(); e.target.blur(); return; }
  const f = ui.mag.foglio;
  /* Anche sulle caselle di «Dove si usa»: sul computer, dopo un clic, Invio su una casella farebbe partire il salvataggio. */
  if (f && f.tipo === 'articolo' && !f.id && e.target.matches('#mag-form input')) {
    e.preventDefault();
    const campi = [...document.querySelectorAll('#mag-form input, #mag-form select')].filter(x => x.offsetParent !== null), dopo = campi[campi.indexOf(e.target) + 1];
    if (dopo) dopo.focus(); else e.target.blur();
  }
});
/* Esc chiude con lo stesso movimento del pulsante. */
$('#dlg').addEventListener('cancel', e => { e.preventDefault(); chiudiDlg(); });
/* L'evento di chiusura arriva un attimo dopo la chiusura: se nel frattempo si è già aperta un'altra finestra, non va svuotata. */
$('#dlg').addEventListener('close', () => { if ($('#dlg').open) return; draft = null; draftBase = null; ui.prezzi.aperto = null; ui.mag.foglio = null; ui.ast.aperta = ''; ui.ast.disegnata = ''; riempiDlg(''); });
window.addEventListener('hashchange', () => {
  /* Uscendo dalle Impostazioni, quello che era stato scritto nei campi di Alloggiati Web senza salvarlo si dimentica. */
  if (vistaCorrente() !== 'impostazioni') { ui.alg.bozza = {}; ui.pw = { a: '', b: '' }; ui.ast.chiave = ''; ui.ast.esito = null; ui.posta.chiave = ''; ui.posta.esito = null; }
  if (vistaCorrente() !== 'risposte') ui.ast.nota = null;
  /* La chiave può essere stata scritta o tolta da un altro dispositivo: entrando dove serve saperlo, lo si richiede al database. */
  if (vistaCorrente() === 'impostazioni' || vistaCorrente() === 'risposte') leggiAssistente();
  if (vistaCorrente() === 'impostazioni' || vistaCorrente() === 'magazzino') leggiPosta();
  inSospeso = false; ui.anima = true; render(); $('#main').scrollTop = 0;
});
$('#main').addEventListener('scroll', () => { $('#main').classList.toggle('giu', $('#main').scrollTop > 6); }, { passive: true });
/* Cambiando la larghezza della finestra le voci cambiano misura: i segni della voce scelta (menu e selettori) le seguono. */
window.addEventListener('resize', () => { segnaNav(); segnaSeg(true); });
/* Quando arriva il carattere dell'app le scritte cambiano di poco larghezza: i segni si rimettono al loro posto. */
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { segnaNav(); segnaSeg(true); });
/* L'app che mostra la pagina scrive data-theme sulla radice: lo ascolto solo quando l'aspetto scelto è Automatico. */
function applicaTema() {
  const r = document.documentElement, host = r.dataset.theme;
  const chiaro = ui.tema === 'light' || (ui.tema === 'auto' && (host === 'light' || (host !== 'dark' && !matchMedia('(prefers-color-scheme: dark)').matches)));
  if (chiaro) r.dataset.aspetto = 'chiaro'; else delete r.dataset.aspetto;
}
new MutationObserver(applicaTema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applicaTema);
applicaTema();
avvia();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
