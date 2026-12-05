/* ===== Logica pura: date, prezzi, tassa di soggiorno, schedine Alloggiati Web ===== */
const G = (() => {
  const pad2 = n => String(n).padStart(2, '0');
  const toDate = s => new Date(s + 'T00:00:00Z');
  const fmtISO = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return fmtISO(d); };
  const addMonths = (s, n) => { const d = toDate(s.slice(0, 8) + '01'); d.setUTCMonth(d.getUTCMonth() + n); return fmtISO(d); };
  const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const itDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
  const dow = s => toDate(s).getUTCDay();

  function conflitto(b, tutte) {
    return tutte.find(p => p.id !== b.id && p.stato !== 'cancellata' && p.unitaId === b.unitaId &&
      p.arrivo < b.partenza && b.arrivo < p.partenza) || null;
  }

  function prezzoNotte(u, data, imp, eventi, oggi) {
    const base = Number(u && u.prezzoBase) || 0;
    if (!base) return 0;
    let p = base;
    const g = dow(data);
    const we = Number(imp.weekendPerc) || 0;
    if (we && (g === 5 || g === 6)) p *= 1 + we / 100;
    let su = 0, giu = 0;
    for (const e of eventi) {
      if (e.dal <= data && data <= e.al) { const v = Number(e.perc) || 0; if (v > su) su = v; if (v < giu) giu = v; }
    }
    const ev = su > 0 ? su : giu;
    if (ev) p *= 1 + ev / 100;
    const ant = Number(imp.anticipoPerc) || 0;
    if (ant && diffDays(oggi, data) > (Number(imp.anticipoGiorni) || 0)) p *= 1 + ant / 100;
    return Math.max(0, Math.round(p));
  }

  function tassa(p, struttura, imp) {
    const tariffa = Number(struttura && struttura.tassa) || 0;
    const n = Math.max(0, diffDays(p.arrivo, p.partenza));
    const max = Number(imp.tassaMaxNotti) || 0;
    const notti = max ? Math.min(n, max) : n;
    return Math.round(tariffa * (Number(p.adulti) || 0) * notti * 100) / 100;
  }

  const SPECIALI = { 'ß': 'SS', 'Ø': 'O', 'ø': 'O', 'Æ': 'AE', 'æ': 'AE', 'Œ': 'OE', 'œ': 'OE', 'Đ': 'D', 'đ': 'D', 'Ł': 'L', 'ł': 'L', 'Þ': 'TH', 'þ': 'TH' };
  function normNome(s) {
    return String(s || '').replace(/[ßØøÆæŒœĐđŁłÞþ]/g, c => SPECIALI[c]).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase().replace(/[^A-Z0-9 '\-\/]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const normDoc = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fisso = (s, n) => String(s || '').padEnd(n, ' ').slice(0, n);
  const CAPI = ['16', '17', '18'];

  /* Una riga del file per Alloggiati Web: 168 caratteri, secondo il manuale "Invio File" della Polizia di Stato. */
  function schedinaRiga(o, arrivo, notti, codItalia) {
    const errori = [];
    const tipo = String(o.tipo || '');
    if (!['16', '17', '18', '19', '20'].includes(tipo)) errori.push('tipo di alloggiato');
    const cognome = normNome(o.cognome), nome = normNome(o.nome);
    if (!cognome) errori.push('cognome');
    if (!nome) errori.push('nome');
    if (!['1', '2'].includes(o.sesso)) errori.push('sesso');
    if (!itDate(o.nascita)) errori.push('data di nascita');
    let comune = ' '.repeat(9), prov = '  ', stato = '';
    /* Un comune o uno stato cessato vale solo per chi è nato entro la sua data di fine validità. */
    const dopoLaFine = l => /^\d{4}-\d{2}-\d{2}$/.test(l.fine || '') && /^\d{4}-\d{2}-\d{2}$/.test(o.nascita || '') && o.nascita > l.fine;
    if (o.natoItalia !== false) {
      const c = o.comuneNascita || {};
      if (!/^\d{9}$/.test(c.c || '')) errori.push('comune di nascita');
      else if (dopoLaFine(c)) errori.push('comune di nascita valido alla data di nascita');
      else comune = c.c;
      if (/^[A-Z]{2}$/.test(c.p || '')) prov = c.p; else errori.push('provincia di nascita');
      if (/^\d{9}$/.test(codItalia || '')) stato = codItalia; else errori.push('tabella Stati non caricata');
    } else {
      const s = o.statoNascita || {};
      if (!/^\d{9}$/.test(s.c || '')) errori.push('stato di nascita');
      else if (dopoLaFine(s)) errori.push('stato di nascita valido alla data di nascita');
      else stato = s.c;
    }
    const citt = (o.cittadinanza || {}).c || '';
    if (!/^\d{9}$/.test(citt)) errori.push('cittadinanza');
    let doc = ' '.repeat(34);
    if (CAPI.includes(tipo)) {
      const td = String(o.docTipo || '').toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(td)) errori.push('tipo di documento');
      const nd = normDoc(o.docNumero);
      if (!nd) errori.push('numero del documento');
      const lr = (o.docLuogo || {}).c || '';
      if (!/^\d{9}$/.test(lr)) errori.push('luogo di rilascio del documento');
      doc = fisso(td, 5) + fisso(nd, 20) + fisso(lr, 9);
    }
    const giorni = pad2(Math.min(Math.max(Number(notti) || 1, 1), 30));
    const riga = fisso(tipo, 2) + fisso(itDate(arrivo), 10) + giorni + fisso(cognome, 50) + fisso(nome, 30) +
      fisso(o.sesso, 1) + fisso(itDate(o.nascita), 10) + comune + prov + fisso(stato, 9) + fisso(citt, 9) + doc;
    return { riga, errori, ok: errori.length === 0 && riga.length === 168 };
  }

  /* Legge una tabella codici scaricata dal portale (comuni, stati, documenti), tollerando separatori e colonne diverse. */
  function leggiTabella(nomeFile, testo) {
    const righe = String(testo || '').split(/\r?\n/).filter(x => x.trim());
    if (!righe.length) return null;
    const camp = righe.slice(0, 20).join('\n');
    const delim = [';', '\t', '|', ','].sort((a, b) => camp.split(b).length - camp.split(a).length)[0];
    const rows = righe.map(l => l.split(delim).map(x => x.trim().replace(/^"|"$/g, '').trim()));
    const n = String(nomeFile || '').toLowerCase();
    let tipo = /comun/.test(n) ? 'comuni' : /stat|nazion/.test(n) ? 'stati' : /doc/.test(n) ? 'documenti' : /allogg|tipi/.test(n) ? 'tipi' : '';
    if (!tipo) {
      const nove = rows.filter(r => r.some(x => /^\d{9}$/.test(x)));
      if (nove.length > rows.length * 0.6) {
        /* Nel file ufficiale degli stati la colonna della provincia vale sempre ES: non è una provincia. */
        const conProv = nove.filter(r => r.some(x => /^[A-Za-z]{2}$/.test(x) && x.toUpperCase() !== 'ES')).length;
        tipo = conProv > nove.length * 0.6 ? 'comuni' : 'stati';
      } else if (rows.filter(r => /^[A-Z0-9]{5}$/.test(r[0] || '')).length > rows.length * 0.5) tipo = 'documenti';
    }
    if (!tipo) return null;
    if (tipo === 'tipi') return { tipo, righe: [] };
    const pulisci = d => d.toUpperCase().replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
    const out = [];
    for (const r of rows) {
      const ci = tipo === 'documenti' ? r.findIndex(x => /^[A-Z0-9]{5}$/.test(x)) : r.findIndex(x => /^\d{9}$/.test(x));
      if (ci < 0) continue;
      const lett = r.map((x, j) => ({ x, j })).filter(q => q.j !== ci && /[A-Za-z]/.test(q.x));
      if (!lett.length) continue;
      let p = '';
      if (tipo === 'comuni') { const pv = lett.slice(1).find(q => /^[A-Za-z]{2}$/.test(q.x)); if (pv) p = pv.x.toUpperCase(); }
      const riga = [r[ci], pulisci(lett[0].x), p];
      /* Comuni e stati cessati hanno la data di fine validità (gg/mm/aaaa): la conservo come quarta voce, AAAA-MM-GG. */
      if (tipo !== 'documenti') { const f = r.map(x => /^(\d{2})\/(\d{2})\/(\d{4})(\s|$)/.exec(x)).find(Boolean); if (f) riga.push(f[3] + '-' + f[2] + '-' + f[1]); }
      out.push(riga);
    }
    return out.length ? { tipo, righe: out } : null;
  }


  /* ----- Calendari iCal di Booking e Airbnb ----- */
  function linkValido(url, canale) {
    let u; try { u = new URL(String(url || '').trim()); } catch (e) { return false; }
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return canale === 'booking' ? /(^|\.)booking\.com$/.test(h) : /(^|\.)airbnb\.[a-z.]{2,8}$/.test(h);
  }
  function leggiIcs(testo) {
    const t = String(testo || '');
    if (!/BEGIN:VCALENDAR/i.test(t)) return null;
    const righe = t.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), out = [];
    let ev = null;
    for (const r of righe) {
      if (/^BEGIN:VEVENT/i.test(r)) { ev = {}; continue; }
      if (/^END:VEVENT/i.test(r)) { if (ev && ev.dal && ev.al && ev.al > ev.dal) out.push(ev); ev = null; continue; }
      if (!ev) continue;
      const i = r.indexOf(':'); if (i < 0) continue;
      const nome = r.slice(0, i).split(';')[0].toUpperCase(), val = r.slice(i + 1).trim();
      if (nome === 'DTSTART' || nome === 'DTEND') { const m = val.match(/^(\d{4})(\d{2})(\d{2})/); if (m) ev[nome === 'DTSTART' ? 'dal' : 'al'] = m[1] + '-' + m[2] + '-' + m[3]; }
      else if (nome === 'SUMMARY') ev.titolo = val.replace(/\\,/g, ',').replace(/\\n/gi, ' ');
      else if (nome === 'UID') ev.uid = val;
      else if (nome === 'DESCRIPTION') ev.descr = val.replace(/\\n/gi, '\n').replace(/\\,/g, ',');
    }
    return out;
  }
  /* Decide cosa fare con gli eventi di un calendario: quali prenotazioni creare, ripristinare o annullare. Non scrive nulla.
     Un calendario dice solo quali notti sono occupate. Booking unisce in un blocco solo le prenotazioni attaccate, ci mette anche le date
     chiuse a mano e ogni giorno toglie le notti passate: per questo si ragiona per notti e non per blocchi. */
  function pianoSync(unitaId, canale, eventi, tutte, oggi, ora) {
    const mie = tutte.filter(p => p.unitaId === unitaId), attive = mie.filter(p => p.stato !== 'cancellata');
    /* Fuori dal conto: i blocchi "non disponibile" di Airbnb e le chiusure lunghe o lontanissime (per esempio la fine del calendario prenotabile su Booking), che non sono prenotazioni. */
    const lontano = addDays(oggi, 450);
    const futuri = eventi.filter(e => e.al > oggi && !(canale === 'airbnb' && /not available/i.test(e.titolo || '')));
    const validi = futuri.filter(e => e.dal <= lontano && diffDays(e.dal, e.al) <= 60);
    const piano = { crea: [], ripristina: [], annulla: [], saltati: 0, sovrapposte: 0, avviso: '', ignorati: eventi.filter(e => e.al > oggi).length - validi.length };
    const coperta = n => attive.some(p => p.arrivo <= n && n < p.partenza);
    for (const e of validi) {
      /* Le notti del blocco che nessuna prenotazione copre, a tratti: serve una scheda nuova solo per quelle. */
      const tratti = [];
      for (let n = e.dal; n < e.al; n = addDays(n, 1)) {
        if (coperta(n)) continue;
        const ultimo = tratti[tratti.length - 1];
        if (ultimo && ultimo.al === n) ultimo.al = addDays(n, 1); else tratti.push({ dal: n, al: addDays(n, 1) });
      }
      if (!tratti.length) { piano.saltati++; continue; }
      if (tratti.length > 1 || tratti[0].dal !== e.dal || tratti[0].al !== e.al) piano.sovrapposte++;
      for (const t of tratti) {
        const id = 'ic-' + canale + '-' + unitaId + '-' + t.dal + '-' + t.al;
        const gia = mie.find(p => p.id === id) || mie.find(p => p.stato === 'cancellata' && p.sync && p.sync.sparita && p.sync.canale === canale && p.arrivo === t.dal && p.partenza === t.al);
        if (gia) { if (gia.stato === 'cancellata' && gia.sync && gia.sync.sparita && !piano.ripristina.includes(gia.id)) piano.ripristina.push(gia.id); continue; }
        if (piano.crea.some(c => c.id === id)) continue;
        const cod = (String(e.descr || '').match(/details\/([A-Z0-9]{6,})/i) || [])[1] || '', tel = (String(e.descr || '').match(/Last 4 Digits\)?:?\s*(\d{4})/i) || [])[1] || '';
        piano.crea.push({ id, doc: {
          unitaId, arrivo: t.dal, partenza: t.al, stato: 'confermata', canale,
          referente: canale === 'airbnb' ? 'Airbnb ' + (cod || 'prenotazione') : 'Occupata su Booking',
          telefono: '', email: '', adulti: 0, bambini: 0, totale: 0, pagato: false,
          note: 'Importata dal calendario di ' + (canale === 'airbnb' ? 'Airbnb' : 'Booking') + '.' + (tel ? ' Telefono dell\'ospite, ultime 4 cifre: ' + tel + '.' : ''),
          ospiti: [], sync: { canale, auto: true, dal: t.dal, al: t.al, uid: e.uid || '', daCompletare: true }, creato: ora } });
      }
    }
    /* Si annulla una prenotazione arrivata da questo portale solo se deve ancora arrivare, nessuno le ha cambiato le date e tutte le sue notti sono tornate libere. */
    const occupata = n => futuri.some(e => e.dal <= n && n < e.al);
    const tuttaLibera = p => { for (let n = p.arrivo; n < p.partenza; n = addDays(n, 1)) if (occupata(n)) return false; return true; };
    const candidati = attive.filter(p => p.sync && p.sync.auto && p.sync.canale === canale && p.arrivo > oggi && p.arrivo === p.sync.dal && p.partenza === p.sync.al && tuttaLibera(p));
    if (candidati.length >= 2 && validi.length === 0) piano.avviso = 'Il calendario risulta vuoto: non ho annullato nulla, controlla il link.';
    else piano.annulla = candidati.map(p => p.id);
    return piano;
  }

  return { pad2, toDate, fmtISO, addDays, addMonths, diffDays, todayStr, itDate, dow, conflitto, prezzoNotte, tassa, normNome, normDoc, schedinaRiga, leggiTabella, CAPI, linkValido, leggiIcs, pianoSync };
})();
