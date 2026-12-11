/* ----- Impostazioni ----- */
function vImpostazioni() {
  const strutture = struttureOrd(), unita = unitaOrd(), im = imp(), P = arr('prenotazioni');
  return { t: 'Impostazioni', s: 'Portali, strutture, camere, tassa di soggiorno',
    h: `${syncHtml()}
  ${alloggiatiHtml()}
  ${assistenteHtml()}
  ${postaHtml()}
  ${card({ ico: 'casa', t: 'Strutture', s: 'Ogni struttura ha la sua tassa di soggiorno', flush: true, h: `<div class="scroll-x"><table class="tbl"><thead><tr><th>Nome</th><th class="r">Tassa di soggiorno, € a persona a notte</th><th></th></tr></thead><tbody>
    ${strutture.map(s => `<tr><td><input class="largo" aria-label="Nome struttura" data-edit="strutture:${esc(s.id)}:nome" value="${esc(s.nome)}"></td><td class="r stretta"><input type="number" min="0" step="0.1" inputmode="decimal" aria-label="Tassa di soggiorno ${esc(s.nome)}" data-edit="strutture:${esc(s.id)}:tassa" data-type="num" value="${Number(s.tassa) || ''}" placeholder="0"></td>
      <td class="r">${unita.some(u => u.strutturaId === s.id) ? '<span class="muted small">ha unità</span>' : `<button class="btn sm danger" data-act="elimina" data-coll="strutture" data-id="${esc(s.id)}">Elimina</button>`}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nessuna struttura.</td></tr>'}</tbody></table></div>
    <div class="card-b" style="border-top:1px solid var(--line)"><div class="tools"><input id="str-nome" placeholder="Nome della nuova struttura" aria-label="Nome della nuova struttura"><button class="btn" data-act="str-add">${icona('plus')}Aggiungi struttura</button><span class="spazio"></span>
      <label class="small muted" for="t-max">Massimo di notti tassate, 0 se non c'è limite</label><input id="t-max" type="number" min="0" step="1" style="width:84px" data-edit="impostazioni:generale:tassaMaxNotti" data-type="num" value="${Number(im.tassaMaxNotti) || 0}"></div></div>`,
    f: 'Inserisci le tariffe stabilite dal Comune per il tipo di struttura. I bambini esenti si indicano nella prenotazione e non pagano.' })}
  ${card({ ico: 'letto', t: 'Camere e appartamenti', s: 'Un\'unità spenta sparisce da planning e statistiche ma conserva le sue prenotazioni', flush: true, h: `<div class="scroll-x"><table class="tbl"><thead><tr><th>Nome</th><th>Struttura</th><th class="r">Posti</th><th class="r">Ordine</th><th>Attiva</th><th></th></tr></thead><tbody>
    ${unita.map(u => `<tr><td><input class="largo" aria-label="Nome unità" data-edit="unita:${esc(u.id)}:nome" value="${esc(u.nome)}"></td>
      <td><select aria-label="Struttura di ${esc(u.nome)}" data-edit="unita:${esc(u.id)}:strutturaId">${strutture.map(s => `<option value="${esc(s.id)}"${s.id === u.strutturaId ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></td>
      <td class="r stretta"><input type="number" min="1" step="1" aria-label="Posti ${esc(u.nome)}" data-edit="unita:${esc(u.id)}:posti" data-type="num" value="${Number(u.posti) || ''}"></td>
      <td class="r stretta"><input type="number" step="1" aria-label="Ordine ${esc(u.nome)}" data-edit="unita:${esc(u.id)}:ordine" data-type="num" value="${Number(u.ordine) || 0}"></td>
      <td><input type="checkbox" aria-label="${esc(u.nome)} attiva" data-edit="unita:${esc(u.id)}:attiva" ${u.attiva !== false ? 'checked' : ''}></td>
      <td class="r">${P.some(p => p.unitaId === u.id) ? '<span class="muted small">ha prenotazioni</span>' : `<button class="btn sm danger" data-act="elimina" data-coll="unita" data-id="${esc(u.id)}">Elimina</button>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nessuna unità.</td></tr>'}</tbody></table></div>
    <div class="card-b" style="border-top:1px solid var(--line)"><div class="tools"><input id="un-nome" placeholder="Nome della nuova unità" aria-label="Nome della nuova unità"><select id="un-str" aria-label="Struttura della nuova unità">${strutture.map(s => `<option value="${esc(s.id)}">${esc(s.nome)}</option>`).join('')}</select><input id="un-posti" type="number" min="1" step="1" placeholder="Posti" aria-label="Posti" style="width:96px"><button class="btn" data-act="un-add">${icona('plus')}Aggiungi unità</button></div></div>` })}
  ${card({ ico: 'aspetto', col: 'viola', t: 'Aspetto', s: 'Scuro, chiaro, oppure come è impostato questo dispositivo', h: `<div><div class="seg" role="group" aria-label="Aspetto">${[['dark', 'Scuro'], ['light', 'Chiaro'], ['auto', 'Automatico']].map(([k, l]) => `<button data-act="tema" data-v="${k}" aria-pressed="${ui.tema === k}">${l}</button>`).join('')}</div></div>` })}
  ${card({ ico: 'utenti', tono: 'neutro', t: 'Accesso e dispositivi', s: S.mode === 'cloud' ? 'Sei entrato come ' + esc(S.utente) : 'Dati salvati solo in questo browser', h: `
    <p class="small">I dati sono gli stessi su ogni dispositivo in cui entri con la tua email e la tua password.</p>
    <p class="muted small">Per avere l'icona sul telefono: apri questo indirizzo in Safari, premi Condividi e scegli Aggiungi alla schermata Home. Sul Mac: in Safari apri il menu File e scegli Aggiungi al Dock.</p>
    ${S.mode === 'cloud' ? `<div class="pw"><b class="small">Cambia password</b><div class="grid due">
      <div class="f"><label for="pw-nuova">Nuova password</label><input id="pw-nuova" type="password" data-pw="a" value="${esc(ui.pw.a)}" autocomplete="new-password" minlength="8"></div>
      <div class="f"><label for="pw-conferma">Scrivila di nuovo</label><input id="pw-conferma" type="password" data-pw="b" value="${esc(ui.pw.b)}" autocomplete="new-password" minlength="8"></div></div>
      <div class="tools"><button class="btn" data-act="pw-cambia">${icona('chiave')}Salva la nuova password</button><span class="muted small">Almeno 8 caratteri. Sugli altri dispositivi dovrai rientrare con quella nuova.</span></div></div>
    <div><button class="btn" data-act="esci">Esci da questo dispositivo</button></div>` : ''}` })}` };
}
function vAltro() {
  const voci = [['magazzino', 'Magazzino', 'Biancheria, prodotti, ordini e spesa'], ['risposte', 'Risposte', 'Messaggi per gli ospiti, in cinque lingue'], ['schedine', 'Schedine', 'Ospiti da comunicare ad Alloggiati Web'], ['prezzi', 'Prezzi', 'Listino, regole, periodi ed eventi'], ['impostazioni', 'Impostazioni', 'Booking e Airbnb, strutture, camere, aspetto']];
  return { t: 'Altro', s: '', h: `<div class="voci">${voci.map(([k, l, d]) => `<a class="voce" href="#${k}"><span class="nav-i n-${k}">${icona(k)}</span><span><b>${l}</b><small>${d}</small></span><span class="freccia">${icona('dx')}</span></a>`).join('')}</div><p class="muted small" style="text-align:center">${VERSIONE}</p>` };
}

