/* ----- Booking e Airbnb: i calendari li legge il server ogni 15 minuti, anche con tutti i dispositivi spenti ----- */
const SYNC = { inCorso: false };
const inApp = () => false;
const statoSync = () => (S.d.stato && S.d.stato.sync) || null;
const oraBreve = iso => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
async function sincronizza() {
  if (SYNC.inCorso) return;
  if (S.mode !== 'cloud') { toast('La lettura dei portali funziona dopo l\'accesso.'); return; }
  if (!arr('unita').some(u => u.icalBooking || u.icalAirbnb)) { toast('Incolla prima almeno un link calendario.'); return; }
  SYNC.inCorso = true; render();
  try {
    const { data, error } = await sb.functions.invoke('sync-portali', { body: {} });
    if (error) throw error;
    await caricaTutto(false);
    toast('Portali letti: ' + plur(data.nuove || 0, 'prenotazione nuova', 'prenotazioni nuove') + ', ' + plur(data.annullate || 0, 'annullata', 'annullate') + (data.errori ? ', ' + plur(data.errori, 'calendario non letto', 'calendari non letti') : '') + '.');
  } catch (e) { toast('Non riesco a leggere i portali adesso. Riprova tra poco.'); }
  finally { SYNC.inCorso = false; render(); }
}
function syncHtml() {
  const unita = unitaOrd().filter(u => u.attiva !== false), st = statoSync(), esiti = (st && st.esiti) || {};
  const collegate = unita.filter(u => u.icalBooking || u.icalAirbnb).length;
  const stato = (u, c) => {
    const link = c === 'booking' ? u.icalBooking : u.icalAirbnb, e = esiti[u.id + ':' + c];
    const corto = (k, i, voce) => `<span class="solo-stretto ${k}" title="${voce}">${icona(i)}</span>`, lungo = (voce, k) => `<span class="solo-largo">${pill(voce, k)}</span>`;
    if (!link) return lungo('Non collegato') + '<span class="solo-stretto muted" title="Non collegato">–</span>';
    if (!e) return lungo('Collegato', 'ok') + corto('segno-ok', 'check', 'Collegato');
    return e.ok ? lungo(plur(e.n, 'periodo letto', 'periodi letti'), e.avviso || e.sovrapposte ? 'warn' : 'ok') + corto('segno-ok', 'check', 'Letto') : lungo('Non letto', 'bad') + corto('segno-no', 'allerta', 'Non letto');
  };
  const note = []; unita.forEach(u => ['booking', 'airbnb'].forEach(c => { const e = esiti[u.id + ':' + c]; if (!e) return;
    if (!e.ok) note.push(u.nome + ', ' + CANALI[c] + ': ' + e.errore); else { if (e.avviso) note.push(u.nome + ', ' + CANALI[c] + ': ' + e.avviso); if (e.sovrapposte) note.push(u.nome + ', ' + CANALI[c] + ': ' + plur(e.sovrapposte, 'periodo si sovrappone', 'periodi si sovrappongono') + ' a una prenotazione già presente. Controlla il planning.'); } }));
  const testo = S.mode !== 'cloud' ? 'La lettura automatica parte dopo l\'accesso.'
    : !collegate ? 'Incolla qui sopra i link dei calendari: da quel momento li leggo da solo ogni 15 minuti.'
    : 'Lettura automatica ogni 15 minuti, anche con computer e telefono spenti.' + (st && st.ultimo ? ' Ultima lettura: ' + oraBreve(st.ultimo) + '.' : ' La prima lettura arriva entro un quarto d\'ora.');
  const aperti = ui.linkAperti == null ? collegate === 0 : ui.linkAperti;
  return card({ ico: 'sync', tono: collegate ? 'ok' : 'warn', t: 'Booking e Airbnb', s: 'Il gestionale legge le date occupate sui portali e crea da solo le prenotazioni', az: collegate ? pill('Lettura attiva', 'ok') : pill('Da collegare', 'warn'), flush: true, h: `
    <div class="scroll-x"><table class="tbl"><thead><tr><th>Unità</th><th>${canale('booking')}</th><th>${canale('airbnb')}</th></tr></thead><tbody>
    ${unita.map(u => `<tr><td><b>${esc(u.nome)}</b></td><td>${stato(u, 'booking')}</td><td>${stato(u, 'airbnb')}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nessuna unità attiva.</td></tr>'}</tbody></table></div>
    <details class="piega" id="sync-link" ${aperti ? 'open' : ''}><summary>${icona('link')}<span>Link dei calendari<small>Per ogni unità incolla il link che Booking e Airbnb ti danno nella pagina del calendario</small></span><span class="freccia">${icona('dx')}</span></summary>
      <div class="piega-b">${unita.map(u => `<div class="link-riga"><b>${esc(u.nome)}</b>
        <div class="f"><label for="lb-${esc(u.id)}">Booking</label><input id="lb-${esc(u.id)}" type="url" inputmode="url" placeholder="https://…" data-edit="unita:${esc(u.id)}:icalBooking" value="${esc(u.icalBooking || '')}"></div>
        <div class="f"><label for="la-${esc(u.id)}">Airbnb</label><input id="la-${esc(u.id)}" type="url" inputmode="url" placeholder="https://…" data-edit="unita:${esc(u.id)}:icalAirbnb" value="${esc(u.icalAirbnb || '')}"></div></div>`).join('')}</div></details>
    <div class="card-b" style="border-top:1px solid var(--line)">
      ${note.length ? `<ul class="lista">${note.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <p class="small">${testo}</p>
      <div class="tools"><button class="btn primary" data-act="sync-ora">${icona('sync')}${SYNC.inCorso ? 'Lettura in corso…' : 'Leggi i portali adesso'}</button></div>
    </div>`,
    f: 'Il calendario porta solo le date, con qualche ora di ritardo. Una prenotazione diretta inserita qui non chiude le date sui portali: quelle vanno chiuse a mano.' });
}
