/* ----- Prezzi ----- */
const PZ_GIORNI = [14, 30, 60, 90];
const prezziSenzaRegole = im => !(im.mesi || []).some(Number) && !['weekendPerc', 'anticipoPerc', 'ultimoSconto', 'occPerc', 'livello'].some(k => Number(im[k]));
/* Le regole dette a parole, con i numeri di adesso: chi legge capisce che cosa fa il listino senza guardare le caselle. */
function regoleInParole(im) {
  const n = v => Number(v) || 0, pc = v => Math.abs(n(v)) + '%', f = [];
  if (n(im.weekendPerc)) f.push(`Venerdì e sabato costano il ${pc(im.weekendPerc)} in ${n(im.weekendPerc) > 0 ? 'più' : 'meno'}.`);
  if (n(im.anticipoPerc)) f.push(`Le notti lontane più di ${n(im.anticipoGiorni)} giorni partono ${n(im.anticipoPerc) > 0 ? 'più alte' : 'più basse'} del ${pc(im.anticipoPerc)} e tornano al prezzo normale avvicinandosi.`);
  if (n(im.ultimoSconto) && n(im.ultimoGiorni)) f.push(`Una notte ancora libera negli ultimi ${n(im.ultimoGiorni)} giorni scende del ${pc(im.ultimoSconto)}${n(im.occPerc) > 0 ? ', a meno che gli altri alloggi siano già quasi tutti venduti' : ''}.`);
  if (n(im.occPerc)) f.push(`Quando almeno il ${n(im.occSoglia)}% degli altri alloggi della struttura è già venduto, quelli liberi ${n(im.occPerc) > 0 ? 'salgono' : 'scendono'} del ${pc(im.occPerc)}.`);
  if (n(im.livello)) f.push(`Alla fine tutto è ${n(im.livello) > 0 ? 'alzato' : 'abbassato'} del ${pc(im.livello)}.`);
  if (!f.length) f.push('Per ora nessuna regola è attiva: ogni notte costa il prezzo base, salvo stagioni ed eventi.');
  f.push('Se una notte è di fine settimana e anche dentro un evento, vale l\'aumento più alto, non la somma.');
  return f;
}
const nottiEvento = e => e.dal === e.al ? dataBreve(e.dal) + (G.toDate(e.dal).getUTCFullYear() !== new Date().getFullYear() ? ' ' + G.toDate(e.dal).getUTCFullYear() : '') : intervallo(e.dal, e.al);

