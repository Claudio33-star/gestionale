/* ----- Scheda prenotazione ----- */
function apriPren(id, preset) {
  const oggi = G.todayStr();
  if (id && S.d.prenotazioni[id]) draft = { ...clona(S.d.prenotazioni[id]), id };
  else {
    const u = (preset && preset.unitaId) || (unitaOrd().find(x => x.attiva !== false) || {}).id || '';
    const a = (preset && preset.arrivo) || oggi;
    draft = { id: '', unitaId: u, arrivo: a, partenza: G.addDays(a, 1), stato: 'confermata', canale: 'diretto', referente: '', telefono: '', email: '', adulti: 2, bambini: 0, totale: '', pagato: false, note: '', ospiti: [] };
  }
  if (!Array.isArray(draft.ospiti)) draft.ospiti = [];
  /* Com'era la prenotazione quando la scheda si è aperta: serve a capire che cosa è stato cambiato qui e che cosa altrove (vedi allineaDraft). */
  draftBase = draft.id ? clona(draft) : null;
  ui.ck.lingua = linguaOspite(draft); ui.ck.esito = null;
  draftAperti = new Set(); ui.conferma = ''; prenSparita = '';
  riempiDlg(dlgHtml());
  aggiornaCalcoli();
  dlgMostra();
  $('.dlg-b').scrollTop = 0;
  if (!draft.id || (draft.sync && draft.sync.daCompletare)) { const r = $('#b-ref'); r.focus(); r.select(); }
}
/* La finestra esce con un movimento breve, poi si chiude davvero. Se nel frattempo se ne apre un'altra, l'uscita si annulla (dlgMostra). */
let dlgEsce = 0;
function dlgMostra() { const d = $('#dlg'); clearTimeout(dlgEsce); dlgEsce = 0; d.classList.remove('esce'); if (!d.open) d.showModal(); }
function chiudiDlg() {
  draft = null; draftBase = null;
  const d = $('#dlg'); if (!d.open || dlgEsce) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { d.close(); return; }
  d.classList.add('esce');
  dlgEsce = setTimeout(() => { dlgEsce = 0; d.classList.remove('esce'); if (d.open) d.close(); }, 170);
}
/* Mentre la scheda è aperta, la stessa prenotazione può cambiare nell'archivio: gli ospiti compilano il check-in online, il server segna l'invio
   alla Polizia, qualcuno la modifica da un altro dispositivo. I campi che qui non sono stati toccati prendono il valore nuovo; quelli che si
   stanno scrivendo restano. Fanno eccezione gli ospiti appena compilati dal check-in online: vincono loro, perché sono i dati scritti dagli ospiti. */
