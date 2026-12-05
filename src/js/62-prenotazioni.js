/* ----- Prenotazioni ----- */
function filtroPren(k, tutte, oggi) {
  if (k === 'prossime') return tutte.filter(p => p.stato !== 'cancellata' && p.partenza >= oggi);
  if (k === 'dacompletare') return tutte.filter(p => p.stato !== 'cancellata' && p.sync && p.sync.daCompletare && p.partenza >= oggi);
  if (k === 'passate') return tutte.filter(p => p.stato !== 'cancellata' && p.partenza < oggi);
  if (k === 'cancellate') return tutte.filter(p => p.stato === 'cancellata');
  return tutte;
}
function prenFiltrate() {
  const q = ui.cerca.trim().toLowerCase();
  let a = filtroPren(ui.filtro, arr('prenotazioni'), G.todayStr());
  if (q) a = a.filter(p => (String(p.referente || '') + ' ' + nomeUnita(p.unitaId) + ' ' + String(p.note || '')).toLowerCase().includes(q));
  return a.sort((x, y) => ui.filtro === 'passate' ? y.arrivo.localeCompare(x.arrivo) : x.arrivo.localeCompare(y.arrivo));
}
function prenRighe() {
  const a = prenFiltrate();
  if (!a.length) return vuotoG('prenotazioni', 'Nessuna prenotazione in questo elenco', ui.cerca ? 'Prova con un altro nome.' : 'Cambia filtro oppure creane una nuova.');
  const perMese = {}; a.forEach(p => { const m = p.arrivo.slice(0, 7); perMese[m] = (perMese[m] || 0) + 1; });
  let prec = '';
  return a.map(p => { const m = p.arrivo.slice(0, 7), testa = m === prec ? '' : `<div class="pr-mese"><span>${MESI_L[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</span><span>${plur(perMese[m], 'prenotazione', 'prenotazioni')}</span></div>`; prec = m; return testa + `<button class="pr" data-act="apri" data-id="${esc(p.id)}">
    <span class="pr-chi chi">${avatar(p)}<span><b>${esc(nomeP(p))}</b><small>${esc(nomeUnita(p.unitaId))}</small></span></span>
    <span class="pr-date"><b>${esc(intervallo(p.arrivo, p.partenza))}</b><small>${plur(notti(p), 'notte', 'notti')}</small></span>
    <span class="pr-can">${canale(p.canale)}</span><span class="pr-osp small">${persone(p) ? plur(persone(p), 'ospite', 'ospiti') : '<span class="muted">–</span>'}</span><span class="pr-tot">${Number(p.totale) ? eur(p.totale) : '<span class="muted">–</span>'}</span>
    <span class="pr-st">${statoPren(p)}</span></button>`; }).join('');
}
function vPrenotazioni() {
  const oggi = G.todayStr(), tutte = arr('prenotazioni');
  const opz = [['prossime', 'In corso e future'], ['dacompletare', 'Da completare'], ['passate', 'Passate'], ['cancellate', 'Cancellate'], ['tutte', 'Tutte']];
  return { t: 'Prenotazioni', s: plur(tutte.length, 'prenotazione in archivio', 'prenotazioni in archivio'),
    h: `<div class="tools"><div class="seg" role="group" aria-label="Quali prenotazioni mostrare">${opz.map(([k, l]) => `<button data-act="filtro" data-v="${k}" aria-pressed="${ui.filtro === k}">${l}<span class="seg-n">${filtroPren(k, tutte, oggi).length}</span></button>`).join('')}</div><span class="spazio"></span>
    <label class="cerca locale"><svg class="ic s" viewBox="0 0 24 24" aria-hidden="true">${ICONE.cerca}</svg><input id="cerca" type="search" placeholder="Cerca per nome o unità" value="${esc(ui.cerca)}" aria-label="Cerca per nome o unità"></label></div>
  <div class="elenco"><div class="pr-testa"><span>Ospite</span><span>Date</span><span>Canale</span><span class="t-osp">Ospiti</span><span class="r">Totale</span><span class="r">Stato</span></div><div id="pren-body">${prenRighe()}</div></div>` };
}