/* Il calendario dei prezzi ha lo stesso disegno del planning: una riga per unità, una colonna per notte. */
function prezziCalendario(L, unita, strutture) {
  const n = PZ_GIORNI.includes(ui.prezzi.giorni) ? ui.prezzi.giorni : 30, oggi = L.oggi, giorni = Array.from({ length: n }, (_, i) => G.addDays(oggi, i)), tinte = tinteUnita();
  const haPortale = prezziLetti(), confronto = haPortale && ui.prezzi.vista === 'confronto';
  const classiG = g => { const w = G.dow(g); return (w === 5 || w === 6 ? ' we' : '') + (g === oggi ? ' oggi' : ''); };
  const primoMese = giorni.findIndex((g, i) => i > 0 && G.toDate(g).getUTCDate() === 1);
  const mesi = giorni.map((g, i) => { const d = G.toDate(g); if (!((i === 0 && (primoMese < 0 || primoMese > 3)) || (i > 0 && d.getUTCDate() === 1))) return '';
    return `<span class="mese" style="left:calc(var(--w)*${i} + 8px)">${MESI_L[d.getUTCMonth()]} ${d.getUTCFullYear()}</span>`; }).join('');
  /* Il pallino segna gli eventi veri e propri: un periodo lungo settimane lo metterebbe su ogni giorno. */
  const testa = giorni.map(g => { const d = G.toDate(g), ev = L.eventiDi(g), corto = ev.some(e => G.diffDays(e.dal, e.al) < 14);
    return `<div class="hd${classiG(g)}${corto ? ' ev' : ''}"${ev.length ? ` title="${esc(ev.map(e => e.nome).join(', '))}"` : ''}><span>${GIORNI[d.getUTCDay()]}</span><b>${d.getUTCDate()}</b></div>`; }).join('');
  const celle = {}; unita.forEach(u => { celle[u.id] = giorni.map(g => L.occupata(u, g) ? null : L.dettaglio(u, g)); });
  const valori = Object.values(celle).flat().filter(x => x && x.prezzo).map(x => x.prezzo), minP = Math.min(...valori), maxP = Math.max(...valori);
  const caldo = p => maxP > minP ? Math.round((p - minP) / (maxP - minP) * 34) : 0;
  const rigaUnita = u => `<div class="plan-row"><div class="plan-unit"><span class="u-m" style="${tinte[u.id]}" aria-hidden="true">${esc(monogramma(u.nome))}</span><span>${esc(u.nome)}<small>${Number(u.prezzoBase) ? 'base ' + eur(u.prezzoBase) : 'senza prezzo base'}</small></span></div><div class="plan-days">${giorni.map((g, i) => {
    const x = celle[u.id][i];
    if (!x) return `<span class="pz occ" title="${esc(dataBreve(g))}: già occupata"></span>`;
    if (!x.prezzo) return '<span class="pz vuota">–</span>';
    const c = confronto ? G.confrontaPrezzo(x.prezzo, L.portale(u, g)) : null, sotto = !c || c.stato === 'ignota' ? '' : c.stato === 'chiusa' ? 'chiusa' : String(c.portale);
    return `<button class="pz${x.fisso ? ' fisso' : ''}${c ? ' cf cf-' + c.stato : ''}"${c ? '' : ` style="background:color-mix(in srgb,var(--arancio) ${caldo(x.prezzo)}%,transparent)"`} data-act="pz-apri" data-unita="${esc(u.id)}" data-data="${g}" aria-label="${esc(u.nome + ', ' + dataLunga(g) + ': ' + x.prezzo + ' euro' + (x.fisso ? ', fissato a mano' : '') + (sotto ? ', su Booking ' + sotto : ''))}">${x.prezzo}${sotto ? `<small>${esc(sotto)}</small>` : ''}</button>`; }).join('')}</div></div>`;
  const corpo = strutture.map(s => { const us = unita.filter(u => u.strutturaId === s.id); return us.length ? `<div class="plan-row grp"><div class="plan-unit">${esc(s.nome)}</div></div>` + us.map(rigaUnita).join('') : ''; }).join('')
    + unita.filter(u => !S.d.strutture[u.strutturaId]).map(rigaUnita).join('');
  return `<div class="tools"><span class="plan-t">Prossime ${n} notti</span><span class="spazio"></span>
    ${haPortale ? `<div class="seg" role="group" aria-label="Che cosa mostrare"><button data-act="pz-vista" data-v="consigliati" aria-pressed="${!confronto}">Consigliati</button><button data-act="pz-vista" data-v="confronto" aria-pressed="${confronto}">Confronto con Booking</button></div>` : ''}
    <div class="seg" role="group" aria-label="Quante notti mostrare">${PZ_GIORNI.map(v => `<button data-act="pz-giorni" data-v="${v}" aria-pressed="${v === n}">${v}</button>`).join('')}</div></div>
  <div class="plan-scroll"><div class="plan prezzi${confronto ? ' confronto' : ''}" style="--days:${n}"><div class="plan-row testa"><div class="plan-unit"><small>Unità</small></div><div class="plan-days">${mesi}${testa}</div></div>${corpo}</div></div>
  <div class="legenda"><span class="muted small">${confronto ? 'In grande il prezzo consigliato, sotto quello caricato su Booking. Verde: su Booking è più basso, conviene alzarlo. Azzurro: su Booking è più alto, conviene abbassarlo. Senza colore: va già bene. "Chiusa": la notte è chiusa su Booking e resta chiusa.' : 'Tocca un prezzo per vedere come nasce, o per deciderlo tu. Più il colore è carico, più la notte è cara. Trattino grigio: notte già occupata. Puntino verde: prezzo fissato a mano. Pallino arancione sul giorno: evento.'}</span></div>`;
}

