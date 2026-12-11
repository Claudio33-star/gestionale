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

  /* ---- Prezzi ----
     Il prezzo di una notte parte dal prezzo base dell'unità e passa per le regole, ognuna una percentuale:
     mese, fine settimana oppure evento (vale l'aumento più alto, non la somma), periodi scontati, date lontane,
     ultimi giorni, altri alloggi già venduti, livello generale. Poi arrotondamento, minimo e massimo.
     Un prezzo fissato a mano per quella notte vince su tutto. I passi servono a spiegare la cifra a chi la legge. */
  const MESI_PREZZI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  function prezzoDettaglio(u, data, imp, eventi, oggi, occ) {
    imp = imp || {};
    const base = Number(u && u.prezzoBase) || 0, fisso = Number(u && u.prezziFissi && u.prezziFissi[data]) || 0, passi = [];
    let p = base, limite = '';
    const passo = (t, perc) => { if (!perc) return; p *= 1 + perc / 100; passi.push({ t, perc, dopo: p }); };
    if (base) {
      const d = toDate(data), g = d.getUTCDay(), giorno = g === 5 ? 'Venerdì' : 'Sabato';
      passo(MESI_PREZZI[d.getUTCMonth()], Number((imp.mesi || [])[d.getUTCMonth()]) || 0);
      const we = g === 5 || g === 6 ? Number(imp.weekendPerc) || 0 : 0;
      let su = 0, suNome = '', giu = 0, giuNome = '';
      for (const e of eventi || []) {
        if (!(e.dal <= data && data <= e.al)) continue;
        const v = Number(e.perc) || 0;
        if (v > su) { su = v; suNome = e.nome || 'Evento'; }
        if (v < giu) { giu = v; giuNome = e.nome || 'Periodo scontato'; }
      }
      if (su > Math.max(we, 0)) passo(suNome, su); else passo(giorno, we);
      passo(giuNome, giu);
      const mancano = diffDays(oggi, data), ant = Number(imp.anticipoPerc) || 0, antG = Number(imp.anticipoGiorni) || 0, ult = Number(imp.ultimoSconto) || 0, ultG = Number(imp.ultimoGiorni) || 0;
      const occP = Number(imp.occPerc) || 0, occS = Number(imp.occSoglia) || 0, quasiPieno = !!(occP && occ && occ.altre > 0 && occ.vendute > 0 && occ.vendute / occ.altre * 100 >= occS);
      if (ant && mancano > antG) passo('Data lontana, oltre ' + antG + ' giorni', ant);
      /* Lo sconto degli ultimi giorni serve a riempire: se gli altri alloggi sono già quasi tutti venduti non scatta. */
      if (ult && ultG && mancano >= 0 && mancano <= ultG && !(quasiPieno && occP > 0)) passo(mancano === 0 ? 'Notte di oggi ancora libera' : 'Ultimi ' + ultG + ' giorni, ancora libera', -Math.abs(ult));
      if (quasiPieno) passo('Altri alloggi già venduti: ' + occ.vendute + ' su ' + occ.altre, occP);
      passo('Livello generale', Number(imp.livello) || 0);
    }
    const scatto = Number(imp.arrotonda) > 1 ? Number(imp.arrotonda) : 1, min = Number(u && u.prezzoMinimo) || 0, max = Number(u && u.prezzoMassimo) || 0;
    let calcolato = Math.max(0, Math.round(p / scatto) * scatto);
    if (base && min && calcolato < min) { calcolato = min; limite = 'min'; }
    if (base && max && calcolato > max) { calcolato = max; limite = 'max'; }
    return { prezzo: fisso > 0 ? Math.round(fisso) : calcolato, calcolato, base, passi, limite, fisso: fisso > 0 };
  }
  function prezzoNotte(u, data, imp, eventi, oggi, occ) { return prezzoDettaglio(u, data, imp, eventi, oggi, occ).prezzo; }
  /* Una data chiusa a mano sui portali arriva come prenotazione: occupa la notte ma non è una vendita. La si riconosce dal nome («Chiusa»,
     «Chiusa su Booking», «Doppione»), ma il nome da solo non basta, perché un ospite può chiamarsi Chiusano o Chiusi: ci vuole anche il segno
     che mette «Chiudi queste date» (chiusa), oppure una scheda senza importo, senza ospiti e senza contatti, com'è ogni data chiusa. */
  const chiusura = p => !!p && /^(chius|doppione)/i.test(String(p.referente || '').trim())
    && (p.chiusa === true || (!(Number(p.totale) > 0) && !(Array.isArray(p.ospiti) && p.ospiti.length) && !String(p.telefono || '').trim() && !String(p.email || '').trim()));
  /* ---- Confronto con i portali ----
     Di ogni notte si conosce il prezzo consigliato e quello letto sul portale: [prezzo, 1 se la notte è aperta alla vendita].
     Una differenza piccola non merita un cambio: conta solo se supera sia la soglia in percento sia quella in euro.
     Una notte chiusa sul portale non si propone mai di cambiarla: resta chiusa. */
  function confrontaPrezzo(consigliato, notte, soglie) {
    const s = soglie || {}, sp = s.perc == null ? 5 : Number(s.perc), se = s.euro == null ? 5 : Number(s.euro);
    if (!Array.isArray(notte)) return { stato: 'ignota', portale: 0 };
    const p = Number(notte[0]) || 0;
    if (!notte[1]) return { stato: 'chiusa', portale: p };
    if (!p || !consigliato) return { stato: 'ignota', portale: p };
    const diff = consigliato - p, perc = diff / p * 100;
    return { stato: Math.abs(diff) < se || Math.abs(perc) < sp ? 'pari' : diff > 0 ? 'su' : 'giu', portale: p, diff, perc };
  }
  /* Mette insieme le notti di fila che hanno lo stesso cambio, così l'elenco resta corto: dal 12 al 14, da 90 a 100 euro. */
  function cambiProposti(righe) {
    const out = [];
    for (const r of righe) {
      const u = out[out.length - 1];
      if (u && u.da === r.da && u.a === r.a && addDays(u.al, 1) === r.data) u.al = r.data; else out.push({ dal: r.data, al: r.data, da: r.da, a: r.a });
    }
    return out;
  }
  /* Un punto di partenza per Verona: quanto vale ogni mese rispetto a un feriale di gennaio, il fine settimana, l'anticipo.
     Le notti degli eventi sono quelle in cui si dorme: per una fiera da domenica a mercoledì, da sabato a martedì.
     Le feste (Natale, Capodanno, Epifania, San Valentino, Pasqua) ricalcano i prezzi che il proprietario aveva su Booking a dicembre 2026.
     Dove due periodi si sovrappongono vale il più alto: "Capodanno" e "Epifania" fanno da base, i giorni forti hanno una riga loro. */
  const PREZZI_VERONA = {
    regole: { mesi: [0, 8, 20, 40, 45, 50, 50, 50, 50, 30, 5, 0], weekendPerc: 30, anticipoGiorni: 120, anticipoPerc: 15, ultimoGiorni: 7, ultimoSconto: 10, occSoglia: 60, occPerc: 10, livello: 0, arrotonda: 5 },
    eventi: [
      { nome: 'Mercatini di Natale, fine settimana', dal: '2026-12-11', al: '2026-12-12', perc: 40 },
      { nome: 'Mercatini di Natale, fine settimana', dal: '2026-12-18', al: '2026-12-19', perc: 40 },
      { nome: 'Natale', dal: '2026-12-24', al: '2026-12-26', perc: 45 },
      { nome: 'Tra Natale e Capodanno', dal: '2026-12-28', al: '2026-12-29', perc: 15 },
      { nome: 'Capodanno', dal: '2026-12-30', al: '2027-01-01', perc: 35 },
      { nome: 'Notte di San Silvestro', dal: '2026-12-31', al: '2026-12-31', perc: 100 },
      { nome: 'Primo dell\'anno', dal: '2027-01-01', al: '2027-01-01', perc: 70 },
      { nome: 'Epifania', dal: '2027-01-02', al: '2027-01-05', perc: 15 },
      { nome: 'Primo sabato dell\'anno', dal: '2027-01-02', al: '2027-01-02', perc: 50 },
      { nome: 'Epifania, lunedì del ponte', dal: '2027-01-04', al: '2027-01-04', perc: 25 },
      { nome: 'Vigilia dell\'Epifania', dal: '2027-01-05', al: '2027-01-05', perc: 60 },
      { nome: 'Motor Bike Expo', dal: '2027-01-21', al: '2027-01-23', perc: 40 },
      { nome: 'San Valentino', dal: '2027-02-12', al: '2027-02-13', perc: 50 },
      { nome: 'San Valentino, domenica', dal: '2027-02-14', al: '2027-02-14', perc: 30 },
      { nome: 'Pasqua', dal: '2027-03-26', al: '2027-03-28', perc: 75 },
      { nome: 'Vinitaly, vigilia', dal: '2027-04-09', al: '2027-04-09', perc: 60 },
      { nome: 'Vinitaly', dal: '2027-04-10', al: '2027-04-13', perc: 170 },
      { nome: 'Ferragosto', dal: '2027-08-13', al: '2027-08-15', perc: 40 },
      { nome: 'Marmomac', dal: '2027-09-27', al: '2027-09-30', perc: 60 },
      { nome: 'Ponte di Ognissanti', dal: '2027-10-29', al: '2027-10-31', perc: 40 },
      { nome: 'Fieracavalli (date da confermare)', dal: '2027-11-03', al: '2027-11-06', perc: 40 },
      { nome: 'Natale', dal: '2027-12-24', al: '2027-12-26', perc: 45 },
      { nome: 'Capodanno', dal: '2027-12-30', al: '2028-01-01', perc: 35 },
      { nome: 'Notte di San Silvestro', dal: '2027-12-31', al: '2027-12-31', perc: 100 },
      { nome: 'Primo dell\'anno', dal: '2028-01-01', al: '2028-01-01', perc: 70 },
    ],
  };

  function tassa(p, struttura, imp) {
    const tariffa = Number(struttura && struttura.tassa) || 0;
    const n = Math.max(0, diffDays(p.arrivo, p.partenza));
    const max = Number(imp.tassaMaxNotti) || 0;
    const notti = max ? Math.min(n, max) : n;
    return Math.round(tariffa * (Number(p.adulti) || 0) * notti * 100) / 100;
  }

  const SPECIALI = { 'ß': 'SS', 'Ø': 'O', 'ø': 'O', 'Æ': 'AE', 'æ': 'AE', 'Œ': 'OE', 'œ': 'OE', 'Đ': 'D', 'đ': 'D', 'Ł': 'L', 'ł': 'L', 'Þ': 'TH', 'þ': 'TH' };
  function normNome(s) {
    return String(s || '').replace(/[ßØøÆæŒœĐđŁłÞþ]/g, c => SPECIALI[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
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

  /* Le righe per la Polizia di una sola prenotazione, con il capo per primo; se non è pronta, quello che manca. */
  function schedinePren(p, codItalia) {
    const n = Math.max(0, diffDays(p.arrivo, p.partenza));
    const osp = (p.ospiti || []).slice().sort((a, b) => (CAPI.includes(a.tipo) ? 0 : 1) - (CAPI.includes(b.tipo) ? 0 : 1));
    if (!osp.length) return { righe: [], problemi: ['nessun ospite inserito'] };
    const res = osp.map(o => ({ o, r: schedinaRiga(o, p.arrivo, n, codItalia) })), problemi = [];
    res.filter(x => !x.r.ok).forEach(x => problemi.push((((x.o.cognome || '') + ' ' + (x.o.nome || '')).trim() || 'ospite senza nome') + ': manca ' + x.r.errori.join(', ')));
    if (!problemi.length && !osp.some(o => CAPI.includes(o.tipo))) problemi.push('manca un ospite singolo, capofamiglia o capogruppo');
    return { righe: problemi.length ? [] : res.map(x => x.r.riga), problemi };
  }

  /* I luoghi da proporre mentre si scrive (comuni o stati). Comuni e stati cessati hanno una data di fine validità (quarta voce della riga):
     per la nascita valgono solo per chi è nato entro quella data, e allora vengono prima; per la cittadinanza non valgono più;
     per il rilascio del documento restano in fondo. */
  function suggerisciLuoghi(tab, testo, campo, nascitaOspite, oggi, quanti) {
    const q = normNome(testo), max = quanti || 8;
    if (!q || !tab || !tab.length) return [];
    const nascita = campo === 'comuneNascita' || campo === 'statoNascita', rif = campo === 'cittadinanza' ? oggi : nascita ? (nascitaOspite || '') : '';
    const a = [], b = [];
    for (const r of tab) {
      if (rif && r[3] && r[3] < rif) continue;
      if (r[1].startsWith(q)) { a.push(r); if (a.length >= 40) break; } else if (b.length < max && r[1].includes(q)) b.push(r);
    }
    const perNato = nascita && rif, posto = r => (r[3] ? 1 : 0) ^ (perNato ? 1 : 0);
    const ordine = (x, y) => (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0) || posto(x) - posto(y) || (perNato ? 1 : -1) * (x[3] || '').localeCompare(y[3] || '');
    return a.sort(ordine).concat(b.sort(ordine)).slice(0, max);
  }

  /* ----- Check-in online: gli ospiti scrivono da soli i propri dati, da una pagina pubblica che si apre solo con il link della prenotazione -----
     Quello che arriva da quella pagina non è fidato. Le funzioni qui sotto decidono che cosa si tiene e in che forma.
     Il server ne ha una copia identica (supabase/functions/checkin), controllata da test/allineamento.test.js: se ne cambi una, cambia anche l'altra. */
  const CK_MAX = 12;
  const ckCodice = s => /^[A-Za-z0-9]{24,64}$/.test(String(s || ''));
  /* I tipi di alloggiato per la Polizia: da solo, oppure il primo come capofamiglia o capogruppo e gli altri al seguito. */
  function ckTipi(n, gruppo) {
    if (n <= 1) return ['16'];
    const g = gruppo === 'gruppo';
    return Array.from({ length: n }, (_, i) => i === 0 ? (g ? '18' : '17') : (g ? '20' : '19'));
  }
  /* Il link di una prenotazione si può ancora usare? Stringa vuota se sì, altrimenti il motivo. */
  function ckAperto(p, oggi) {
    const giorno = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
    if (!p || !p.checkin || !ckCodice(p.checkin.codice) || p.stato === 'cancellata' || !giorno(p.arrivo) || !giorno(p.partenza)) return 'non-valido';
    if (oggi > p.partenza) return 'scaduto';
    if (p.schedineInviate) return 'inviato';
    if (p.checkin.controllato) return 'controllato';
    return '';
  }
  /* Ripulisce gli ospiti scritti nella pagina pubblica. tab.luogo(codice) dà la riga della tabella dei comuni o degli stati (o niente),
     tab.documento(codice) dice se quel tipo di documento esiste, tab.italia è il codice dell'Italia.
     Restituisce gli ospiti nella forma che usa il gestionale e, per ognuno, i dati che mancano o non tornano.
     Nomi e descrizioni dei luoghi si prendono dalle tabelle, mai da quello che è stato scritto. */
  function ckPulisci(grezzi, gruppo, tab, arrivo, notti) {
    const lista = Array.isArray(grezzi) ? grezzi.slice(0, CK_MAX + 1) : [];
    if (!lista.length) return { ospiti: [], errori: [{ i: 0, campi: ['ospiti'] }] };
    if (lista.length > CK_MAX) return { ospiti: [], errori: [{ i: CK_MAX, campi: ['troppi ospiti'] }] };
    const tipi = ckTipi(lista.length, gruppo), ospiti = [], errori = [];
    const testo = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
    const luogo = v => {
      const r = tab.luogo(String((v && typeof v === 'object' ? v.c : v) || ''));
      if (!r) return null;
      const o = { c: r[0], d: r[1], p: r[2] || '' };
      if (r[3]) o.fine = r[3];
      return o;
    };
    const dataVera = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && fmtISO(toDate(s)) === s;
    lista.forEach((g, i) => {
      if (!g || typeof g !== 'object') g = {};
      const o = { tipo: tipi[i], cognome: testo(g.cognome, 50), nome: testo(g.nome, 30), sesso: String(g.sesso) === '1' ? '1' : String(g.sesso) === '2' ? '2' : '', nascita: dataVera(g.nascita) ? g.nascita : '', natoItalia: g.natoItalia !== false };
      const nato = luogo(o.natoItalia ? g.comuneNascita : g.statoNascita);
      if (o.natoItalia) { if (nato && nato.p) o.comuneNascita = nato; } else if (nato && !nato.p) o.statoNascita = nato;
      const citt = luogo(g.cittadinanza);
      if (citt && !citt.p) o.cittadinanza = citt;
      if (CAPI.includes(o.tipo)) {
        const td = String(g.docTipo || '').toUpperCase();
        o.docTipo = tab.documento(td) ? td : '';
        o.docNumero = normDoc(g.docNumero).slice(0, 20);
        const rilascio = luogo(g.docLuogo);
        if (rilascio) o.docLuogo = rilascio;
      }
      const campi = schedinaRiga(o, arrivo, notti, tab.italia).errori.slice();
      if (o.nascita && (o.nascita > arrivo || o.nascita < '1900-01-01') && !campi.includes('data di nascita')) campi.push('data di nascita');
      if (campi.length) errori.push({ i, campi });
      ospiti.push(o);
    });
    return { ospiti, errori };
  }
  /* A che punto è il check-in online di una prenotazione, per l'app. */
  function ckStato(p) {
    const c = (p && p.checkin) || null;
    if (!c || !ckCodice(c.codice)) return { k: 'nessuno' };
    if (p.schedineInviate) return { k: 'inviato' };
    if (c.controllato) return { k: 'controllato' };
    if (c.compilato) return { k: 'compilato', n: Number(c.n) || (p.ospiti || []).length, quando: c.compilato };
    return { k: 'attesa' };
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

  /* ----- Risposte agli ospiti: riconosce lingua e argomento di un messaggio e compone la risposta con i dati della prenotazione e della casa -----
     Nei modelli {chiave} mette un valore, <<chiave? frase>> tiene la frase solo se il dato c'è, <<!chiave? frase>> solo se manca. */
  const R_LINGUE = [['it', 'Italiano'], ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español']];
  const R_ARGOMENTI = [['arrivo', 'Arrivo e check-in'], ['tardi', 'Arrivo in tarda serata'], ['anticipo', 'Arrivo anticipato e bagagli'], ['partenza', 'Check-out'], ['parcheggio', 'Parcheggio'], ['tassa', 'Tassa di soggiorno'], ['documenti', 'Documenti'], ['wifi', 'Wi-Fi'], ['colazione', 'Colazione'], ['benvenuto', 'Benvenuto'], ['grazie', 'Grazie e recensione'], ['generica', 'Risposta di cortesia']];
  const R_TESTI = {
    it: { ciao: `Buongiorno{nome},`, saluti: `Un caro saluto`, apri: `grazie per il messaggio.`,
      arrivo: `<<orarioArrivo? Il check-in è possibile {orarioArrivo}.>><<indirizzo? Ci trovate in {indirizzo}.>><<autonomo? L'ingresso è autonomo: il giorno dell'arrivo vi mandiamo le istruzioni per entrare.>><<diPersona? Vi aspettiamo di persona per la consegna delle chiavi: fateci sapere a che ora pensate di arrivare.>><<ingressoIgnoto? Fateci sapere a che ora pensate di arrivare, così organizziamo al meglio il vostro arrivo.>><<telefono? Per qualsiasi cosa potete scriverci o chiamarci al {telefono}.>>`,
      tardi: [`grazie per averci avvisato dell'orario di arrivo.`, `<<autonomo? L'ingresso è autonomo, quindi potete arrivare a qualsiasi ora: il giorno dell'arrivo vi mandiamo le istruzioni per entrare.>><<!autonomo? Diteci l'orario previsto, così ci organizziamo per accogliervi.>><<telefono? In caso di ritardo potete avvisarci al {telefono}.>>`],
      anticipo: `<<orarioArrivo? Il check-in è previsto {orarioArrivo}.>> Se la camera è pronta prima ve la consegniamo volentieri: ve lo confermiamo la mattina dell'arrivo.<<bagagli? In ogni caso potete lasciarci i bagagli già dal mattino.>>`,
      partenza: `<<checkoutEntro? Il check-out è entro le {checkoutEntro}.>> Se avete bisogno di più tempo scriveteci: quando la camera non è prenotata per lo stesso giorno cerchiamo di venirvi incontro.<<bagagli? Dopo il check-out potete lasciarci i bagagli fino alla partenza.>>`,
      parcheggio: `<<ztl? La struttura è in zona a traffico limitato (ZTL): vi consigliamo di non entrare in auto nella zona.>><<parcheggio? Il parcheggio più comodo è {parcheggio}.>><<!parcheggio? Vi indichiamo volentieri il parcheggio più comodo.>>`,
      tassa: `<<tassaRegola? La tassa di soggiorno del Comune di Verona è di {tassaRegola}; i ragazzi sotto i 15 anni non la pagano.>><<tassaTotale? Per il vostro soggiorno sono {tassaTotale} in tutto.>><<tassaInStruttura? Non è compresa nel prezzo della prenotazione e si paga in struttura.>><<tassaCompresa? L'avete già pagata insieme alla prenotazione: in struttura non c'è altro da pagare.>><<tassaDaConfermare? Vi confermiamo a breve come si paga.>><<!tassaRegola? Vi confermiamo a breve l'importo della tassa di soggiorno e come si paga.>>`,
      documenti: ` Per legge dobbiamo registrare tutti gli ospiti presso la Questura. All'arrivo ci serve quindi un documento d'identità valido (carta d'identità o passaporto) per ogni ospite.<<documentiFoto? Se volete fare prima, potete mandarci già ora una foto dei documenti rispondendo a questo messaggio.>>`,
      wifi: `<<wifiNome? La rete Wi-Fi si chiama «{wifiNome}».>><<wifiPassword? La password è: {wifiPassword}>><<!wifiNome? Il Wi-Fi è gratuito: all'arrivo vi diamo il nome della rete e la password.>>`,
      colazione: `<<colazione? La colazione è compresa nel soggiorno.>><<colazioneNo? La colazione non è compresa, ma a pochi passi ci sono ottimi bar e pasticcerie: all'arrivo vi consigliamo volentieri i nostri preferiti.>><<colazioneIgnota? Vi confermiamo a breve i dettagli sulla colazione.>>`,
      benvenuto: [`grazie per aver prenotato da noi!`, `<<periodo? Vi aspettiamo {periodo}.>><<orarioArrivo? Il check-in è possibile {orarioArrivo}.>><<indirizzo? L'indirizzo è {indirizzo}.>> Per organizzarci al meglio, ci dite a che ora pensate di arrivare?<<tassaDaPagare? Vi ricordiamo la tassa di soggiorno, {tassaDaPagare} in tutto, da pagare in struttura.>>`],
      grazie: [`grazie per aver soggiornato da noi: speriamo che vi siate trovati bene.`, ` Se vi va di lasciare una recensione, per noi è un aiuto prezioso. Speriamo di rivedervi presto a Verona!`],
      generica: ` Vi rispondiamo al più presto con tutte le informazioni.` },
    en: { ciao: `Hello{nome},`, saluti: `Kind regards`, apri: `Thank you for your message.`,
      arrivo: `<<orarioArrivo? Check-in is possible {orarioArrivo}.>><<indirizzo? You will find us at {indirizzo}.>><<autonomo? Check-in is self-service: on the day of arrival we will send you the instructions to get in.>><<diPersona? We will welcome you in person to hand over the keys, so please let us know what time you expect to arrive.>><<ingressoIgnoto? Please let us know what time you expect to arrive, so that we can organise your arrival.>><<telefono? If you need anything, you can write to us or call us on {telefono}.>>`,
      tardi: [`Thank you for letting us know your arrival time.`, `<<autonomo? Check-in is self-service, so you can arrive at any time: on the day of arrival we will send you the instructions to get in.>><<!autonomo? Please tell us the time you expect to arrive, so that we can arrange to welcome you.>><<telefono? In case of delays you can reach us on {telefono}.>>`],
      anticipo: `<<orarioArrivo? Check-in is {orarioArrivo}.>> If the room is ready earlier, we will be happy to let you in: we will confirm on the morning of your arrival.<<bagagli? In any case, you are welcome to leave your luggage with us from the morning.>>`,
      partenza: `<<checkoutEntro? Check-out is by {checkoutEntro}.>> If you need more time, just write to us: when the room is not booked for the same day, we do our best to help.<<bagagli? After check-out you can leave your luggage with us until you leave.>>`,
      parcheggio: `<<ztl? The property is in a limited traffic zone (ZTL), so we recommend not driving into the area.>><<parcheggio? The most convenient car park is {parcheggio}.>><<!parcheggio? We will gladly send you directions to the most convenient car park.>>`,
      tassa: `<<tassaRegola? The Verona city tax is {tassaRegola}; children under 15 do not pay.>><<tassaTotale? For your stay it comes to {tassaTotale} in total.>><<tassaInStruttura? It is not included in the booking price and is paid at the property.>><<tassaCompresa? You have already paid it with your booking, so there is nothing more to pay at the property.>><<tassaDaConfermare? We will shortly confirm how it is paid.>><<!tassaRegola? We will shortly confirm the amount of the city tax and how it is paid.>>`,
      documenti: ` By law we must register all guests with the local police. On arrival we therefore need a valid identity document (ID card or passport) for each guest.<<documentiFoto? If you would like to save time, you can already send us a photo of the documents by replying to this message.>>`,
      wifi: `<<wifiNome? The Wi-Fi network is "{wifiNome}".>><<wifiPassword? The password is: {wifiPassword}>><<!wifiNome? Wi-Fi is free: on arrival we will give you the network name and password.>>`,
      colazione: `<<colazione? Breakfast is included in your stay.>><<colazioneNo? Breakfast is not included, but there are excellent cafés and pastry shops just a few steps away: on arrival we will gladly recommend our favourites.>><<colazioneIgnota? We will shortly confirm the details about breakfast.>>`,
      benvenuto: [`Thank you for booking with us!`, `<<periodo? We look forward to welcoming you {periodo}.>><<orarioArrivo? Check-in is possible {orarioArrivo}.>><<indirizzo? The address is {indirizzo}.>> To help us organise your arrival, could you tell us what time you expect to arrive?<<tassaDaPagare? Please note the city tax, {tassaDaPagare} in total, to be paid at the property.>>`],
      grazie: [`Thank you for staying with us: we hope you had a lovely time.`, ` If you would like to leave a review, it would be a great help to us. We hope to see you again in Verona soon!`],
      generica: ` We will get back to you as soon as possible with all the information.` },
    de: { ciao: `Guten Tag{nome},`, saluti: `Viele Grüße`, apri: `vielen Dank für Ihre Nachricht.`,
      arrivo: `<<orarioArrivo? Der Check-in ist {orarioArrivo} möglich.>><<indirizzo? Sie finden uns hier: {indirizzo}.>><<autonomo? Der Check-in erfolgt selbstständig: Am Anreisetag senden wir Ihnen die Anleitung für den Zugang.>><<diPersona? Wir empfangen Sie persönlich zur Schlüsselübergabe. Bitte teilen Sie uns Ihre voraussichtliche Ankunftszeit mit.>><<ingressoIgnoto? Bitte teilen Sie uns Ihre voraussichtliche Ankunftszeit mit, damit wir Ihre Ankunft gut vorbereiten können.>><<telefono? Bei Fragen können Sie uns schreiben oder unter {telefono} anrufen.>>`,
      tardi: [`vielen Dank für die Information zu Ihrer Ankunftszeit.`, `<<autonomo? Der Check-in erfolgt selbstständig, Sie können also jederzeit anreisen: Am Anreisetag senden wir Ihnen die Anleitung für den Zugang.>><<!autonomo? Bitte teilen Sie uns die voraussichtliche Uhrzeit mit, damit wir Ihren Empfang organisieren können.>><<telefono? Bei Verspätungen erreichen Sie uns unter {telefono}.>>`],
      anticipo: `<<orarioArrivo? Der Check-in ist {orarioArrivo} möglich.>> Wenn das Zimmer früher fertig ist, lassen wir Sie gern schon früher hinein: Wir bestätigen es Ihnen am Morgen der Anreise.<<bagagli? Ihr Gepäck können Sie in jedem Fall schon am Vormittag bei uns abstellen.>>`,
      partenza: `<<checkoutEntro? Der Check-out ist bis {checkoutEntro} Uhr.>> Wenn Sie mehr Zeit brauchen, schreiben Sie uns einfach: Wenn das Zimmer am selben Tag nicht neu belegt ist, kommen wir Ihnen gern entgegen.<<bagagli? Nach dem Check-out können Sie Ihr Gepäck bis zur Abreise bei uns lassen.>>`,
      parcheggio: `<<ztl? Die Unterkunft liegt in einer verkehrsbeschränkten Zone (ZTL): Wir empfehlen, nicht mit dem Auto in die Zone zu fahren.>><<parcheggio? Am bequemsten parken Sie hier: {parcheggio}.>><<!parcheggio? Gern nennen wir Ihnen den am besten gelegenen Parkplatz.>>`,
      tassa: `<<tassaRegola? Die Touristensteuer der Stadt Verona beträgt {tassaRegola}; Kinder unter 15 Jahren zahlen nichts.>><<tassaTotale? Für Ihren Aufenthalt sind das insgesamt {tassaTotale}.>><<tassaInStruttura? Sie ist nicht im Buchungspreis enthalten und wird vor Ort bezahlt.>><<tassaCompresa? Sie haben sie bereits mit Ihrer Buchung bezahlt, vor Ort fällt nichts weiter an.>><<tassaDaConfermare? Wie sie bezahlt wird, bestätigen wir Ihnen in Kürze.>><<!tassaRegola? Den Betrag der Touristensteuer und die Zahlungsweise bestätigen wir Ihnen in Kürze.>>`,
      documenti: ` Laut Gesetz müssen wir alle Gäste bei der Polizei anmelden. Deshalb benötigen wir bei der Ankunft von jedem Gast einen gültigen Ausweis (Personalausweis oder Reisepass).<<documentiFoto? Um Zeit zu sparen, können Sie uns schon jetzt ein Foto der Ausweise als Antwort auf diese Nachricht senden.>>`,
      wifi: `<<wifiNome? Das WLAN heißt „{wifiNome}“.>><<wifiPassword? Das Passwort lautet: {wifiPassword}>><<!wifiNome? Das WLAN ist kostenlos: Netzwerkname und Passwort erhalten Sie bei der Ankunft.>>`,
      colazione: `<<colazione? Das Frühstück ist im Aufenthalt inbegriffen.>><<colazioneNo? Das Frühstück ist nicht inbegriffen, aber nur wenige Schritte entfernt gibt es ausgezeichnete Cafés und Konditoreien: Bei der Ankunft empfehlen wir Ihnen gern unsere Favoriten.>><<colazioneIgnota? Die Details zum Frühstück bestätigen wir Ihnen in Kürze.>>`,
      benvenuto: [`vielen Dank für Ihre Buchung!`, `<<periodo? Wir freuen uns auf Ihren Aufenthalt {periodo}.>><<orarioArrivo? Der Check-in ist {orarioArrivo} möglich.>><<indirizzo? Die Adresse lautet: {indirizzo}.>> Damit wir Ihre Ankunft gut vorbereiten können: Um wie viel Uhr werden Sie voraussichtlich ankommen?<<tassaDaPagare? Bitte beachten Sie die Touristensteuer von insgesamt {tassaDaPagare}, die vor Ort bezahlt wird.>>`],
      grazie: [`vielen Dank für Ihren Aufenthalt bei uns: Wir hoffen, es hat Ihnen gefallen.`, ` Wenn Sie eine Bewertung hinterlassen möchten, wäre das eine große Hilfe für uns. Wir würden uns freuen, Sie bald wieder in Verona zu begrüßen!`],
      generica: ` Wir melden uns so schnell wie möglich mit allen Informationen bei Ihnen.` },
    fr: { ciao: `Bonjour{nome},`, saluti: `Bien cordialement`, apri: `merci pour votre message.`,
      arrivo: `<<orarioArrivo? L'arrivée est possible {orarioArrivo}.>><<indirizzo? Vous nous trouverez à cette adresse : {indirizzo}.>><<autonomo? L'arrivée est autonome : le jour de votre arrivée, nous vous enverrons les instructions pour entrer.>><<diPersona? Nous vous accueillerons en personne pour la remise des clés : merci de nous indiquer votre heure d'arrivée prévue.>><<ingressoIgnoto? Merci de nous indiquer votre heure d'arrivée prévue, afin que nous puissions organiser votre arrivée.>><<telefono? Pour toute question, vous pouvez nous écrire ou nous appeler au {telefono}.>>`,
      tardi: [`merci de nous avoir prévenus de votre heure d'arrivée.`, `<<autonomo? L'arrivée est autonome, vous pouvez donc arriver à toute heure : le jour de votre arrivée, nous vous enverrons les instructions pour entrer.>><<!autonomo? Merci de nous indiquer l'heure prévue, afin que nous puissions organiser votre accueil.>><<telefono? En cas de retard, vous pouvez nous joindre au {telefono}.>>`],
      anticipo: `<<orarioArrivo? L'arrivée est prévue {orarioArrivo}.>> Si la chambre est prête plus tôt, nous vous la remettrons volontiers : nous vous le confirmerons le matin de votre arrivée.<<bagagli? Dans tous les cas, vous pouvez déposer vos bagages chez nous dès le matin.>>`,
      partenza: `<<checkoutEntro? Le départ se fait avant {checkoutEntro}.>> Si vous avez besoin de plus de temps, écrivez-nous : lorsque la chambre n'est pas réservée le jour même, nous faisons de notre mieux pour vous arranger.<<bagagli? Après le départ, vous pouvez laisser vos bagages chez nous jusqu'à ce que vous quittiez Vérone.>>`,
      parcheggio: `<<ztl? L'établissement se trouve en zone à circulation limitée (ZTL) : nous vous conseillons de ne pas y entrer en voiture.>><<parcheggio? Le parking le plus pratique est {parcheggio}.>><<!parcheggio? Nous vous indiquerons volontiers le parking le plus pratique.>>`,
      tassa: `<<tassaRegola? La taxe de séjour de Vérone est de {tassaRegola} ; les enfants de moins de 15 ans ne la paient pas.>><<tassaTotale? Pour votre séjour, cela représente {tassaTotale} au total.>><<tassaInStruttura? Elle n'est pas comprise dans le prix de la réservation et se règle sur place.>><<tassaCompresa? Vous l'avez déjà réglée avec votre réservation : il n'y a rien d'autre à payer sur place.>><<tassaDaConfermare? Nous vous confirmerons très vite son mode de règlement.>><<!tassaRegola? Nous vous confirmerons très vite le montant de la taxe de séjour et son mode de règlement.>>`,
      documenti: ` La loi nous oblige à enregistrer tous les voyageurs auprès de la police. À l'arrivée, nous aurons donc besoin d'une pièce d'identité valide (carte d'identité ou passeport) pour chaque personne.<<documentiFoto? Pour gagner du temps, vous pouvez déjà nous envoyer une photo des documents en répondant à ce message.>>`,
      wifi: `<<wifiNome? Le réseau Wi-Fi s'appelle « {wifiNome} ».>><<wifiPassword? Le mot de passe est : {wifiPassword}>><<!wifiNome? Le Wi-Fi est gratuit : à votre arrivée, nous vous donnerons le nom du réseau et le mot de passe.>>`,
      colazione: `<<colazione? Le petit-déjeuner est compris dans votre séjour.>><<colazioneNo? Le petit-déjeuner n'est pas compris, mais vous trouverez d'excellents cafés et pâtisseries à deux pas : à votre arrivée, nous vous conseillerons volontiers nos adresses préférées.>><<colazioneIgnota? Nous vous confirmerons très vite les détails concernant le petit-déjeuner.>>`,
      benvenuto: [`merci pour votre réservation !`, `<<periodo? Nous vous attendons {periodo}.>><<orarioArrivo? L'arrivée est possible {orarioArrivo}.>><<indirizzo? L'adresse est : {indirizzo}.>> Pour bien organiser votre accueil, pourriez-vous nous indiquer votre heure d'arrivée prévue ?<<tassaDaPagare? Nous vous rappelons la taxe de séjour, {tassaDaPagare} au total, à régler sur place.>>`],
      grazie: [`merci d'avoir séjourné chez nous : nous espérons que vous avez passé un agréable séjour.`, ` Si vous souhaitez laisser un avis, cela nous aiderait beaucoup. Au plaisir de vous revoir bientôt à Vérone !`],
      generica: ` Nous vous répondrons au plus vite avec toutes les informations.` },
    es: { ciao: `Hola{nome}:`, saluti: `Un cordial saludo`, apri: `Gracias por su mensaje.`,
      arrivo: `<<orarioArrivo? El check-in es posible {orarioArrivo}.>><<indirizzo? Nos encontrará en {indirizzo}.>><<autonomo? La entrada es autónoma: el día de la llegada le enviaremos las instrucciones para entrar.>><<diPersona? Le recibiremos en persona para entregarle las llaves: por favor, indíquenos a qué hora tiene previsto llegar.>><<ingressoIgnoto? Por favor, indíquenos a qué hora tiene previsto llegar para que podamos organizar su llegada.>><<telefono? Para cualquier cosa puede escribirnos o llamarnos al {telefono}.>>`,
      tardi: [`Gracias por avisarnos de su hora de llegada.`, `<<autonomo? La entrada es autónoma, así que puede llegar a cualquier hora: el día de la llegada le enviaremos las instrucciones para entrar.>><<!autonomo? Por favor, indíquenos la hora prevista para poder organizar su recepción.>><<telefono? Si hay algún retraso puede avisarnos al {telefono}.>>`],
      anticipo: `<<orarioArrivo? El check-in es {orarioArrivo}.>> Si la habitación está lista antes, se la entregaremos con mucho gusto: se lo confirmaremos la mañana de su llegada.<<bagagli? En cualquier caso, puede dejarnos el equipaje desde la mañana.>>`,
      partenza: `<<checkoutEntro? El check-out es antes de las {checkoutEntro}.>> Si necesita más tiempo, escríbanos: cuando la habitación no está reservada para el mismo día, hacemos lo posible por ayudarle.<<bagagli? Después del check-out puede dejarnos el equipaje hasta su salida.>>`,
      parcheggio: `<<ztl? El alojamiento está en zona de tráfico limitado (ZTL): le recomendamos no entrar en coche en la zona.>><<parcheggio? El aparcamiento más cómodo es {parcheggio}.>><<!parcheggio? Con mucho gusto le indicaremos el aparcamiento más cómodo.>>`,
      tassa: `<<tassaRegola? La tasa turística de Verona es de {tassaRegola}; los menores de 15 años no la pagan.>><<tassaTotale? Para su estancia son {tassaTotale} en total.>><<tassaInStruttura? No está incluida en el precio de la reserva y se paga en el alojamiento.>><<tassaCompresa? Ya la ha pagado junto con la reserva: en el alojamiento no hay nada más que pagar.>><<tassaDaConfermare? Le confirmaremos en breve cómo se paga.>><<!tassaRegola? Le confirmaremos en breve el importe de la tasa turística y cómo se paga.>>`,
      documenti: ` Por ley debemos registrar a todos los huéspedes ante la policía. Por eso, a la llegada necesitaremos un documento de identidad válido (DNI o pasaporte) de cada huésped.<<documentiFoto? Si quiere ahorrar tiempo, puede enviarnos ya una foto de los documentos respondiendo a este mensaje.>>`,
      wifi: `<<wifiNome? La red Wi-Fi se llama «{wifiNome}».>><<wifiPassword? La contraseña es: {wifiPassword}>><<!wifiNome? El Wi-Fi es gratuito: a su llegada le daremos el nombre de la red y la contraseña.>>`,
      colazione: `<<colazione? El desayuno está incluido en su estancia.>><<colazioneNo? El desayuno no está incluido, pero a pocos pasos hay excelentes cafeterías y pastelerías: a su llegada le recomendaremos con gusto nuestras favoritas.>><<colazioneIgnota? Le confirmaremos en breve los detalles sobre el desayuno.>>`,
      benvenuto: [`¡Gracias por su reserva!`, `<<periodo? Le esperamos {periodo}.>><<orarioArrivo? El check-in es posible {orarioArrivo}.>><<indirizzo? La dirección es {indirizzo}.>> Para organizarnos mejor, ¿podría decirnos a qué hora tiene previsto llegar?<<tassaDaPagare? Le recordamos la tasa turística, {tassaDaPagare} en total, que se paga en el alojamiento.>>`],
      grazie: [`Gracias por alojarse con nosotros: esperamos que haya disfrutado de su estancia.`, ` Si desea dejar una reseña, sería de gran ayuda para nosotros. ¡Esperamos volver a verle pronto en Verona!`],
      generica: ` Le responderemos lo antes posible con toda la información.` },
  };
  const R_LOC = { it: 'it-IT', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES' };
  /* Le piccole frasi che cambiano con la lingua: orari, parcheggio, regola della tassa. */
  const R_FRASI = {
    it: { periodo: (a, b) => (/^(1|8|11)\b/.test(a) ? `dall'${a}` : `dal ${a}`) + (/^(1|8|11)\b/.test(b) ? ` all'${b}` : ` al ${b}`), daA: (a, b) => `dalle ${a} alle ${b}`, da: a => `dalle ${a}`, park: (n, p) => p ? `${n} (circa ${p} € al giorno)` : n, tassa: (t, n) => `${t} a persona a notte` + (n ? `, per un massimo di ${n} notti` : '') },
    en: { periodo: (a, b) => `from ${a} to ${b}`, daA: (a, b) => `from ${a} to ${b}`, da: a => `from ${a}`, park: (n, p) => p ? `${n} (about €${p} per day)` : n, tassa: (t, n) => `${t} per person per night` + (n ? `, for a maximum of ${n} nights` : '') },
    de: { periodo: (a, b) => `vom ${a} bis zum ${b}`, daA: (a, b) => `von ${a} bis ${b} Uhr`, da: a => `ab ${a} Uhr`, park: (n, p) => p ? `${n} (ca. ${p} € pro Tag)` : n, tassa: (t, n) => `${t} pro Person und Nacht` + (n ? `, für höchstens ${n} Nächte` : '') },
    fr: { periodo: (a, b) => `du ${a} au ${b}`, daA: (a, b) => `de ${a} à ${b}`, da: a => `à partir de ${a}`, park: (n, p) => p ? `${n} (environ ${p} € par jour)` : n, tassa: (t, n) => `${t} par personne et par nuit` + (n ? `, pour ${n} nuits au maximum` : '') },
    es: { periodo: (a, b) => `del ${a} al ${b}`, daA: (a, b) => `de ${a} a ${b}`, da: a => `a partir de las ${a}`, park: (n, p) => p ? `${n} (unos ${p} € al día)` : n, tassa: (t, n) => `${t} por persona y noche` + (n ? `, con un máximo de ${n} noches` : '') },
  };
  const senzaAccenti = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const R_PAROLE = {
    it: 'il lo la i gli le un una uno di del della dei delle degli che e a per non con su sono siamo sara ho abbiamo avete c l d ci vi mi si ma se come quando dove quanto cosa anche piu molto buongiorno buonasera salve ciao grazie prego possibile possiamo potremmo vorrei vorremmo arriviamo arriveremo arrivo alle alla al dal dalla nel nella questo questa camera stanza appartamento macchina giorno notte sera mattina oggi domani ora ore saremo potete posso puo fare lasciare mando verso perfetto bene va buona giornata arrivederci presto tutto noi voi nostro nostra qui gia ancora allora mille',
    en: 'the a an is are am was we you i it they and or but hello hi hey thanks thank please would could can may our your my will what where when how there have has do does did room be arrive arriving at on in to of for with from this that any some need want get if not yes perfect great see tomorrow today tonight morning evening night us me so just about around by time early late lot',
    de: 'der die das den dem des ein eine einen einem und oder aber wir ich sie ihr ist sind nicht kein guten hallo danke bitte konnen kann mochten mochte uhr gibt wann wo wie was zimmer mit es werden ankommen um im am auf fur von zu zum zur bei bis noch auch schon haben hat unser unsere uns ob perfekt morgen heute abend nacht vielen dank gerne ja nein spat fruher moglich',
    fr: 'le la les un une des du de au aux nous vous je il elle ils on est sont et ou mais bonjour bonsoir merci pour pas ne que qui quoi avec sans serait possible pouvons pouvez peut arriverons arrivons chambre quelle quel heure sommes notre nos votre vos ce cette ces sur dans chez tres plus faut y a t avons avez j qu n l d c en parfait demain soir matin nuit beaucoup oui non tard tot accord',
    es: 'el la los las un una unos de del al que y o a en pero para por con sin hola gracias podemos puedo puede llegamos llegaremos habitacion buenos buenas dias tardes noches donde cuando como cual cuanto hay es son esta estamos nos nuestra nuestro nuestros su sus muy mas tiene tienen necesitan necesitamos hora si perfecto manana hoy tarde noche muchas vale bien usted ustedes tenemos queremos quisiera seria posible',
  };
  const R_SEGNI = [[/[¿¡ñ]/, 'es', 2], [/ß/, 'de', 2], [/[äöü]/, 'de', 1], [/[çœ]/, 'fr', 1.5], [/[êâîôûëï]/, 'fr', 1], [/[òì]/, 'it', 1.5]];
  const R_INSIEMI = Object.fromEntries(Object.keys(R_PAROLE).map(l => [l, new Set(R_PAROLE[l].split(' '))]));
  /* La lingua di un messaggio: conta le parole più comuni di ogni lingua (una parola che esiste in più lingue vale meno) e le lettere tipiche. Vuota se non si capisce. */
  function linguaMessaggio(testo) {
    const grezzo = String(testo || '').toLowerCase(), parole = senzaAccenti(grezzo).split(/[^a-z]+/).filter(Boolean), lingue = Object.keys(R_PAROLE), punti = {};
    for (const l of lingue) punti[l] = 0;
    for (const w of parole) { const dove = lingue.filter(l => R_INSIEMI[l].has(w)); for (const l of dove) punti[l] += 1 / dove.length; }
    for (const [segno, l, peso] of R_SEGNI) if (segno.test(grezzo)) punti[l] += peso;
    const ordine = lingue.slice().sort((x, y) => punti[y] - punti[x]);
    return punti[ordine[0]] >= 1 && punti[ordine[0]] - punti[ordine[1]] >= 0.6 ? ordine[0] : '';
  }
  const R_CHIAVI = {
    arrivo: /check.?in|eincheck|arriv|ankunft|ankommen|anreise|llega|chiav|\bkeys?\b|schlussel|llaves?\b|\bcles?\b|indirizzo|address|adresse|direccion/g,
    tardi: /tardi|\blate\b|spat|\btard\b|\btarde\b|mezzanotte|midnight|mitternacht|minuit|medianoche|ritardo|delay|verspat|retard|retraso|\b2[0-3]([:.h]\d\d|\s*(uhr|h|pm)\b)|\b(9|1[01])\s*pm\b|\b(12|0?[1-4])\s*am\b|\b(alle|le|ore|verso|circa|um|gegen|vers|las|at|around|about)\s+2[1-4]\b(?!\s*(de\s+)?(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic|jan|may|jun|jul|aug|sep|oct|dec|mai|okt|dez|janv|fevr|avr|juin|juil|aout|ene|abr))/g,
    anticipo: /early|anticipat|prima del check|fruher|plus tot|temprano|antes de la hora|bagagl|valig|luggage|baggage|\bbags?\b|suitcase|gepack|koffer|bagages?|valise|equipaje|maleta/g,
    partenza: /check.?out|partenza|(lasciare|liberare) la (camera|stanza)|abreise|auschecken|zimmer (verlassen|raumen)|depart\b|(quitter|liberer) la chambre|salida|dejar la habitacion|leave the room|\bleave\b(?! (our|my|the|your|some) (bags?|luggage|baggage|suitcases?))/g,
    parcheggio: /parchegg|parking|\bpark\b|parken|parkplatz|stellplatz|garage|aparca|estaciona|voiture|\bcoche\b|\bauto\b|\bcar\b|macchina|\bztl\b/g,
    tassa: /tassa|imposta di soggiorno|\btax\b|taxe|kurtaxe|steuer|\btasa\b|impuesto/g,
    documenti: /document|passaport|passport|reisepass|ausweis|pasaporte|identit|identidad|\bdni\b|\bid cards?\b|registra/g,
    wifi: /wi.?fi|wlan|internet/g,
    colazione: /colazion|breakfast|fruhstuck|petit.?dejeuner|desayuno/g,
    grazie: /grazie di tutto|thank you for everything|thanks for everything|great stay|wonderful stay|lovely stay|ci siamo trovati|vielen dank fur alles|merci pour tout|gracias por todo/g,
  };
  const R_ARRIVO_CHIARO = /check.?in|eincheck|chiav|\bkeys?\b|schlussel|llaves?\b|\bcles?\b|indirizzo|address|adresse|direccion/;
  /* Gli argomenti di un messaggio, dal più probabile. Vuoto se non se ne riconosce nessuno. */
  function argomentiMessaggio(testo) {
    /* "All'arrivo" e "por la tarde" sono modi di dire, non domande sull'arrivo o sul ritardo: si tolgono prima di cercare. */
    const t = senzaAccenti(testo).replace(/\b(on|upon) arrival\b|\ball.arrivo\b|\bbei (der )?ankunft\b|\ba l.arrivee\b|\ba la llegada\b|\b(por|de) la tarde\b|\besta tarde\b/g, ' '), punti = {};
    for (const k of Object.keys(R_CHIAVI)) { const n = (t.match(R_CHIAVI[k]) || []).length; if (n) punti[k] = n; }
    const presto = /early|anticipat|prima del check|fruher|plus tot|temprano|antes de la hora/.test(t), mattina = /\b(0?[6-9]|1[01])\s*am\b|mattin|morgens|vormittag|\bmatin\b|(por|de) la manana|morning/.test(t);
    if (punti.partenza && punti.tardi) { punti.partenza += 2; delete punti.tardi; }
    /* I bagagli dopo il check-out sono già nella risposta sulla partenza. */
    if (punti.partenza && punti.anticipo && !presto && !/check.?in/.test(t)) delete punti.anticipo;
    if (mattina && punti.arrivo && !punti.partenza && !punti.tardi) punti.anticipo = (punti.anticipo || 0) + 1;
    /* Arrivo tardi e arrivo anticipato dicono già quello che serve sull'arrivo; e un "arriviamo" detto di passaggio non è una domanda sull'arrivo. */
    if (punti.arrivo && (punti.tardi || punti.anticipo || (Object.keys(punti).length > 1 && !R_ARRIVO_CHIARO.test(t)))) delete punti.arrivo;
    return Object.keys(punti).sort((a, b) => punti[b] - punti[a]);
  }
  /* I dati che servono ai modelli, già scritti nella lingua giusta. "o" ha: pren (o niente), unita, struttura, tassa, tassaMaxNotti, info (le informazioni per gli ospiti). */
  function datiRisposta(lingua, o) {
    const l = R_TESTI[lingua] ? lingua : 'en', f = R_FRASI[l], info = o.info || {}, p = o.pren || null;
    const soldi = n => new Intl.NumberFormat(R_LOC[l], { style: 'currency', currency: 'EUR' }).format(n).replace(/[  ]/g, ' ');
    const giorno = s => new Intl.DateTimeFormat(R_LOC[l], { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(toDate(s));
    const vera = p && String(p.referente || '').trim() && !(p.sync && p.sync.daCompletare) && !/^(occupata|chiusa|doppione|airbnb )/i.test(String(p.referente).trim());
    const tariffa = Number(o.tassa) || 0, maxN = Number(o.tassaMaxNotti) || 0, daCompletare = !!(p && p.sync && p.sync.daCompletare);
    const totale = p && tariffa && !daCompletare ? tassa(p, { tassa: tariffa }, { tassaMaxNotti: maxN }) : 0;
    /* Come si paga la tassa dipende dal canale: su Airbnb spesso la incassa il portale. Se non è stato detto, la risposta non lo afferma. */
    const modoB = info.tassaPagamento || '', modoA = info.tassaAirbnb || '', modo = !tariffa ? '' : p ? (p.canale === 'airbnb' ? modoA : modoB) : (modoA === modoB ? modoB : '');
    const inclusa = info.colazione === true || info.colazione === 'inclusa';
    return {
      nome: vera ? ' ' + String(p.referente).trim() : '', periodo: p ? f.periodo(giorno(p.arrivo), giorno(p.partenza)) : '',
      unita: o.unita || '', struttura: o.struttura || '', firma: String(info.firma || o.struttura || '').trim(),
      orarioArrivo: info.checkinDa ? (info.checkinA ? f.daA(info.checkinDa, info.checkinA) : f.da(info.checkinDa)) : '', checkoutEntro: info.checkoutEntro || '',
      indirizzo: String(info.indirizzo || '').trim(), telefono: String(info.telefono || '').trim(),
      autonomo: info.ingresso === 'autonomo', diPersona: info.ingresso === 'persona', ingressoIgnoto: info.ingresso !== 'autonomo' && info.ingresso !== 'persona',
      wifiNome: String(info.wifiNome || '').trim(), wifiPassword: String(info.wifiPassword || '').trim(),
      parcheggio: String(info.parcheggioNome || '').trim() ? f.park(String(info.parcheggioNome).trim(), Number(info.parcheggioPrezzo) || 0) : '', ztl: !!info.ztl,
      bagagli: !!info.bagagli, documentiFoto: !!info.documentiFoto, colazione: inclusa, colazioneNo: !inclusa && info.colazione === 'no', colazioneIgnota: !inclusa && info.colazione !== 'no',
      tassaRegola: tariffa ? f.tassa(soldi(tariffa), maxN) : '', tassaTotale: totale ? soldi(totale) : '',
      tassaInStruttura: modo === 'struttura', tassaCompresa: modo === 'compresa', tassaDaConfermare: !!tariffa && !modo, tassaDaPagare: totale && modo === 'struttura' ? soldi(totale) : '',
    };
  }
  const riempiModello = (modello, d) => String(modello)
    .replace(/<<(!?)(\w+)\? ([\s\S]*?)>>/g, (_, no, k, t) => (no ? !d[k] : !!d[k]) ? ' ' + t : '')
    .replace(/\{(\w+)\}/g, (_, k) => d[k] == null ? '' : String(d[k]));
  /* La risposta pronta: saluto, un capoverso per argomento, firma. La frase di apertura è quella del primo argomento. */
  function componiRisposta(argomenti, lingua, o) {
    const l = R_TESTI[lingua] ? lingua : 'en', t = R_TESTI[l], d = datiRisposta(l, o || {});
    const modelli = [].concat(argomenti || []).map(a => t[a] != null ? t[a] : t.generica);
    if (!modelli.length) modelli.push(t.generica);
    const frase = m => riempiModello(m, d).replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim();
    const corpi = modelli.map(m => frase(Array.isArray(m) ? m[1] : m)).filter(Boolean);
    corpi[0] = (frase(Array.isArray(modelli[0]) ? modelli[0][0] : t.apri) + ' ' + (corpi[0] || '')).trim();
    return frase(t.ciao) + '\n' + corpi.join('\n\n') + '\n\n' + t.saluti + (d.firma ? ',\n' + d.firma : '');
  }
  /* La richiesta da incollare in Claude quando serve una risposta scritta su misura. */
  function richiestaSuMisura(messaggio, lingua, o) {
    const d = datiRisposta('it', o || {}), info = (o && o.info) || {}, p = (o && o.pren) || null, nomeLingua = { it: 'italiano', en: 'inglese', de: 'tedesco', fr: 'francese', es: 'spagnolo' }[lingua];
    const righe = [
      ['Struttura', d.struttura], ['Alloggio', d.unita], ['Ospite', d.nome.trim()], ['Soggiorno', p ? `${d.periodo}, ${Number(p.adulti) || 0} adulti` + (Number(p.bambini) ? ` e ${Number(p.bambini)} bambini` : '') : ''],
      ['Indirizzo', d.indirizzo], ['Check-in', d.orarioArrivo], ['Check-out', d.checkoutEntro ? 'entro le ' + d.checkoutEntro : ''], ['Ingresso', d.autonomo ? 'autonomo, le istruzioni si mandano il giorno dell\'arrivo' : d.diPersona ? 'di persona, con consegna delle chiavi' : ''],
      ['Telefono', d.telefono], ['Wi-Fi', d.wifiNome ? d.wifiNome + (d.wifiPassword ? ', password ' + d.wifiPassword : '') : ''], ['Parcheggio', d.parcheggio], ['Zona a traffico limitato', d.ztl ? 'sì' : ''],
      ['Bagagli', info.bagagli ? 'si possono lasciare prima del check-in e dopo il check-out' : ''], ['Colazione', d.colazione ? 'compresa' : d.colazioneNo ? 'non compresa' : ''],
      ['Tassa di soggiorno', d.tassaRegola + (d.tassaTotale ? `; per questo soggiorno ${d.tassaTotale} in tutto` : '') + (d.tassaInStruttura ? '; si paga in struttura' : d.tassaCompresa ? '; già pagata con la prenotazione' : '')],
      ['Documenti', d.documentiFoto ? 'chiediamo una foto dei documenti prima dell\'arrivo' : ''], ['Altro da sapere', String(info.altro || '').trim()], ['Firma', d.firma],
    ].filter(r => r[1]);
    return `Sei l'assistente di una struttura ricettiva di Verona. Scrivi la risposta al messaggio di un ospite${nomeLingua ? ', in ' + nomeLingua + ' (la lingua dell\'ospite)' : ', nella stessa lingua in cui è scritto'}. Tono cordiale e professionale, poche righe, senza inventare informazioni: se un dato manca, di' che lo confermeremo a breve. Dammi solo il testo da inviare.\n\nMessaggio dell'ospite:\n«${String(messaggio || '').trim()}»\n\nQuello che sappiamo:\n` + righe.map(r => '- ' + r[0] + ': ' + r[1]).join('\n');
  }

  /* L'invito al check-in online da mandare all'ospite: saluto, perché lo chiediamo, il link, firma. */
  const R_CHECKIN = {
    it: `Buongiorno{nome},\nper rendere più veloce il vostro arrivo<<periodo? ({periodo})>> vi chiediamo di registrare gli ospiti da questo link: bastano due minuti, anche dal telefono.\n\n{link}\n\nÈ la registrazione prevista dalla legge italiana per chi alloggia. All'arrivo vi chiederemo soltanto di mostrarci i documenti.\n\nGrazie`,
    en: `Hello{nome},\nto make your arrival quicker<<periodo? ({periodo})>> please register all guests using this link: it takes two minutes, also from your phone.\n\n{link}\n\nThis is the guest registration required by Italian law. On arrival we will only ask to see your documents.\n\nThank you`,
    de: `Guten Tag{nome},\ndamit Ihre Ankunft schneller geht<<periodo? ({periodo})>>, bitten wir Sie, alle Gäste über diesen Link anzumelden: Es dauert zwei Minuten, auch am Handy.\n\n{link}\n\nEs handelt sich um die in Italien gesetzlich vorgeschriebene Gästeanmeldung. Bei der Ankunft bitten wir Sie nur noch, uns die Ausweise zu zeigen.\n\nVielen Dank`,
    fr: `Bonjour{nome},\npour rendre votre arrivée plus rapide<<periodo? ({periodo})>>, merci d'enregistrer tous les voyageurs à partir de ce lien : deux minutes suffisent, même depuis votre téléphone.\n\n{link}\n\nIl s'agit de l'enregistrement prévu par la loi italienne. À l'arrivée, nous vous demanderons seulement de nous montrer vos pièces d'identité.\n\nMerci`,
    es: `Hola{nome}:\npara que su llegada sea más rápida<<periodo? ({periodo})>>, le pedimos que registre a todos los huéspedes desde este enlace: son dos minutos, también desde el móvil.\n\n{link}\n\nEs el registro que exige la ley italiana. A la llegada solo le pediremos que nos enseñe los documentos.\n\nGracias`,
  };
  function invitoCheckin(lingua, o, link) {
    const l = R_CHECKIN[lingua] ? lingua : 'en', d = datiRisposta(l, o || {});
    return riempiModello(R_CHECKIN[l], { ...d, link: String(link || '') }).replace(/[ \t]+/g, ' ') + (d.firma ? ',\n' + d.firma : '');
  }

  /* Password dimenticata: che cosa c'è nel testo che la persona incolla, cioè l'indirizzo della pagina su cui l'ha portata
     il link dell'email (quando quella pagina non si carica) oppure il link stesso, non ancora aperto.
     { tipo: 'sessione', accesso, rinnovo }: l'accesso è lì dentro, con le sue due chiavi.
     { tipo: 'link', token }: è il link dell'email. { tipo: 'scaduto' }: il link era già stato usato o è scaduto. null: non è niente di questo. */
  function linkRecupero(testo) {
    const t = String(testo || '').replace(/\s+/g, '');
    if (!t) return null;
    const leggi = s => { const o = {}; for (const pezzo of s.split('&')) { const i = pezzo.indexOf('='); if (i < 1) continue; let v = pezzo.slice(i + 1); try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* resta com'è */ } o[pezzo.slice(0, i)] = v; } return o; };
    const iC = t.indexOf('#'), parte = iC >= 0 ? t.slice(iC + 1) : '', prima = iC >= 0 ? t.slice(0, iC) : t, iD = prima.indexOf('?');
    const f = leggi(parte), q = leggi(iD >= 0 ? prima.slice(iD + 1) : (iC < 0 && t.includes('=') && !/^https?:/i.test(t) ? t : ''));
    for (const o of [f, q]) if (o.access_token && o.refresh_token) return { tipo: 'sessione', accesso: o.access_token, rinnovo: o.refresh_token };
    if (f.error || f.error_code || q.error || q.error_code) return { tipo: 'scaduto' };
    const token = q.token_hash || q.token;
    if (token && (!q.type || q.type === 'recovery')) return { tipo: 'link', token };
    return null;
  }

  /* ----- Magazzino: la biancheria (a noleggio: la lavanderia porta quella pulita e ritira quella usata) e i prodotti di consumo -----
     Di ogni articolo si sa quanti ce n'erano all'ultimo conteggio in una struttura e quanto ne usa un soggiorno: a ogni cambio, per ospite,
     oppure per ospite a notte. Un soggiorno "usa" i suoi articoli il giorno in cui finisce, quando si rifà la camera.
     Da qui escono solo numeri e testi: niente viene ordinato o comprato, lo fa chi gestisce le case.
     Un articolo: { nome, tipo ('biancheria' o 'prodotto'), ordine, attivo, quanto, per ('cambio', 'ospite' o 'notte'), minimo, confezione, link,
       scorte: { <struttura>: { q, quando, ora } } }: quanti ce n'erano all'ultimo conteggio, in che giorno e, se c'è, in che istante.
       Un articolo vale per tutte le strutture, salvo quelle dove non si usa (strutture: { <struttura>: false }); la scorta minima può
       cambiare da una struttura all'altra (minimi: { <struttura>: n }; dove manca vale minimo).
     Un ordine: { tipo ('biancheria' o 'prodotti'), strutturaId, creato, consegna, righe: [{ articoloId, nome, q }], stato ('inviato' o 'arrivato'),
       arrivato (il giorno in cui è arrivato) e, se c'è, arrivatoOra (l'istante in cui è stato segnato arrivato) }.
     "dati" è quello che serve dell'archivio: { prenotazioni, unita, ordini }, elenchi di schede ognuna con il suo id.
     "regole" è la scheda impostazioni/magazzino: { lavanderia: { nome, contatto, giorni, anticipo }, giorniSpesa, copertura }. */
  /* Un punto di partenza che si carica con un tocco e poi si cambia. */
  const MG_ARTICOLI = [
    { nome: 'Lenzuolo matrimoniale', tipo: 'biancheria', quanto: 1, per: 'ospite' },
    { nome: 'Federa', tipo: 'biancheria', quanto: 1, per: 'ospite' },
    { nome: 'Copripiumino', tipo: 'biancheria', quanto: 0.5, per: 'ospite' },
    { nome: 'Telo doccia', tipo: 'biancheria', quanto: 1, per: 'ospite' },
    { nome: 'Asciugamano viso', tipo: 'biancheria', quanto: 1, per: 'ospite' },
    { nome: 'Asciugamano ospite', tipo: 'biancheria', quanto: 1, per: 'ospite' },
    { nome: 'Tappetino bagno', tipo: 'biancheria', quanto: 1, per: 'cambio' },
    { nome: 'Cialde caffè', tipo: 'prodotto', quanto: 2, per: 'notte', confezione: 50, minimo: 20 },
    { nome: 'Carta igienica', tipo: 'prodotto', quanto: 0.5, per: 'notte', confezione: 10, minimo: 8 },
    { nome: 'Bagnoschiuma monodose', tipo: 'prodotto', quanto: 1, per: 'ospite', confezione: 50, minimo: 10 },
    { nome: 'Sapone mani', tipo: 'prodotto', quanto: 0.1, per: 'cambio', minimo: 1 },
    { nome: 'Detersivo lavatrice', tipo: 'prodotto', quanto: 0.05, per: 'cambio', minimo: 1 },
    { nome: 'Detersivo pavimenti', tipo: 'prodotto', quanto: 0.03, per: 'cambio', minimo: 1 },
    { nome: 'Sgrassatore', tipo: 'prodotto', quanto: 0.03, per: 'cambio', minimo: 1 },
    { nome: 'Sacchi spazzatura', tipo: 'prodotto', quanto: 2, per: 'cambio', confezione: 20, minimo: 10 },
    { nome: 'Spugne', tipo: 'prodotto', quanto: 0.1, per: 'cambio', confezione: 3, minimo: 2 },
  ].map((a, i) => ({ ordine: i + 1, attivo: true, minimo: 0, confezione: 1, ...a }));
  const MG_GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  /* Un giorno scritto bene (AAAA-MM-GG) e che esiste: con uno che non esiste i conti sulle date si fermerebbero. */
  const mgGiorno = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toDate(s));
  const mgCfr = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  /* I conti con i decimali lasciano un rumore (0,1 × 3 fa 0,30000000000000004): si toglie, così "sotto zero" e "per eccesso" non sbagliano. */
  const mgNetto = n => Math.round(n * 1e6) / 1e6;
  /* Un numero scritto da una persona, anche con la virgola: se manca o non è un numero vale "se". */
  const mgNum = (v, se) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN; return Number.isFinite(n) ? n : se; };
  const mgIntero = (v, se, min, max) => Math.min(max, Math.max(min, Math.floor(mgNum(v, se))));
  /* Un giorno detto per intero, in minuscolo: "giovedì 17 dicembre". Vuoto se il giorno non è scritto bene. */
  const mgData = s => mgGiorno(s) ? MG_GIORNI[dow(s)] + ' ' + toDate(s).getUTCDate() + ' ' + MESI_PREZZI[toDate(s).getUTCMonth()].toLowerCase() : '';
  /* Un indirizzo email a cui il gestionale può mandare da solo (lavanderia, risposte, mittente): solo lettere, cifre e pochi segni, così non
     ci si può nascondere un secondo destinatario o un nome. Restituisce l'indirizzo senza spazi intorno, oppure '' se non va bene. */
  const mgEmail = v => { const s = String(v == null ? '' : v).trim(); return s.length <= 254 && /^[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/.test(s) && !/^\.|\.\.|\.@/.test(s) ? s : ''; };
  /* La scorta minima di un articolo in una struttura: quella della struttura, se è scritta, altrimenti quella dell'articolo. */
  const mgMinimo = (a, sid) => { const m = a.minimi && typeof a.minimi === 'object' && sid != null ? mgNum(a.minimi[sid], NaN) : NaN; return Math.max(0, Number.isFinite(m) ? m : mgNum(a.minimo, 0)); };
  const mgConfezione = a => Math.max(1, Math.floor(mgNum(a.confezione, 1)));
  /* Per eccesso, a confezioni intere: una confezione è fatta di pezzi interi, quindi esce sempre un numero intero di pezzi. */
  const mgPacchi = (q, conf) => q > 0 ? Math.ceil(mgNetto(q) / conf) * conf : 0;
  /* Un articolo si usa in una struttura se è in uso e quella struttura non è tra quelle dove non si usa. Senza struttura conta solo "in uso". */
  const mgInUso = (a, sid) => !!a && a.attivo !== false && !(sid != null && a.strutture && typeof a.strutture === 'object' && a.strutture[sid] === false);
  /* Gli articoli di un tipo ('biancheria' o 'prodotto') che si usano nella struttura, nell'ordine in cui si leggono. */
  const mgAttivi = (articoli, tipo, sid) => (articoli || []).filter(a => a && a.tipo === tipo && mgInUso(a, sid))
    .sort((x, y) => (Number(x.ordine) || 0) - (Number(y.ordine) || 0) || String(x.nome || '').localeCompare(String(y.nome || ''), 'it'));
  /* Il link per comprare un prodotto: solo indirizzi https, tutto il resto non diventa mai un link. */
  function mgLink(s) {
    let u; try { u = new URL(String(s || '').trim()); } catch (e) { return ''; }
    return u.protocol === 'https:' && u.hostname ? u.href : '';
  }
  /* Le regole del magazzino (scheda impostazioni/magazzino), con i valori di partenza dove manca qualcosa.
     I giorni di consegna vanno da 1 (lunedì) a 7 (domenica); nessun giorno vuol dire che la lavanderia consegna su richiesta. */
  function mgRegole(r) {
    const l = (r && r.lavanderia) || {};
    const giorni = [...new Set((Array.isArray(l.giorni) ? l.giorni : []).map(Number).filter(g => Number.isInteger(g) && g >= 1 && g <= 7))].sort((x, y) => x - y);
    return { lavanderia: { nome: String(l.nome || '').trim(), contatto: String(l.contatto || '').trim(), giorni, anticipo: mgIntero(l.anticipo, 1, 0, 30) },
      giorniSpesa: mgIntero(r && r.giorniSpesa, 14, 0, 365), copertura: mgIntero(r && r.copertura, 30, 1, 365) };
  }
  /* Quanti ospiti contare per un soggiorno: quelli scritti nella prenotazione; se mancano (succede a quelle arrivate dai portali) i posti dell'unità; altrimenti due. */
  function mgOspiti(p, u) {
    const n = (Number(p && p.adulti) || 0) + (Number(p && p.bambini) || 0), posti = Number(u && u.posti) || 0;
    return n > 0 ? n : posti > 0 ? posti : 2;
  }
  /* Quanto usa un soggiorno { ospiti, notti } di un articolo. La biancheria si conta a pezzi interi, per eccesso; i prodotti tengono i decimali. */
  function mgUso(a, s) {
    const quanto = Math.max(0, mgNum(a.quanto, 0)), ospiti = Math.max(0, Number(s && s.ospiti) || 0), notti = Math.max(0, Number(s && s.notti) || 0);
    const v = mgNetto(a.per === 'ospite' ? quanto * ospiti : a.per === 'notte' ? quanto * ospiti * notti : quanto);
    return a.tipo === 'biancheria' ? Math.ceil(v) : v;
  }
  /* I cambi di una struttura tra due giorni, compresi: un soggiorno per riga, nel giorno in cui finisce. Mai le prenotazioni cancellate, mai le date chiuse. */
  function mgCambi(prenotazioni, unita, sid, dal, al) {
    const mie = new Map((unita || []).filter(u => u && u.strutturaId === sid).map(u => [u.id, u]));
    /* Prima i controlli che costano poco: le prenotazioni di tutta la storia passano di qui per ogni articolo, a ogni disegno. */
    return (prenotazioni || []).filter(p => p && typeof p.partenza === 'string' && p.partenza >= dal && p.partenza <= al && mie.has(p.unitaId) && mgGiorno(p.partenza) && p.stato !== 'cancellata' && !chiusura(p))
      .map(p => ({ data: p.partenza, unitaId: p.unitaId, prenId: p.id, ospiti: mgOspiti(p, mie.get(p.unitaId)), notti: Math.max(0, diffDays(p.arrivo, p.partenza)) || 0 }))
      .sort((x, y) => mgCfr(x.data, y.data) || mgCfr(String(x.unitaId), String(y.unitaId)) || mgCfr(String(x.prenId), String(y.prenId)));
  }
  /* Quanti pezzi di un articolo ci sono in un ordine. */
  const mgRighe = (o, id) => id == null || !Array.isArray(o.righe) ? 0 : o.righe.reduce((t, r) => t + (r && r.articoloId === id ? Math.max(0, mgNum(r.q, 0)) : 0), 0);
  /* Quello che è stato ordinato e non è ancora arrivato: conta come scorta dal giorno di consegna, o da oggi se quel giorno è già passato. */
  const mgInArrivo = (a, sid, oggi, ordini) => (ordini || []).filter(o => o && o.stato === 'inviato' && o.strutturaId === sid)
    .map(o => ({ g: mgGiorno(o.consegna) && o.consegna > oggi ? o.consegna : oggi, q: mgRighe(o, a.id) })).filter(x => x.q > 0);
  /* Quanti ce ne sono oggi, secondo i conti: l'ultimo conteggio, più quello che è arrivato dopo quel giorno, meno quello che hanno usato i cambi
     dal giorno dopo fino a oggi. Il conteggio vale come fatto a fine giornata: un cambio o un arrivo di quello stesso giorno c'è già dentro.
     Solo se il conteggio porta anche l'istante in cui è stato salvato (ora) e l'ordine quello in cui è stato segnato arrivato (arrivatoOra),
     nello stesso giorno conta l'arrivo segnato dopo il conteggio.
     Mai contato in quella struttura: q vale null. Il risultato può scendere sotto zero: vuol dire che manca. */
  function mgScorta(a, sid, oggi, dati) {
    const d = dati || {}, c = (a && a.scorte && a.scorte[sid]) || {}, contati = mgNum(c.q, -1);
    if (contati < 0 || !mgGiorno(c.quando)) return { q: null, quando: null, contati: null, arrivati: 0, usati: 0 };
    const dopo = o => o.arrivato > c.quando || (o.arrivato === c.quando && Date.parse(o.arrivatoOra) > Date.parse(c.ora));
    let arrivati = 0, usati = 0;
    for (const o of d.ordini || []) if (o && o.stato === 'arrivato' && o.strutturaId === sid && mgGiorno(o.arrivato) && dopo(o)) arrivati += mgRighe(o, a.id);
    for (const x of mgCambi(d.prenotazioni, d.unita, sid, addDays(c.quando, 1), oggi)) usati += mgUso(a, x);
    return { q: mgNetto(contati + arrivati - usati), quando: c.quando, contati, arrivati: mgNetto(arrivati), usati: mgNetto(usati) };
  }
  /* Come andrà la scorta nei prossimi giorni: i cambi la consumano, quello che deve arrivare la rialza. Dice il primo giorno in cui finisce
     (scende sotto zero) e il primo in cui scende sotto la scorta minima; "giorni" sono quelli che mancano al giorno in cui finisce. */
  function mgPrevisione(a, sid, oggi, giorni, dati) {
    const d = dati || {}, s = mgScorta(a, sid, oggi, d).q, fine = addDays(oggi, mgIntero(giorni, 0, 0, 3650));
    if (s == null) return { oggi: null, finisce: null, sottoMinimo: null, giorni: null };
    const minimo = mgMinimo(a, sid), mov = {};
    for (const x of mgCambi(d.prenotazioni, d.unita, sid, addDays(oggi, 1), fine)) mov[x.data] = (mov[x.data] || 0) - mgUso(a, x);
    for (const x of mgInArrivo(a, sid, oggi, d.ordini)) if (x.g <= fine) mov[x.g] = (mov[x.g] || 0) + x.q;
    /* La scorta cambia solo nei giorni in cui c'è un movimento: basta guardare quelli, in ordine, cominciando da oggi. */
    let q = s, finisce = null, sotto = null;
    for (const g of [oggi].concat(Object.keys(mov).filter(k => k !== oggi).sort())) {
      q = mgNetto(q + (mov[g] || 0));
      if (!finisce && q < 0) finisce = g;
      if (!sotto && q < minimo) sotto = g;
    }
    return { oggi: s, finisce, sottoMinimo: sotto, giorni: finisce ? diffDays(oggi, finisce) : null };
  }
  /* Il primo giorno di consegna da "g" in avanti, g compreso. */
  const mgDaQui = (giorni, g) => { for (let i = 0; i < 7; i++, g = addDays(g, 1)) if (giorni.includes(dow(g) || 7)) return g; return g; };
  /* La consegna che viene dopo quella del giorno "g". Su richiesta si ragiona a settimane. */
  const mgDopo = (l, g) => l.giorni.length ? mgDaQui(l.giorni, addDays(g, 1)) : addDays(g, 7);
  /* Le prossime due consegne della lavanderia e l'ultimo giorno utile per mandare l'ordine (entro): la prima è il primo giorno di consegna
     che lascia i giorni di preavviso. Senza giorni fissi (suRichiesta) la prima consegna possibile è domani, o dopo il preavviso. */
  function mgConsegne(lavanderia, oggi) {
    const l = mgRegole({ lavanderia }).lavanderia, suRichiesta = !l.giorni.length;
    const prossima = suRichiesta ? addDays(oggi, Math.max(l.anticipo, 1)) : mgDaQui(l.giorni, addDays(oggi, l.anticipo));
    return { prossima, successiva: mgDopo(l, prossima), entro: addDays(prossima, -l.anticipo), suRichiesta };
  }
  /* Quanto ordinare di un articolo perché arrivi il giorno "consegna". Per ogni giorno da quello della consegna (compreso: la consegna si usa
     già per i cambi di quel giorno) alla vigilia di "fino", la scorta prevista non deve scendere sotto la scorta minima. La scorta prevista è
     quella di oggi, meno i cambi da domani a quel giorno, più quello che arriva entro quel giorno, ognuno nel suo giorno: gli ordini segnati
     (anche quelli che arrivano dopo la consegna, ma prima di "fino") e "piu", pezzi che si contano come in arrivo in un giorno (un'aggiunta
     proposta). Si ordina la mancanza più grande di quei giorni, a confezioni intere. Senza arrivi in mezzo è la scorta minima più i cambi fino
     alla vigilia di "fino", meno quello che ci sarà sullo scaffale alla consegna. Un articolo mai contato si conta come uno scaffale vuoto. */
  function mgDaOrdinare(a, sid, oggi, d, cambi, consegna, fino, piu) {
    const s = mgScorta(a, sid, oggi, d).q, mov = { [consegna]: 0 };
    for (const x of cambi) if (x.data < fino) mov[x.data] = (mov[x.data] || 0) - mgUso(a, x);
    for (const x of mgInArrivo(a, sid, oggi, d.ordini)) if (x.g < fino) mov[x.g] = (mov[x.g] || 0) + x.q;
    if (piu && piu.q > 0) mov[piu.g] = (mov[piu.g] || 0) + piu.q;
    const minimo = mgMinimo(a, sid);
    let q = s == null ? 0 : s, manca = 0;
    for (const g of Object.keys(mov).sort()) { q = mgNetto(q + mov[g]); if (g >= consegna) manca = Math.max(manca, minimo - q); }
    return { q: mgPacchi(manca, mgConfezione(a)), daContare: s == null };
  }
  /* La proposta per la lavanderia: per ogni articolo di biancheria che si usa nella struttura, quanto ordinare per la prossima consegna perché
     basti fino alla consegna dopo (esclusa), con la scorta minima (vedi mgDaOrdinare). A pezzi interi e a confezioni intere.
     Se per la prossima consegna l'ordine è già partito, la proposta passa alla consegna dopo (gia), così non si ordina due volte. Ma se
     quell'ordine non basta (una prenotazione arrivata dopo, un conteggio più basso del previsto, quantità ridotte alla conferma), quello che
     manca fino alla consegna dopo è un'aggiunta alla prossima consegna (aggiunta: { consegna, entro, fino, righe }): è ancora in tempo, perché
     la prossima consegna lascia sempre il preavviso. Solo per la biancheria contata. La proposta per la consegna dopo conta l'aggiunta come già
     mandata: niente viene chiesto due volte.
     "prima": la biancheria contata che finisce prima della prossima consegna possibile, con il giorno: nessun ordine arriva in tempo, e va detto.
     Un articolo mai contato si propone come se lo scaffale fosse vuoto (daContare). Le righe a zero non ci sono. */
  function mgOrdineBiancheria(articoli, sid, oggi, regole, dati) {
    const d = dati || {}, l = mgRegole(regole).lavanderia, c = mgConsegne(l, oggi);
    const gia = (d.ordini || []).some(o => o && o.stato === 'inviato' && o.tipo === 'biancheria' && o.strutturaId === sid && o.consegna === c.prossima);
    const consegna = gia ? c.successiva : c.prossima, fino = mgDopo(l, consegna), lino = mgAttivi(articoli, 'biancheria', sid);
    const cambi = mgCambi(d.prenotazioni, d.unita, sid, addDays(oggi, 1), addDays(fino, -1));
    const riga = (a, x) => ({ articoloId: a.id, nome: String(a.nome || ''), q: x.q, daContare: x.daContare });
    const piu = {}, aggiunte = [], righe = [], prima = [];
    /* L'aggiunta è solo per la biancheria contata: di quella mai contata non si sa che cosa manchi davvero, e la proposta per la consegna dopo
       la conta già come se lo scaffale fosse vuoto. */
    if (gia) for (const a of lino) { const x = mgDaOrdinare(a, sid, oggi, d, cambi, c.prossima, consegna); if (x.q > 0 && !x.daContare) { piu[a.id] = x.q; aggiunte.push(riga(a, x)); } }
    for (const a of lino) { const x = mgDaOrdinare(a, sid, oggi, d, cambi, consegna, fino, piu[a.id] ? { g: c.prossima, q: piu[a.id] } : null); if (x.q > 0) righe.push(riga(a, x)); }
    const vigilia = diffDays(oggi, c.prossima) - 1;
    if (vigilia >= 0) for (const a of lino) { const p = mgPrevisione(a, sid, oggi, vigilia, d); if (p.finisce) prima.push({ articoloId: a.id, nome: String(a.nome || ''), finisce: p.finisce }); }
    return { consegna, entro: addDays(consegna, -l.anticipo), fino, gia, suRichiesta: c.suRichiesta, righe,
      aggiunta: aggiunte.length ? { consegna: c.prossima, entro: c.entro, fino: consegna, righe: aggiunte } : null, prima };
  }
  /* La lista della spesa: i prodotti attivi che entro "giorniSpesa" giorni scendono sotto la scorta minima (o sotto zero), o ci sono già.
     Quello che è stato comprato e non è ancora arrivato qui conta come già sullo scaffale: altrimenti un prodotto finito resterebbe in lista
     fino all'arrivo e verrebbe comprato due volte. Da comprare: quanto serve per i prossimi "copertura" giorni più la scorta minima,
     meno quello che c'è e quello che deve arrivare, a confezioni intere e mai meno di una. Un acquisto copre almeno i giorni che la lista
     guarda (se "copertura" è più corta di "giorniSpesa" vale la più lunga): così quello che è appena stato comprato esce sempre dalla lista.
     "resta" è la scorta di oggi; "finisce" e "giorni" dicono quando finisce davvero, cioè contando gli acquisti dal giorno in cui arrivano.
     I prodotti mai contati non sono in lista: tornano a parte (daContare). */
  function mgListaSpesa(articoli, sid, oggi, regole, dati) {
    const d = dati || {}, r = mgRegole(regole), copre = Math.max(r.copertura, r.giorniSpesa), finoSpesa = addDays(oggi, r.giorniSpesa);
    const cambi = mgCambi(d.prenotazioni, d.unita, sid, addDays(oggi, 1), addDays(oggi, copre)), righe = [], daContare = [];
    for (const a of mgAttivi(articoli, 'prodotto', sid)) {
      const s = mgScorta(a, sid, oggi, d).q, nome = String(a.nome || '');
      if (s == null) { daContare.push({ articoloId: a.id, nome }); continue; }
      const minimo = mgMinimo(a, sid), conf = mgConfezione(a), inArrivo = mgInArrivo(a, sid, oggi, d.ordini).reduce((t, x) => t + x.q, 0);
      let ciSara = s + inArrivo, manca = mgNetto(ciSara) < minimo, serve = 0;
      for (const x of cambi) {
        const u = mgUso(a, x);
        serve += u;
        if (x.data <= finoSpesa) { ciSara -= u; if (mgNetto(ciSara) < minimo) manca = true; }
      }
      if (!manca) continue;
      const p = mgPrevisione(a, sid, oggi, copre, d);
      righe.push({ articoloId: a.id, nome, resta: s, finisce: p.finisce, giorni: p.giorni, q: Math.max(conf, mgPacchi(serve + minimo - s - inArrivo, conf)), link: mgLink(a.link) });
    }
    return { righe, daContare };
  }
  /* La biancheria da portare per un cambio, cioè per il soggiorno che finisce { ospiti, notti }: solo gli articoli che si usano in quella
     struttura (sid; senza, quelli in uso) e solo quelli che servono. */
  function mgCorredo(articoli, s, sid) {
    return mgAttivi(articoli, 'biancheria', sid).map(a => ({ nome: String(a.nome || ''), q: mgUso(a, s) })).filter(x => x.q > 0);
  }
  /* Quanti pezzi di un articolo, detti a parole: "2 lenzuola matrimoniali", "1 copripiumino", "3 teli doccia". Il nome dell'articolo è scritto
     al singolare da chi usa l'app: al plurale si volgono la prima parola e gli aggettivi più comuni che la accompagnano; una parola che fa da
     specificazione ("doccia" in "telo doccia") resta com'è. Nel dubbio una parola non si tocca: meglio un singolare che un plurale inventato.
     Per questo una parola in -e cambia solo se finisce in -ale o -one (guanciale, piumone): "federe" e "tovaglie" sono già plurali. */
  const MG_PLURALI = { lenzuolo: 'lenzuola', lenzuola: 'lenzuola', paio: 'paia', paia: 'paia' };
  const MG_AGGETTIVI = ['matrimoniale', 'singolo', 'doppio', 'grande', 'piccolo', 'medio', 'bianco', 'colorato', 'invernale', 'estivo', 'leggero', 'pesante', 'nuovo', 'francese'];
  function mgParolaPlurale(w) {
    if (MG_PLURALI[w]) return MG_PLURALI[w];
    if (w.length < 4 || /[^a-z]/.test(w)) return w;
    if (/io$/.test(w)) return w.slice(0, -1);
    if (/[cg]o$/.test(w)) return w.slice(0, -1) + 'hi';
    if (/[cg]a$/.test(w)) return w.slice(0, -1) + 'he';
    if (/[cg]ia$/.test(w)) return w.slice(0, -2) + (/[aeiou]/.test(w.charAt(w.length - 4)) ? 'ie' : 'e');
    if (/o$/.test(w)) return w.slice(0, -1) + 'i';
    if (/a$/.test(w)) return w.slice(0, -1) + 'e';
    return /(al|on)e$/.test(w) ? w.slice(0, -1) + 'i' : w;
  }
  function mgPezzi(q, nome) {
    const n = mgNetto(mgNum(q, 0)), parole = String(nome || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const numero = String(n).replace('.', ',');
    if (!parole.length) return numero;
    /* Una prima parola che non è una parola comune (una sigla, tutta in maiuscolo, con cifre o segni) resta com'è, e con lei tutto il nome. */
    if (!/^[A-Za-z][a-z]*$/.test(parole[0])) return numero + ' ' + parole.join(' ');
    const prima = parole[0].toLowerCase();
    if (n === 1) return numero + ' ' + [prima].concat(parole.slice(1)).join(' ');
    /* "Lenzuola" è femminile: gli aggettivi la seguono ("lenzuola singole"). */
    const femminile = MG_PLURALI[prima] === 'lenzuola';
    const resto = parole.slice(1).map(p => {
      const w = p.toLowerCase(), base = MG_AGGETTIVI.find(b => w === b || (/o$/.test(b) && w === b.slice(0, -1) + 'a'));
      if (!base || p !== w) return p;
      return /e$/.test(w) ? w.slice(0, -1) + 'i' : mgParolaPlurale(femminile && /o$/.test(w) ? w.slice(0, -1) + 'a' : w);
    });
    return numero + ' ' + [mgParolaPlurale(prima)].concat(resto).join(' ');
  }
  /* Il messaggio per la lavanderia: breve, una riga per articolo, il giorno di consegna scritto per intero. Lo manda chi gestisce le case
     (copiato, su WhatsApp, nella sua posta) oppure, con un tocco, la funzione del server "posta", che ne ha una copia identica.
     Con "aggiunta" chiede di aggiungere i pezzi all'ordine già mandato per quella consegna, così non lo si prende per un ordine che sostituisce il primo.
     Vuoto se non c'è niente da ordinare. */
  function mgMessaggio(nomeLavanderia, nomeStruttura, consegna, righe, aggiunta) {
    const pulito = s => String(s || '').replace(/\s+/g, ' ').trim(), lavanderia = pulito(nomeLavanderia), struttura = pulito(nomeStruttura);
    const voci = (Array.isArray(righe) ? righe : []).map(r => [Math.ceil(mgNetto(mgNum(r && r.q, 0))), pulito(r && r.nome)]).filter(v => v[0] > 0).map(v => (v[0] + ' x ' + v[1]).trim());
    if (!voci.length) return '';
    const giorno = mgData(consegna);
    const testa = aggiunta ? 'all\'ordine della biancheria' + (struttura ? ' per ' + struttura : '') + (giorno ? ' da consegnare ' + giorno : '') + ' vi chiedo di aggiungere'
      : 'vi mando l\'ordine della biancheria' + (struttura ? ' per ' + struttura : '') + (giorno ? ', da consegnare ' + giorno : '');
    return 'Buongiorno' + (lavanderia ? ' ' + lavanderia : '') + ',\n' + testa + ':\n\n' + voci.join('\n') + '\n\nGrazie e buona giornata.';
  }
  /* L'oggetto dell'email per la lavanderia: il giorno di consegna e la struttura, e per un'aggiunta che è un'aggiunta: nell'elenco della posta
     della lavanderia non deve sembrare un doppione dell'ordine di prima. */
  function mgOggetto(nomeStruttura, consegna, aggiunta) {
    const struttura = String(nomeStruttura || '').replace(/\s+/g, ' ').trim(), giorno = mgData(consegna);
    return (aggiunta ? 'Aggiunta all\'ordine della biancheria' : 'Ordine della biancheria') + (giorno ? ' per ' + giorno : '') + (struttura ? ', ' + struttura : '');
  }
  /* Le impostazioni per mandare l'ordine con un'email, che il gestionale e la funzione del server "posta" (che ne ha una copia identica)
     leggono allo stesso modo: da quale indirizzo parte (mittente, con un nome da mostrare), dove arrivano le risposte della lavanderia e la
     copia di ogni ordine (risposte), a chi va (l'email della lavanderia, dal suo contatto). "manca" dice che cosa manca ancora, nell'ordine
     in cui lo si scrive; vuoto quando è tutto pronto. La chiave del servizio non c'entra: sta nel deposito cifrato del database. */
  function mgPosta(posta, magazzino) {
    const p = posta && typeof posta === 'object' ? posta : {}, m = magazzino && typeof magazzino === 'object' ? magazzino : {};
    const l = m.lavanderia && typeof m.lavanderia === 'object' ? m.lavanderia : {}, ct = mgContatto(l.contatto);
    const r = { mittente: mgEmail(p.mittente), nome: String(p.nome || '').replace(/[\u0000-\u001F\u007F<>"\\,;:@()[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60),
      risposte: mgEmail(p.risposte), lavanderia: { nome: String(l.nome || '').replace(/\s+/g, ' ').trim(), email: ct.k === 'email' ? mgEmail(ct.v) : '' } };
    r.manca = !r.mittente ? 'mittente' : !r.risposte ? 'risposte' : !r.lavanderia.email ? 'lavanderia' : '';
    return r;
  }
  /* Il contatto della lavanderia: un numero di WhatsApp con il prefisso internazionale (k 'whatsapp', v le sole cifre) oppure un indirizzo
     email (k 'email'). Vuoto va bene (k ''). Scritto male: k 'errore', con la spiegazione in t. */
  function mgContatto(v) {
    const s = String(v || '').trim();
    if (!s) return { k: '', v: '' };
    if (s.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? { k: 'email', v: s } : { k: 'errore', v: '', t: 'Questo indirizzo email non sembra completo.' };
    const cifre = s.replace(/[\s().\/-]/g, ''), n = cifre.replace(/^00/, '+');
    if (/^\+[1-9]\d{7,14}$/.test(n)) return { k: 'whatsapp', v: n.slice(1) };
    if (/^\d{6,15}$/.test(cifre)) return { k: 'errore', v: '', t: 'Al numero manca il prefisso: scrivilo con +39 davanti.' };
    return { k: 'errore', v: '', t: 'Scrivi un numero di telefono con il prefisso (+39…) oppure un indirizzo email.' };
  }

  /* Il numero che compone il pulsante «Chiama» della chat per gli ospiti. Copiata identica in src/chat/js/20-pagina.js: lo controlla test/allineamento.test.js. */
  function numeroDaChiamare(testo) {
    /* Il campo del telefono è testo libero: «Chiara 333 1234567», «045 800 12 34 dalle 9 alle 18», «+39 (0)45 8001234», «333 1234567 / 045 8000000».
       Si cerca il primo numero di telefono plausibile e si risponde { n: quello che si compone, t: il numero com'è scritto }, oppure null se non
       c'è o se non si capisce dove finisce: meglio nessun pulsante che un numero sbagliato. */
    const s = String(testo || '').replace(/[(),;]/g, ' $& ').replace(/(\d)\.(?=\s|$)/g, '$1 .').replace(/(\p{L})([.:]?)(?=[+\d])/gu, '$1$2 ');
    const pezzi = s.match(/\S+/g) || [], cifre = x => x.replace(/\D/g, '');
    const italiano = d => /^3\d{8,9}$/.test(d) || /^0\d{5,10}$/.test(d) || /^8\d{5,9}$/.test(d);
    const componi = d => d.startsWith('+') ? (d.startsWith('+39') ? (italiano(d.slice(3)) ? d : '') : (/^\+\d{8,15}$/.test(d) ? d : ''))
      : d.startsWith('00') ? componi('+' + d.slice(2)) : (italiano(d) ? d : '');
    for (let i = 0; i < pezzi.length; i++) {
      if (!/^\+?\d/.test(pezzi[i])) continue;
      const presi = [];
      let quante = 0, attacca = false;
      for (let j = i; j < pezzi.length; j++) {
        let x = pezzi[j], fine = false;
        if (x === '(' || x === ')') { if (quante >= 6) break; attacca = x === ')' && presi.length > 0 && presi[presi.length - 1] === '0'; continue; }
        if (presi.length && /\d/.test(x) && /[.:\-–—\/]/.test(x) && /^[\d.:\-–—\/]+$/.test(x) && x.match(/\d+/g).every(d => d.length <= 2)) break;   /* un orario o un intervallo: 9-18, 24/7, 8.30 */
        /* Una barra dopo un numero già lungo separa due numeri («8000000/333 1234567»); all'inizio, dopo il prefisso, no («045/8001234»). */
        const barra = x.indexOf('/');
        if (barra > 0 && (presi.length || cifre(x.slice(0, barra)).length >= 6)) { x = x.slice(0, barra); fine = true; }
        if (!(presi.length ? /^\d+(?:[.\-–—\/]\d+)*$/ : /^\+?\d+(?:[.\-–—\/]\d+)*$/).test(x)) break;
        if (attacca) presi[presi.length - 1] += x; else presi.push(x);
        attacca = false; quante += cifre(x).length;
        if (fine || quante > 18) break;
      }
      if (!presi.length) continue;
      let k = presi.length;
      /* Un gruppo di una o due cifre in fondo non fa parte del numero se viene dopo un gruppo lungo o è più corto di quello prima:
         «333 1234567 2 linee», «045 8001234 24 ore», «045 800 12 34 2». Resta se il numero è scritto a coppie: «045 800 12 34». */
      while (k > 1 && cifre(presi[k - 1]).length <= 2 && (cifre(presi[k - 2]).length >= 4 || cifre(presi[k - 1]).length !== cifre(presi[k - 2]).length)) k--;
      const numero = m => (presi[0].startsWith('+') ? '+' : '') + presi.slice(0, m).map(cifre).join('');
      /* Se così non è un numero valido, si tolgono i gruppi corti in fondo: «045 8000 000 15 giorni». */
      while (k > 1 && !componi(numero(k)) && cifre(presi[k - 1]).length <= 2) k--;
      const n = componi(numero(k));
      if (n) return { n, t: presi.slice(0, k).join(' ') };
    }
    return null;
  }
  return { numeroDaChiamare, pad2, toDate, fmtISO, addDays, addMonths, diffDays, todayStr, itDate, dow, conflitto, prezzoNotte, prezzoDettaglio, chiusura, confrontaPrezzo, cambiProposti, PREZZI_VERONA, tassa, normNome, normDoc, schedinaRiga, schedinePren, suggerisciLuoghi, leggiTabella, CAPI, linkValido, linkRecupero, leggiIcs, pianoSync,
    checkin: { MAX: CK_MAX, codice: ckCodice, tipi: ckTipi, aperto: ckAperto, pulisci: ckPulisci, stato: ckStato, invito: invitoCheckin },
    risposte: { LINGUE: R_LINGUE, ARGOMENTI: R_ARGOMENTI, lingua: linguaMessaggio, argomenti: argomentiMessaggio, componi: componiRisposta, richiesta: richiestaSuMisura },
    magazzino: { ARTICOLI_CONSIGLIATI: MG_ARTICOLI, regole: mgRegole, link: mgLink, inUso: mgInUso, minimo: mgMinimo, ospitiDi: mgOspiti, uso: mgUso, cambi: mgCambi, scorta: mgScorta, previsione: mgPrevisione, consegne: mgConsegne, ordineBiancheria: mgOrdineBiancheria, listaSpesa: mgListaSpesa, corredo: mgCorredo, pezzi: mgPezzi, messaggioOrdine: mgMessaggio, oggettoOrdine: mgOggetto, contatto: mgContatto, email: mgEmail, posta: mgPosta } };
})();
