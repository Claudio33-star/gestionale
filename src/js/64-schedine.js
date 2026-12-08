/* ----- Schedine ----- */
function schedineDati(strId, data) {
  const ids = new Set(arr('unita').filter(u => u.strutturaId === strId).map(u => u.id)), cod = codItalia();
  const pren = prenAttive().filter(p => p.arrivo === data && ids.has(p.unitaId)), righe = [], problemi = [], pronte = [];
  pren.forEach(p => {
    const osp = (p.ospiti || []).slice().sort((a, b) => (G.CAPI.includes(a.tipo) ? 0 : 1) - (G.CAPI.includes(b.tipo) ? 0 : 1));
    if (!osp.length) { problemi.push(nomeP(p) + ': nessun ospite inserito'); return; }
    const res = osp.map(o => ({ o, r: G.schedinaRiga(o, p.arrivo, notti(p), cod) }));
    const ko = res.filter(x => !x.r.ok);
    if (ko.length) { ko.forEach(x => problemi.push(nomeP(p) + ', ' + (((x.o.cognome || '') + ' ' + (x.o.nome || '')).trim() || 'ospite senza nome') + ': manca ' + x.r.errori.join(', '))); return; }
    if (!osp.some(o => G.CAPI.includes(o.tipo))) { problemi.push(nomeP(p) + ': manca un ospite singolo, capofamiglia o capogruppo'); return; }
    res.forEach(x => righe.push(x.r.riga)); pronte.push(p);
  });
  return { pren, righe, problemi, pronte };
}
function vSchedine() {
  const oggi = G.todayStr(), ieri = G.addDays(oggi, -1), strutture = struttureOrd(), im = imp(), cod = codItalia(), nube = S.mode === 'cloud';
  if (!S.d.strutture[ui.sch.str] && strutture.length) ui.sch.str = strutture[0].id;
  const sospese = prenAttive().filter(p => !p.schedineInviate && p.arrivo <= oggi && p.arrivo >= G.addDays(oggi, -7)).sort((a, b) => a.arrivo.localeCompare(b.arrivo));
  const dati = ui.sch.str ? schedineDati(ui.sch.str, ui.sch.data) : { pren: [], righe: [], problemi: [], pronte: [] };
  const righello = Array.from({ length: 168 }, (_, i) => (i + 1) % 10 === 0 ? String(((i + 1) / 10) % 10) : '·').join('');
  const scad = p => p.arrivo === oggi ? pill('Entro domani') : p.arrivo === ieri ? pill('Scade oggi', 'warn') : pill('In ritardo', 'bad');
  const tabOk = T.comuni.length && T.stati.length && T.documenti.length;
  const pronta = p => !G.schedinePren(p, cod).problemi.length, pronte = sospese.filter(pronta).length;
  const collegato = nube && Object.keys(S.alg.stato).length > 0;
  /* Gli arrivi dei prossimi giorni: a quanti è già stato preparato il link per il check-in online. */
  const prossimi = prenAttive().filter(p => !p.schedineInviate && p.arrivo >= oggi && p.arrivo <= G.addDays(oggi, 7) && !G.chiusura(p)), conLink = prossimi.filter(p => G.checkin.stato(p).k !== 'nessuno').length;
  const passi = [
    { t: 'Collega Alloggiati Web', s: collegato ? 'Fatto, vale per sempre' : 'Una volta sola, nelle Impostazioni', ok: collegato },
    { t: 'Manda il link agli ospiti', s: prossimi.length ? `${conLink} di ${prossimi.length} arrivi dei prossimi 7 giorni` : 'Scrivono loro i dati, dal telefono', ok: prossimi.length > 0 && conLink === prossimi.length },
    { t: 'All\'arrivo guarda i documenti', s: sospese.length ? `${pronte} di ${sospese.length} prenotazioni pronte` : 'Nessun arrivo in attesa', ok: sospese.length > 0 && pronte === sospese.length },
    { t: 'Invia alla Polizia', s: 'Con un tocco, entro 24 ore dall\'arrivo', ok: false }
  ], ora = !collegato ? 0 : prossimi.length && conLink < prossimi.length ? 1 : !sospese.length ? -1 : pronte < sospese.length ? 2 : 3;
  const azione = p => { const inCorso = ui.ck.inCorso === p.id; return pronta(p) && nube && algCollegata((S.d.unita[p.unitaId] || {}).strutturaId) ? `<button class="btn sm primary" data-act="alg-invia" data-id="${esc(p.id)}"${inCorso ? ' disabled' : ''}>${inCorso ? 'Invio in corso…' : 'Invia alla Polizia'}</button>` : `<button class="btn sm" data-act="apri" data-id="${esc(p.id)}">${pronta(p) ? 'Apri' : 'Completa'}</button>`; };
  const e = ui.ck.esito, nomeE = e && S.d.prenotazioni[e.id] ? nomeP(S.d.prenotazioni[e.id]) + ': ' : '';
  return { t: 'Schedine', s: 'Alloggiati Web: ' + (sospese.length ? plur(sospese.length, 'arrivo ancora da comunicare', 'arrivi ancora da comunicare') : 'nessun arrivo da comunicare'),
    h: `<div class="passi">${passi.map((p, i) => `<div class="passo${p.ok ? ' fatto' : ''}${i === ora ? ' ora' : ''}"><span class="n">${p.ok ? icona('check') : i + 1}</span><span><b>${p.t}</b><small>${p.s}</small></span></div>`).join('')}</div>
  ${tabOk ? '' : `<div class="avviso">${icona('allerta')}<span>Mancano le tabelle dei codici della Polizia: senza, le schedine non si possono preparare. Caricale dal riquadro in fondo a questa pagina.</span></div>`}
  ${card({ ico: 'schedine', tono: sospese.length ? 'bad' : 'ok', t: 'Da inviare', s: 'Entro 24 ore dall\'arrivo. Qui trovi gli arrivi degli ultimi 7 giorni', flush: true,
    h: (e ? `<div class="card-b">${esitoInvioHtml({ ...e, testo: nomeE + e.testo })}</div>` : '')
      + (sospese.length ? `<div class="righe">${sospese.map(p => rigaPren(p, pill(statoSch(p).t, statoSch(p).k) + scad(p) + `<span class="muted small num">${G.itDate(p.arrivo)}</span>` + azione(p) + `<button class="btn sm" data-act="sch-inviata" data-id="${esc(p.id)}">Segna inviata</button>`)).join('')}</div>` : vuotoG('check', 'Nessuna schedina in sospeso', 'Quando arriva un ospite, la sua prenotazione compare qui.')),
    f: 'Invia alla Polizia manda le schedine ad Alloggiati Web senza entrare nel portale: premilo dopo aver visto i documenti. Segna inviata serve solo se le hai già caricate tu sul portale.' })}
  ${card({ ico: 'download', tono: 'neutro', t: 'Oppure prepara il file da caricare a mano', s: 'Se preferisci entrare tu nel portale: un file per struttura e per giorno di arrivo', h: `
    <div class="grid" style="max-width:540px"><div class="f"><label for="sch-str">Struttura</label><select id="sch-str">${strutture.map(s => `<option value="${esc(s.id)}"${s.id === ui.sch.str ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
    <div class="f"><label for="sch-data">Data di arrivo</label><input id="sch-data" type="date" value="${esc(ui.sch.data)}"></div></div>
    <p class="small">${dati.pren.length === 1 ? '1 prenotazione arriva' : dati.pren.length + ' prenotazioni arrivano'} in questa data. Pronte per il file: <b>${dati.pronte.length}</b>, per un totale di <b>${plur(dati.righe.length, 'riga', 'righe')}</b>.
      ${ui.sch.data < ieri ? '<br><span class="muted">Il portale accetta solo arrivi di oggi o di ieri: per questa data il file verrà rifiutato.</span>' : ''}</p>
    ${dati.problemi.length ? `<div><b class="small">Da completare prima dell'invio</b><ul class="lista">${dati.problemi.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${dati.righe.length ? `<pre class="sch-pre" aria-label="Anteprima del file, 168 caratteri per riga"><span class="righello">${righello}</span>\n${esc(dati.righe.join('\n'))}</pre>
    <div class="tools">${S.dl ? `<button class="btn primary" data-act="sch-scarica">${icona('download')}Scarica il file .txt</button>` : ''}<button class="btn" data-act="sch-copia">Copia il testo</button><button class="btn" data-act="sch-segna">Segna come inviate (${dati.pronte.length})</button></div>` : ''}
    <label class="check small"><input type="checkbox" data-edit="impostazioni:generale:cancellaDoc" ${im.cancellaDoc ? 'checked' : ''}> Dopo l'invio cancella i numeri dei documenti dal gestionale</label>`,
    f: 'Il file si carica sul portale Alloggiati Web, nella sezione Invio File: il portale lo controlla e mostra gli errori prima di confermare.' })}
  ${card({ ico: 'scudo', tono: tabOk ? 'ok' : 'warn', t: 'Tabelle dei codici', s: tabOk ? 'Caricate' : 'Servono per preparare le schedine, si caricano una volta sola', az: `<div class="tools">${pill('Comuni ' + T.comuni.length, T.comuni.length ? 'ok' : 'bad')}${pill('Stati ' + T.stati.length, T.stati.length ? 'ok' : 'bad')}${pill('Documenti ' + T.documenti.length, T.documenti.length ? 'ok' : 'bad')}</div>`, h: `
    <p class="muted small">Sul portale ogni comune, stato e tipo di documento ha un codice. Scarica le tre tabelle dal portale, nell'area di supporto tecnico, e caricale qui anche tutte insieme.</p>
    <div class="f" style="max-width:420px"><label for="tab-file">File delle tabelle, .csv o .txt</label><input id="tab-file" type="file" multiple accept=".csv,.txt,text/csv,text/plain"></div>` })}` };
}
