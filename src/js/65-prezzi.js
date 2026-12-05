/* ----- Prezzi ----- */
function vPrezzi() {
  const oggi = G.todayStr(), im = imp(), eventi = arr('eventi').sort((a, b) => String(a.dal).localeCompare(String(b.dal))), unita = unitaAttive();
  const giorni = Array.from({ length: 14 }, (_, i) => G.addDays(oggi, i));
  const griglia = unita.map(u => giorni.map(g => G.prezzoNotte(u, g, im, eventi, oggi))), piatti = griglia.flat().filter(Boolean), minP = Math.min(...piatti), maxP = Math.max(...piatti);
  const caldo = p => p && maxP > minP ? ` style="background:color-mix(in srgb,var(--arancio) ${Math.round((p - minP) / (maxP - minP) * 30)}%,transparent)"` : '';
  return { t: 'Prezzi', s: 'Il listino che il gestionale usa per preventivi e planning',
    h: `<div class="avviso info">${icona('globo')}<span>Questo è il listino del gestionale. I prezzi su Booking e Airbnb restano quelli caricati sui portali finché non colleghiamo il channel manager.</span></div>
  <div class="cols">
  ${card({ ico: 'prezzi', t: 'Prezzo base a notte', s: 'Il punto di partenza di ogni unità', flush: true, h: `<div class="scroll-x"><table class="tbl"><thead><tr><th>Unità</th><th class="solo-largo">Struttura</th><th class="r">Euro a notte</th></tr></thead><tbody>
    ${unita.map(u => `<tr><td><b>${esc(u.nome)}</b></td><td class="muted solo-largo">${esc((S.d.strutture[u.strutturaId] || {}).nome || '')}</td><td class="r stretta"><input type="number" min="0" step="1" inputmode="decimal" aria-label="Prezzo base ${esc(u.nome)}" data-edit="unita:${esc(u.id)}:prezzoBase" data-type="num" value="${Number(u.prezzoBase) || ''}" placeholder="0"></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nessuna unità attiva.</td></tr>'}</tbody></table></div>` })}
  ${card({ ico: 'impostazioni', t: 'Regole', s: 'Come cambia il prezzo da solo', h: `<div class="grid">
    <div class="f"><label for="r-we">Venerdì e sabato, variazione %</label><input id="r-we" type="number" step="1" data-edit="impostazioni:generale:weekendPerc" data-type="num" value="${Number(im.weekendPerc) || 0}"></div>
    <div class="f"><label for="r-ag">Date lontane: oltre quanti giorni</label><input id="r-ag" type="number" min="0" step="1" data-edit="impostazioni:generale:anticipoGiorni" data-type="num" value="${Number(im.anticipoGiorni) || 0}"></div>
    <div class="f"><label for="r-ap">Date lontane, variazione %</label><input id="r-ap" type="number" step="1" data-edit="impostazioni:generale:anticipoPerc" data-type="num" value="${Number(im.anticipoPerc) || 0}"></div></div>
    <p class="muted small">Esempio: 20 nella terza casella alza del 20% le notti più lontane della soglia. Avvicinandosi alla data il prezzo torna al listino.</p>` })}
  </div>
  ${card({ ico: 'planning', tono: 'brass', t: 'Periodi ed eventi', s: 'Alta stagione, fiere, opere in Arena, mercatini. Se due periodi si sovrappongono vale l\'aumento più alto', flush: true, h: `
    <div class="scroll-x"><table class="tbl"><thead><tr><th>Nome</th><th>Dal</th><th>Al</th><th class="r">Variazione</th><th></th></tr></thead><tbody>
    ${eventi.map(e => `<tr><td><b>${esc(e.nome)}</b></td><td>${G.itDate(e.dal)}</td><td>${G.itDate(e.al)}</td><td class="r">${Number(e.perc) > 0 ? '+' : ''}${Number(e.perc) || 0}%</td><td class="r"><button class="btn sm danger" data-act="elimina" data-coll="eventi" data-id="${esc(e.id)}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nessun periodo inserito.</td></tr>'}</tbody></table></div>
    <div class="card-b" style="border-top:1px solid var(--line)"><div class="grid"><div class="f"><label for="ev-nome">Nome</label><input id="ev-nome" placeholder="Per esempio Vinitaly"></div><div class="f"><label for="ev-dal">Dal</label><input id="ev-dal" type="date"></div><div class="f"><label for="ev-al">Al</label><input id="ev-al" type="date"></div><div class="f"><label for="ev-perc">Variazione %</label><input id="ev-perc" type="number" step="1" placeholder="Per esempio 40"></div></div>
    <div><button class="btn" data-act="ev-add">${icona('plus')}Aggiungi periodo</button></div></div>` })}
  ${card({ ico: 'trend', t: 'Prossime 14 notti', s: 'Più il colore è carico, più la notte è cara. Il trattino indica un\'unità senza prezzo base', flush: true, h: `<div class="scroll-x"><table class="tbl"><thead><tr><th>Unità</th>${giorni.map(g => `<th class="r">${esc(dataBreve(g))}</th>`).join('')}</tr></thead><tbody>
    ${unita.map((u, r) => `<tr><td><b>${esc(u.nome)}</b></td>${griglia[r].map(p => `<td class="r"${caldo(p)}>${p ? p : '<span class="muted">–</span>'}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="15" class="muted">Nessuna unità attiva.</td></tr>'}</tbody></table></div>` })}` };
}

