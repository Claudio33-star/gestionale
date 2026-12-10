/* La chat con l'assistente. La pagina non contiene dati: si apre con il link di una struttura, che dopo il # porta un codice segreto,
   e parla solo con la funzione "assistente" del server. Quello che viene dai dati o dal server finisce nella pagina sempre come testo
   (textContent), mai come HTML. La conversazione resta anche nel telefono dell'ospite (localStorage), così riaprendo il link la ritrova. */
const CONF = { url: '%%SUPABASE_URL%%', key: '%%SUPABASE_KEY%%' };
const CODICE = (location.hash || '').replace(/^#/, '').trim();
const VALIDO = /^[A-Za-z0-9]{32}$/.test(CODICE);
const MEMORIA = 'chat-' + CODICE.slice(0, 10), MAX_TESTO = 1200, GIORNI = 30;
const $ = s => document.querySelector(s);
let lingua = (navigator.languages && navigator.languages.length ? Array.from(navigator.languages) : [navigator.language || 'en']).map(x => String(x).slice(0, 2).toLowerCase()).find(x => TESTI[x]) || 'en';
let T = TESTI[lingua];
const S = { struttura: '', firma: '', telefono: '', titolare: '', email: '', attivo: false, conv: '', messaggi: [], inCorso: false, fermo: '' };   /* fermo: la chat non è in uso (link non valido, assistente spento) */
const testo = (k, o) => String(T[k] || TESTI.en[k] || '').replace(/\{(\w)\}/g, (_, c) => (o || {})[c] || '');
const nuovoNumero = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', v = new Uint8Array(24); crypto.getRandomValues(v); return Array.from(v, x => A[x % A.length]).join(''); };
function ricorda() { try { localStorage.setItem(MEMORIA, JSON.stringify({ v: 1, conv: S.conv, quando: Date.now(), messaggi: S.messaggi.slice(-60) })); } catch (e) { /* senza memoria si va avanti lo stesso */ } }
/* La conversazione salvata nel dispositivo, se è valida e non scaduta; altrimenti null. */
function letta() {
  const m = JSON.parse(localStorage.getItem(MEMORIA) || 'null');
  if (m && m.v === 1 && /^[A-Za-z0-9]{20,40}$/.test(m.conv || '') && Date.now() - Number(m.quando) < GIORNI * 86400000 && Array.isArray(m.messaggi))
    return { conv: m.conv, messaggi: m.messaggi.filter(x => x && (x.d === 'o' || x.d === 'a') && typeof x.t === 'string').map(x => ({ d: x.d, t: x.t, p: x.p === true })) };
  return m ? false : null;
}
function ritrova() {
  try {
    const m = letta();
    if (m) { S.conv = m.conv; S.messaggi = m.messaggi; }
    else if (m === false) dimentica();   /* una copia scaduta o rotta non serve più: non resta nel dispositivo (anche se poi la memoria fosse piena e la copia nuova non si scrivesse) */
  } catch (e) { dimentica(); }
  /* Il numero nuovo si salva subito: una seconda scheda aperta sullo stesso link continua la stessa conversazione invece di aprirne un'altra. */
  if (!S.conv) { S.conv = nuovoNumero(); ricorda(); }
}
function dimentica() { try { localStorage.removeItem(MEMORIA); } catch (e) { /* senza memoria non c'è niente da togliere */ } }
/* Una richiesta alla funzione del server. Risponde sempre con un oggetto: { ok } e, se non è andata, { motivo }. */
async function chiama(corpo) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 70000);
  try {
    const r = await fetch(CONF.url + '/functions/v1/assistente', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CONF.key }, body: JSON.stringify({ ...corpo, c: CODICE }), signal: stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer' });
    let j = null; try { j = await r.json(); } catch (e) { /* risposta non leggibile */ }
    return j && typeof j === 'object' ? j : { ok: false, motivo: 'errore' };
  } catch (e) { return { ok: false, motivo: 'rete' }; } finally { clearTimeout(timer); }
}
const el = (tag, cls, t) => { const x = document.createElement(tag); if (cls) x.className = cls; if (t != null) x.textContent = t; return x; };
const giu = () => { const m = $('#msg'); m.scrollTop = m.scrollHeight; };
/* Il numero da comporre. Il campo del telefono è testo libero e può contenere altro: un nome, un orario («9-18», «24h», «7 giorni su 7»),
   un secondo numero. Si prendono i gruppi di cifre di fila dal primo in poi, e ci si ferma a una parola, a un orario o a un altro segno.
   Un gruppo corto seguito da una parola («7 giorni») non fa parte del numero, se il numero è già lungo quanto un numero vero.
   Risponde { n: le cifre da comporre, t: il numero come è scritto } oppure null: se non si capisce, il pulsante non compare. */
