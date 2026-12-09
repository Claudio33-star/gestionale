/* ----- Oggi ----- */
function saluto() { const h = new Date().getHours(); return h < 5 ? 'Buonanotte' : h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'; }
function miniSett(giorni, valori, uno, piu, alt) {
  const max = Math.max(1, ...valori), h = alt || 28;
  return `<div class="mini">${valori.map((v, i) => `<span${i === 0 ? ' class="ora"' : ''} title="${esc(dataBreve(giorni[i]) + ': ' + plur(v, uno, piu))}"><i${v ? '' : ' class="z"'} style="height:${v ? Math.max(7, Math.round(v / max * h)) : 3}px"></i><small>${GIORNI[G.toDate(giorni[i]).getUTCDay()][0].toUpperCase()}</small></span>`).join('')}</div>`;
}
/* Tratti di curva che passano per tutti i punti senza mai superarli: così un grafico di notti non scende sotto zero. */
function curva(p) {
  const n = p.length, dx = [], m = [], t = [];
  if (n < 2) return '';
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = '';
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += ` C${(p[i][0] + h).toFixed(1)} ${(p[i][1] + h * t[i]).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)} ${(p[i + 1][1] - h * t[i + 1]).toFixed(1)} ${p[i + 1][0].toFixed(1)} ${p[i + 1][1].toFixed(1)}`; }
  return d;
}
let nSfum = 0;
const ALTO = 92; /* il valore massimo arriva al 92% dell'altezza, per lasciare aria sopra la linea */
function areaSvg(valori, max) {
  const n = valori.length, mx = Math.max(max, 1), p = valori.map((v, i) => [(i + .5) / n * 1000, 100 - Math.min(v, mx) / mx * ALTO]), id = 'sf' + (++nSfum);
  const linea = `M0 ${p[0][1].toFixed(1)} L${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}${curva(p)} L1000 ${p[n - 1][1].toFixed(1)}`;
  return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ar-s1"/><stop offset="1" class="ar-s2"/></linearGradient></defs><path d="${linea} L1000 100 L0 100 Z" fill="url(#${id})"/><path class="ar-l" d="${linea}" vector-effect="non-scaling-stroke"/></svg>`;
}
function anelloHero(pct) {
  const R = 62, C = 2 * Math.PI * R, v = Math.max(0, Math.min(100, pct));
  return `<svg class="anello" viewBox="0 0 150 150" role="img" aria-label="${v}% delle unità occupate stanotte"><defs><linearGradient id="gan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a7f3d0"/><stop offset="1" stop-color="#10b981"/></linearGradient></defs><circle class="an-f" cx="75" cy="75" r="${R}"/>${v ? `<circle class="an-v" cx="75" cy="75" r="${R}" stroke="url(#gan)" stroke-dasharray="${(C * v / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 75 75)" style="--circ:${C.toFixed(1)}"/>` : ''}<text class="an-n" x="75" y="81" text-anchor="middle">${v}%</text><text class="an-s" x="75" y="99" text-anchor="middle">occupazione</text></svg>`;
}
function ciambella(parti, centro, sotto) {
  const vive = parti.filter(p => p.v > 0), tot = vive.reduce((a, p) => a + p.v, 0), R = 58, C = 2 * Math.PI * R, stacco = vive.length > 1 ? 3.5 : 0; let da = 0;
  const archi = vive.map(p => { const l = p.v / tot * C, vis = Math.max(.5, l - stacco), s = `<circle cx="75" cy="75" r="${R}" style="stroke:${p.c}" stroke-dasharray="${vis.toFixed(2)} ${(C - vis).toFixed(2)}" stroke-dashoffset="${(-da).toFixed(2)}"/>`; da += l; return s; }).join('');
  return `<svg class="ciambella" viewBox="0 0 150 150" role="img" aria-label="${esc(vive.map(p => p.n + ' ' + p.v).join(', ') || 'Nessun dato')}"><circle class="c-fondo" cx="75" cy="75" r="${R}"/><g transform="rotate(-90 75 75)">${archi}</g><text class="c-n" x="75" y="79" text-anchor="middle">${centro}</text><text class="c-s" x="75" y="96" text-anchor="middle">${sotto}</text></svg>`;
}
function camera(u, oggi, P, im, eventi, tinta) {
  const mie = P.filter(p => p.unitaId === u.id);
  const esce = mie.find(p => p.partenza === oggi && !G.chiusura(p)), entra = mie.find(p => p.arrivo === oggi), dentro = mie.find(p => p.arrivo < oggi && p.partenza > oggi);
  const pross = mie.filter(q => q.arrivo > oggi && !G.chiusura(q)).sort((a, b) => a.arrivo.localeCompare(b.arrivo))[0];
  const barra = q => { const tot = Math.max(1, notti(q)), fatte = Math.min(tot, Math.max(0, G.diffDays(q.arrivo, oggi)) + 1); return `<span class="c-piede"><small><span>Notte ${fatte} di ${tot}</span><span>fino a ${esc(dataBreve(q.partenza))}</span></small><span class="c-prog"><i style="width:${Math.round(fatte / tot * 100)}%"></i></span></span>`; };
  const poi = pross ? `<span class="c-piede"><small><span>Prossimo arrivo</span><span>${esc(dataBreve(pross.arrivo))}</span></small></span>` : '<span class="c-piede"><small><span>Nessun arrivo in vista</span></small></span>';
  let k = 'libera', stato = pill('Libera'), p = null, corpo = '', piede = '';
  const chiusa = [entra, dentro].find(q => q && G.chiusura(q));
  if (chiusa) { k = 'chiusa'; stato = pill('Chiusa'); p = chiusa; corpo = `<span class="chi">${ico('lucchetto', 'neutro')}<span><b>Data chiusa</b><small>Non in vendita</small></span></span>`; piede = `<span class="c-piede"><small><span>Chiusa</span><span>fino a ${esc(dataBreve(chiusa.partenza))}</span></small></span>`; }
  else if (esce && entra) { k = 'cambio'; stato = pill('Cambio ospiti'); p = entra; corpo = chi(entra, 'Esce ' + nomeP(esce)); piede = barra(entra); }
  else if (entra) { k = 'arrivo'; stato = pill('Arriva oggi'); p = entra; corpo = chi(entra, CANALI[entra.canale] || 'Altro'); piede = barra(entra); }
  else if (dentro) { k = 'occupata'; stato = pill('Occupata'); p = dentro; corpo = chi(dentro, CANALI[dentro.canale] || 'Altro'); piede = barra(dentro); }
  else if (esce) { k = 'partenza'; stato = pill('Parte oggi'); p = esce; corpo = chi(esce, 'Poi libera stanotte'); piede = poi; }
  else {
    const pr = listino().notte(u, oggi);
    corpo = `<span class="chi">${ico('chiave', 'neutro')}<span><b>Libera stanotte</b><small>${pr ? eur(pr) + ' a listino' : plur(Number(u.posti) || 0, 'posto', 'posti')}</small></span></span>`; piede = poi;
  }
  const attr = p ? `data-act="apri" data-id="${esc(p.id)}"` : `data-act="nuova" data-unita="${esc(u.id)}" data-data="${oggi}"`;
  return `<button class="cam k-${k}" style="${tinta}" ${attr}><span class="cam-c"><span class="cam-m" aria-hidden="true">${esc(monogramma(u.nome))}</span>${stato}</span><span class="cam-b"><span class="cam-n">${esc(u.nome)}</span>${corpo}${piede}</span></button>`;
}
function graficoOcc(giorni, valori, tot) {
  const max = Math.max(tot, 1), n = giorni.length, pct = v => (Math.min(v, max) / max * ALTO).toFixed(1);
  const tacche = Array.from(new Set([0, Math.round(max / 2), max]));
  const col = giorni.map((g, i) => { const w = G.dow(g); return `<span class="gc${w === 5 || w === 6 ? ' we' : ''}" title="${esc(dataBreve(g) + ': ' + valori[i] + ' di ' + tot + ' occupate')}"></span>`; }).join('');
  const etich = giorni.map((g, i) => i % 7 === 0 ? `<span style="grid-column:${n - i < 5 ? (n - 4) + ' / span 5;text-align:right' : (i + 1) + ' / span 5'}">${G.toDate(g).getUTCDate()} ${MESI[G.toDate(g).getUTCMonth()]}</span>` : '').join('');
  return `<div class="graf" style="--n:${n}" role="img" aria-label="Unità occupate ogni notte nei prossimi ${n} giorni">
    <div class="graf-y">${tacche.map(v => `<span style="bottom:${pct(v)}%">${v}</span>`).join('')}</div>
    <div class="graf-a">${tacche.map(v => `<i class="gl" style="bottom:${pct(v)}%"></i>`).join('')}<div class="graf-c">${col}</div>${areaSvg(valori, max)}<i class="oggi-p" style="left:${(50 / n).toFixed(2)}%;bottom:${pct(valori[0])}%"></i></div>
    <div class="graf-x">${etich}</div></div>`;
}
function rigaArrivo(p, oggi) {
  const tra = G.diffDays(oggi, p.arrivo), dc = p.sync && p.sync.daCompletare, ck = { compilato: ', check-in compilato', attesa: ', check-in in attesa' }[G.checkin.stato(p).k] || '';
  return `<button class="arr" data-act="apri" data-id="${esc(p.id)}">${avatar(p)}<span class="arr-chi"><b>${esc(nomeP(p))}</b><small>${dc ? '<span class="da-c">Da completare</span>, ' : ''}${esc(nomeUnita(p.unitaId))}, ${plur(notti(p), 'notte', 'notti')}${ck}</small></span><span class="arr-q"><b>${esc(dataBreve(p.arrivo))}</b><small>${tra === 1 ? 'domani' : 'tra ' + tra + ' giorni'}</small></span></button>`;
}
function vOggi() {
  nSfum = 0;
  const oggi = G.todayStr(), ieri = G.addDays(oggi, -1), fine30 = G.addDays(oggi, 30), im = imp(), eventi = arr('eventi');
  const strutture = struttureOrd(), attive = unitaAttive(), ids = new Set(attive.map(u => u.id));
  const P = prenAttive().filter(p => ids.has(p.unitaId)), V = P.filter(p => !G.chiusura(p));
  const arrivi = V.filter(p => p.arrivo === oggi), partenze = V.filter(p => p.partenza === oggi);
  const occNotte = g => new Set(P.filter(p => p.arrivo <= g && p.partenza > g).map(p => p.unitaId)).size;
  const occupate = occNotte(oggi), libere = Math.max(0, attive.length - occupate), inCasa = new Set(V.filter(p => p.arrivo < oggi && p.partenza > oggi).map(p => p.unitaId)).size;
  const futuri = V.filter(p => p.arrivo > oggi).sort((a, b) => a.arrivo.localeCompare(b.arrivo));
  const prossPartenza = V.filter(p => p.partenza > oggi).sort((a, b) => a.partenza.localeCompare(b.partenza))[0];
  const g7 = Array.from({ length: 7 }, (_, i) => G.addDays(oggi, i)), g30 = Array.from({ length: 30 }, (_, i) => G.addDays(oggi, i));
  const occG = g30.map(occNotte), nOcc = occG.reduce((a, b) => a + b, 0), occ = attive.length ? Math.round(nOcc / (attive.length * 30) * 100) : 0;
  const m1 = oggi.slice(0, 8) + '01', m2 = G.addMonths(oggi, 1), perGiorno = Array.from({ length: G.diffDays(m1, m2) }, () => 0), iMese = G.toDate(oggi).getUTCMonth(), iOra = G.diffDays(m1, oggi);
  let incasso = 0, nottiMese = 0, nottiConImporto = 0;
  const perCanale = {};
  V.forEach(p => {
    const tot = notti(p); if (!tot) return;
    const a30 = p.arrivo > oggi ? p.arrivo : oggi, b30 = p.partenza < fine30 ? p.partenza : fine30, n30 = G.diffDays(a30, b30);
    if (n30 > 0) { const c = CANALI[p.canale] ? p.canale : 'altro'; perCanale[c] = (perCanale[c] || 0) + n30; }
    const a = p.arrivo > m1 ? p.arrivo : m1, b = p.partenza < m2 ? p.partenza : m2, nm = G.diffDays(a, b); if (nm <= 0) return;
    incasso += (Number(p.totale) || 0) * nm / tot; nottiMese += nm; if (Number(p.totale) > 0) nottiConImporto += nm;
    for (let i = 0, da = G.diffDays(m1, a); i < nm; i++) perGiorno[da + i]++;
  });
  const media = nottiConImporto ? incasso / nottiConImporto : 0, maxG = Math.max(1, ...perGiorno);
  const nomi = l => l.map(nomeP).slice(0, 2).join(', ') + (l.length > 2 ? ' e altri' : '');

  const hero = `<section class="hero" aria-label="Occupazione di stanotte">
    <div class="hero-a">${anelloHero(attive.length ? Math.round(occupate / attive.length * 100) : 0)}</div>
    <div class="hero-b"><p class="hero-l">Stanotte</p><p class="hero-n">${occupate}<small> su ${attive.length}</small></p><p class="hero-s">${!attive.length ? 'Nessuna unità attiva' : libere === 0 ? 'Tutto pieno' : occupate === 0 ? 'Nessun ospite stanotte' : 'unità occupate'}</p></div>
    <div class="hero-c"><p class="hero-l">Le prossime 7 notti</p>${miniSett(g7, occG.slice(0, 7).map(x => x), 'unità occupata', 'unità occupate', 42)}</div>
    <div class="hero-d">${[['In casa', inCasa, '#5eead4'], ['In arrivo', arrivi.length, '#7cb8ff'], ['In partenza', partenze.length, '#ffc078'], ['Libere', libere, 'rgba(255,255,255,.42)']].map(([l, n, c]) => `<div class="hs"><b>${n}</b><span><i style="--c:${c}"></i>${l}</span></div>`).join('')}</div>
  </section>`;
  const wg = o => `<div class="wg ${o.c}${o.largo ? ' largo' : ''}"><div class="wg-l"><span class="wg-i">${icona(o.ico)}</span><span>${o.l}</span></div><div class="wg-n">${o.n}</div><div class="wg-s">${esc(o.s || '')}</div><div class="wg-v" aria-hidden="true">${o.v || ''}</div></div>`;
  const widget = `<div class="wgs">
    ${wg({ c: 'blu', ico: 'arrivo', l: 'Arrivi oggi', n: arrivi.length, s: arrivi.length ? nomi(arrivi) : futuri[0] ? 'Prossimo ' + dataBreve(futuri[0].arrivo) : 'Nessun arrivo in vista', v: miniSett(g7, g7.map(g => V.filter(p => p.arrivo === g).length), 'arrivo', 'arrivi') })}
    ${wg({ c: 'arancio', ico: 'partenza', l: 'Partenze oggi', n: partenze.length, s: partenze.length ? nomi(partenze) : prossPartenza ? 'Prossima ' + dataBreve(prossPartenza.partenza) : 'Nessuna partenza in vista', v: miniSett(g7, g7.map(g => V.filter(p => p.partenza === g).length), 'partenza', 'partenze') })}
    ${wg({ c: 'verde', largo: true, ico: 'euro', l: 'Incasso di ' + MESI_L[iMese], n: eur(incasso), s: plur(nottiMese, 'notte venduta', 'notti vendute') + (media ? ', in media ' + eur(media) + ' a notte' : ''),
      v: `<div class="area">${areaSvg(perGiorno, maxG)}<i class="oggi-p" style="left:${((iOra + .5) / perGiorno.length * 100).toFixed(2)}%;bottom:${(perGiorno[iOra] / maxG * ALTO).toFixed(1)}%"></i></div><div class="area-l"><span>1 ${MESI[iMese]}</span><span>${perGiorno.length} ${MESI[iMese]}</span></div>` })}
  </div>`;

  const piuStrutture = strutture.filter(s => attive.some(u => u.strutturaId === s.id)).length > 1, tinte = tinteUnita();
  const camere = attive.length ? strutture.map(s => { const us = attive.filter(u => u.strutturaId === s.id); return us.length ? (piuStrutture ? `<p class="gruppo-t">${esc(s.nome)}</p>` : '') + `<div class="camere">${us.map(u => camera(u, oggi, P, im, eventi, tinte[u.id])).join('')}</div>` : ''; }).join('')
    : `<div class="card">${vuotoG('letto', 'Nessuna unità attiva', 'Aggiungi camere e appartamenti per vederli qui.', '<a class="btn sm" href="#impostazioni">Apri le impostazioni</a>')}</div>`;
  const sezCamere = `<div class="sez"><h2>Camere e appartamenti</h2><span>${plur(occupate, 'occupata', 'occupate')}, ${plur(libere, 'libera', 'libere')} stanotte</span></div>${camere}`;

  const pulOggi = compitiPulizia(oggi, oggi), pulDaFare = pulOggi.filter(t => !t.p.puliziaFatta).length;
  const daInviare = V.filter(p => !p.schedineInviate && (p.arrivo === oggi || p.arrivo === ieri)).length;
  const daCompletare = V.filter(p => p.sync && p.sync.daCompletare && p.partenza >= oggi).length;
  const daSaldare = arrivi.filter(p => !p.pagato).length, inSospesoN = pulDaFare + daInviare + daCompletare + daSaldare;
  const voce = o => { const tag = o.href ? `a href="${o.href}"` : `button type="button" data-act="vai-filtro" data-v="${o.v}"`; return `<${tag} class="todo"><span class="tile${o.n ? '' : ' spento'}" style="--c:var(--${o.col})">${icona(o.ico)}</span><span><b>${o.t}</b><small>${o.s}</small></span>${o.n ? `<span class="conta">${o.n}</span>` : `<span class="segno-ok" title="A posto">${icona('check')}</span>`}<span class="freccia">${icona('dx')}</span></${o.href ? 'a' : 'button'}>`; };
  const cardDaFare = card({ cls: 'c-dafare', ico: 'check', col: inSospesoN ? 'rosso' : 'verde', t: 'Da fare oggi', s: inSospesoN ? 'Quello che aspetta te' : 'Tutto a posto', flush: true, h:
    voce({ href: '#pulizie', ico: 'pulizie', col: 'ottanio', n: pulDaFare, t: 'Pulizie', s: pulOggi.length ? `${pulOggi.length - pulDaFare} di ${pulOggi.length} fatte` : 'Nessuna partenza oggi' })
    + voce({ href: '#schedine', ico: 'schedine', col: 'indaco', n: daInviare, t: 'Schedine alla Polizia', s: daInviare ? 'Da inviare entro 24 ore' : 'Nessuna in sospeso' })
    + voce({ v: 'dacompletare', ico: 'matita', col: 'arancio', n: daCompletare, t: 'Da completare', s: daCompletare ? 'Prenotazioni arrivate dai portali' : 'Nessuna prenotazione incompleta' })
    + voce({ v: 'prossime', ico: 'saldo', col: 'verde', n: daSaldare, t: 'Saldi da incassare', s: daSaldare ? 'Arrivi di oggi non saldati' : 'Niente da incassare oggi' }) });
  const conf = [
    { ok: arr('unita').some(u => u.icalBooking || u.icalAirbnb), t: 'Calendari di Booking e Airbnb', s: 'Collegati alle camere', href: '#impostazioni' },
    { ok: attive.length > 0 && attive.every(u => Number(u.prezzoBase) > 0), t: 'Prezzi base', s: 'Un prezzo a notte per ogni unità', href: '#prezzi' },
    { ok: attive.length > 0 && strutture.filter(s => attive.some(u => u.strutturaId === s.id)).every(s => Number(s.tassa) > 0), t: 'Tassa di soggiorno', s: 'La tariffa del Comune per ogni struttura', href: '#impostazioni' },
    { ok: T.comuni.length > 0 && T.stati.length > 0 && T.documenti.length > 0, t: 'Tabelle per le schedine', s: 'I codici della Polizia di Stato', href: '#schedine' }
  ], fatti = conf.filter(c => c.ok).length;
  const cardConf = fatti === conf.length ? '' : card({ cls: 'c-conf', ico: 'scudo', col: 'indaco', t: 'Per finire la configurazione', s: `${fatti} di ${conf.length} fatti`, az: `<span class="avanz mini-a"><span class="barra-p"><i style="width:${Math.round(fatti / conf.length * 100)}%"></i></span></span>`, flush: true,
    h: conf.map(c => `<a class="todo${c.ok ? ' fatta' : ''}" href="${c.href}">${c.ok ? `<span class="spunta on">${icona('check')}</span>` : '<span class="spunta"></span>'}<span><b>${c.t}</b><small>${c.s}</small></span>${c.ok ? '' : `<span class="freccia">${icona('dx')}</span>`}</a>`).join('') });
  const prossimi = futuri.filter(p => p.arrivo <= G.addDays(oggi, 14)).slice(0, 5);
  const cardProssimi = card({ cls: 'c-prossimi', ico: 'arrivo', col: 'blu', t: 'Prossimi arrivi', s: 'Nelle prossime due settimane', flush: true,
    h: prossimi.length ? prossimi.map(p => rigaArrivo(p, oggi)).join('') : vuotoG('arrivo', 'Nessun arrivo in programma', 'Le nuove prenotazioni compariranno qui.'),
    f: '<a href="#prenotazioni">Vedi tutte le prenotazioni</a>' });

  /* Arrivi e check-in: il lavoro di chi accoglie. Chi è arrivato ieri o arriva entro tre giorni, a che punto è il check-in online e, quando tutto è pronto, l'invio alla Polizia. */
  const cod = codItalia(), fra3 = G.addDays(oggi, 3), nube = S.mode === 'cloud';
  const accoglienza = V.filter(p => !p.schedineInviate && p.arrivo >= ieri && p.arrivo <= fra3 && !(p.sync && p.sync.daCompletare)).sort((a, b) => a.arrivo.localeCompare(b.arrivo));
  const rigaCk = p => {
    const st = G.checkin.stato(p).k, pronta = !G.schedinePren(p, cod).problemi.length, qui = p.arrivo <= oggi, inCorso = ui.ck.inCorso === p.id;
    const quando = p.arrivo === oggi ? 'Arriva oggi' : p.arrivo === ieri ? 'Arrivato ieri' : p.arrivo === G.addDays(oggi, 1) ? 'Arriva domani' : 'Arriva ' + dataBreve(p.arrivo);
    const segno = pronta ? pill(st === 'compilato' || st === 'controllato' ? 'Compilato dagli ospiti' : 'Dati pronti', 'ok') : st === 'attesa' ? pill('In attesa degli ospiti', 'warn') : st === 'nessuno' ? pill('Link da mandare', 'bad') : pill('Dati incompleti', 'bad');
    const az = pronta && qui && nube && algCollegata((S.d.unita[p.unitaId] || {}).strutturaId) ? `<button class="btn sm primary" data-act="alg-invia" data-id="${esc(p.id)}"${inCorso ? ' disabled' : ''}>${inCorso ? 'Invio in corso…' : 'Documenti visti: invia'}</button>`
      : `<button class="btn sm" data-act="apri" data-id="${esc(p.id)}">${st === 'nessuno' && !pronta ? 'Prepara il link' : 'Apri'}</button>`;
    return `<div class="riga"><button class="riga-chi" data-act="apri" data-id="${esc(p.id)}">${avatar(p)}<span><b>${esc(nomeP(p))}</b><small>${esc(quando)}, ${esc(nomeUnita(p.unitaId))}, ${plur(notti(p), 'notte', 'notti')}</small></span></button><div class="riga-dx">${segno}${az}</div></div>`;
  };
  const esitoCk = ui.ck.esito && S.d.prenotazioni[ui.ck.esito.id] ? `<div class="card-b">${esitoInvioHtml({ ...ui.ck.esito, testo: nomeP(S.d.prenotazioni[ui.ck.esito.id]) + ': ' + ui.ck.esito.testo })}</div>` : '';
  const cardCheckin = accoglienza.length || esitoCk ? card({ cls: 'c-checkin', ico: 'telefono', col: 'indaco', t: 'Arrivi e check-in', s: 'Da ieri a fra tre giorni: i dati degli ospiti e l\'invio alla Polizia', flush: true,
    h: esitoCk + `<div class="righe">${accoglienza.map(rigaCk).join('')}</div>`,
    f: 'L\'invio alla Polizia si fa dal giorno dell\'arrivo, dopo aver visto i documenti.' }) : '';

  const cardGrafico = card({ cls: 'c-grafico', ico: 'trend', col: 'vivo', t: 'Occupazione dei prossimi 30 giorni', s: `${nOcc} notti vendute su ${attive.length * 30}`, az: `<span class="grande">${occ}%</span>`,
    h: graficoOcc(g30, occG, attive.length) + '<p class="muted small">Unità occupate ogni notte. Il punto è stanotte, le fasce grigie sono venerdì e sabato.</p>' });
  const colori = { booking: 'var(--ch-booking)', airbnb: 'var(--ch-airbnb)', diretto: 'var(--ch-diretto)', altro: 'var(--ch-altro)' };
  const parti = Object.keys(CANALI).map(c => ({ n: CANALI[c], v: perCanale[c] || 0, c: colori[c] }));
  const cardCanali = card({ cls: 'c-canali', ico: 'globo', col: 'indaco', t: 'Da dove arrivano', s: 'Notti dei prossimi 30 giorni, per canale',
    h: nOcc ? `<div class="torta">${ciambella(parti, nOcc, nOcc === 1 ? 'notte' : 'notti')}<div class="leg">${parti.map(p => `<div><i style="--c:${p.c}"></i><span>${p.n}</span><b>${p.v}</b><small>${Math.round(p.v / nOcc * 100)}%</small></div>`).join('')}</div></div>` : vuotoG('globo', 'Ancora nessuna notte venduta', 'Qui vedrai quanto pesa ogni canale.') });
  const evOggi = eventi.filter(e => e.dal <= oggi && oggi <= e.al).map(e => e.nome);
  const giornata = !arrivi.length && !partenze.length ? 'nessun arrivo e nessuna partenza oggi' : plur(arrivi.length, 'arrivo', 'arrivi') + ' e ' + plur(partenze.length, 'partenza', 'partenze') + ' oggi';
  return { t: saluto(), s: dataLunga(oggi) + ', ' + giornata + (evOggi.length ? '. In corso: ' + evOggi.join(', ') : ''),
    h: `<div class="cima">${hero}${widget}</div>${sezCamere}${cardCheckin}${magCardOggi()}<div class="g3${cardConf ? ' tre' : ''}">${cardDaFare}${cardProssimi}${cardConf}</div><div class="g2">${cardGrafico}${cardCanali}</div>` };
}