/* I prezzi letti sui portali stanno nella raccolta portali, una scheda per unità: li scrive chi li legge dall'area riservata. */
const prezziLetti = () => Object.values(S.d.portali || {}).some(d => d && d.notti && Object.keys(d.notti).length);
function quandoLetto(iso) { const d = new Date(iso); return isNaN(d) ? '' : d.getDate() + ' ' + MESI_L[d.getMonth()] + ' alle ' + G.pad2(d.getHours()) + ':' + G.pad2(d.getMinutes()); }
/* L'elenco dei cambi da fare su Booking: solo notti libere e aperte, e solo differenze che contano. */
function prezziCambi(L, unita) {
  if (!prezziLetti()) return '';
  let su = 0, giu = 0, pari = 0, chiuse = 0, letto = '';
  const voce = k => `<li class="${k.a > k.da ? 'su' : 'giu'}"><span>${esc(k.dal === k.al ? dataBreve(k.dal) : intervallo(k.dal, k.al))}</span><b>${esc(eur(k.da))} → ${esc(eur(k.a))}</b></li>`;
  const blocchi = unita.map(u => {
    const d = S.d.portali['booking-' + u.id]; if (!d || !d.notti) return '';
    if (d.letto && d.letto > letto) letto = d.letto;
    const righe = [];
    Object.keys(d.notti).filter(g => g >= L.oggi && !L.occupata(u, g)).sort().forEach(g => {
      const x = L.dettaglio(u, g), c = G.confrontaPrezzo(x.prezzo, d.notti[g]);
      if (c.stato === 'su') su++; else if (c.stato === 'giu') giu++; else if (c.stato === 'pari') pari++; else if (c.stato === 'chiusa') chiuse++;
      if (c.stato === 'su' || c.stato === 'giu') righe.push({ data: g, da: c.portale, a: x.prezzo });
    });
    const cambi = G.cambiProposti(righe); if (!cambi.length) return '';
    return `<div class="cambi-u"><h3>${esc(u.nome)}<small>${plur(cambi.length, 'cambio', 'cambi')}</small></h3><ul class="cambi">${cambi.slice(0, 8).map(voce).join('')}</ul>${cambi.length > 8 ? `<details><summary>Mostra gli altri ${cambi.length - 8}</summary><ul class="cambi">${cambi.slice(8).map(voce).join('')}</ul></details>` : ''}</div>`;
  }).join('');
  const vecchi = letto && Date.now() - new Date(letto).getTime() > 36 * 3600 * 1000;
  return card({ ico: 'globo', tono: 'info', cls: 'cambi-c', t: 'Da cambiare su Booking', s: `${plur(su, 'notte da alzare', 'notti da alzare')}, ${giu} da abbassare, ${pari} già a posto${chiuse ? '. ' + plur(chiuse, 'notte chiusa non si tocca', 'notti chiuse non si toccano') : ''}`,
    h: blocchi ? `<div class="cambi-g">${blocchi}</div>` : '<p class="muted">I prezzi su Booking sono già in linea con quelli consigliati.</p>',
    f: `<span>Prezzi letti su Booking il ${esc(quandoLetto(letto))}${vecchi ? ': nel frattempo possono essere cambiati' : ''}. Qui non si carica niente: per cambiare i prezzi su Booking dai l'ok a Claude, che tocca solo i prezzi e mai le date chiuse.</span>` });
}

