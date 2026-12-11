/* ----- Rendering ----- */
function vistaCorrente() { if (SOLO) return SOLO; const h = location.hash.replace('#', ''); return h === 'altro' || VISTE.some(v => v[0] === h) ? h : 'oggi'; }
function chiediRender() {
  /* Mentre un pulsante è premuto la pagina non si ridisegna: il pulsante verrebbe sostituito sotto il dito e il clic andrebbe perso. */
  if (premuto && Date.now() - premuto < 2000) { inSospeso = true; return; }
  const a = document.activeElement;
  if (a && a.closest && a.closest('#vista') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox') { inSospeso = true; return; }
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; render(); });
}
const ico = (k, tono) => `<span class="ico ${tono || ''}">${icona(k)}</span>`;
const nomeP = p => p.referente || 'Senza nome';
const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);
function iniziali(p) {
  if (p.sync && p.sync.daCompletare) return (CANALI[p.canale] || 'Altro')[0];
  const w = String(p.referente || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  return (Array.from(w[0])[0] + (w[1] ? Array.from(w[1])[0] : '')).toUpperCase();
}
const avatar = (p, cls) => `<span class="av ch-${esc(CANALI[p.canale] ? p.canale : 'altro')}${cls ? ' ' + cls : ''}" aria-hidden="true">${esc(iniziali(p))}</span>`;
const chi = (p, sotto) => `<span class="chi">${avatar(p)}<span><b>${esc(nomeP(p))}</b><small>${esc(sotto)}</small></span></span>`;
const TINTE = { '': 'accent', rosa: 'rosa', ok: 'verde', warn: 'arancio', bad: 'rosso', info: 'blu', brass: 'arancio', viola: 'indaco' };
function card(o) {
  const col = o.col || (o.tono === 'neutro' ? '' : TINTE[o.tono || '']);
  const segno = `<span class="tile${col ? '' : ' spento'}"${col ? ` style="--c:var(--${col})"` : ''}>${icona(o.ico)}</span>`;
  return `<section class="card${o.cls ? ' ' + o.cls : ''}"><div class="card-h">${segno}<h2>${o.t}${o.s ? `<span class="sub">${o.s}</span>` : ''}</h2>${o.az || ''}</div><div class="card-b${o.flush ? ' flush' : ''}">${o.h}</div>${o.f ? `<div class="card-f">${o.f}</div>` : ''}</section>`;
}
/* Ogni unità ha il suo colore, sempre lo stesso in tutte le schermate. */
const TINTE_U = [['#0b8a6a', '#45d3a4'], ['#1763d6', '#63adff'], ['#6a3fd0', '#ab8ffb'], ['#c9780a', '#f8bb52'], ['#c7365f', '#f690ab'], ['#0e7f96', '#58cde2'], ['#4543c9', '#9391ff'], ['#b8532a', '#f09f74'], ['#3f4a5a', '#8e9aab'], ['#2f7a3a', '#83cc86']];
function tinteUnita() { const m = {}; unitaOrd().forEach((u, i) => { const t = TINTE_U[i % TINTE_U.length]; m[u.id] = `--c1:${t[0]};--c2:${t[1]}`; }); return m; }
function monogramma(nome) {
  const w = String(nome || '').trim().split(/\s+/).filter(x => x && !/^(la|le|il|lo|i|gli|l'|the|di|del|della|dei)$/i.test(x));
  if (!w.length) return '?';
  const num = w.find(x => /^\d+$/.test(x)), a = Array.from(w[0]);
  if (num && num !== w[0]) return a[0].toUpperCase() + num;
  if (w.length > 1) return a[0].toUpperCase() + Array.from(w[1])[0].toUpperCase();
  return a[0].toUpperCase() + (a[1] || '').toLowerCase();
}
/* Il listino del momento: il prezzo consigliato di una notte con le regole, gli eventi e le vendite di adesso.
   Una notte chiusa a mano sui portali risulta occupata, ma non conta tra gli alloggi venduti. */
function listino() {
  const oggi = G.todayStr(), im = imp(), eventi = arr('eventi'), attive = unitaAttive(), piene = {}, vendute = {};
  for (const p of prenAttive()) {
    const chiusa = G.chiusura(p);
    for (let g = p.arrivo > oggi ? p.arrivo : oggi; g < p.partenza; g = G.addDays(g, 1)) { (piene[g] || (piene[g] = new Set())).add(p.unitaId); if (!chiusa) (vendute[g] || (vendute[g] = new Set())).add(p.unitaId); }
  }
  const occ = (u, g) => { const altre = attive.filter(x => x.id !== u.id && x.strutturaId === u.strutturaId), v = vendute[g]; return { altre: altre.length, vendute: v ? altre.filter(x => v.has(x.id)).length : 0 }; };
  const dettaglio = (u, g) => G.prezzoDettaglio(u, g, im, eventi, oggi, occ(u, g));
  /* Il prezzo letto su Booking per quella notte, se qualcuno lo ha letto: [prezzo, 1 se la notte è aperta]. */
  const portale = (u, g) => { const d = (S.d.portali || {})['booking-' + u.id]; return d && d.notti ? d.notti[g] : undefined; };
  return { oggi, im, eventi, dettaglio, portale, notte: (u, g) => dettaglio(u, g).prezzo, occupata: (u, g) => !!(piene[g] && piene[g].has(u.id)), eventiDi: g => eventi.filter(e => e.dal <= g && g <= e.al) };
}
const vuotoG = (icn, titolo, testo, az) => `<div class="vuoto-g">${ico(icn, 'neutro')}<b>${titolo}</b><span>${testo}</span>${az || ''}</div>`;
const unitaAttive = () => unitaOrd().filter(u => u.attiva !== false);
const statoPren = p => p.stato === 'cancellata' ? pill('Cancellata', 'bad') : G.chiusura(p) ? pill('Data chiusa') : p.sync && p.sync.daCompletare ? pill('Da completare', 'warn') : p.stato === 'opzione' ? pill('Opzione', 'warn') : p.pagato ? pill('Saldata', 'ok') : pill('Da saldare', 'warn');

function avvisiHtml() {
  const a = [], w = t => `<div class="avviso">${icona('allerta')}<span>${t}</span></div>`;
  if (S.errore) a.push(`<div class="avviso bad">${icona('allerta')}<span>${esc(S.errore)}</span></div>`);
  if (S.mode === 'locale') a.push(w('I dati restano solo in questo browser e non sono condivisi con altre persone.'));
  return a.join('');
}
function installaHtml(classe) {
  if (!S.desk || !S.desk.install) return '';
  if (S.install === 'available') return `<button class="${classe}" data-act="installa">${icona('download')}<span class="lbl-lunga">Installa come app</span><span class="lbl-corta">Installa</span></button>`;
  if (S.install === 'installed' && S.desk.install.open && !S.desk.window) return `<button class="${classe}" data-act="apri-app">Apri l'app</button>`;
  return '';
}
function contatori() {
  const oggi = G.todayStr(), ieri = G.addDays(oggi, -1), P = prenVere();
  return { pulizie: P.filter(p => p.partenza === oggi && !p.puliziaFatta).length, schedine: P.filter(p => !p.schedineInviate && (p.arrivo === oggi || p.arrivo === ieri)).length, prenotazioni: P.filter(p => p.sync && p.sync.daCompletare && p.partenza >= oggi).length, risposte: astDaGuardare() };
}
const VERSIONE = 'Versione 20';
function railFoot() {
  const st = statoSync();
  const dati = S.mode === 'cloud' ? (S.lento ? 'Senza connessione' : 'Dati sincronizzati') : S.mode === 'locale' ? 'Dati solo su questo dispositivo' : 'Collegamento in corso';
  const portali = st && st.ultimo ? `<div class="stato-dati" title="Ultima lettura di Booking e Airbnb"><i></i><span class="txt">Portali letti ${esc(oraBreve(st.ultimo))}</span></div>` : '';
  return `<div class="stato-dati${S.mode === 'cloud' && !S.lento ? '' : ' loc'}" title="${dati}"><i></i><span class="txt">${dati}</span></div>${portali}<span class="versione">${VERSIONE}</span>`;
}
const scheletro = () => `<div class="cima"><div class="schel" style="height:286px;border-radius:26px"></div><div class="wgs">${'<div class="schel" style="height:134px"></div>'.repeat(2)}<div class="schel" style="height:134px;grid-column:1 / -1"></div></div></div><div class="camere">${'<div class="schel" style="height:218px"></div>'.repeat(4)}</div><p class="vuoto" role="status">Carico i dati…</p>`;
const barraScritta = new WeakMap();
function render() {
  const v = vistaCorrente(), el = $('#vista'), main = $('#main'), st = main.scrollTop, sc = $('.plan-scroll'), sl = sc ? sc.scrollLeft : null;
  const caricando = S.mode === 'avvio' || (S.mode === 'cloud' && !COLL.every(k => S.pronto[k]) && !S.lento);
  const n = caricando ? {} : contatori();
  const cnt = k => n[k] ? `<span class="cnt">${n[k]}</span>` : '';
  /* La colonna e la barra in basso si riscrivono solo se cambiano: così i numeri rossi non ricominciano la loro animazione a ogni ridisegno. */
  const riscrivi = (el, h) => { if (barraScritta.get(el) !== h) { el.innerHTML = h; barraScritta.set(el, h); } };
  riscrivi($('#nav'), VISTE.map(([k, l]) => `<a href="#${k}" title="${l}"${k === v ? ' aria-current="page"' : ''}><span class="nav-i n-${k}">${icona(k)}</span><span class="lbl">${l}</span>${cnt(k)}</a>`).join(''));
  const inAltro = ['altro', 'magazzino', 'risposte', 'schedine', 'prezzi', 'impostazioni'].includes(v);
  riscrivi($('#tabs'), SCHEDE.map(([k, l]) => `<a href="#${k}"${(k === v || (k === 'altro' && inAltro)) ? ' aria-current="page"' : ''}>${icona(k)}<span>${l}</span>${k === 'altro' ? ((n.schedine || 0) + (n.risposte || 0) ? `<span class="cnt">${(n.schedine || 0) + (n.risposte || 0)}</span>` : '') : cnt(k)}</a>`).join(''));
  $('#rail-foot').innerHTML = railFoot();
  $('#inst').innerHTML = installaHtml('btn');
  const out = caricando ? { t: 'Gestionale', s: '', h: scheletro() }
    : ({ oggi: vOggi, planning: vPlanning, prenotazioni: vPrenotazioni, pulizie: vPulizie, magazzino: vMagazzino, risposte: vRisposte, schedine: vSchedine, prezzi: vPrezzi, impostazioni: vImpostazioni, altro: vAltro })[v]();
  $('#titolo').textContent = out.t; $('#sotto').textContent = out.s || '';
  const anima = !caricando && ui.anima; if (!caricando) ui.anima = false;
  /* La sezione aperta, per lo stile: ogni sezione tinge lo sfondo con il colore della sua icona (vedi stile.css, versione 17). */
  main.dataset.v = caricando ? '' : v;
  el.classList.toggle('entra', anima);
  /* Cambiando sezione il titolo si dissolve in quello nuovo: la classe va tolta e rimessa perché l'animazione riparta. */
  if (anima) { const bt = $('.barra-t'); bt.classList.remove('cambia'); void bt.offsetWidth; bt.classList.add('cambia'); }
  el.innerHTML = avvisiHtml() + out.h;
  const sc2 = $('.plan-scroll'); if (sc2 && sl != null) sc2.scrollLeft = sl;
  main.scrollTop = st;
  segnaNav(); segnaSeg();
  if (ui.ast.aperta) astRidisegna();
}
/* Il segno della sezione scelta è uno solo (#nav::before nella colonna, .tabs::before nella barra del telefono) e scivola da una voce all'altra:
   qui gli si dice dove sta la voce scelta. Le voci vengono ridisegnate a ogni render, il segno no: per questo può muoversi.
   La prima volta si mette al suo posto senza movimento ("pronto" arriva un attimo dopo). */
function segnaNav() {
  const nav = $('#nav'), a = nav.querySelector('a[aria-current="page"]'), tabs = $('#tabs'), i = [...tabs.children].findIndex(x => x.hasAttribute('aria-current'));
  nav.style.setProperty('--on', a ? 1 : 0);
  if (a) { nav.style.setProperty('--y', a.offsetTop + 'px'); nav.style.setProperty('--h', a.offsetHeight + 'px'); }
  tabs.style.setProperty('--on', i < 0 ? 0 : 1);
  if (i >= 0) tabs.style.setProperty('--i', i);
  if (!nav.classList.contains('pronto')) requestAnimationFrame(() => requestAnimationFrame(() => { nav.classList.add('pronto'); tabs.classList.add('pronto'); }));
}
/* Nei selettori a più voci (.seg) la voce scelta scivola dalla vecchia posizione alla nuova. Il selettore viene ridisegnato a ogni render:
   si ricorda dov'era la voce scelta (sezione per sezione, selettore per selettore), la si rimette lì e un attimo dopo la si manda al posto nuovo.
   Vale solo per i selettori della pagina, che cambiano con un render: quelli dentro una finestra restano come sono (vedi stile.css, .seg.scorre). */
const segPrima = {};
function segnaSeg(fermo) {
  const v = vistaCorrente();
  document.querySelectorAll('#vista .seg').forEach((seg, n) => {
    seg.classList.add('scorre');
    const b = seg.querySelector('button[aria-pressed="true"]'), k = v + ':' + n, prima = segPrima[k];
    if (!b) { seg.classList.remove('scorre'); return; }
    const ora = { x: b.offsetLeft, w: b.offsetWidth }, metti = o => { seg.style.setProperty('--x', o.x + 'px'); seg.style.setProperty('--w', o.w + 'px'); };
    segPrima[k] = ora;
    if (fermo || !prima || (prima.x === ora.x && prima.w === ora.w)) { metti(ora); return; }
    metti(prima);
    requestAnimationFrame(() => requestAnimationFrame(() => { seg.classList.add('via'); metti(ora); }));
  });
}

function statoSch(p) {
  if (p.schedineInviate) return { k: 'ok', t: 'Schedine inviate' };
  const osp = p.ospiti || [], att = persone(p) || 1, cod = codItalia(), ck = G.checkin.stato(p).k;
  const tutteOk = osp.length > 0 && osp.every(o => G.schedinaRiga(o, p.arrivo, notti(p), cod).ok);
  if (osp.length >= att && tutteOk) return { k: 'warn', t: ck === 'compilato' || ck === 'controllato' ? 'Compilate dagli ospiti, da inviare' : 'Schedine pronte, da inviare' };
  if (ck === 'attesa' && !osp.length) return { k: 'bad', t: 'In attesa del check-in online' };
  return { k: 'bad', t: 'Schedine: ' + osp.length + ' di ' + att + ' ospiti' + (osp.length && !tutteOk ? ', dati incompleti' : '') };
}
function rigaPren(p, extra) {
  return `<div class="riga"><button class="riga-chi" data-act="apri" data-id="${esc(p.id)}">${avatar(p)}<span><b>${esc(nomeP(p))}</b>
    <small>${esc(nomeUnita(p.unitaId))}, ${plur(notti(p), 'notte', 'notti')}${persone(p) ? ', ' + plur(persone(p), 'ospite', 'ospiti') : ''}</small></span></button><div class="riga-dx">${extra || ''}</div></div>`;
}
function compitiPulizia(da, a) {
  const P = prenVere();
  return P.filter(p => p.partenza >= da && p.partenza <= a).map(p => ({ p, data: p.partenza, pross: P.filter(q => q.unitaId === p.unitaId && q.id !== p.id && q.arrivo >= p.partenza).sort((x, y) => x.arrivo.localeCompare(y.arrivo))[0] || null }))
    .sort((x, y) => x.data.localeCompare(y.data) || nomeUnita(x.p.unitaId).localeCompare(nomeUnita(y.p.unitaId), 'it'));
}
function rigaPulizia(t) {
  const p = t.p, stesso = t.pross && t.pross.arrivo === t.data;
  return `<div class="riga"><label class="riga-chi check"><input type="checkbox" data-act="pulizia" data-id="${esc(p.id)}" ${p.puliziaFatta ? 'checked' : ''}>
    <span><b>${esc(nomeUnita(p.unitaId))}</b><small>Esce ${esc(nomeP(p))}</small></span></label>
    <div class="riga-dx">${stesso ? pill('Arrivo lo stesso giorno', 'warn') : `<span class="muted small">${t.pross ? 'Prossimo arrivo ' + esc(dataBreve(t.pross.arrivo)) : 'Nessun arrivo in vista'}</span>`}${p.puliziaFatta ? pill('Fatta', 'ok') : ''}</div>${p.puliziaFatta ? '' : magDaPortare(p, t.pross)}</div>`;
}

