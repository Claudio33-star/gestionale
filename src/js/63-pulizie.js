/* ----- Pulizie ----- */
function vPulizie() {
  const oggi = G.todayStr(), domani = G.addDays(oggi, 1), tutti = compitiPulizia(G.addDays(oggi, -7), G.addDays(oggi, 10));
  const arretrati = tutti.filter(t => t.data < oggi && !t.p.puliziaFatta), futuri = tutti.filter(t => t.data > oggi), diOggi = tutti.filter(t => t.data === oggi), fatte = diOggi.filter(t => t.p.puliziaFatta).length;
  const perData = {}; futuri.forEach(t => { (perData[t.data] = perData[t.data] || []).push(t); });
  const cardOggi = card({ ico: 'pulizie', tono: diOggi.length && fatte === diOggi.length ? 'ok' : '', t: 'Oggi', s: maiuscola(dataLunga(oggi)), flush: true,
    az: diOggi.length ? `<span class="avanz"><b>${fatte} di ${diOggi.length}</b><span class="barra-p"><i style="width:${Math.round(fatte / diOggi.length * 100)}%"></i></span></span>` : '',
    h: diOggi.length ? `<div class="righe">${diOggi.map(rigaPulizia).join('')}</div>` : vuotoG('pulizie', 'Niente da pulire oggi', 'Le pulizie compaiono da sole nel giorno di ogni partenza.') });
  const cardPoi = futuri.length ? card({ ico: 'planning', tono: 'neutro', t: 'Prossimi giorni', s: plur(futuri.length, 'partenza', 'partenze') + ' nei prossimi 10 giorni', flush: true,
    h: Object.keys(perData).sort().map(g => `<div class="pr-mese"><span>${esc(g === domani ? 'Domani, ' + dataLunga(g) : dataLunga(g))}</span><span>${plur(perData[g].length, 'unità', 'unità')}</span></div><div class="righe">${perData[g].map(rigaPulizia).join('')}</div>`).join('') }) : '';
  return { t: 'Pulizie', s: (diOggi.length - fatte ? plur(diOggi.length - fatte, 'unità da preparare oggi', 'unità da preparare oggi') : 'Niente da preparare oggi') + ', l\'elenco nasce da solo dalle partenze',
    h: `${arretrati.length ? card({ ico: 'allerta', tono: 'bad', t: 'In arretrato', s: plur(arretrati.length, 'pulizia non segnata come fatta', 'pulizie non segnate come fatte'), flush: true, h: `<div class="righe">${arretrati.map(rigaPulizia).join('')}</div>` }) : ''}${cardOggi}${cardPoi}` };
}