function allineaDraft(nuovo) {
  if (!draft || !draftBase) return;
  if (!Array.isArray(nuovo.ospiti)) nuovo = { ...nuovo, ospiti: [] };
  const compilato = ((nuovo.checkin || {}).compilato || '') !== ((draftBase.checkin || {}).compilato || ''), cambiati = [];
  for (const k of new Set(Object.keys(nuovo).concat(Object.keys(draftBase)))) {
    if (k === 'id' || stesso(nuovo[k], draftBase[k])) continue;
    if (!stesso(draft[k], draftBase[k]) && !(k === 'ospiti' && compilato)) continue;
    if (stesso(draft[k], nuovo[k])) continue;
    if (nuovo[k] === undefined) delete draft[k]; else draft[k] = clona(nuovo[k]);
    cambiati.push(k);
  }
  draftBase = { ...clona(nuovo), id: draft.id };
  if (!cambiati.length || !$('#dlg').open || !$('#dlg-form')) return;
  if (!Array.isArray(draft.ospiti)) draft.ospiti = [];
  if (cambiati.includes('ospiti')) { draftAperti = new Set(); $('#dlg-ospiti').innerHTML = ospitiHtml(); }
  for (const k of cambiati) { const el = document.querySelector('#dlg [data-b="' + k + '"]'); if (el && el !== document.activeElement) { if (el.type === 'checkbox') el.checked = !!draft[k]; else el.value = draft[k] == null ? '' : draft[k]; } }
  aggiornaCalcoli(); aggiornaBlocchi();
  if (compilato && cambiati.includes('ospiti')) toast('Gli ospiti hanno appena compilato il check-in online.');
}
function campo(label, id, inner) { return `<div class="f"><label for="${id}">${label}</label>${inner}</div>`; }
function avatarDlg() {
  const b = draft;
  if (!String(b.referente || '').trim() && !(b.sync && b.sync.daCompletare)) return `<span class="av lg ch-${esc(CANALI[b.canale] ? b.canale : 'altro')}" aria-hidden="true">${icona('utenti')}</span>`;
  return avatar(b, 'lg');
}
function bloccoDlg(icn, titolo, corpo) { return `<div class="blocco"><h3>${ico(icn)}${titolo}</h3>${corpo}</div>`; }
function dlgHtml() {
  const b = draft, strutture = struttureOrd(), unita = unitaOrd();
  const optU = strutture.map(s => { const us = unita.filter(u => u.strutturaId === s.id && (u.attiva !== false || u.id === b.unitaId)); return us.length ? `<optgroup label="${esc(s.nome)}">${us.map(u => `<option value="${esc(u.id)}"${u.id === b.unitaId ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</optgroup>` : ''; }).join('');
  const sel = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('');
  return `<form id="dlg-form" novalidate>
  <div class="dlg-h">
    <div class="dlg-h-top"><span id="dlg-av"></span><div><h2 id="dlg-t"></h2><div class="tools" id="dlg-chips"></div></div><button type="button" class="btn icona" data-act="dlg-chiudi" aria-label="Chiudi">${icona('chiudi')}</button></div>
    <div class="riepilogo"><div><small>Date</small><b id="r-date"></b></div><div><small>Notti</small><b id="r-notti"></b></div><div><small>Ospiti</small><b id="r-ospiti"></b></div><div><small>Totale</small><b id="r-tot"></b></div></div>
  </div>
  <div class="dlg-b">
    ${b.sync && b.sync.daCompletare ? `<div class="avviso">${icona('allerta')}<span>Arrivata dal calendario di ${esc(CANALI[b.sync.canale] || 'un portale')}, che porta solo le date. Scrivi il nome, gli ospiti e l'importo, poi salva.</span></div>` : ''}
    ${bloccoDlg('utenti', 'Chi prenota', `<div class="grid due">
      <div class="f tutta"><label for="b-ref">Nome e cognome</label><input id="b-ref" data-b="referente" value="${esc(b.referente)}" autocomplete="off"></div>
      ${campo('Telefono', 'b-tel', `<input id="b-tel" type="tel" data-b="telefono" value="${esc(b.telefono)}" autocomplete="off">`)}
      ${campo('Email', 'b-mail', `<input id="b-mail" type="email" data-b="email" value="${esc(b.email)}" autocomplete="off">`)}
    </div>`)}
    ${bloccoDlg('planning', 'Soggiorno', `<div class="grid">
      <div class="f tutta"><label for="b-unita">Unità</label><select id="b-unita" data-b="unitaId">${optU}</select></div>
      ${campo('Arrivo', 'b-arrivo', `<input id="b-arrivo" type="date" data-b="arrivo" value="${esc(b.arrivo)}">`)}
      ${campo('Partenza', 'b-partenza', `<input id="b-partenza" type="date" data-b="partenza" value="${esc(b.partenza)}">`)}
      ${campo('Stato', 'b-stato', `<select id="b-stato" data-b="stato">${sel(STATI, b.stato)}</select>`)}
      ${campo('Adulti', 'b-ad', `<input id="b-ad" type="number" min="0" step="1" data-b="adulti" value="${esc(b.adulti)}">`)}
      ${campo('Bambini esenti dalla tassa', 'b-ba', `<input id="b-ba" type="number" min="0" step="1" data-b="bambini" value="${esc(b.bambini)}">`)}
      ${campo('Canale', 'b-canale', `<select id="b-canale" data-b="canale">${sel(CANALI, b.canale)}</select>`)}
    </div><p id="dlg-notti" role="alert"></p>`)}
    ${bloccoDlg('euro', 'Importi', `<div class="tools" style="align-items:flex-end">
      <div class="f" style="flex:1 1 170px"><label for="b-tot">Totale del soggiorno, euro</label><input id="b-tot" type="number" min="0" step="1" inputmode="decimal" data-b="totale" value="${esc(b.totale)}"></div>
      <button type="button" class="btn" data-act="calcola">Calcola dal listino</button>
      <label class="check" style="min-height:40px;padding:0 6px"><input type="checkbox" data-b="pagato" ${b.pagato ? 'checked' : ''}> Già saldato</label>
    </div><p class="small muted" id="dlg-tassa"></p>`)}
    ${bloccoDlg('nota', 'Note', `<textarea id="b-note" rows="2" data-b="note" aria-label="Note" placeholder="Orario di arrivo, richieste, accordi presi">${esc(b.note)}</textarea>`)}
    ${bloccoDlg('telefono', 'Check-in online', `<div id="dlg-checkin" class="blocco">${checkinHtml()}</div>`)}
    ${bloccoDlg('schedine', 'Ospiti per le schedine', `<div id="dlg-ospiti">${ospitiHtml()}</div>`)}
    ${bloccoDlg('invia', 'Schedine alla Polizia', `<div id="dlg-invio" class="blocco">${invioHtml()}</div>`)}
  </div>
  <div class="dlg-f"><p id="dlg-err" role="alert"></p><div>${b.id ? '<button type="button" class="btn danger" data-act="dlg-elimina">Elimina</button>' : '<button type="button" class="testo-link" data-act="dlg-chiudi-date" title="Non è una prenotazione: la camera non si vende in queste date">Chiudi queste date</button>'}</div>
    <div class="tools"><button type="button" class="btn" data-act="dlg-chiudi">Annulla</button><button type="submit" class="btn primary"><span class="t-lunga">Salva prenotazione</span><span class="t-corta">Salva</span></button></div></div></form>`;
}
function pickHtml(label, tab, i, f, v) {
  v = v || {}; const id = 'o' + i + '-' + f, txt = v.d ? v.d + (v.p ? ' (' + v.p + ')' : '') : '', ok = /^\d{9}$/.test(v.c || '');
  return campo(label, id, `<span class="pick"><input id="${id}" autocomplete="off" data-pick="${tab}" data-g="${i}" data-f="${f}" value="${esc(txt)}" class="${ok ? 'cod-ok' : ''}" placeholder="${(T[tab] || []).length ? 'Scrivi e scegli' : 'Servono le tabelle'}"><span class="sugg" hidden></span></span>`);
}
function ospPill(o) { if (draft.schedineInviate) return pill('Inviata', 'ok'); const r = G.schedinaRiga(o, draft.arrivo || G.todayStr(), 1, codItalia()); return r.ok ? pill('Completa', 'ok') : pill(r.errori.length === 1 ? 'Manca 1 dato' : 'Mancano ' + r.errori.length + ' dati', 'bad'); }
function ospHtml(o, i) {
  const capo = G.CAPI.includes(o.tipo), it = o.natoItalia !== false, nome = ((o.cognome || '') + ' ' + (o.nome || '')).trim() || 'Nuovo ospite';
  const sel = (ob, v) => Object.entries(ob).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('');
  const docs = T.documenti.map(r => `<option value="${esc(r[0])}"${r[0] === o.docTipo ? ' selected' : ''}>${esc(r[1])}</option>`).join('');
  return `<details class="osp" data-i="${i}" ${draftAperti.has(i) ? 'open' : ''}><summary><span>${esc(nome)} <span class="muted small" style="font-weight:400">${esc(TIPI[o.tipo] || '')}</span></span><span id="osp-p-${i}">${ospPill(o)}</span></summary>
    <div class="grid">
      ${campo('Tipo', `o${i}-tipo`, `<select id="o${i}-tipo" data-g="${i}" data-f="tipo">${sel(TIPI, o.tipo)}</select>`)}
      ${campo('Cognome', `o${i}-cognome`, `<input id="o${i}-cognome" data-g="${i}" data-f="cognome" value="${esc(o.cognome)}" autocomplete="off">`)}
      ${campo('Nome', `o${i}-nome`, `<input id="o${i}-nome" data-g="${i}" data-f="nome" value="${esc(o.nome)}" autocomplete="off">`)}
      ${campo('Sesso', `o${i}-sesso`, `<select id="o${i}-sesso" data-g="${i}" data-f="sesso"><option value="">Scegli</option>${sel({ '1': 'Maschio', '2': 'Femmina' }, o.sesso)}</select>`)}
      ${campo('Data di nascita', `o${i}-nascita`, `<input id="o${i}-nascita" type="date" data-g="${i}" data-f="nascita" value="${esc(o.nascita)}">`)}
      <div class="f"><label>&nbsp;</label><label class="check" style="min-height:38px"><input type="checkbox" data-g="${i}" data-f="natoItalia" ${it ? 'checked' : ''}> Nato in Italia</label></div>
      ${it ? pickHtml('Comune di nascita', 'comuni', i, 'comuneNascita', o.comuneNascita) : pickHtml('Stato di nascita', 'stati', i, 'statoNascita', o.statoNascita)}
      ${pickHtml('Cittadinanza', 'stati', i, 'cittadinanza', o.cittadinanza)}
      ${capo ? campo('Tipo di documento', `o${i}-docTipo`, `<select id="o${i}-docTipo" data-g="${i}" data-f="docTipo"><option value="">${T.documenti.length ? 'Scegli' : 'Servono le tabelle dei codici'}</option>${docs}</select>`)
        + campo('Numero del documento', `o${i}-docNumero`, `<input id="o${i}-docNumero" data-g="${i}" data-f="docNumero" value="${esc(o.docNumero)}" autocomplete="off">`)
        + pickHtml('Rilasciato da', 'luoghi', i, 'docLuogo', o.docLuogo) : ''}
    </div>
    <div style="margin-top:12px"><button type="button" class="btn sm danger" data-act="osp-del" data-i="${i}">Rimuovi ospite</button></div></details>`;
}
function ospitiHtml() {
  const att = persone(draft);
  return `<div class="blocco">${draft.ospiti.map(ospHtml).join('') || '<p class="vuoto">Nessun ospite inserito. Servono i dati di tutte le persone che dormono, bambini compresi.</p>'}
    <div class="tools"><button type="button" class="btn" data-act="osp-add">${icona('plus')}Aggiungi ospite</button><span class="muted small">${draft.ospiti.length} di ${att} inseriti. Familiari e membri di un gruppo non hanno bisogno del documento.</span></div></div>`;
}
function aggiornaCalcoli() {
  if (!draft) return;
  const n = draft.arrivo && draft.partenza ? G.diffDays(draft.arrivo, draft.partenza) : 0, ok = n > 0;
  const t = G.tassa({ ...draft, partenza: draft.partenza || draft.arrivo }, strutturaDi(draft.unitaId), imp());
  const metti = (s, v) => { const el = $(s); if (el) el.textContent = v; };
  metti('#dlg-t', String(draft.referente || '').trim() || (draft.id ? 'Prenotazione' : 'Nuova prenotazione'));
  const av = $('#dlg-av'), ch = $('#dlg-chips');
  if (av) av.innerHTML = avatarDlg();
  if (ch) ch.innerHTML = canale(draft.canale) + (draft.id ? statoPren(draft) : pill('Nuova', 'brass')) + `<span class="muted small">${esc(nomeUnita(draft.unitaId))}</span>`;
  metti('#r-date', ok ? intervallo(draft.arrivo, draft.partenza) : '–');
  metti('#r-notti', ok ? String(n) : '–');
  metti('#r-ospiti', String(persone(draft)));
  metti('#r-tot', Number(draft.totale) ? eur(draft.totale) : '–');
  metti('#dlg-notti', ok ? '' : 'La partenza deve essere dopo l\'arrivo.');
  metti('#dlg-tassa', (strutturaDi(draft.unitaId) || {}).tassa ? 'Tassa di soggiorno da incassare: ' + EUR2.format(t) + '.' : 'Tassa di soggiorno non calcolata: imposta la tariffa della struttura in Impostazioni.');
}
function mostraSugg(input) {
  const tab = T[input.dataset.pick] || [], box = input.parentElement.querySelector('.sugg');
  if (!G.normNome(input.value) || !tab.length) { box.hidden = true; return; }
  /* Quali luoghi proporre, e in che ordine, lo decide G.suggerisciLuoghi: è la stessa regola della pagina per gli ospiti. */
  const campo = input.dataset.f, o = (draft && draft.ospiti[Number(input.dataset.g)]) || {}, nascita = campo === 'comuneNascita' || campo === 'statoNascita';
  const res = G.suggerisciLuoghi(tab, input.value, campo, o.nascita || '', G.todayStr());
  const nota = r => r[3] ? `<span class="nota">${nascita ? 'Nati entro il ' : 'Cessato il '}${esc(G.itDate(r[3]))}</span>` : '';
  box.innerHTML = res.map(r => `<button type="button" data-c="${esc(r[0])}" data-d="${esc(r[1])}" data-p="${esc(r[2] || '')}" data-x="${esc(r[3] || '')}">${esc(r[1])}${r[2] ? ' (' + esc(r[2]) + ')' : ''}${nota(r)}</button>`).join('') || '<div>Nessun risultato</div>';
  box.hidden = false;
}
function suCampo(e, cambio) {
  const t = e.target;
  if (!draft || !t.closest || !t.closest('#dlg')) return;
  if (t.dataset.b) {
    draft[t.dataset.b] = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? '' : Number(t.value)) : t.value;
    aggiornaCalcoli();
    if (cambio && (t.dataset.b === 'adulti' || t.dataset.b === 'bambini')) $('#dlg-ospiti').innerHTML = ospitiHtml();
    /* Stato, date, nome e telefono cambiano anche l'invito al check-in e quello che si può inviare. */
    if (cambio && ['stato', 'arrivo', 'partenza', 'unitaId', 'referente', 'telefono'].includes(t.dataset.b)) aggiornaBlocchi();
    return;
  }
  if (t.dataset.g == null || !t.dataset.f) return;
  const i = Number(t.dataset.g), o = draft.ospiti[i], f = t.dataset.f; if (!o) return;
  if (t.dataset.pick) { if (cambio) return; o[f] = { c: '', d: t.value, p: '' }; t.classList.remove('cod-ok'); mostraSugg(t); }
  else if (t.type === 'checkbox') o[f] = t.checked;
  else o[f] = t.value;
  if (cambio && (f === 'tipo' || f === 'natoItalia')) { draftAperti.add(i); $('#dlg-ospiti').innerHTML = ospitiHtml(); aggiornaInvio(); return; }
  const pl = $('#osp-p-' + i); if (pl) pl.innerHTML = ospPill(o);
  aggiornaInvio();
}
/* Salva la prenotazione della scheda. Con restaAperta la scheda non si chiude (serve prima dell'invio alla Polizia). Dice se è riuscito. */
let prenSparita = '';
async function salvaPren(restaAperta) {
  /* Prima di scrivere si rilegge: se nel frattempo è cambiata nel database, la scheda si allinea e non si perde niente.
     Se nel frattempo è stata eliminata da un altro dispositivo, lo si dice: la si rimette solo con un secondo tocco. */
  const b0 = draft, id0 = b0 && b0.id;
  if (id0) {
    const r = await rileggi('prenotazioni', id0);
    /* Con la rete lenta, durante la rilettura la scheda può essere stata chiusa, o al suo posto se ne è aperta un'altra:
       allora non si scrive niente, né quella di prima né quella nuova, e l'avviso non finisce sulla scheda sbagliata. */
    if (draft !== b0) { toast('Non ho salvato: nel frattempo la scheda è stata chiusa.'); return false; }
    if (r === 'sparita' && prenSparita !== id0) {
      prenSparita = id0;
      $('#dlg-err').textContent = 'Questa prenotazione è stata eliminata da un altro dispositivo. Per rimetterla, premi di nuovo «Salva».';
      return false;
    }
  }
  if (!draft) return false;
  const b = draft, err = [];
  if (!b.unitaId) err.push('Scegli l\'unità.');
  if (!b.arrivo || !b.partenza || b.partenza <= b.arrivo) err.push('La partenza deve essere dopo l\'arrivo.');
  if (!String(b.referente || '').trim()) err.push('Scrivi il nome di chi prenota.');
  if (!err.length && b.stato !== 'cancellata') { const c = G.conflitto(b, arr('prenotazioni')); if (c) err.push('L\'unità è già occupata da ' + (c.referente || 'un\'altra prenotazione') + ' dal ' + G.itDate(c.arrivo) + ' al ' + G.itDate(c.partenza) + '.'); }
  if (err.length) { $('#dlg-err').textContent = err.join(' '); return false; }
  $('#dlg-err').textContent = '';
  const id = b.id || nuovoId('prenotazioni'), doc = clona(b);
  delete doc.id;
  doc.referente = String(doc.referente).trim(); doc.adulti = Number(doc.adulti) || 0; doc.bambini = Number(doc.bambini) || 0; doc.totale = Number(doc.totale) || 0;
  if (!doc.creato) doc.creato = new Date().toISOString();
  if (doc.sync) doc.sync.daCompletare = false;
  if (!await salva('prenotazioni', id, doc)) return false;
  /* Rimessa (o salvata): se un altro dispositivo la elimina di nuovo, il primo «Salva» lo torna a dire. */
  prenSparita = '';
  if (!restaAperta) { chiudiDlg(); toast('Prenotazione salvata.'); return true; }
  if (draft && !draft.id) { draft.id = id; draftBase = { ...clona(doc), id }; }
  return true;
}

