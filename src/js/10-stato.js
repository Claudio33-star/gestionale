/* ===== Stato, archivio dati e interfaccia ===== */
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const MESI_L = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const GIORNI_L = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const CANALI = { booking: 'Booking', airbnb: 'Airbnb', diretto: 'Diretto', altro: 'Altro' };
const STATI = { confermata: 'Confermata', opzione: 'Opzione', cancellata: 'Cancellata' };
const TIPI = { '16': 'Ospite singolo', '17': 'Capofamiglia', '18': 'Capogruppo', '19': 'Familiare', '20': 'Membro del gruppo' };
const ICONE = {
  oggi: '<path d="M4 18h16M6 18a6 6 0 0 1 12 0M12 9v3M10 9h4M3 21h18"/>',
  planning: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h5M11.5 17h5"/>',
  prenotazioni: '<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="4.6" cy="7" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.6" cy="17" r="1.2" fill="currentColor" stroke="none"/>',
  pulizie: '<path d="M10 4l1.7 4.6L16 10l-4.3 1.4L10 16l-1.7-4.6L4 10l4.3-1.4zM18 14v5M15.5 16.5h5"/>',
  schedine: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10.5" r="2"/><path d="M5.8 16c.6-1.6 1.8-2.3 3.2-2.3s2.6.7 3.2 2.3M15 10h3M15 14h3"/>',
  prezzi: '<path d="M3.5 12.2V5A1.5 1.5 0 0 1 5 3.5h7.2L20.5 12l-8 8z"/><circle cx="8" cy="8" r="1.3"/>',
  impostazioni: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  risposte: '<path d="M5.5 5h13A2.5 2.5 0 0 1 21 7.5v7a2.5 2.5 0 0 1-2.5 2.5H12l-4.6 3.4V17H5.5A2.5 2.5 0 0 1 3 14.5v-7A2.5 2.5 0 0 1 5.5 5z"/><path d="M8 9.6h8M8 12.8h5"/>',
  altro: '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrivo: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l4-4-4-4M14 12H4"/>',
  partenza: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 16l4-4-4-4M19 12H9"/>',
  letto: '<path d="M3 18.5V6M3 15h18v3.5M21 15v-2.5a3 3 0 0 0-3-3h-7V15"/><circle cx="7" cy="11" r="1.8"/>',
  euro: '<path d="M17.5 7A6.5 6.5 0 1 0 17.5 17M5 10.5h8M5 13.5h8"/>',
  trend: '<path d="M3.5 17l5.5-5.5 4 4L20.5 8M15 8h5.5v5.5"/>',
  chiave: '<circle cx="8" cy="15.5" r="4"/><path d="M10.9 12.6L20 3.5M16.5 7l2.5 2.5M14 9.5l2 2"/>',
  utenti: '<circle cx="9" cy="8" r="3.3"/><path d="M2.8 19.5c.7-3.4 3.1-5 6.2-5s5.5 1.6 6.2 5M16 4.9a3.3 3.3 0 0 1 0 6.2M17.6 14.8c1.9.7 3.1 2.2 3.6 4.7"/>',
  sx: '<path d="M14.5 6l-6 6 6 6"/>',
  dx: '<path d="M9.5 6l6 6-6 6"/>',
  sync: '<path d="M19.5 12a7.5 7.5 0 0 1-13.3 4.8M4.5 12a7.5 7.5 0 0 1 13.3-4.8M18.5 3.5v4h-4M5.5 20.5v-4h4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  allerta: '<path d="M12 4.5l8.5 15h-17zM12 10v4.5M12 17.2h.01"/>',
  casa: '<path d="M4 20V10l8-6 8 6v10zM9.5 20v-6h5v6"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
  link: '<path d="M10 13.5a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10.5a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
  saldo: '<rect x="3" y="6" width="18" height="12.5" rx="2.5"/><path d="M3 10.5h18M7 15h3.5"/>',
  nota: '<path d="M6 4h9l4 4v12H6zM14.5 4v4.5H19M9 13h6M9 16.5h4"/>',
  globo: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>',
  matita: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
  scudo: '<path d="M12 3.5l7 2.5v5.5c0 4.3-2.8 7.4-7 9-4.2-1.6-7-4.7-7-9V6z"/><path d="M9 12l2.2 2.2L15 10.3"/>',
  cerca: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  aspetto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  invia: '<path d="M20.5 3.5L10 14M20.5 3.5l-6.3 17-4.2-6.5-6.5-4.2z"/>',
  copia: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  condividi: '<path d="M12 15V4M8 7.5l4-4 4 4M7 11.5H5.5A1.5 1.5 0 0 0 4 13v6a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-6a1.5 1.5 0 0 0-1.5-1.5H17"/>',
  lucchetto: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  telefono: '<rect x="6.5" y="3" width="11" height="18" rx="2.8"/><path d="M10.5 17.8h3"/>',
  magazzino: '<path d="M12 3.5l8 4.25v8.5l-8 4.25-8-4.25v-8.5z"/><path d="M4 7.75L12 12l8-4.25M12 12v8.5"/>',
  meno: '<path d="M5 12h14"/>',
  carrello: '<path d="M3.5 4.5h2.3l2.2 10.3h9.9l2-7.3H6.45"/><circle cx="9.4" cy="18.5" r="1.5"/><circle cx="16.8" cy="18.5" r="1.5"/>',
  furgone: '<path d="M2.5 6h11v9.5h-11zM13.5 9.5h4l3 3.3v2.7h-7"/><circle cx="7" cy="17.6" r="2"/><circle cx="17" cy="17.6" r="2"/>'
};
const VISTE = [['oggi', 'Oggi'], ['planning', 'Planning'], ['prenotazioni', 'Prenotazioni'], ['pulizie', 'Pulizie'], ['magazzino', 'Magazzino'], ['risposte', 'Risposte'], ['schedine', 'Schedine'], ['prezzi', 'Prezzi'], ['impostazioni', 'Impostazioni']];
const SCHEDE = [['oggi', 'Oggi'], ['planning', 'Planning'], ['prenotazioni', 'Prenotazioni'], ['pulizie', 'Pulizie'], ['altro', 'Altro']];
const COLL = ['strutture', 'unita', 'prenotazioni', 'eventi', 'impostazioni', 'tabelle', 'portali', 'articoli', 'ordini', 'conversazioni'];
const CHIAVE = 'gestionale-affitti-v1';
const EUR = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
const EUR2 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });

