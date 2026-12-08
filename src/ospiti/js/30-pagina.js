/* ===== Pagina per gli ospiti (check-in online) =====
   L'ospite la apre dal link che riceve. Il codice della prenotazione sta dopo il # dell'indirizzo, quindi non arriva mai a chi ospita la pagina.
   Parla con una sola funzione del server ("checkin"): le chiede di che soggiorno si tratta, le tabelle dei codici, e le consegna gli ospiti.
   Il server non restituisce mai i dati già scritti: chi ha il link può mandarli, non rileggerli.
   I controlli sono gli stessi del server (G.checkin.pulisci): qui servono a dire subito che cosa manca, là a decidere che cosa si tiene. */
const CONF = window.__CHECKIN_CONFIG || { url: '%%SUPABASE_URL%%', key: '%%SUPABASE_KEY%%' };
const CODICE = (/[A-Za-z0-9]{24,64}/.exec(location.hash) || [''])[0];
const MEMORIA = 'checkin-' + CODICE.slice(0, 12);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICO = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  globo: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>',
  utenti: '<circle cx="9" cy="8" r="3.3"/><path d="M2.8 19.5c.7-3.4 3.1-5 6.2-5s5.5 1.6 6.2 5M16 4.9a3.3 3.3 0 0 1 0 6.2M17.6 14.8c1.9.7 3.1 2.2 3.6 4.7"/>',
  piu: '<path d="M12 5v14M5 12h14"/>',
  meno: '<path d="M5 12h14"/>',
  chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
  allerta: '<path d="M12 4.5l8.5 15h-17zM12 10v4.5M12 17.2h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8h.01"/>',
  orologio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  link: '<path d="M10 13.5a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10.5a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  rete: '<path d="M4.5 9.5a11 11 0 0 1 15 0M7.5 13a6.5 6.5 0 0 1 9 0M12 17.2h.01M4 4l16 16"/>',
};
const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICO[k] || ''}</svg>`;
const tocco = () => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };

/* Lo stato della pagina. "fase": carico, modulo, invio, fatto, chiuso (già controllati o inviati), nonValido, scaduto, rete, troppe. */
const S = { fase: 'carico', lingua: 'en', info: null, gruppo: 'famiglia', ospiti: [], privacy: false, provato: false, avviso: '', dalServer: {} };
const T = { stati: [], documenti: [], comuni: null, inArrivo: null };
let PAESI = [], APERTA = null, daRicordare = 0, daConfermare = -1;
const t = () => TESTI[S.lingua] || TESTI.en;

/* ----- Parlare con il server ----- */
async function chiedi(corpo) {
  let r;
  try {
    r = await fetch(CONF.url + '/functions/v1/checkin', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CONF.key }, body: JSON.stringify({ ...corpo, c: CODICE }),
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined });
  } catch (e) { return { stato: 0, corpo: { ok: false, motivo: 'rete' } }; }
  let dati = null;
  try { dati = await r.json(); } catch (e) { /* risposta non leggibile: vale come errore */ }
  return { stato: r.status, corpo: dati && typeof dati === 'object' ? dati : { ok: false, motivo: 'errore' } };
}
/* I comuni sono tanti (più di undicimila): si scaricano solo quando servono, una volta sola. */
function caricaComuni() {
  if (T.comuni) return Promise.resolve(true);
  if (!T.inArrivo) T.inArrivo = chiedi({ a: 'tabelle', t: 'comuni' }).then(r => {
    T.inArrivo = null;
    if (!r.corpo.ok || !Array.isArray(r.corpo.righe)) return false;
    T.comuni = r.corpo.righe.map(x => String(x).split('|'));
    return true;
  });
  return T.inArrivo;
}

/* ----- Nomi e date nella lingua dell'ospite ----- */
const MINUSCOLE = /^(di|del|dello|della|dei|degli|delle|da|dal|in|nel|nella|sul|sulla|sui|al|alla|allo|ai|a|e|ed|con|per|la|le|lo|il|i|gli|de|sopra|sotto)$/;
/* I nomi delle tabelle sono tutti in maiuscolo: qui diventano "Sant'Ambrogio di Valpolicella". */
function titolo(s) {
  return String(s || '').toLowerCase().split(' ').map((w, i) => i && MINUSCOLE.test(w) ? w : w.replace(/(^|[-'\/(])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase())).join(' ')
    .replace(/ (D|Dell|Nell|Sull|All|Dall)'/g, m => m.toLowerCase());
}
const chiave = s => G.normNome(s).replace(/[-'\/]/g, ' ').replace(/\s+/g, ' ').trim();
const ALTRI_NOMI = { US: ['USA', 'US', 'AMERICA', 'EEUU', 'UNITED STATES OF AMERICA'], GB: ['UK', 'GREAT BRITAIN', 'ENGLAND', 'SCOTLAND', 'WALES', 'GRAN BRETAGNA', 'INGHILTERRA', 'ANGLETERRE', 'INGLATERRA', 'GROSSBRITANNIEN', 'ENGLAND'], NL: ['HOLLAND', 'OLANDA', 'HOLLANDE', 'HOLANDA'], AE: ['UAE', 'EMIRATES'], KR: ['SOUTH KOREA', 'COREA', 'KOREA'], CZ: ['CZECH REPUBLIC', 'REPUBBLICA CECA', 'TSCHECHIEN'], RU: ['RUSSIA'], CH: ['SUISSE', 'SVIZZERA', 'SCHWEIZ'] };
/* L'elenco dei paesi: codice della Polizia, nome nella lingua scelta, e tutti i modi in cui si può cercare (le cinque lingue più il nome della tabella). */
function preparaPaesi() {
  const perNome = new Map(T.stati.filter(r => !r[3]).map(r => [r[1], r[0]]));
  const nomi = {};
  for (const [l] of LINGUE) { try { nomi[l] = new Intl.DisplayNames([LOC[l]], { type: 'region' }); } catch (e) { nomi[l] = null; } }
  const nome = (l, iso) => { try { const n = nomi[l] ? nomi[l].of(iso) : ''; return n && n !== iso ? n : ''; } catch (e) { return ''; } };
  const out = [];
  for (const iso of Object.keys(PAESI_IT)) {
    const c = perNome.get(PAESI_IT[iso]);
    if (!c) continue;
    const chiavi = new Set([chiave(PAESI_IT[iso])].concat(LINGUE.map(([l]) => chiave(nome(l, iso))), (ALTRI_NOMI[iso] || []).map(chiave)).filter(Boolean));
    out.push({ iso, c, nome: nome(S.lingua, iso) || titolo(PAESI_IT[iso]), chiavi: Array.from(chiavi) });
  }
  const apolide = perNome.get('APOLIDE');
  if (apolide) out.push({ iso: 'apolide', c: apolide, nome: t().apolide, chiavi: Array.from(new Set(LINGUE.map(([l]) => chiave(TESTI[l].apolide)).concat(['STATELESS']))), soloCittadinanza: true });
  let confronta = (a, b) => a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0;
  try { const c = new Intl.Collator(LOC[S.lingua]); confronta = (a, b) => c.compare(a.nome, b.nome); } catch (e) { /* ordine semplice */ }
  PAESI = out.sort(confronta);
}
const paese = iso => PAESI.find(p => p.iso === iso) || null;
const codicePaese = iso => (paese(iso) || {}).c || '';
/* tp: "paese" e "docPaese" (l'Italia non c'è: per quella si sceglie "In Italia"), "citt" (c'è anche Apolide). */
function cercaPaesi(testo, tp, o) {
  const q = chiave(testo), ammesso = p => tp === 'citt' ? true : !p.soloCittadinanza && p.iso !== 'IT';
  if (!q) {
    const primi = (tp === 'citt' ? [o.natoItalia ? 'IT' : o.paese] : []).concat(PAESI_PRIMI[S.lingua] || []);
    return Array.from(new Set(primi.filter(Boolean))).map(paese).filter(p => p && ammesso(p)).slice(0, 6);
  }
  const a = [], b = [];
  for (const p of PAESI) { if (!ammesso(p)) continue; if (p.chiavi.some(k => k.startsWith(q))) a.push(p); else if (p.chiavi.some(k => k.includes(q))) b.push(p); }
  return a.concat(b).slice(0, 8);
}
const fmt = (s, o) => new Intl.DateTimeFormat(LOC[S.lingua], { ...o, timeZone: 'UTC' }).format(G.toDate(s));
const nomeComune = l => titolo(l.d) + (l.p ? ' (' + l.p + ')' : '');

/* ----- Gli ospiti come li scrive chi compila ----- */
const nuovoOspite = () => ({ cognome: '', nome: '', sesso: '', gg: '', mm: '', aaaa: '', natoItalia: S.lingua === 'it', comune: null, comuneT: '', paese: '', paeseT: '', citt: '', cittT: '', cittMia: false,
  docTipo: '', docNumero: '', docItalia: S.lingua === 'it', docComune: null, docComuneT: '', docPaese: '', docPaeseT: '', docMio: false });
function dataISO(o) {
  const a = Number(o.aaaa), m = Number(o.mm), g = Number(o.gg);
  if (!/^\d{4}$/.test(o.aaaa) || !(m >= 1 && m <= 12) || !(g >= 1 && g <= 31)) return '';
  const s = o.aaaa + '-' + G.pad2(m) + '-' + G.pad2(g);
  return G.fmtISO(G.toDate(s)) === s && a >= 1900 ? s : '';
}
/* L'ospite nella forma che il server si aspetta: solo i codici, mai i nomi dei luoghi. */
function grezzo(o, i) {
  const g = { cognome: o.cognome, nome: o.nome, sesso: o.sesso, nascita: dataISO(o), natoItalia: !!o.natoItalia, cittadinanza: codicePaese(o.citt) };
  if (o.natoItalia) g.comuneNascita = o.comune ? o.comune.c : ''; else g.statoNascita = codicePaese(o.paese);
  if (i === 0) { g.docTipo = o.docTipo; g.docNumero = o.docNumero; g.docLuogo = o.docItalia ? (o.docComune ? o.docComune.c : '') : codicePaese(o.docPaese); }
  return g;
}
/* Le tabelle per il controllo fatto qui: gli stati, più i comuni già scelti (la tabella intera può non essere ancora arrivata). */
function tabLocale() {
  const m = new Map(T.stati.map(r => [r[0], r])), doc = new Set(T.documenti.map(r => r[0]));
  for (const o of S.ospiti) for (const l of [o.comune, o.docComune]) if (l && l.c) m.set(l.c, [l.c, l.d, l.p, l.fine || '']);
  return { luogo: c => m.get(c) || null, documento: c => doc.has(c), italia: (T.stati.find(r => r[1] === 'ITALIA') || [])[0] || '' };
}
const CAMPI = [[/^cognome$/, 'cognome'], [/^nome$/, 'nome'], [/^sesso$/, 'sesso'], [/^data di nascita$/, 'nascita'], [/(comune|provincia|stato) di nascita|tabella Stati/, 'luogo'], [/^cittadinanza$/, 'cittadinanza'],
  [/^tipo di documento$/, 'docTipo'], [/^numero del documento$/, 'docNumero'], [/^luogo di rilascio/, 'docLuogo']];
const campoDi = errore => (CAMPI.find(x => x[0].test(errore)) || [])[1] || '';
/* Che cosa manca a ogni ospite (i nomi dei campi), quanti sono completi. */
function controlla() {
  const esito = G.checkin.pulisci(S.ospiti.map(grezzo), S.gruppo, tabLocale(), S.info.dal, Math.max(1, G.diffDays(S.info.dal, S.info.al)));
  const campi = S.ospiti.map(() => new Set());
  for (const e of esito.errori) if (campi[e.i]) for (const c of e.campi) { const k = campoDi(c); if (k) campi[e.i].add(k); }
  for (const i of Object.keys(S.dalServer)) if (campi[i]) S.dalServer[i].forEach(k => campi[i].add(k));
  const completi = campi.filter(s => !s.size).length;
  return { campi, completi, tutto: completi === S.ospiti.length && S.ospiti.length > 0 };
}

/* ----- Quello che si è scritto resta finché la scheda del browser è aperta, così un ricaricamento non lo cancella ----- */
function ricorda() {
  clearTimeout(daRicordare);
  daRicordare = setTimeout(() => { try { sessionStorage.setItem(MEMORIA, JSON.stringify({ v: 1, gruppo: S.gruppo, ospiti: S.ospiti, privacy: S.privacy })); } catch (e) { /* senza memoria si va avanti lo stesso */ } }, 350);
}
function dimentica() { clearTimeout(daRicordare); try { sessionStorage.removeItem(MEMORIA); } catch (e) { /* niente da togliere */ } }
function ripresa() {
  try {
    const b = JSON.parse(sessionStorage.getItem(MEMORIA) || 'null');
    if (!b || b.v !== 1 || !Array.isArray(b.ospiti) || !b.ospiti.length) return null;
    const testo = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', luogo = l => l && typeof l === 'object' && /^\d{9}$/.test(l.c || '') ? { c: l.c, d: testo(l.d, 80), p: testo(l.p, 2), fine: testo(l.fine, 10) } : null;
    return { gruppo: b.gruppo === 'gruppo' ? 'gruppo' : 'famiglia', privacy: b.privacy === true,
      ospiti: b.ospiti.slice(0, G.checkin.MAX).map(x => { x = x && typeof x === 'object' ? x : {}; return { ...nuovoOspite(), cognome: testo(x.cognome, 50), nome: testo(x.nome, 30), sesso: x.sesso === '1' || x.sesso === '2' ? x.sesso : '',
        gg: testo(x.gg, 2).replace(/\D/g, ''), mm: testo(x.mm, 2).replace(/\D/g, ''), aaaa: testo(x.aaaa, 4).replace(/\D/g, ''), natoItalia: x.natoItalia === true, comune: luogo(x.comune), comuneT: testo(x.comuneT, 60), paese: testo(x.paese, 8), paeseT: testo(x.paeseT, 60),
        citt: testo(x.citt, 8), cittT: testo(x.cittT, 60), cittMia: x.cittMia === true, docTipo: testo(x.docTipo, 5), docNumero: testo(x.docNumero, 24), docItalia: x.docItalia === true, docComune: luogo(x.docComune), docComuneT: testo(x.docComuneT, 60),
        docPaese: testo(x.docPaese, 8), docPaeseT: testo(x.docPaeseT, 60), docMio: x.docMio === true }; }) };
  } catch (e) { return null; }
}

/* ----- Disegno ----- */
const cimaHtml = () => `<header class="cima"><b>${esc(t().titolo)}</b><label class="lingua">${ic('globo')}<span>${esc((LINGUE.find(x => x[0] === S.lingua) || LINGUE[1])[1])}</span><select id="lingua" aria-label="${esc(t().lingua)}">${LINGUE.map(([k, n]) => `<option value="${k}"${k === S.lingua ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></header>`;
function passHtml(timbro) {
  const i = S.info, tt = t(), n = Math.max(1, G.diffDays(i.dal, i.al)), questAnno = new Date().getFullYear();
  const parti = s => { const d = G.toDate(s); return { g: d.getUTCDate(), m: fmt(s, { month: 'long' }) + (d.getUTCFullYear() !== questAnno ? ' ' + d.getUTCFullYear() : ''), s: fmt(s, { weekday: 'long' }) }; };
  const a = parti(i.dal), b = parti(i.al);
  return `<section class="pass" aria-label="${esc((i.struttura ? i.struttura + ': ' : '') + tt.arrivo + ' ' + fmt(i.dal, { day: 'numeric', month: 'long' }) + ', ' + tt.partenza + ' ' + fmt(i.al, { day: 'numeric', month: 'long' }))}">
    <div class="pass-su"><h1>${esc(i.struttura || tt.titolo)}</h1>
      <div class="tratta"><div class="capo"><small>${esc(tt.arrivo)}</small><b>${a.g}</b><span>${esc(a.m)}</span><i>${esc(a.s)}</i></div>
        <div class="mezzo"><em>${esc(tt.notti(n))}</em></div>
        <div class="capo dx"><small>${esc(tt.partenza)}</small><b>${b.g}</b><span>${esc(b.m)}</span><i>${esc(b.s)}</i></div></div></div>
    <div class="pass-giu"><span>${ic('utenti')}<span id="pass-n">${esc(tt.ospitiN(S.ospiti.length || i.attesi || 1))}</span></span>${timbro ? `<span class="timbro">${ic('check')}${esc(tt.ricevuti)}</span>` : ''}</div></section>`;
}
const piedeHtml = () => { const i = S.info || {}, nome = i.firma || i.struttura || ''; return `<footer class="piede">${esc(nome)}${i.telefono ? `${nome ? '<br>' : ''}${esc(t().info('')).trim()} <a href="tel:${esc(String(i.telefono).replace(/[^\d+]/g, ''))}">${esc(i.telefono)}</a>` : ''}</footer>`; };
const pillHtml = (i, n) => `<span class="pill ${n ? (S.provato ? 'ko' : '') : 'ok'}" id="osp-${i}-p">${n ? esc(t().manca(n)) : ic('check') + esc(t().completo)}</span>`;
const segHtml = (nome, i, voci, valore, etichetta) => `<div class="seg" role="radiogroup" aria-label="${esc(etichetta)}">${voci.map(([v, l], n) => `<button type="button" role="radio" id="o${i}-${nome}-${v}" aria-checked="${valore === v}" tabindex="${valore === v || (!voci.some(x => x[0] === valore) && n === 0) ? 0 : -1}" data-seg="${nome}" data-i="${i}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
const errHtml = id => `<p class="err" id="${id}-e" hidden></p>`;
/* Il campo "scrivi e scegli dall'elenco": tp dice che cosa si sceglie (comune, paese, citt, docComune, docPaese). */
function tendinaHtml(o, i, tp, etichetta) {
  const id = 'o' + i + '-' + tp, comune = tp === 'comune' || tp === 'docComune', v = o[tp], scelto = comune ? !!v : !!paese(v);
  const testo = scelto ? (comune ? nomeComune(v) : paese(v).nome) : o[tp + 'T'];
  return `<label for="${id}">${esc(etichetta)}</label><div class="scelta"><input id="${id}" class="${scelto ? 'ok' : ''}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-l" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="60" data-i="${i}" data-t="${tp}" value="${esc(testo)}" placeholder="${esc(comune ? t().scriviScegli : t().scriviPaese)}"><ul class="voci" id="${id}-l" role="listbox" aria-label="${esc(etichetta)}" hidden></ul></div>`;
}
function ospiteHtml(o, i) {
  const tt = t(), capo = i === 0, id = f => 'o' + i + '-' + f, auto = v => capo ? v : 'off';
  const mesi = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(LOC[S.lingua], { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, m, 1))));
  const comuni = T.documenti.filter(r => ['IDENT', 'IDELE', 'PASOR', 'PATEN'].includes(r[0])).map(r => r[0]), ordine = (S.lingua === 'it' ? ['IDENT', 'IDELE', 'PASOR', 'PATEN'] : ['PASOR', 'IDENT', 'IDELE', 'PATEN']).filter(c => comuni.includes(c));
  const altri = T.documenti.filter(r => !comuni.includes(r[0])), opz = (c, n) => `<option value="${esc(c)}"${o.docTipo === c ? ' selected' : ''}>${esc(n)}</option>`;
  return `<section class="riq" id="osp-${i}" aria-labelledby="${id('t')}">
    <div class="riq-h"><h2 id="${id('t')}">${esc(tt.ospite(i + 1))}</h2>${pillHtml(i, 0)}</div>
    <p class="riq-s">${esc(capo ? tt.capoNota : tt.altriNota)}</p>
    <div class="campi">
      <div class="f meta-l" data-campo="cognome"><label for="${id('cognome')}">${esc(tt.cognome)}</label><input id="${id('cognome')}" data-c="cognome" data-i="${i}" value="${esc(o.cognome)}" maxlength="50" autocomplete="${auto('family-name')}" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="next">${errHtml(id('cognome'))}</div>
      <div class="f meta-l" data-campo="nome"><label for="${id('nome')}">${esc(tt.nome)}</label><input id="${id('nome')}" data-c="nome" data-i="${i}" value="${esc(o.nome)}" maxlength="30" autocomplete="${auto('given-name')}" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="next">${errHtml(id('nome'))}</div>
      <div class="f" data-campo="sesso"><span class="et">${esc(tt.sesso)}</span>${segHtml('sesso', i, [['1', tt.maschio], ['2', tt.femmina]], o.sesso, tt.sesso)}${errHtml(id('sesso'))}</div>
      <div class="f" data-campo="nascita" role="group" aria-labelledby="${id('nascita-et')}"><span class="et" id="${id('nascita-et')}">${esc(tt.nascita)}</span><div class="data">
        <input id="${id('gg')}" data-c="gg" data-i="${i}" value="${esc(o.gg)}" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="${auto('bday-day')}" aria-label="${esc(tt.giorno)}" placeholder="${esc(tt.giorno)}" enterkeyhint="next">
        <select id="${id('mm')}" data-c="mm" data-i="${i}" autocomplete="${auto('bday-month')}" aria-label="${esc(tt.mese)}" class="${o.mm ? '' : 'vuoto'}"><option value="">${esc(tt.mese)}</option>${mesi.map((m, n) => `<option value="${n + 1}"${Number(o.mm) === n + 1 ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>
        <input id="${id('aaaa')}" data-c="aaaa" data-i="${i}" value="${esc(o.aaaa)}" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="${auto('bday-year')}" aria-label="${esc(tt.anno)}" placeholder="${esc(tt.anno)}" enterkeyhint="next"></div>${errHtml(id('nascita'))}</div>
      <div class="f"><span class="et">${esc(tt.natoDove)}</span>${segHtml('nato', i, [['it', tt.inItalia], ['estero', tt.allEstero]], o.natoItalia ? 'it' : 'estero', tt.natoDove)}</div>
      <div class="f" data-campo="luogo">${o.natoItalia ? tendinaHtml(o, i, 'comune', tt.comuneNascita) : tendinaHtml(o, i, 'paese', tt.statoNascita)}${errHtml(id('luogo'))}</div>
      <div class="f" data-campo="cittadinanza">${tendinaHtml(o, i, 'citt', tt.cittadinanza)}${errHtml(id('cittadinanza'))}</div>
      ${capo ? `<div class="sep"></div><h3 class="sotto">${esc(tt.documento)}</h3>
      <div class="f meta-l" data-campo="docTipo"><label for="${id('docTipo')}">${esc(tt.docTipo)}</label><select id="${id('docTipo')}" data-c="docTipo" data-i="${i}" class="${o.docTipo ? '' : 'vuoto'}"><option value="">${esc(tt.scegli)}</option>${ordine.map(c => opz(c, tt[c])).join('')}${altri.length ? `<optgroup label="${esc(tt.docAltro)}">${altri.map(r => opz(r[0], titolo(r[1]))).join('')}</optgroup>` : ''}</select>${errHtml(id('docTipo'))}</div>
      <div class="f meta-l" data-campo="docNumero"><label for="${id('docNumero')}">${esc(tt.docNumero)}</label><input id="${id('docNumero')}" class="maiusc" data-c="docNumero" data-i="${i}" value="${esc(o.docNumero)}" maxlength="24" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="next">${errHtml(id('docNumero'))}</div>
      <div class="f"><span class="et">${esc(tt.docRilascio)}</span>${segHtml('doc', i, [['it', tt.inItalia], ['estero', tt.allEstero]], o.docItalia ? 'it' : 'estero', tt.docRilascio)}</div>
      <div class="f" data-campo="docLuogo">${o.docItalia ? tendinaHtml(o, i, 'docComune', tt.docComune) : tendinaHtml(o, i, 'docPaese', tt.docStato)}${errHtml(id('docLuogo'))}</div>` : ''}
    </div>
    ${i > 0 ? `<button type="button" class="testo-b" data-az="rimuovi" data-i="${i}">${ic('meno')}<span>${esc(daConfermare === i ? tt.rimuovi + '?' : tt.rimuovi)}</span></button>` : ''}
  </section>`;
}
function moduloHtml() {
  const tt = t(), i = S.info, invio = S.fase === 'invio';
  return cimaHtml() + passHtml(false) + `<p class="intro">${esc(tt.intro)}</p>`
    + (i.compilati > 0 ? `<div class="nota">${ic('info')}<span>${esc(tt.giaNota(i.compilati))}</span></div>` : '')
    + `<form id="modulo" novalidate>`
    + (S.ospiti.length > 1 ? `<section class="riq"><div class="riq-h"><h2 id="gruppo-t">${esc(tt.viaggiate)}</h2></div><p class="riq-s">${esc(tt.viaggiateAiuto)}</p>${segHtml('gruppo', 'g', [['famiglia', tt.famiglia], ['gruppo', tt.gruppo]], S.gruppo, tt.viaggiate)}</section>` : '')
    + S.ospiti.map(ospiteHtml).join('')
    + (S.ospiti.length < G.checkin.MAX ? `<button type="button" class="aggiungi" data-az="aggiungi">${ic('piu')}${esc(tt.aggiungi)}</button>` : '')
    + `<section class="riq fine"><p class="breve">${esc(tt.privacyBreve)} <button type="button" class="link" data-az="informativa">${esc(tt.privacyLeggi)}</button></p>
      <label class="spunta" id="privacy-riga"><input type="checkbox" id="privacy-ok"${S.privacy ? ' checked' : ''}><span>${esc(tt.privacyOk)}</span></label><p class="err" id="privacy-e" hidden></p>
      <div class="nota bad" id="avviso" role="alert"${S.avviso ? '' : ' hidden'}>${ic('allerta')}<span>${esc(S.avviso)}</span></div>
      <button type="button" class="primario" id="invia" data-az="invia"${invio ? ' disabled' : ''}>${invio ? '<span class="giro"></span>' + esc(tt.invio) : esc(tt.invia)}</button>
      <p class="avanz" id="avanz"></p></section></form>` + piedeHtml();
}
function fattoHtml() {
  const tt = t(), i = S.info, giorno = fmt(i.dal, { weekday: 'long', day: 'numeric', month: 'long' });
  return cimaHtml() + passHtml(true) + `<section class="esito"><span class="tondo ok">${ic('check')}</span><h2>${esc(tt.fattoT)}</h2><p>${i.dal >= G.todayStr() ? esc(tt.fattoS(giorno)) + ' ' : ''}${esc(tt.fattoDoc)}</p>
    <div class="azioni"><button type="button" class="secondario" data-az="correggi">${esc(tt.correggi)}</button></div></section>` + piedeHtml();
}
const esitoHtml = (icona, titoloE, testo, ok, riprova) => cimaHtml() + (ok && S.info ? passHtml(true) : '') + `<section class="esito"><span class="tondo${ok ? ' ok' : ''}">${ic(icona)}</span><h2>${esc(titoloE)}</h2><p>${esc(testo)}</p>${riprova ? `<div class="azioni"><button type="button" class="secondario" data-az="riprova">${esc(t().riprova)}</button></div>` : ''}</section>` + (ok ? piedeHtml() : '');
function ridisegna() {
  const tt = t(), el = $('#pagina');
  document.documentElement.lang = S.lingua;
  document.title = tt.titolo + (S.info && S.info.struttura ? ', ' + S.info.struttura : '');
  if (S.fase === 'carico') { el.className = 'pagina'; el.innerHTML = '<div class="schel" style="height:40px;width:55%"></div><div class="schel" style="height:262px;border-radius:26px"></div><div class="schel" style="height:64px"></div><div class="schel" style="height:420px"></div>'; return; }
  APERTA = null;
  el.className = 'pagina' + (S.fase === 'fatto' || S.fase === 'chiuso' ? ' fatto' : '');
  el.innerHTML = S.fase === 'modulo' || S.fase === 'invio' ? moduloHtml() : S.fase === 'fatto' ? fattoHtml()
    : S.fase === 'chiuso' ? esitoHtml('check', tt.chiusoT, tt.chiusoS, true) : S.fase === 'scaduto' ? esitoHtml('orologio', tt.scadutoT, tt.scadutoS)
    : S.fase === 'rete' ? esitoHtml('rete', tt.reteT, tt.reteS, false, true) : S.fase === 'troppe' ? esitoHtml('orologio', tt.reteT, tt.errori.troppe, false, true) : esitoHtml('link', tt.nonValidoT, tt.nonValidoS);
  if (S.fase === 'modulo' || S.fase === 'invio') aggiornaStato();
}
/* Dopo una scelta che cambia i campi di un ospite (nato in Italia o all'estero, un paese scelto) si ridisegna solo il suo riquadro. */
function ridisegnaOspite(i, fuoco) {
  const el = $('#osp-' + i);
  if (!el) return;
  APERTA = null;
  el.outerHTML = ospiteHtml(S.ospiti[i], i);
  aggiornaStato();
  const f = fuoco && document.getElementById(fuoco);
  if (f) f.focus({ preventScroll: true });
}
/* Aggiorna quello che dipende dai dati senza ridisegnare: così chi sta scrivendo non perde il cursore. */
function aggiornaStato() {
  const k = controlla(), tt = t();
  S.ospiti.forEach((o, i) => {
    const card = $('#osp-' + i), pill = $('#osp-' + i + '-p');
    if (!card) return;
    if (pill) pill.outerHTML = pillHtml(i, k.campi[i].size);
    card.querySelectorAll('.f[data-campo]').forEach(f => {
      const ko = S.provato && k.campi[i].has(f.dataset.campo), err = f.querySelector('.err');
      f.classList.toggle('ko', ko);
      if (err) { err.hidden = !ko; err.textContent = ko ? tt.errori[f.dataset.campo] || '' : ''; }
      f.querySelectorAll('input,select').forEach(x => { if (ko) { x.setAttribute('aria-invalid', 'true'); if (err) x.setAttribute('aria-describedby', err.id); } else { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); } });
    });
  });
  const av = $('#avanz'), riga = $('#privacy-riga'), pe = $('#privacy-e'), n = $('#pass-n'), senza = S.provato && !S.privacy;
  if (av) av.textContent = tt.avanzamento(k.completi, S.ospiti.length);
  if (n) n.textContent = tt.ospitiN(S.ospiti.length);
  if (riga) riga.classList.toggle('ko', senza);
  if (pe) { pe.hidden = !senza; pe.textContent = senza ? tt.errori.privacy : ''; }
  return k;
}
function mostraAvviso(testo) { S.avviso = testo || ''; const a = $('#avviso'); if (a) { a.hidden = !S.avviso; a.querySelector('span').textContent = S.avviso; } }
function dopoModifica() { S.dalServer = {}; if (S.avviso) mostraAvviso(''); aggiornaStato(); ricorda(); }

/* ----- L'elenco che compare mentre si scrive un comune o un paese ----- */
function vociPer(el) {
  const i = Number(el.dataset.i), o = S.ospiti[i], tp = el.dataset.t, tt = t();
  if (tp === 'comune' || tp === 'docComune') {
    if (!G.normNome(el.value)) return { voci: [] };
    if (!T.comuni) { caricaComuni().then(si => { if (el.isConnected && document.activeElement === el) apriVoci(el, !si); }); return { voci: [], attesa: true }; }
    return { voci: G.suggerisciLuoghi(T.comuni, el.value, tp === 'comune' ? 'comuneNascita' : 'docLuogo', dataISO(o), G.todayStr(), 8)
      .map(r => ({ nome: titolo(r[1]) + (r[2] ? ' (' + r[2] + ')' : ''), nota: r[3] ? tt.finoAl(G.itDate(r[3])) : '', uguale: G.normNome(r[1]), dato: { c: r[0], d: r[1], p: r[2] || '', fine: r[3] || '' } })) };
  }
  return { voci: cercaPaesi(el.value, tp, o).map(p => ({ nome: p.nome, nota: '', chiavi: p.chiavi, dato: p.iso })) };
}
function apriVoci(el, guasto) {
  const lista = el.parentElement.querySelector('.voci'), r = vociPer(el), tt = t();
  if (!lista) return;
  if (APERTA && APERTA.el !== el) chiudiVoci();
  const vuoto = !r.voci.length && (r.attesa || guasto || !!G.normNome(el.value));
  if (!r.voci.length && !vuoto) { chiudiVoci(); return; }
  lista.innerHTML = r.voci.length ? r.voci.map((v, n) => `<li role="option" id="${el.id}-v${n}" data-n="${n}" aria-selected="false"><span>${esc(v.nome)}</span>${v.nota ? `<small>${esc(v.nota)}</small>` : ''}</li>`).join('')
    : `<li class="vuoto" role="presentation">${esc(r.attesa && !guasto ? tt.caricoComuni : tt.nessuno)}</li>`;
  lista.hidden = false; lista.scrollTop = 0;
  el.setAttribute('aria-expanded', 'true'); el.removeAttribute('aria-activedescendant');
  APERTA = { el, lista, voci: r.voci, attiva: -1 };
}
function chiudiVoci() {
  if (!APERTA) return;
  APERTA.lista.hidden = true; APERTA.lista.innerHTML = '';
  APERTA.el.setAttribute('aria-expanded', 'false'); APERTA.el.removeAttribute('aria-activedescendant');
  APERTA = null;
}
function attiva(n) {
  const a = APERTA; if (!a || !a.voci.length) return;
  a.attiva = (n + a.voci.length) % a.voci.length;
  a.lista.querySelectorAll('li').forEach((li, k) => { li.setAttribute('aria-selected', String(k === a.attiva)); if (k === a.attiva) { a.el.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); } });
}
/* Chi ha la cittadinanza di un paese di solito ha anche il documento di quel paese: lo si propone, finché l'ospite non sceglie altro. */
function proponiDoc(o) { if (o.docMio) return; const it = o.citt === 'IT'; o.docItalia = it; o.docPaese = !it && o.citt && o.citt !== 'apolide' ? o.citt : ''; o.docPaeseT = ''; }
function mettiScelta(o, tp, dato) {
  o[tp] = dato; o[tp + 'T'] = '';
  if (tp === 'comune' || tp === 'paese') { if (!o.cittMia) { o.citt = tp === 'comune' ? 'IT' : dato; o.cittT = ''; proponiDoc(o); } }
  else if (tp === 'citt') { o.cittMia = true; proponiDoc(o); }
  else o.docMio = true;
}
function scegliVoce(n, conDito) {
  const a = APERTA; if (!a || !a.voci[n]) return;
  const el = a.el, i = Number(el.dataset.i), o = S.ospiti[i];
  chiudiVoci();
  if (!o) return;
  mettiScelta(o, el.dataset.t, a.voci[n].dato);
  /* Sul telefono, scelta la voce, la tastiera si chiude e si vede il campo dopo. */
  if (conDito) el.blur();
  ridisegnaOspite(i, conDito ? '' : el.id);
  dopoModifica();
}
/* Chi ha scritto il nome per intero senza toccare l'elenco ha scelto lo stesso, se quel nome è uno solo. */
function sceltaScritta(el) {
  const a = APERTA; if (!a || a.el !== el) return;
  const q = chiave(el.value), uguali = q ? a.voci.map((v, n) => ({ v, n })).filter(x => x.v.chiavi ? x.v.chiavi.includes(q) : chiave(x.v.uguale) === q) : [];
  if (uguali.length === 1) scegliVoce(uguali[0].n, false); else chiudiVoci();
}

/* ----- Invio ----- */
function primoErrore() {
  const f = document.querySelector('#modulo .f.ko, #modulo .spunta.ko');
  if (!f) return;
  f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const c = f.querySelector('input, select, button[role=radio][tabindex="0"]');
  if (c && !tocco()) c.focus({ preventScroll: true });
}
async function invia() {
  if (S.fase !== 'modulo') return;
  chiudiVoci();
  S.provato = true;
  const k = aggiornaStato(), tt = t();
  if (!k.tutto || !S.privacy) { mostraAvviso(k.tutto ? tt.errori.privacy : tt.errori.controlla); primoErrore(); return; }
  S.fase = 'invio'; S.avviso = ''; ridisegna();
  const r = await chiedi({ a: 'salva', ospiti: S.ospiti.map(grezzo), gruppo: S.gruppo, lingua: S.lingua }), m = r.corpo.motivo;
  if (r.corpo.ok) { S.fase = 'fatto'; S.info.compilati = Number(r.corpo.n) || S.ospiti.length; dimentica(); ridisegna(); window.scrollTo(0, 0); return; }
  S.fase = 'modulo';
  if (m === 'controllato' || m === 'inviato') { S.fase = 'chiuso'; dimentica(); }
  else if (m === 'non-valido') S.fase = 'nonValido';
  else if (m === 'scaduto') S.fase = 'scaduto';
  else if (m === 'dati' && Array.isArray(r.corpo.errori)) {
    /* Il server ha trovato qualcosa che qui non si vedeva: lo si mostra sugli stessi campi. */
    S.dalServer = {};
    for (const e of r.corpo.errori) if (e && Array.isArray(e.campi)) S.dalServer[e.i] = e.campi.map(campoDi).filter(Boolean);
    S.avviso = tt.errori.controlla;
  } else S.avviso = m === 'troppe' ? tt.errori.troppe : tt.errori.server;
  ridisegna();
  if (S.fase === 'modulo') { if (document.querySelector('#modulo .f.ko')) primoErrore(); else { const a = $('#avviso'); if (a) a.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }
  else window.scrollTo(0, 0);
}
function apriInformativa() {
  const tt = t(), i = S.info || {}, contatto = i.email || i.telefono || '', d = $('#informativa');
  d.innerHTML = `<div class="inf"><div class="inf-h"><h2 id="inf-t">${esc(tt.privacyT)}</h2><button type="button" data-az="chiudi-inf" aria-label="${esc(tt.chiudi)}">${ic('chiudi')}</button></div><div class="inf-b">${tt.privacy.map(([h, p]) => `<div><h3>${esc(h)}</h3><p>${esc(p.replace('{titolare}', i.titolare || i.struttura || '').replace('{contatto}', contatto ? tt.contattoFrase(contatto) : ''))}</p></div>`).join('')}</div></div>`;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function chiudiInformativa() { const d = $('#informativa'); if (d.close) d.close(); else d.removeAttribute('open'); }

/* ----- Gesti ----- */
document.addEventListener('input', e => {
  const el = e.target;
  if (el.tagName === 'SELECT' || !el.dataset) return;
  if (el.id === 'privacy-ok') { S.privacy = el.checked; dopoModifica(); return; }
  const o = S.ospiti[Number(el.dataset.i)];
  if (!o) return;
  if (el.dataset.c) {
    if (el.dataset.c === 'gg' || el.dataset.c === 'aaaa') { const soloCifre = el.value.replace(/\D/g, ''); if (soloCifre !== el.value) el.value = soloCifre; }
    o[el.dataset.c] = el.value; dopoModifica();
  } else if (el.dataset.t) {
    const tp = el.dataset.t;
    o[tp] = tp === 'comune' || tp === 'docComune' ? null : ''; o[tp + 'T'] = el.value;
    if (tp === 'citt') o.cittMia = true; else if (tp === 'docComune' || tp === 'docPaese') o.docMio = true;
    el.classList.remove('ok');
    apriVoci(el); dopoModifica();
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'lingua') {
    S.lingua = TESTI[el.value] ? el.value : 'en';
    /* La lingua scelta a mano resta anche se la pagina si ricarica, finché la scheda del browser è aperta. */
    try { sessionStorage.setItem('checkin-lingua', S.lingua); } catch (e) { /* senza memoria vale fino al ricaricamento */ }
    preparaPaesi(); ridisegna(); if (S.fase === 'modulo') ricorda(); return;
  }
  if (el.tagName !== 'SELECT' || !el.dataset.c) return;
  const o = S.ospiti[Number(el.dataset.i)];
  if (!o) return;
  o[el.dataset.c] = el.value; el.classList.toggle('vuoto', !el.value); dopoModifica();
});
document.addEventListener('click', e => {
  const voce = e.target.closest && e.target.closest('.voci li[data-n]');
  if (voce) { scegliVoce(Number(voce.dataset.n), e.pointerType === 'touch' || (e.pointerType !== 'mouse' && tocco())); return; }
  if (e.target.id === 'informativa') { chiudiInformativa(); return; }
  const seg = e.target.closest && e.target.closest('[data-seg]');
  if (seg) {
    const nome = seg.dataset.seg, v = seg.dataset.v, i = Number(seg.dataset.i), o = S.ospiti[i];
    if (nome === 'gruppo') S.gruppo = v === 'gruppo' ? 'gruppo' : 'famiglia';
    else if (!o) return;
    else if (nome === 'sesso') o.sesso = v;
    else if (nome === 'nato') { if (o.natoItalia === (v === 'it')) return; o.natoItalia = v === 'it'; if (o.natoItalia) caricaComuni(); ridisegnaOspite(i, seg.id); dopoModifica(); return; }
    else if (nome === 'doc') { if (o.docItalia === (v === 'it') && o.docMio) return; o.docItalia = v === 'it'; o.docMio = true; if (o.docItalia) caricaComuni(); ridisegnaOspite(i, seg.id); dopoModifica(); return; }
    seg.parentElement.querySelectorAll('[role=radio]').forEach(b => { const si = b === seg; b.setAttribute('aria-checked', String(si)); b.tabIndex = si ? 0 : -1; });
    dopoModifica(); return;
  }
  const b = e.target.closest && e.target.closest('[data-az]');
  if (!b) return;
  const az = b.dataset.az;
  if (az === 'invia') invia();
  else if (az === 'informativa') apriInformativa();
  else if (az === 'chiudi-inf') chiudiInformativa();
  else if (az === 'correggi') { S.fase = 'modulo'; S.provato = false; ridisegna(); window.scrollTo(0, 0); }
  else if (az === 'riprova') { S.fase = 'carico'; ridisegna(); parti(); }
  else if (az === 'aggiungi') {
    if (S.ospiti.length >= G.checkin.MAX) return;
    S.ospiti.push(nuovoOspite()); daConfermare = -1; ridisegna(); ricorda();
    const n = S.ospiti.length - 1, card = $('#osp-' + n), primo = $('#o' + n + '-cognome');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (primo && !tocco()) primo.focus({ preventScroll: true });
  } else if (az === 'rimuovi') {
    const i = Number(b.dataset.i), o = S.ospiti[i];
    if (!o || i === 0) return;
    /* Un riquadro già scritto si toglie solo al secondo tocco. */
    const scritto = o.cognome || o.nome || o.gg || o.aaaa || o.comune || o.paese;
    if (scritto && daConfermare !== i) { daConfermare = i; b.querySelector('span').textContent = t().rimuovi + '?'; setTimeout(() => { if (daConfermare === i) { daConfermare = -1; if (b.isConnected) b.querySelector('span').textContent = t().rimuovi; } }, 4000); return; }
    daConfermare = -1; S.ospiti.splice(i, 1); S.dalServer = {}; ridisegna(); ricorda();
  }
});
/* Sul computer un clic sull'elenco toglierebbe il cursore dal campo prima della scelta: lo si impedisce. */
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.voci')) e.preventDefault(); });
document.addEventListener('keydown', e => {
  const el = e.target;
  if (el.getAttribute && el.getAttribute('role') === 'radio' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const tutti = Array.from(el.parentElement.querySelectorAll('[role=radio]')), altro = tutti[(tutti.indexOf(el) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : tutti.length - 1)) % tutti.length];
    e.preventDefault(); altro.click();
    const dopo = document.getElementById(altro.id); if (dopo) dopo.focus();
    return;
  }
  if (!el.dataset || !el.dataset.t) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!APERTA || APERTA.el !== el) apriVoci(el); if (APERTA) { e.preventDefault(); attiva(APERTA.attiva < 0 ? (e.key === 'ArrowDown' ? 0 : -1) : APERTA.attiva + (e.key === 'ArrowDown' ? 1 : -1)); } }
  else if (e.key === 'Enter') { e.preventDefault(); if (APERTA && APERTA.el === el && APERTA.voci.length) scegliVoce(APERTA.attiva < 0 ? 0 : APERTA.attiva, false); }
  else if (e.key === 'Escape' && APERTA) { e.preventDefault(); chiudiVoci(); }
});
document.addEventListener('focusin', e => {
  const el = e.target;
  if (!el.dataset || !el.dataset.t) return;
  const tp = el.dataset.t, o = S.ospiti[Number(el.dataset.i)], comune = tp === 'comune' || tp === 'docComune';
  if (!o) return;
  if (comune) caricaComuni();
  if (!(comune ? o[tp] : paese(o[tp]))) apriVoci(el);
  /* Sul telefono la tastiera coprirebbe l'elenco: il campo sale in cima allo schermo. */
  if (tocco()) setTimeout(() => { if (document.activeElement === el) el.closest('.f').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 280);
});
document.addEventListener('focusout', e => {
  const el = e.target;
  if (!el.dataset || !el.dataset.t) return;
  setTimeout(() => { if (el.isConnected && document.activeElement !== el) sceltaScritta(el); }, 180);
});
document.addEventListener('submit', e => e.preventDefault());

/* ----- Partenza ----- */
async function parti() {
  if (!G.checkin.codice(CODICE)) { S.fase = 'nonValido'; ridisegna(); return; }
  const [a, st, doc] = await Promise.all([chiedi({ a: 'apri' }), chiedi({ a: 'tabelle', t: 'stati' }), chiedi({ a: 'tabelle', t: 'documenti' })]);
  const m = a.corpo.motivo;
  if (!a.corpo.ok) { S.fase = m === 'non-valido' ? 'nonValido' : m === 'scaduto' ? 'scaduto' : m === 'troppe' ? 'troppe' : 'rete'; ridisegna(); return; }
  S.info = { struttura: String(a.corpo.struttura || ''), firma: String(a.corpo.firma || ''), telefono: String(a.corpo.telefono || ''), titolare: String(a.corpo.titolare || ''), email: String(a.corpo.email || ''),
    dal: String(a.corpo.dal || ''), al: String(a.corpo.al || ''), attesi: Math.min(G.checkin.MAX, Math.max(1, Number(a.corpo.attesi) || 1)), compilati: Number(a.corpo.compilati) || 0 };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(S.info.dal) || !/^\d{4}-\d{2}-\d{2}$/.test(S.info.al)) { S.fase = 'rete'; ridisegna(); return; }
  if (a.corpo.chiuso) { S.fase = 'chiuso'; dimentica(); ridisegna(); return; }
  if (!st.corpo.ok || !doc.corpo.ok || !Array.isArray(st.corpo.righe) || !Array.isArray(doc.corpo.righe)) { S.fase = st.corpo.motivo === 'troppe' || doc.corpo.motivo === 'troppe' ? 'troppe' : 'rete'; ridisegna(); return; }
  T.stati = st.corpo.righe.map(x => String(x).split('|'));
  T.documenti = doc.corpo.righe.map(x => String(x).split('|'));
  const b = ripresa();
  preparaPaesi();
  if (b) { S.gruppo = b.gruppo; S.privacy = b.privacy; S.ospiti = b.ospiti; }
  else S.ospiti = Array.from({ length: S.info.attesi }, nuovoOspite);
  S.fase = 'modulo'; ridisegna();
  if (S.lingua === 'it' || S.ospiti.some(o => o.natoItalia)) caricaComuni();
}
/* La lingua: quella scelta a mano in questa scheda del browser, altrimenti la prima del telefono tra le cinque, altrimenti l'inglese. */
S.lingua = (navigator.languages && navigator.languages.length ? Array.from(navigator.languages) : [navigator.language || 'en']).map(x => String(x).slice(0, 2).toLowerCase()).find(x => TESTI[x]) || 'en';
try { const scelta = sessionStorage.getItem('checkin-lingua'); if (TESTI[scelta]) S.lingua = scelta; } catch (e) { /* resta quella del telefono */ }
document.documentElement.lang = S.lingua;
parti();
