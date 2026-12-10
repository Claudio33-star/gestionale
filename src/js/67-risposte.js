/* ----- Risposte agli ospiti -----
   Chi risponde incolla il messaggio dell'ospite: l'app riconosce lingua e argomento e prepara la risposta con i dati della prenotazione
   e con le informazioni per gli ospiti della struttura (scheda "ospiti-<struttura>" nelle impostazioni). */
const infoOspiti = sid => S.d.impostazioni['ospiti-' + sid] || {};
function rispContesto() {
  const r = ui.risp, p = r.pren && S.d.prenotazioni[r.pren] ? S.d.prenotazioni[r.pren] : null, u = p ? S.d.unita[p.unitaId] : null, str = struttureOrd();
  const sid = (u && u.strutturaId) || (S.d.strutture[r.str] ? r.str : (str[0] || {}).id) || '', s = S.d.strutture[sid] || {};
  return { sid, pren: p, o: { pren: p, unita: u ? u.nome : '', struttura: s.nome || '', tassa: s.tassa, tassaMaxNotti: imp().tassaMaxNotti, info: infoOspiti(sid) } };
}
/* Lingua e argomenti: quelli scelti a mano, altrimenti quelli riconosciuti nel messaggio (fino a tre, uno di seguito all'altro). Senza messaggio si parte dal benvenuto in italiano. */
function rispCalcola() {
  const r = ui.risp, c = rispContesto(), trovata = G.risposte.lingua(r.msg), trovati = G.risposte.argomenti(r.msg), scritto = !!r.msg.trim();
  /* Un messaggio in una lingua che non riconosco riceve la risposta in inglese; se non c'è messaggio si parte dall'italiano. */
  const lingua = r.manL ? r.lingua : (trovata || (scritto ? 'en' : 'it')), arg = r.manA ? r.arg : (trovati.length ? trovati.slice(0, 3) : [scritto ? 'generica' : 'benvenuto']);
  const senzaArg = scritto && !trovati.length && !r.manA, senzaLingua = scritto && !trovata && !r.manL;
  const nota = senzaArg && senzaLingua ? 'Non ho riconosciuto né la lingua né l\'argomento: scegli tu dagli elenchi, oppure chiedi una risposta su misura.'
    : senzaArg ? 'Non ho riconosciuto l\'argomento. Scegline uno dall\'elenco, oppure chiedi una risposta su misura.'
    : senzaLingua ? 'Non ho riconosciuto la lingua: ho messo l\'inglese. Se serve, cambiala dall\'elenco.' : '';
  return { c, lingua, arg, trovati, nota, testo: G.risposte.componi(arg, lingua, c.o) };
}
/* Se la risposta è stata ritoccata a mano resta quella, finché messaggio, scelte e dati non ne producono una diversa. */
function rispTesto(k) {
  const r = ui.risp.ritocco; if (r && r.base === k.testo) return r.testo;
  ui.risp.ritocco = null;
  /* Con la bozza se ne va anche la riga che la annunciava: sopra a una risposta pronta non deve restare scritto "Bozza scritta dall'assistente". */
  if (r && r.nota && !ui.ast.nota) { const n = $('#ast-nota'); if (n) n.remove(); }   /* se la riga mostra un avviso più recente, resta */
  return k.testo;
}
const rispChip = (act, v, etichetta, scelto, trovato) => `<button type="button" class="chip${trovato ? ' trovato' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${scelto ? 'true' : 'false'}">${esc(etichetta)}</button>`;
const rispLingueHtml = k => G.risposte.LINGUE.map(([v, l]) => rispChip('risp-lingua', v, l, v === k.lingua)).join('');
const rispArgHtml = k => G.risposte.ARGOMENTI.map(([v, l]) => rispChip('risp-arg', v, l, k.arg.includes(v), k.trovati.includes(v))).join('');
/* Mentre si scrive si aggiornano solo scelte e risposta, senza ridisegnare la pagina: il cursore resta dov'è. */
function rispAggiorna() {
  const k = rispCalcola(), l = $('#risp-lingue'), a = $('#risp-arg'), t = $('#risp-testo'), n = $('#risp-nota');
  if (l) l.innerHTML = rispLingueHtml(k);
  if (a) a.innerHTML = rispArgHtml(k);
  if (t) t.value = rispTesto(k);
  if (n) { n.hidden = !k.nota; n.querySelector('span').textContent = k.nota; }
}
/* Sotto il telefono: che cosa comporrà il pulsante «Chiama» della chat per gli ospiti. Il campo è libero, ma un orario o un secondo numero
   scritti accanto potrebbero confondere: così chi lo scrive vede subito che cosa succede. */