const S = { mode: 'avvio', dl: null, desk: null, install: 'unavailable', utente: '', d: { stato: {} }, pronto: {}, lento: false, errore: '', alg: { stato: {}, letto: false } };
COLL.forEach(c => { S.d[c] = {}; });
let T = { comuni: [], stati: [], documenti: [], luoghi: [] };
const ui = { planStart: G.addDays(G.todayStr(), -2), planZoom: 'n', linkAperti: null, anima: true, tema: (() => { try { const t = localStorage.getItem('gestionale-tema'); return t === 'light' || t === 'auto' ? t : 'dark'; } catch (e) { return 'dark'; } })(), filtro: 'prossime', cerca: '', sch: { str: '', data: G.todayStr() }, conferma: '', prezzi: { giorni: 30, aperto: null, vista: 'consigliati' }, risp: { pren: '', str: '', msg: '', lingua: 'it', arg: ['benvenuto'], manL: false, manA: false, ritocco: null },
  /* Check-in online e invio alla Polizia: la lingua dell'invito, l'esito dell'ultimo invio, e per Alloggiati Web quello che si sta scrivendo (mai salvato qui). */
  ck: { lingua: 'it', esito: null, inCorso: '' }, /* la nuova password mentre la si scrive: mai salvata, dimenticata appena cambiata o uscendo dalla sezione */ pw: { a: '', b: '' }, alg: { bozza: {}, esito: {}, inCorso: '', app: {}, aperto: {} },
  /* Magazzino: la struttura scelta, il foglio aperto con quello che ci si sta scrivendo, e i prodotti tolti dalla lista della spesa,
     struttura per struttura (vedi 69-magazzino.js). */
  mag: { str: '', foglio: null, occupato: false, spesa: {}, dubbio: null } };
