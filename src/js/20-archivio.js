/* ----- Archivio: il database dell'app (Supabase). Senza configurazione i dati restano in questo browser, cosa utile solo per le prove ----- */
const CONFIG = window.__GESTIONALE_CONFIG || { url: '%%SUPABASE_URL%%', key: '%%SUPABASE_KEY%%' };
let sb = null, inAscolto = false, entrando = false;
function ricostruisciT() {
  const t = { comuni: [], stati: [], documenti: [] };
  Object.keys(S.d.tabelle || {}).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).forEach(id => {
    const d = S.d.tabelle[id];
    if (d && t[d.tipo]) for (const s of d.righe || []) t[d.tipo].push(String(s).split('|'));
  });
  t.luoghi = t.comuni.concat(t.stati);
  T = t;
}
function caricaLocale() {
  try { const o = JSON.parse(localStorage.getItem(CHIAVE) || '{}'); COLL.forEach(c => { if (o[c]) S.d[c] = o[c]; }); } catch (e) { /* archivio locale assente */ }
  ricostruisciT();
}
function scriviLocale() { try { localStorage.setItem(CHIAVE, JSON.stringify(S.d)); } catch (e) { S.errore = 'Questo browser non permette di salvare i dati: alla chiusura della pagina andranno persi.'; } }
function applica(c, id, v) {
  const o = { ...(S.d[c] || {}) };
  if (v == null) delete o[id]; else o[id] = v;
  S.d[c] = o;
  if (c === 'tabelle') ricostruisciT();
  /* Se è la prenotazione aperta nella scheda, la scheda si allinea (vedi allineaDraft). */
  if (c === 'prenotazioni' && v != null && draft && draft.id === id) allineaDraft(v);
}
/* Legge l'archivio. Le tabelle dei codici pesano e non cambiano quasi mai: si scaricano solo all'apertura.
   Il database consegna al massimo un certo numero di righe per volta: si legge a pagine finché ci sono tutte. */
async function leggiRighe(conTabelle) {
  const out = [];
  for (;;) {
    let q = sb.from('docs').select('coll,id,data', { count: 'exact' });
    if (!conTabelle) q = q.neq('coll', 'tabelle');
    const { data, error, count } = await q.order('coll').order('id').range(out.length, out.length + 999);
    if (error || !data) return null;
    out.push(...data);
    if (!data.length || out.length >= (count || 0)) return out;
  }
}
let caricamento = null, daRifare = false, tabelleLette = false;
/* Una lettura per volta: se nel frattempo cambia qualcosa, alla fine si rilegge. */
function caricaTutto(conTabelle) {
  if (caricamento) { daRifare = true; return caricamento; }
  caricamento = (async () => {
    /* Se la prima lettura non è riuscita, le tabelle dei codici vanno ancora scaricate. */
    const con = conTabelle || !tabelleLette;
    try {
      const righe = await leggiRighe(con);
      if (S.mode !== 'cloud') return false;
      if (!righe) { S.errore = 'Non riesco a leggere i dati. Controlla la connessione: riprovo da solo appena torni sull\'app.'; S.lento = true; chiediRender(); return false; }
      const d = {}; COLL.concat(['stato']).forEach(c => { d[c] = {}; });
      if (con) tabelleLette = true; else d.tabelle = S.d.tabelle || {};
      righe.forEach(r => { (d[r.coll] = d[r.coll] || {})[r.id] = r.data; });
      S.d = d; COLL.forEach(c => { S.pronto[c] = true; }); S.errore = ''; S.lento = false;
      ricostruisciT(); chiediRender();
      if (draft && draft.id && S.d.prenotazioni[draft.id]) allineaDraft(S.d.prenotazioni[draft.id]);
      return true;
    } finally {
      caricamento = null;
      if (daRifare) { daRifare = false; setTimeout(() => { if (S.mode === 'cloud') caricaTutto(false); }, 250); }
    }
  })();
  return caricamento;
}
function ascolta() {
  if (inAscolto) return; inAscolto = true;
  let collegato = false;
  sb.channel('archivio').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
    if (S.mode !== 'cloud') return;
    if (caricamento) daRifare = true;
    const r = p.eventType === 'DELETE' ? p.old : p.new;
    if (!r || !r.coll || !r.id) { caricaTutto(false); return; }
    applica(r.coll, r.id, p.eventType === 'DELETE' ? null : r.data); chiediRender();
  }).subscribe(stato => {
    /* Dopo una caduta della rete il collegamento riparte da solo: rileggo, perché nel frattempo può essere cambiato qualcosa. */
    if (stato !== 'SUBSCRIBED') return;
    if (collegato && S.mode === 'cloud') caricaTutto(false);
    collegato = true;
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.mode === 'cloud') { caricaTutto(false); leggiAssistente(); } else riprovaAccesso(); } });
  window.addEventListener('online', () => { if (S.mode === 'cloud') { caricaTutto(false); leggiAssistente(true); } else riprovaAccesso(); });
}
/* Rilegge una sola scheda dal database. Serve subito prima di salvare una prenotazione aperta da un po':
   se nel frattempo è cambiata (per esempio gli ospiti hanno compilato il check-in online), non le si scrive sopra. */
async function rileggi(c, id) {
  if (S.mode !== 'cloud') return;
  try {
    const { data, error } = await sb.from('docs').select('coll,id,data').eq('coll', c).eq('id', id).limit(1);
    if (!error && data && data[0] && !stesso(data[0].data, (S.d[c] || {})[id])) { applica(c, id, data[0].data); chiediRender(); }
  } catch (e) { /* senza rete il salvataggio che segue lo dirà */ }
}
function nuovoId() { return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function erroreScrittura() { return 'Non sono riuscito a salvare. Controlla la connessione e riprova.'; }
async function salva(c, id, obj) {
  if (S.mode !== 'cloud') { S.d[c] = { ...S.d[c], [id]: obj }; scriviLocale(); if (c === 'tabelle') ricostruisciT(); chiediRender(); return true; }
  const prima = (S.d[c] || {})[id];
  if (caricamento) daRifare = true;
  applica(c, id, obj); chiediRender();
  const { error } = await sb.from('docs').upsert({ coll: c, id, data: obj });
  if (error) { applica(c, id, prima === undefined ? null : prima); chiediRender(); toast(erroreScrittura()); return false; }
  return true;
}
async function elimina(c, id) {
  if (S.mode !== 'cloud') { const o = { ...S.d[c] }; delete o[id]; S.d[c] = o; scriviLocale(); if (c === 'tabelle') ricostruisciT(); chiediRender(); return true; }
  const prima = (S.d[c] || {})[id];
  if (caricamento) daRifare = true;
  applica(c, id, null); chiediRender();
  const { error } = await sb.from('docs').delete().eq('coll', c).eq('id', id);
  if (error) { if (prima !== undefined) applica(c, id, prima); chiediRender(); toast(erroreScrittura()); return false; }
  return true;
}