function numeroDaChiamare() {
  const parti = String(S.telefono || '').replace(/[()]/g, ' ').replace(/[,;]/g, ' ').split(/\s+/).map(x => x.replace(/\.+$/, '')).filter(Boolean);
  const gruppo = x => /^\d+(?:[.\-\/]\d+)*$/.test(x) && !/^\d{1,2}(?:\.\d{2})?-\d{1,2}(?:\.\d{2})?$/.test(x);   /* cifre, non un orario come 9-18 */
  const cifre = a => a.join('').replace(/\D/g, '').length;
  let i = parti.findIndex(x => gruppo(x.replace(/^\+/, '')) && (x[0] !== '+' || x.length > 1));
  if (i < 0) return null;
  const presi = [parti[i]];
  for (i++; i < parti.length && gruppo(parti[i]); i++) {
    const dopo = parti[i + 1] || '';
    if (parti[i].replace(/\D/g, '').length <= 2 && /\p{L}/u.test(dopo) && cifre(presi) >= 9) break;
    if (cifre(presi.concat(parti[i])) > 15) break;
    presi.push(parti[i]);
  }
  const n = presi.join('').replace(/[^\d+]/g, ''), quante = n.replace(/\D/g, '').length;
  return quante >= 6 && quante <= 15 && n.lastIndexOf('+') <= 0 ? { n, t: presi.join(' ') } : null;
}
const telefonoPulito = () => { const x = numeroDaChiamare(); return x ? x.n : ''; };
/* Sul pulsante si legge il numero che viene composto davvero, come l'ha scritto la struttura. */
function bottoneTelefono() {
  const x = numeroDaChiamare(); if (!x) return null;
  const a = el('a', 'tel', testo('chiama', { t: x.t })); a.href = 'tel:' + x.n; return a;
}
/* Sotto una risposta che rimanda a una persona: il numero da chiamare, se la struttura lo ha indicato. */
function rigaPersona() {
  const b = bottoneTelefono(); if (!b) return null;
  const d = el('div', 'persona'); d.appendChild(el('span', '', testo('persona'))); d.appendChild(b); return d;
}
function disegna() {
  const m = $('#msg'); m.textContent = '';
  m.appendChild(el('div', 'm a', testo('ciao', { s: S.struttura })));
  for (const x of S.messaggi) { m.appendChild(el('div', 'm ' + x.d, x.t)); if (x.d === 'a' && x.p) { const r = rigaPersona(); if (r) m.appendChild(r); } }
  $('#nuova').hidden = !S.messaggi.length;
  $('#chips').hidden = S.messaggi.length > 0;
  giu();
}
/* Un avviso dentro la conversazione, con "Riprova" quando ha senso riprovare. */
function avviso(t, riprova) {
  const d = el('div', 'm err'); d.setAttribute('role', 'alert'); d.appendChild(el('span', '', t));
  if (riprova) { const b = el('button', '', testo('riprova')); b.type = 'button'; b.addEventListener('click', () => { d.remove(); manda(riprova, true); }); d.appendChild(b); }
  $('#msg').appendChild(d); giu();
}
function fermo(si) { S.inCorso = si; $('#invia').disabled = si || !$('#t').value.trim(); document.querySelectorAll('.chip').forEach(c => { c.disabled = si; }); }
async function manda(domanda, dinuovo) {
  const t = String(domanda || '').trim();
  if (!t || S.inCorso) return;
  if (t.length > MAX_TESTO) { avviso(testo('lungo')); return; }
  document.querySelectorAll('.m.err, .persona.dopo').forEach(x => x.remove());
  if (!dinuovo) { S.messaggi.push({ d: 'o', t }); ricorda(); $('#msg').appendChild(el('div', 'm o', t)); }
  $('#chips').hidden = true; $('#nuova').hidden = false;
  fermo(true);
  const p = el('div', 'puntini'); p.setAttribute('aria-label', testo('staScrivendo')); p.appendChild(el('i')); p.appendChild(el('i')); p.appendChild(el('i')); $('#msg').appendChild(p); giu();
  const r = await chiama({ a: 'chiedi', conv: S.conv, testo: t });
  p.remove(); fermo(false);
  if (r.ok && typeof r.risposta === 'string') {
    /* Mentre si aspettava, un'altra scheda sullo stesso link può aver scritto nella stessa conversazione: si riparte da quello che c'è
       nel dispositivo, così le sue domande e risposte non vengono cancellate. */
    let m = null; try { m = letta(); } catch (e) { /* senza memoria si va avanti con quello che c'è qui */ }
    if (m && m.conv === S.conv) S.messaggi = m.messaggi;
    S.messaggi.push({ d: 'a', t: r.risposta, p: r.persona === true }); ricorda();
    disegna(); return;
  }
  if (r.telefono) S.telefono = r.telefono;
  const m = r.motivo;
  if (m === 'non-valido') { tuttaPagina('nonValido', 'nonValidoT'); return; }
  if (m === 'spento') { tuttaPagina('spento', 'spentoT'); return; }
  avviso(testo(m === 'rete' ? 'rete' : m === 'troppe' ? 'troppe' : m === 'pieno' ? 'pieno' : m === 'lunga' ? 'lunga' : m === 'lungo' ? 'lungo' : 'errore'), ['rete', 'servizio', 'errore', undefined].includes(m) ? t : '');
  if (m === 'pieno' || m === 'lunga' || m === 'servizio') { const riga = rigaPersona(); if (riga) { riga.classList.add('dopo'); $('#msg').appendChild(riga); } giu(); }
}
/* Al posto della chat: il link non è valido, oppure l'assistente è spento. Se si conosce il telefono della struttura, lo si offre. */
function tuttaPagina(titolo, sotto) {
  const m = $('#msg'); m.textContent = '';
  const d = el('div', 'stato'); d.appendChild(el('b', '', testo(titolo))); d.appendChild(el('p', '', testo(sotto)));
  const b = bottoneTelefono(); if (b) d.appendChild(b);
  m.appendChild(d);
  S.fermo = titolo;
  const s = $('#sotto'); s.textContent = ''; s.classList.remove('acceso');   /* sopra non resta scritto che l'assistente risponde a ogni ora */
  /* Un link che non vale più non serve a ritrovare niente: la conversazione rimasta nel dispositivo viene tolta. */
  if (titolo === 'nonValido') { dimentica(); S.messaggi = []; }
  /* Ad assistente spento non si scrive, ma restano la voce «Privacy» e, se nel dispositivo c'è una conversazione, «Ricomincia», che qui la cancella soltanto. */
  const spento = titolo === 'spento';
  $('#chips').hidden = true; $('#scrivi').hidden = true; $('#nota').hidden = true;
  $('#fondo').hidden = !spento; $('#nuova').hidden = !(spento && S.messaggi.length);
}
function scriviTesti() {
  document.documentElement.lang = lingua;
  document.title = (S.struttura ? S.struttura + ' · ' : '') + testo('sotto').split(',')[0];
  $('#str').textContent = S.struttura || ' ';
  const s = $('#sotto'); s.textContent = testo('sotto'); s.classList.toggle('acceso', S.attivo);
  $('#t').placeholder = testo('scrivi'); $('#t-et').textContent = testo('scrivi'); $('#invia').setAttribute('aria-label', testo('invia'));
  $('#nuova').textContent = testo('nuova');
  $('#nota').textContent = testo('nota', { f: S.firma || testo('chi') });
  $('#privacy-apri').textContent = testo('privacyApri'); $('#privacy-chiudi').setAttribute('aria-label', testo('chiudi'));
  const c = $('#chips'); c.textContent = '';
  for (const q of T.domande) { const b = el('button', 'chip', q); b.type = 'button'; b.addEventListener('click', () => manda(q)); c.appendChild(b); }
}
async function avvia() {
  scriviTesti();
  if (!VALIDO) { tuttaPagina('nonValido', 'nonValidoT'); return; }
  const r = await chiama({ a: 'apri' });
  if (!r.ok) {
    if (r.motivo === 'non-valido') { tuttaPagina('nonValido', 'nonValidoT'); return; }
    const m = $('#msg'); m.textContent = ''; avviso(testo(r.motivo === 'rete' ? 'rete' : 'errore')); const b = el('button', '', testo('riprova')); b.type = 'button'; b.addEventListener('click', () => location.reload()); $('.m.err').appendChild(b); return;
  }
  S.struttura = String(r.struttura || ''); S.firma = String(r.firma || ''); S.telefono = String(r.telefono || ''); S.titolare = String(r.titolare || ''); S.email = String(r.email || ''); S.attivo = r.attivo === true;
  scriviTesti();
  ritrova();
  if (!S.attivo) { tuttaPagina('spento', 'spentoT'); return; }
  $('#fondo').hidden = false;
  disegna();
}
/* La nota sulla privacy: chi tratta i dati è quello indicato dalla struttura (se manca, la struttura stessa), con il contatto che ha dato. */
function apriPrivacy() {
  const d = $('#privacy'), b = $('#privacy-b'), contatto = S.email || S.telefono;
  /* Un nome che finisce già con il punto ("S.r.l.") non ne prende un secondo. */
  const dati = { c: String(S.titolare || S.struttura).replace(/\.+$/, ''), e: contatto ? testo('contatto', { x: contatto }) : '' };
  $('#privacy-t').textContent = testo('privacyT'); b.textContent = '';
  for (const [titolo, corpo] of (T.privacy || TESTI.en.privacy)) {
    const blocco = el('div'); blocco.appendChild(el('h3', '', titolo));
    blocco.appendChild(el('p', '', corpo.replace(/\{([ce])\}/g, (_, k) => dati[k])));
    b.appendChild(blocco);
  }
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
const chiudiPrivacy = () => { const d = $('#privacy'); if (d.close) d.close(); else d.removeAttribute('open'); };
$('#privacy-apri').addEventListener('click', apriPrivacy);
$('#privacy-chiudi').addEventListener('click', chiudiPrivacy);
$('#privacy').addEventListener('click', e => { if (e.target.id === 'privacy') chiudiPrivacy(); });
const campo = $('#t');
/* Il campo cresce con il testo, fino a cinque righe. Invio manda il messaggio; Maiusc+Invio va a capo. */
campo.addEventListener('input', () => { campo.style.height = 'auto'; campo.style.height = Math.min(132, campo.scrollHeight) + 'px'; $('#invia').disabled = S.inCorso || !campo.value.trim(); });
function invia() { const t = campo.value; if (!t.trim() || S.inCorso || S.fermo) return; campo.value = ''; campo.style.height = 'auto'; $('#invia').disabled = true; manda(t); }
/* Il codice 229 è il tasto che conferma una parola in composizione (giapponese, cinese, coreano): non è un invio. */
campo.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); invia(); } });
$('#scrivi').addEventListener('submit', e => { e.preventDefault(); invia(); });
/* Quando si apre la tastiera lo spazio si accorcia dal basso: l'ultima risposta deve restare in vista. */
const restaInVista = () => { if (document.activeElement === campo) giu(); };
window.addEventListener('resize', restaInVista);
if (window.visualViewport) window.visualViewport.addEventListener('resize', restaInVista);
$('#nuova').addEventListener('click', () => {
  if (S.inCorso) return;
  /* A chat ferma (assistente spento) «Ricomincia» toglie soltanto la conversazione dal dispositivo. */
  if (S.fermo) { dimentica(); S.messaggi = []; $('#nuova').hidden = true; return; }
  S.messaggi = []; S.conv = nuovoNumero(); ricorda(); disegna(); campo.focus();
});
/* Un'altra scheda sullo stesso link ha scritto nella memoria: questa si riallinea, se non sta aspettando una risposta. */
window.addEventListener('storage', e => { if (e.key !== MEMORIA || S.inCorso || S.fermo || !S.attivo) return; S.conv = ''; S.messaggi = []; ritrova(); disegna(); });
window.addEventListener('hashchange', () => location.reload());
avvia();