function vPrezzi() {
  const L = listino(), oggi = L.oggi, im = L.im, unita = unitaAttive(), strutture = struttureOrd();
  const eventi = L.eventi.filter(e => e.al >= oggi).sort((a, b) => String(a.dal).localeCompare(String(b.dal))), passati = L.eventi.length - eventi.length;
  const senzaBase = unita.filter(u => !Number(u.prezzoBase)).length, num = (k, extra) => `type="number" step="1" inputmode="decimal" data-edit="impostazioni:generale:${k}" data-type="num" value="${Number(im[k]) || 0}"${extra || ''}`;
  const scatto = Number(im.arrotonda) > 1 ? Number(im.arrotonda) : 1;
  return { t: 'Prezzi', s: 'Il prezzo consigliato per ogni notte e le regole che lo decidono',
    h: `<div class="avviso info">${icona('globo')}<span>Questi sono i prezzi consigliati dal gestionale. Su Booking e Airbnb valgono quelli caricati sui portali: lì si cambiano solo dopo il tuo ok.</span></div>
  ${!unita.length ? `<div class="card">${vuotoG('letto', 'Non ci sono ancora unità attive', 'Aggiungi camere e appartamenti per vedere i prezzi.', '<a class="btn sm" href="#impostazioni">Apri le impostazioni</a>')}</div>` : (senzaBase === unita.length ? `<div class="avviso">${icona('allerta')}<span>Nessuna unità ha ancora un prezzo base. Scrivilo qui sotto e il calendario si riempie da solo.</span></div>` : '') + prezziCalendario(L, unita, strutture) + prezziCambi(L, unita)}
  <div class="cols">
  ${card({ ico: 'prezzi', t: 'Prezzo base', s: 'Una notte normale di bassa stagione, per esempio un mercoledì di gennaio', flush: true, h: `<div class="scroll-x"><table class="tbl basi"><thead><tr><th>Unità</th><th class="r">Base, euro</th><th class="r">Minimo, euro</th></tr></thead><tbody>
    ${unita.map(u => `<tr><td><b>${esc(u.nome)}</b><small class="sotto">${esc((S.d.strutture[u.strutturaId] || {}).nome || '')}</small></td><td class="r stretta"><input type="number" min="0" step="1" inputmode="decimal" aria-label="Prezzo base ${esc(u.nome)}" data-edit="unita:${esc(u.id)}:prezzoBase" data-type="num" value="${Number(u.prezzoBase) || ''}" placeholder="0"></td><td class="r stretta"><input type="number" min="0" step="1" inputmode="decimal" aria-label="Prezzo minimo ${esc(u.nome)}" data-edit="unita:${esc(u.id)}:prezzoMinimo" data-type="num" value="${Number(u.prezzoMinimo) || ''}" placeholder="–"></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nessuna unità attiva.</td></tr>'}</tbody></table></div>`,
    f: 'Il minimo è il prezzo sotto cui una notte non scende mai, qualunque sconto scatti.' })}
  ${card({ ico: 'impostazioni', t: 'Regole', s: 'Come cambia il prezzo da solo', h: `<ul class="parole">${regoleInParole(im).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="grid">
    <div class="f"><label for="r-we">Venerdì e sabato, %</label><input id="r-we" ${num('weekendPerc')}></div>
    <div class="f"><label for="r-ag">Date lontane: oltre giorni</label><input id="r-ag" ${num('anticipoGiorni', ' min="0"')}></div>
    <div class="f"><label for="r-ap">Date lontane, %</label><input id="r-ap" ${num('anticipoPerc')}></div>
    <div class="f"><label for="r-ug">Ultimi giorni: quanti</label><input id="r-ug" ${num('ultimoGiorni', ' min="0"')}></div>
    <div class="f"><label for="r-us">Ultimi giorni, sconto %</label><input id="r-us" ${num('ultimoSconto', ' min="0"')}></div>
    <div class="f"><label for="r-os">Altri alloggi venduti: da %</label><input id="r-os" ${num('occSoglia', ' min="0" max="100"')}></div>
    <div class="f"><label for="r-op">Altri alloggi venduti, %</label><input id="r-op" ${num('occPerc')}></div>
    <div class="f"><label for="r-li">Livello generale, %</label><input id="r-li" ${num('livello')}></div>
    <div class="f"><label for="r-ar">Arrotonda a</label><select id="r-ar" data-edit="impostazioni:generale:arrotonda" data-type="num">${[1, 5, 10].map(v => `<option value="${v}"${v === scatto ? ' selected' : ''}>${v} euro</option>`).join('')}</select></div></div>`,
    f: `<button class="btn sm" data-act="pz-regole">Usa le regole consigliate per Verona</button><span>Riempie regole e stagioni con un punto di partenza. I prezzi base non cambiano.</span>` })}
  </div>
  ${card({ ico: 'trend', tono: 'info', t: 'Stagioni', s: 'Quanto vale ogni mese rispetto al prezzo base. Zero vuol dire prezzo base', h: `<div class="mesi">${MESI_L.map((m, i) => `<div class="f"><label for="r-m${i}">${esc(maiuscola(m))}, %</label><input id="r-m${i}" type="number" step="1" inputmode="decimal" data-mese="${i}" value="${Number((im.mesi || [])[i]) || 0}"></div>`).join('')}</div>` })}
  ${card({ ico: 'planning', tono: 'brass', t: 'Periodi ed eventi', s: 'Fiere, feste, ponti. Le date sono le notti in cui si dorme', flush: true, h: `
    <div class="scroll-x"><table class="tbl basi"><thead><tr><th>Evento e notti</th><th class="r">Variazione, %</th><th></th></tr></thead><tbody>
    ${eventi.map(e => `<tr><td><b>${esc(e.nome)}</b><small class="sotto">${esc(nottiEvento(e))}</small></td><td class="r stretta"><input type="number" step="1" inputmode="decimal" aria-label="Variazione ${esc(e.nome)}" data-edit="eventi:${esc(e.id)}:perc" data-type="num" value="${Number(e.perc) || 0}"></td><td class="r"><button class="btn sm danger" data-act="elimina" data-coll="eventi" data-id="${esc(e.id)}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nessun periodo in arrivo.</td></tr>'}</tbody></table></div>
    <div class="card-b" style="border-top:1px solid var(--line)"><div class="grid"><div class="f"><label for="ev-nome">Nome</label><input id="ev-nome" placeholder="Per esempio Vinitaly"></div><div class="f"><label for="ev-dal">Prima notte</label><input id="ev-dal" type="date"></div><div class="f"><label for="ev-al">Ultima notte</label><input id="ev-al" type="date"></div><div class="f"><label for="ev-perc">Variazione %</label><input id="ev-perc" type="number" step="1" placeholder="Per esempio 40"></div></div>
    <div><button class="btn" data-act="ev-add">${icona('plus')}Aggiungi periodo</button></div></div>`,
    f: `<button class="btn sm" data-act="pz-eventi">Aggiungi gli eventi di Verona</button><span>Fiere, feste e ponti dei prossimi mesi con le date annunciate. Le percentuali sono una proposta.${passati ? ' ' + plur(passati, 'periodo già passato non è mostrato', 'periodi già passati non sono mostrati') + '.' : ''}</span>` })}` };
}

/* Il foglio di una notte: come nasce il prezzo e, per chi vuole, il prezzo deciso a mano. */
function apriPrezzo(unitaId, data) {
  if (!S.d.unita[unitaId]) return;
  draft = null; ui.conferma = ''; ui.prezzi.aperto = { unita: unitaId, data };
  $('#dlg').innerHTML = prezzoFoglio();
  if (!$('#dlg').open) $('#dlg').showModal();
}
function prezzoFoglio() {
  const a = ui.prezzi.aperto, u = { ...S.d.unita[a.unita], id: a.unita }, L = listino(), x = L.dettaglio(u, a.data), ev = L.eventiDi(a.data), d = G.toDate(a.data);
  const quando = maiuscola(dataLunga(a.data)) + (d.getUTCFullYear() !== new Date().getFullYear() ? ' ' + d.getUTCFullYear() : '');
  const riga = (t, perc, v, cls) => `<li${cls ? ` class="${cls}"` : ''}><span>${esc(t)}</span><i>${perc ? (perc > 0 ? '+' : '−') + Math.abs(perc) + '%' : ''}</i><b>${esc(v)}</b></li>`;
  const righe = [riga('Prezzo base', 0, eur(x.base))].concat(x.passi.map(p => riga(p.t, p.perc, eur(Math.round(p.dopo)))));
  const ultimo = x.passi.length ? Math.round(x.passi[x.passi.length - 1].dopo) : x.base;
  if (x.limite) righe.push(riga(x.limite === 'min' ? 'Non scende sotto il minimo' : 'Non sale sopra il massimo', 0, eur(x.calcolato), 'fine'));
  else if (ultimo !== x.calcolato) righe.push(riga('Arrotondato', 0, eur(x.calcolato), 'fine'));
  const c = G.confrontaPrezzo(x.prezzo, L.portale(u, a.data)), diff = c.diff ? esc(eur(Math.abs(c.diff))) + ' (' + Math.abs(Math.round(c.perc)) + '%)' : '';
  const frase = { su: `Il prezzo consigliato è più alto di ${diff}: conviene alzarlo.`, giu: `Il prezzo consigliato è più basso di ${diff}: conviene abbassarlo.`, pari: 'È già in linea con il prezzo consigliato.', chiusa: 'Su Booking questa notte è chiusa: resta chiusa, non si tocca.' }[c.stato];
  const suBooking = frase ? bloccoDlg('globo', 'Su Booking adesso', `<p class="pz-portale">${c.stato === 'chiusa' ? 'Chiusa' : esc(eur(c.portale))}</p><p class="muted small">${frase}</p>`) : '';
  return `<div class="dlg-foglio">
  <div class="dlg-h"><div class="dlg-h-top"><span class="u-m lg" style="${tinteUnita()[a.unita] || ''}" aria-hidden="true">${esc(monogramma(u.nome))}</span><div><h2 id="dlg-t">${esc(u.nome)}</h2><div class="tools">${pill(quando)}${ev.map(e => pill(e.nome, 'warn')).join('')}</div></div><button type="button" class="btn icona" data-act="dlg-chiudi" aria-label="Chiudi">${icona('chiudi')}</button></div></div>
  <div class="dlg-b">
    ${bloccoDlg('prezzi', x.fisso ? 'Prezzo fissato a mano' : 'Prezzo consigliato', `<p class="pz-grande" id="pz-prezzo">${esc(eur(x.prezzo))}${x.fisso ? `<small>Con le regole sarebbe ${esc(eur(x.calcolato))}.</small>` : ''}</p><ol class="pz-passi">${righe.join('')}</ol>`)}
    ${suBooking}
    ${bloccoDlg('matita', 'Vuoi deciderlo tu?', `<p class="muted small">Il prezzo che scrivi vale solo per questa notte e vince su tutte le regole.</p>
      <div class="pz-fissa"><div class="f"><label for="pz-fisso">Prezzo di questa notte, euro</label><input id="pz-fisso" type="number" min="1" step="1" inputmode="decimal" value="${x.fisso ? x.prezzo : ''}" placeholder="${x.calcolato}"></div><button type="button" class="btn primary" data-act="pz-fissa">Fissa questo prezzo</button></div>
      ${x.fisso ? '<div><button type="button" class="btn" data-act="pz-libera">Torna al prezzo consigliato</button></div>' : ''}`)}
  </div>
  <div class="dlg-f"><div></div><div class="tools"><button type="button" class="btn" data-act="dlg-chiudi">Chiudi</button></div></div></div>`;
}
/* Salva o toglie il prezzo fissato di una notte. Le notti già passate si lasciano cadere, così la scheda dell'unità non cresce. */
async function fissaPrezzo(valore) {
  const a = ui.prezzi.aperto, u = a && S.d.unita[a.unita]; if (!u) return;
  const oggi = G.todayStr(), fissi = {};
  Object.entries(u.prezziFissi || {}).forEach(([g, v]) => { if (g >= oggi && g !== a.data) fissi[g] = v; });
  if (valore) fissi[a.data] = valore;
  const quando = dataLunga(a.data); chiudiDlg();
  if (await salva('unita', a.unita, { ...u, prezziFissi: fissi })) toast(valore ? 'Prezzo fissato: ' + eur(valore) + ' per ' + quando + '.' : 'Per ' + quando + ' vale di nuovo il prezzo consigliato.');
}