function telAnteprima(tel) {
  if (!String(tel || '').trim()) return '';
  const x = G.numeroDaChiamare(tel);
  return `<p class="muted small tutta" id="ri-tel-nota">${x ? 'Nella chat il pulsante «Chiama» comporrà <b>' + esc(x.t) + '</b>.' : 'Nella chat questo telefono si leggerà, ma non si potrà chiamare con un tocco: scrivi solo il numero, e orari o altro nel campo «Altro».'}</p>`;
}
function vRisposte() {
  const r = ui.risp, oggi = G.todayStr(), k = rispCalcola(), c = k.c, info = c.o.info, str = struttureOrd();
  const testo = rispTesto(k);   /* prima della nota: se la bozza dell'assistente viene scartata, la sua riga non deve comparire */
  /* La riga che accompagna una bozza dell'assistente («rileggila», «prima di mandarla controlla…») sta con la bozza: resta finché c'è la bozza,
     anche uscendo e tornando nella sezione. Un avviso più recente (un errore, «nel frattempo il messaggio è cambiato») viene prima, e vale
     finché si resta qui. */
  const nota = ui.ast.nota || (ui.risp.ritocco && ui.risp.ritocco.nota);
  const pren = arr('prenotazioni').filter(p => p.stato !== 'cancellata' && p.partenza >= G.addDays(oggi, -3) && !/^(chiusa|doppione)/i.test(String(p.referente || '')))
    .sort((a, b) => a.arrivo.localeCompare(b.arrivo) || String(a.referente || '').localeCompare(String(b.referente || '')));
  const ed = f => `data-edit="impostazioni:ospiti-${esc(c.sid)}:${f}"`;
  const campo = (f, etichetta, attr) => `<div class="f"><label for="ri-${f}">${etichetta}</label><input id="ri-${f}" ${attr || ''} ${ed(f)} value="${esc(info[f] == null || info[f] === 0 ? '' : info[f])}"></div>`;
  const scelta = (f, etichetta, voci) => `<div class="f"><label for="ri-${f}">${etichetta}</label><select id="ri-${f}" ${ed(f)}><option value="">Da scegliere</option>${voci.map(([v, l]) => `<option value="${v}"${info[f] === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const spunta = (f, etichetta) => `<label class="check"><input type="checkbox" ${ed(f)} ${info[f] ? 'checked' : ''}> ${etichetta}</label>`;
  const piede = SOLO ? `<a href="./">Apri il gestionale completo</a><span>${VERSIONE}</span>`
    : `<span>Vuoi l'assistente come app a sé, con la sua icona?</span><a href="risposte.html">Apri l'assistente da solo</a>`;
  return { t: 'Risposte', s: 'Rispondi a un ospite nella sua lingua',
    h: `${astDaGuardare() ? conversazioniHtml() : ''}<div class="cols risp">
  ${card({ ico: 'risposte', col: 'rosa', t: 'Messaggio dell\'ospite', s: 'Incollalo qui: riconosco da solo lingua e argomento', h: `
    <div class="grid due">
      <div class="f"><label for="risp-pren">Prenotazione</label><select id="risp-pren"><option value="">Nessuna: risposta senza nome e date</option>${pren.map(p => `<option value="${esc(p.id)}"${p.id === r.pren ? ' selected' : ''}>${esc(dataBreve(p.arrivo) + ' · ' + (p.referente || 'Senza nome') + ' · ' + nomeUnita(p.unitaId))}</option>`).join('')}</select></div>
      ${!c.pren && str.length > 1 ? `<div class="f"><label for="risp-str">Struttura</label><select id="risp-str">${str.map(s => `<option value="${esc(s.id)}"${s.id === c.sid ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>` : ''}
    </div>
    <div class="f"><label for="risp-msg">Messaggio ricevuto</label><textarea id="risp-msg" rows="5" placeholder="Incolla qui il messaggio dell'ospite. Se scrivi tu per primo, lascia vuoto e scegli l'argomento.">${esc(r.msg)}</textarea></div>
    <div class="f"><label id="risp-l-et">Lingua della risposta</label><div class="chips" id="risp-lingue" role="group" aria-labelledby="risp-l-et">${rispLingueHtml(k)}</div></div>
    <div class="f"><label id="risp-a-et">Argomenti, anche più di uno</label><div class="chips" id="risp-arg" role="group" aria-labelledby="risp-a-et">${rispArgHtml(k)}</div></div>` })}
  ${card({ ico: 'check', t: 'Risposta pronta', s: 'Puoi ritoccarla prima di copiarla', h: `
    <div class="avviso info" id="risp-nota"${k.nota ? '' : ' hidden'}>${icona('allerta')}<span>${esc(k.nota)}</span></div>
    ${nota ? `<div class="avviso ${nota.k}" id="ast-nota">${icona(nota.k === 'ok' ? 'check' : 'allerta')}<span>${esc(nota.t)}</span></div>` : ''}
    <textarea id="risp-testo" rows="12" aria-label="Testo della risposta">${esc(testo)}</textarea>
    <div class="azioni"><button class="btn primary" data-act="risp-copia">${icona('check')}Copia la risposta</button>${S.ast.collegato
      ? `<button class="btn" data-act="ast-bozza"${ui.ast.bozza ? ' disabled' : ''}>${icona('risposte')}${ui.ast.bozza ? 'L\'assistente sta scrivendo…' : 'Scrivi con l\'assistente'}</button>`
      : `<a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener" data-act="risp-claude">${icona('globo')}Risposta su misura con Claude</a>`}</div>
    <p class="muted small">${S.ast.collegato ? 'Per le domande fuori dal comune: il secondo pulsante fa scrivere la risposta all\'assistente, con il messaggio incollato e le informazioni della struttura. Rileggi sempre prima di inviare.'
      : 'Per le domande fuori dal comune: il secondo pulsante copia una richiesta con il messaggio e i dati della prenotazione e apre Claude. Incollala lì e avrai una risposta scritta apposta. Rileggi sempre prima di inviare.'}</p>` })}
  </div>
  ${astDaGuardare() ? '' : conversazioniHtml()}
  ${card({ ico: 'casa', t: 'Informazioni per gli ospiti', s: esc(c.o.struttura || 'Struttura') + ': si compilano una volta ed entrano nelle risposte. Dove manca un\'informazione la risposta resta sul generico', f: piede, h: `
    <div class="grid">
      ${campo('firma', 'Firma dei messaggi', 'placeholder="Il tuo nome"')}
      ${campo('telefono', 'Telefono per gli ospiti', 'type="tel" placeholder="+39"')}
      ${telAnteprima(info.telefono)}
      <div class="f tutta"><label for="ri-indirizzo">Indirizzo</label><input id="ri-indirizzo" ${ed('indirizzo')} placeholder="Via e numero, città" value="${esc(info.indirizzo || '')}"></div>
      ${campo('checkinDa', 'Check-in dalle', 'type="time"')}
      ${campo('checkinA', 'Check-in fino alle', 'type="time"')}
      ${campo('checkoutEntro', 'Check-out entro le', 'type="time"')}
      ${scelta('ingresso', 'Come entrano gli ospiti', [['persona', 'Di persona'], ['autonomo', 'Da soli']])}
      ${campo('wifiNome', 'Nome della rete Wi-Fi')}
      ${campo('wifiPassword', 'Password del Wi-Fi', 'autocomplete="off"')}
      <div class="f doppia"><label for="ri-parcheggioNome">Parcheggio consigliato</label><input id="ri-parcheggioNome" ${ed('parcheggioNome')} placeholder="Nome e via" value="${esc(info.parcheggioNome || '')}"></div>
      ${campo('parcheggioPrezzo', 'Parcheggio, euro al giorno', 'type="number" min="0" step="1" inputmode="decimal" data-type="num"')}
      ${scelta('colazione', 'Colazione', [['inclusa', 'Compresa'], ['no', 'Non compresa']])}
      ${scelta('tassaPagamento', 'Tassa: Booking e dirette', [['struttura', 'In struttura'], ['compresa', 'Già compresa']])}
      ${scelta('tassaAirbnb', 'Tassa: Airbnb', [['struttura', 'In struttura'], ['compresa', 'Già compresa']])}
      <div class="f doppia"><label for="ri-privacyTitolare">Chi tratta i dati degli ospiti (per la privacy del check-in online)</label><input id="ri-privacyTitolare" ${ed('privacyTitolare')} placeholder="Nome e cognome o ragione sociale" value="${esc(info.privacyTitolare || '')}"></div>
      ${campo('privacyEmail', 'Email per le richieste sulla privacy', 'type="email" inputmode="email" autocapitalize="none" placeholder="nome@esempio.it"')}
    </div>
    <div class="spunte">${spunta('bagagli', 'Teniamo i bagagli prima del check-in e dopo il check-out')}${spunta('ztl', 'Siamo in zona a traffico limitato')}${spunta('documentiFoto', 'Chiediamo una foto dei documenti prima dell\'arrivo')}</div>
    <div class="f"><label for="ri-altro">Altro da sapere</label><textarea id="ri-altro" rows="3" ${ed('altro')} placeholder="Per esempio piano, ascensore, culla, animali. Serve alla risposta su misura.">${esc(info.altro || '')}</textarea></div>` })}` };
}