/* La stessa app si apre anche da sola come assistente per le risposte (risposte.html): niente menu, solo quella sezione. */
const SOLO = /\/risposte\.html$/.test(location.pathname) ? 'risposte' : '';
if (SOLO) document.documentElement.dataset.solo = SOLO;
let draft = null, draftBase = null, draftAperti = new Set(), raf = 0, inSospeso = false, premuto = 0;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clona = o => JSON.parse(JSON.stringify(o));
/* Due valori dicono la stessa cosa? L'ordine delle voci non conta (il database le riordina) e una voce assente vale come vuota. */
function stesso(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => stesso(x, b[i]));
  const ka = Object.keys(a).filter(k => a[k] != null), kb = Object.keys(b).filter(k => b[k] != null);
  return ka.length === kb.length && ka.every(k => stesso(a[k], b[k]));
}
const icona = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONE[k] || ''}</svg>`;
const arr = c => Object.entries(S.d[c]).map(([id, v]) => ({ ...v, id }));
const perNome = (a, b) => (Number(a.ordine) || 0) - (Number(b.ordine) || 0) || String(a.nome || '').localeCompare(String(b.nome || ''), 'it');
const struttureOrd = () => arr('strutture').sort(perNome);
const unitaOrd = () => { const pos = {}; struttureOrd().forEach((s, i) => { pos[s.id] = i; }); return arr('unita').sort((a, b) => (pos[a.strutturaId] ?? 99) - (pos[b.strutturaId] ?? 99) || perNome(a, b)); };
const imp = () => ({ tassaMaxNotti: 0, weekendPerc: 0, anticipoGiorni: 60, anticipoPerc: 0, ultimoGiorni: 7, ultimoSconto: 0, occSoglia: 60, occPerc: 0, livello: 0, arrotonda: 1, mesi: [], cancellaDoc: true, ...(S.d.impostazioni.generale || {}) });
const prenAttive = () => arr('prenotazioni').filter(p => p.stato !== 'cancellata');
/* Le prenotazioni di ospiti veri: una data chiusa occupa la camera ma non ha arrivi, pulizie, schedine né incasso. */
const prenVere = () => prenAttive().filter(p => !G.chiusura(p));
const notti = p => Math.max(0, G.diffDays(p.arrivo, p.partenza));
const persone = p => (Number(p.adulti) || 0) + (Number(p.bambini) || 0);
const plur = (n, uno, piu) => n + ' ' + (n === 1 ? uno : piu);
const nomeUnita = id => (S.d.unita[id] || {}).nome || '(unità rimossa)';
const strutturaDi = unitaId => S.d.strutture[(S.d.unita[unitaId] || {}).strutturaId] || null;
const codItalia = () => { const r = T.stati.find(x => x[1] === 'ITALIA'); return r ? r[0] : ''; };
const eur = n => EUR.format(Number(n) || 0);
const dataBreve = s => { const d = G.toDate(s); return GIORNI[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MESI[d.getUTCMonth()]; };
const dataLunga = s => { const d = G.toDate(s); return GIORNI_L[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MESI_L[d.getUTCMonth()]; };
function intervallo(a, b) {
  const x = G.toDate(a), y = G.toDate(b), anno = y.getUTCFullYear() !== new Date().getFullYear() ? ' ' + y.getUTCFullYear() : '';
  return (x.getUTCMonth() === y.getUTCMonth() ? x.getUTCDate() : x.getUTCDate() + ' ' + MESI[x.getUTCMonth()]) + ' – ' + y.getUTCDate() + ' ' + MESI[y.getUTCMonth()] + anno;
}
const pill = (t, k) => `<span class="pill ${k || ''}">${esc(t)}</span>`;
const canale = c => `<span class="chan"><i class="ch-${esc(CANALI[c] ? c : 'altro')}" aria-hidden="true">${esc((CANALI[c] || 'Altro')[0])}</i>${esc(CANALI[c] || 'Altro')}</span>`;
/* L'avviso breve in basso. Una finestra aperta (la scheda di una prenotazione, il foglio di un prezzo) sta sopra a tutto il resto della pagina
   e lo coprirebbe: finché è aperta, l'avviso vive dentro la finestra. */
function toast(t) {
  const el = toast.el || (toast.el = $('#toast')), d = $('#dlg'), casa = d && d.open ? d : document.body;
  if (el.parentNode !== casa) casa.appendChild(el);
  el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3800);
}
/* Riempie la finestra (o la svuota, alla chiusura) senza portarsi via l'avviso che ci sta dentro. */
function riempiDlg(html) {
  const d = $('#dlg'), el = toast.el, dentro = !!el && el.parentNode === d;
  d.innerHTML = html;
  if (dentro) (d.open ? d : document.body).appendChild(el);
}
/* Copia un testo negli appunti e dice se è andata. Prima nel modo di oggi; dove il browser non lo permette (succede nei browser dentro
   altre app, per esempio quello dentro Claude) nel modo di una volta: un campo che non si vede, selezionato e copiato.
   Il campo va messo dentro la finestra aperta, perché fuori da lì non si può selezionare niente. */
async function copiaTesto(testo) {
  testo = String(testo ?? '');
  try { await navigator.clipboard.writeText(testo); return true; } catch (e) { /* si prova nell'altro modo */ }
  const d = $('#dlg'), prima = document.activeElement, t = document.createElement('textarea');
  t.value = testo; t.readOnly = true; t.tabIndex = -1; t.setAttribute('aria-hidden', 'true');
  t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px';
  (d && d.open ? d : document.body).appendChild(t);
  let ok = false;
  try { t.focus({ preventScroll: true }); t.select(); t.setSelectionRange(0, testo.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
  t.remove();
  if (prima && prima.focus) try { prima.focus({ preventScroll: true }); } catch (e) { /* il campo di prima non c'è più */ }
  return ok;
}

