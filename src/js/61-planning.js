/* ----- Planning ----- */
function vPlanning() {
  const oggi = G.todayStr(), compatto = ui.planZoom === 'c', start = ui.planStart, n = compatto ? 62 : 35, L = listino(), eventi = L.eventi;
  const giorni = Array.from({ length: n }, (_, i) => G.addDays(start, i));
  const P = prenAttive(), strutture = struttureOrd(), unita = unitaAttive(), ids = new Set(unita.map(u => u.id)), tinte = tinteUnita();
  const classiG = g => { const w = G.dow(g); return (w === 5 || w === 6 ? ' we' : '') + (g === oggi ? ' oggi' : ''); };
  const primoMese = giorni.findIndex((g, i) => i > 0 && G.toDate(g).getUTCDate() === 1);
  const mesi = giorni.map((g, i) => { const d = G.toDate(g); if (!((i === 0 && (primoMese < 0 || primoMese > 3)) || (i > 0 && d.getUTCDate() === 1))) return '';
    return `<span class="mese" style="left:calc(var(--w)*${i} + 8px)">${MESI_L[d.getUTCMonth()]} ${d.getUTCFullYear()}</span>`; }).join('');
  const testa = giorni.map(g => { const d = G.toDate(g), ev = eventi.filter(e => e.dal <= g && g <= e.al);
    return `<div class="hd${classiG(g)}${ev.length ? ' ev' : ''}"${ev.length ? ` title="${esc(ev.map(e => e.nome).join(', '))}"` : ''}><span>${GIORNI[d.getUTCDay()]}</span><b>${d.getUTCDate()}</b></div>`; }).join('');
  const rigaUnita = u => {
    const mie = P.filter(p => p.unitaId === u.id && p.arrivo < G.addDays(start, n) && p.partenza > start);
    const occ = new Set(); mie.forEach(p => { for (let g = p.arrivo; g < p.partenza; g = G.addDays(g, 1)) occ.add(g); });
    const celle = giorni.map(g => { const pr = compatto || occ.has(g) ? 0 : L.notte(u, g);
      return `<button class="cell${classiG(g)}" data-act="nuova" data-unita="${esc(u.id)}" data-data="${g}" aria-label="Nuova prenotazione, ${esc(u.nome)}, ${G.itDate(g)}">${pr ? pr : ''}</button>`; }).join('');
    const barre = mie.map(p => { const i = G.diffDays(start, p.arrivo), a = Math.max(i + .5, 0), b = Math.min(i + .5 + notti(p), n); if (b <= a) return '';
      const chiusa = G.chiusura(p), dc = !chiusa && p.sync && p.sync.daCompletare;
      if (chiusa) return `<button class="bar chiusa" style="left:calc(var(--w)*${a});width:calc(var(--w)*${b - a} - 3px)" data-act="apri" data-id="${esc(p.id)}" title="${esc('Data chiusa, ' + G.itDate(p.arrivo) + ' – ' + G.itDate(p.partenza))}"><span class="bar-ch">${icona('lucchetto')}</span><span class="bar-n">Chiusa</span></button>`;
      return `<button class="bar ch-${esc(CANALI[p.canale] ? p.canale : 'altro')}${p.stato === 'opzione' ? ' opz' : ''}${dc ? ' dc' : ''}" style="left:calc(var(--w)*${a});width:calc(var(--w)*${b - a} - 3px)" data-act="apri" data-id="${esc(p.id)}" title="${esc(nomeP(p) + ', ' + G.itDate(p.arrivo) + ' – ' + G.itDate(p.partenza) + ', ' + (CANALI[p.canale] || 'Altro') + (dc ? ', da completare' : ''))}"><span class="bar-ch">${(CANALI[p.canale] || 'Altro')[0]}</span><span class="bar-n">${esc(dc ? 'Da completare' : nomeP(p))}</span></button>`; }).join('');
    return `<div class="plan-row"><div class="plan-unit"><span class="u-m" style="${tinte[u.id]}" aria-hidden="true">${esc(monogramma(u.nome))}</span><span>${esc(u.nome)}<small>${plur(Number(u.posti) || 0, 'posto', 'posti')}</small></span></div><div class="plan-days">${celle}${barre}</div></div>`;
  };
  const corpo = strutture.map(s => { const us = unita.filter(u => u.strutturaId === s.id); return us.length ? `<div class="plan-row grp"><div class="plan-unit">${esc(s.nome)}</div></div>` + us.map(rigaUnita).join('') : ''; }).join('')
    + unita.filter(u => !S.d.strutture[u.strutturaId]).map(rigaUnita).join('');
  const occRiga = giorni.map(g => { const c = new Set(P.filter(p => ids.has(p.unitaId) && p.arrivo <= g && p.partenza > g).map(p => p.unitaId)).size;
    return `<div class="occ"${c ? ` style="background:color-mix(in srgb,var(--vivo) ${Math.round(c / unita.length * 52) + 6}%,var(--surface))"` : ''} title="${esc(dataBreve(g))}: ${c} di ${unita.length} occupate">${c || ''}</div>`; }).join('');
  const d1 = G.toDate(giorni[Math.min(3, n - 1)]), titolo = MESI_L[d1.getUTCMonth()] + ' ' + d1.getUTCFullYear();
  return { t: 'Planning', s: 'Tocca una casella libera per creare una prenotazione, una barra per aprirla',
    h: `<div class="tools"><span class="plan-t">${esc(titolo)}</span><span class="spazio"></span>
      <div class="seg zoom" role="group" aria-label="Quanti giorni mostrare"><button data-act="plan-zoom" data-v="n" aria-pressed="${!compatto}">Un mese</button><button data-act="plan-zoom" data-v="c" aria-pressed="${compatto}">Due mesi</button></div>
      <div class="gruppo-b"><button class="btn icona" data-act="plan-prev" aria-label="Due settimane prima">${icona('sx')}</button><button class="btn" data-act="plan-oggi">Oggi</button><button class="btn icona" data-act="plan-next" aria-label="Due settimane dopo">${icona('dx')}</button></div></div>
  ${unita.length ? `<div class="plan-scroll"><div class="plan" style="--days:${n}${compatto ? ';--w:30px' : ''}"><div class="plan-row testa"><div class="plan-unit"><small>Unità</small></div><div class="plan-days">${mesi}${testa}</div></div>${corpo}<div class="plan-row tot"><div class="plan-unit"><small>Occupate</small></div><div class="plan-days">${occRiga}</div></div></div></div>
  <div class="legenda">${Object.keys(CANALI).map(canale).join('')}<span class="muted small">Barra con solo il bordo: prenotazione arrivata da un portale, ancora da completare. Barra a righe: opzione non confermata. Barra grigia con il lucchetto: data chiusa.${compatto ? '' : ' Numero nella casella: prezzo di listino della notte libera.'}</span></div>`
      : `<div class="card">${vuotoG('letto', 'Non ci sono ancora unità attive', 'Aggiungi camere e appartamenti per usare il planning.', '<a class="btn sm" href="#impostazioni">Apri le impostazioni</a>')}</div>`}` };
}

