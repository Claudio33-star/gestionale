"""Attrezzi comuni alle prove che aprono l'app in un browser vero (Playwright)."""
import datetime, functools, http.server, json, os, pathlib, shutil, socketserver, sys, threading, time

RADICE = pathlib.Path(__file__).resolve().parent.parent
DOCS = RADICE / 'docs'
ESITI = RADICE / 'test' / 'esiti'   # schermate prodotte dalle prove: non vanno nell'archivio


def oggi():
    """La data di oggi in Italia. Le pagine di prova si aprono con il fuso italiano (vedi nuova_pagina) e l'app conta i giorni da lì:
    su un computer con un altro fuso, intorno a mezzanotte, la data del computer e quella della pagina non sarebbero la stessa."""
    try:
        import zoneinfo
        return datetime.datetime.now(zoneinfo.ZoneInfo('Europe/Rome')).date()
    except Exception:   # manca l'elenco dei fusi: si usa la data del computer
        return datetime.date.today()


def servi(cartella=DOCS):
    """Serve la cartella con un piccolo server locale, come fa il sito vero. Restituisce l'indirizzo della pagina."""
    class Muto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Muto, directory=str(cartella)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return 'http://127.0.0.1:%d/index.html' % srv.server_address[1]


def apri_browser(p, lingua=None):
    """Avvia il browser: quello indicato in CHROME, poi Chrome o Chromium di sistema, infine quello di Playwright.

    "lingua" (per esempio 'en-US') avvia il browser in un'altra lingua: serve a provare che quello che si scrive non dipende da lei."""
    extra = {'args': ['--no-sandbox'] + (['--lang=' + lingua] if lingua else [])}
    if lingua:
        extra['env'] = dict(os.environ, LANG=lingua.replace('-', '_') + '.UTF-8', LANGUAGE=lingua.replace('-', '_'))
    candidati = [os.environ.get('CHROME'), '/usr/bin/google-chrome', shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('chromium-browser')]
    for c in candidati:
        if c and os.path.exists(c):
            return p.chromium.launch(executable_path=c, **extra)
    return p.chromium.launch(**extra)


def nuova_pagina(browser, esito, larghezza=1360, altezza=900, prima=()):
    """Apre una pagina di prova: lingua e fuso italiani, errori registrati, nessuna uscita verso internet.

    Le prove non devono mai toccare il database vero né scaricare librerie: ogni richiesta fuori dal server
    locale viene fermata. "prima" sono gli script da eseguire prima di quelli della pagina (dati finti, finto database)."""
    pagina = browser.new_page(viewport={'width': larghezza, 'height': altezza}, locale='it-IT', timezone_id='Europe/Rome')
    pagina.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
    esito.ascolta(pagina)
    for script in prima:
        pagina.add_init_script(script)
    return pagina


def testo(pagina, sel):
    """Il testo di un elemento, oppure '' se non c'è. Serve dentro i controlli: un elemento che manca (per esempio il messaggio
    di errore di una finestra già chiusa) fa fallire quel controllo, non fermare per 30 secondi tutte le prove che vengono dopo."""
    try:
        return pagina.locator(sel).first.inner_text(timeout=500)
    except Exception:
        return ''


def aspetta(pagina, condizione, ms=2000):
    """Aspetta che una condizione (JavaScript) diventi vera, al massimo ms millisecondi: vero se lo è diventata.
    Meglio di un'attesa fissa quando c'è un movimento di mezzo (la finestra che esce dura 170 ms più l'evento di chiusura).
    Si chiede alla pagina ogni 30 ms: wait_for_function non si può usare, perché le regole di sicurezza della pagina (CSP) vietano eval."""
    fine = time.monotonic() + ms / 1000
    while True:
        if pagina.evaluate(condizione):
            return True
        if time.monotonic() > fine:
            return False
        pagina.wait_for_timeout(30)


class Esito:
    """Raccoglie i controlli e stampa il riepilogo. L'ultima riga è sempre 'ESITO: TUTTO OK' oppure 'ESITO: n FALLITI'."""
    def __init__(self):
        self.esiti, self.errori = [], []

    def ok(self, condizione, testo, extra=''):
        self.esiti.append(bool(condizione))
        print(('ok   ' if condizione else 'FAIL ') + testo + (' -> ' + str(extra) if extra != '' else ''))

    def ascolta(self, pagina, anche=()):
        """Registra gli errori JavaScript della pagina (non quelli di rete verso siti esterni, assenti nelle prove).

        "anche": altri pezzi di testo da non contare come errori (per esempio le risposte di rifiuto che una prova provoca apposta)."""
        rumore = ('fonts.g', 'ERR_', 'jsdelivr') + tuple(anche)
        pagina.on('console', lambda m: self.errori.append(m.text) if m.type == 'error' and not any(r in m.text for r in rumore) else None)
        pagina.on('pageerror', lambda e: self.errori.append('PAGEERROR ' + str(e)))

    def chiudi(self):
        print('ERRORI JS:', self.errori if self.errori else 'nessuno')
        bene = all(self.esiti) and not self.errori
        print('ESITO:', 'TUTTO OK' if bene else '%d FALLITI' % (self.esiti.count(False) + (1 if self.errori else 0)))
        sys.exit(0 if bene else 1)


# Un finto Supabase che vive dentro il browser: accesso con email e password, la tabella docs, gli aggiornamenti dal vivo,
# la funzione che legge i portali e quelle di Alloggiati Web. Le prove non parlano mai con il database vero.
FINTO_SUPABASE = """
(() => {
  const K = 'finto-supabase', leggi = () => JSON.parse(localStorage.getItem(K) || 'null') || { utenti: {}, membri: ['titolare@example.com'], docs: __RIGHE__, sessione: null, chiamate: [] };
  let M = leggi(); const scrivi = () => localStorage.setItem(K, JSON.stringify(M));
  const ascolti = [], auth = [];
  const guasto = () => window.__guasto || localStorage.getItem('finto-guasto') === '1';
  const dopo = v => new Promise(r => setTimeout(() => r(v), 25));
  const q = (tab) => { const f = []; let op = 'select', riga = null, opzioni = {}, da = 0, a = 1e9;
    const esegui = () => { M = leggi(); M.chiamate.push(tab + ':' + op); scrivi();
      if (!M.sessione) return { data: null, error: { code: '42501', message: 'permission denied for table docs' } };
      const membro = M.membri.includes(M.sessione.user.email);
      if (tab !== 'docs') return { data: null, error: { code: 'PGRST205', message: 'tabella sconosciuta' } };
      if (!membro) return op === 'select' ? { data: [], error: null, count: 0 } : { error: { code: '42501', message: 'row-level security' } };
      if (guasto()) return op === 'select' ? { data: null, error: { message: 'rete' } } : { error: { message: 'rete' } };
      if (op === 'select') { const tutte = M.docs.filter(r => f.every(x => x(r))).sort((x, y) => (x.coll + '|' + x.id < y.coll + '|' + y.id ? -1 : 1)); return { data: tutte.slice(da, Math.min(a + 1, da + 3)).map(r => JSON.parse(JSON.stringify(r))), error: null, count: tutte.length }; }
      /* Come il database vero: più righe in una scrittura sola; con ignoreDuplicates quelle che ci sono già restano come sono. */
      if (op === 'upsert') { for (const x of (Array.isArray(riga) ? riga : [riga])) { if (opzioni.ignoreDuplicates && M.docs.some(r => r.coll === x.coll && r.id === x.id)) continue; M.docs = M.docs.filter(r => !(r.coll === x.coll && r.id === x.id)).concat([JSON.parse(JSON.stringify(x))]); } M.scritture = (M.scritture || 0) + 1; scrivi(); return { error: null }; }
      if (op === 'delete') { M.docs = M.docs.filter(r => !f.every(x => x(r))); scrivi(); return { error: null }; }
      if (op === 'update') { const toccate = M.docs.filter(r => f.every(x => x(r))); for (const r of toccate) Object.assign(r, JSON.parse(JSON.stringify(riga))); scrivi(); return { data: toccate.map(r => ({ id: r.id })), error: null }; }
    };
    const o = { select: () => o, limit: () => o, order: () => o, range: (x, y) => { da = x; a = y; return o; }, neq: (c, v) => { f.push(r => r[c] !== v); return o; }, eq: (c, v) => { f.push(r => (c.startsWith('data->>') ? String((r.data || {})[c.slice(7)]) : r[c]) === v); return o; },
      upsert: (r, opz) => { op = 'upsert'; riga = r; opzioni = opz || {}; return o; }, update: r => { op = 'update'; riga = r; return o; }, delete: () => { op = 'delete'; return o; }, then: (ok, ko) => new Promise(r => setTimeout(r, op === 'select' ? window.__lentoLeggi || 25 : window.__lentoScrivi || 25)).then(() => esegui()).then(ok, ko) };
    /* Rete lenta: window.__lentoScrivi rallenta le scritture (così una lettura partita dopo una scrittura arriva prima), window.__lentoLeggi le letture. */
    return o; };
  const cli = {
    auth: {
      getSession: async () => { M = leggi(); return { data: { session: M.sessione } }; },
      onAuthStateChange: cb => { auth.push(cb); if (/type=recovery/.test(location.hash)) { M = leggi(); M.sessione = { user: { email: 'titolare@example.com' } }; scrivi(); setTimeout(() => { location.hash = ''; cb('PASSWORD_RECOVERY', M.sessione); }, 0); } return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithPassword: async ({ email, password }) => { M = leggi(); const u = M.utenti[email];
        if (!u || u.password !== password) return { data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } };
        if (!u.confermato) return { data: {}, error: { code: 'email_not_confirmed', message: 'Email not confirmed' } };
        M.sessione = { user: { email } }; scrivi(); auth.forEach(cb => cb('SIGNED_IN', M.sessione)); return { data: { user: { email }, session: M.sessione }, error: null }; },
      signUp: async ({ email, password }) => { M = leggi();
        if (!M.membri.includes(email) && !M.registrazioneLibera) return { data: {}, error: { status: 500, code: 'unexpected_failure', message: 'Database error saving new user' } };
        if (M.utenti[email] && M.utenti[email].confermato) return { data: { user: { email, identities: [] }, session: null }, error: null };
        M.utenti[email] = { password, confermato: false }; scrivi(); return { data: { user: { email, identities: [{ id: '1' }] }, session: null }, error: null }; },
      signOut: async () => { M = leggi(); M.sessione = null; scrivi(); auth.forEach(cb => cb('SIGNED_OUT', null)); return { error: null }; },
      setSession: async ({ access_token, refresh_token }) => { M = leggi(); if (access_token !== 'chiave-finta' || refresh_token !== 'rinnovo-finto') return { data: { session: null }, error: { message: 'invalid JWT' } };
        M.sessione = { user: { email: 'titolare@example.com' } }; scrivi(); auth.forEach(cb => cb('SIGNED_IN', M.sessione)); return { data: { session: M.sessione, user: M.sessione.user }, error: null }; },
      verifyOtp: async ({ token_hash, type }) => { M = leggi(); if (token_hash !== 'gettone-finto' || type !== 'recovery') return { data: { session: null }, error: { code: 'otp_expired', message: 'Email link is invalid or has expired' } };
        M.sessione = { user: { email: 'titolare@example.com' } }; scrivi(); auth.forEach(cb => cb('PASSWORD_RECOVERY', M.sessione)); return { data: { session: M.sessione, user: M.sessione.user }, error: null }; },
      resetPasswordForEmail: async () => ({ error: null }), updateUser: async ({ password }) => { M = leggi(); M.utenti[M.sessione.user.email].password = password; scrivi(); return { error: null }; }
    },
    from: q,
    rpc: async (nome, arg) => { M = leggi(); M.chiamate.push('rpc:' + nome); scrivi(); await dopo(null);
      if (guasto()) return { data: null, error: { message: 'rete' } };
      if (!M.sessione) return { data: null, error: { code: '42501', message: 'permission denied for function ' + nome } };
      const membro = M.membri.includes(M.sessione.user.email); M.alg = M.alg || {}; M.segreti = M.segreti || {};
      if (nome === 'e_membro') return { data: membro, error: null };
      if (nome === 'alloggiati_stato') return { data: membro ? JSON.parse(JSON.stringify(M.alg)) : null, error: null };
      if (nome === 'alloggiati_salva') { if (!membro) return { data: null, error: { code: '42501', message: 'non abilitato' } };
        M.alg[arg.struttura] = { utente: arg.utente, tipo: arg.tipo, salvato: new Date().toISOString() }; M.segreti[arg.struttura] = { password: arg.password, wskey: arg.wskey }; scrivi(); return { data: true, error: null }; }
      if (nome === 'alloggiati_togli') { if (!membro) return { data: null, error: { code: '42501', message: 'non abilitato' } }; delete M.alg[arg.struttura]; delete M.segreti[arg.struttura]; scrivi(); return { data: true, error: null }; }
      if (nome === 'assistente_stato' && window.__astGuasto) return { data: null, error: { message: 'rete' } };
      if (nome === 'assistente_stato' && window.__astManca) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.assistente_stato without parameters in the schema cache' } };
      if (nome === 'assistente_stato') return { data: membro ? (M.astChiave ? { collegato: true, salvato: M.astQuando } : { collegato: false }) : null, error: null };
      if (nome === 'assistente_salva') { if (!membro) return { data: null, error: { code: '42501', message: 'non abilitato' } }; M.astChiave = arg.chiave; M.astQuando = new Date().toISOString(); scrivi(); return { data: true, error: null }; }
      if (nome === 'assistente_togli') { if (!membro) return { data: null, error: { code: '42501', message: 'non abilitato' } }; delete M.astChiave; delete M.astQuando; scrivi(); return { data: true, error: null }; }
      /* La chiave dell'email per gli ordini, come quella dell'assistente: __postaManca fa finta che la migrazione non ci sia, __postaGuasto che la lettura non riesca. */
      if (nome === 'posta_stato' && window.__postaGuasto) return { data: null, error: { message: 'rete' } };
      if (nome === 'posta_stato' && window.__postaManca) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.posta_stato without parameters in the schema cache' } };
      if (nome === 'posta_stato') return { data: membro ? (M.postaChiave ? { collegato: true, salvato: M.postaQuando } : { collegato: false }) : null, error: null };
      if (nome === 'posta_salva') { if (!membro) return { data: null, error: { code: '42501', message: 'non abilitato' } }; M.postaChiave = arg.chiave; M.postaQuando = new Date().toISOString(); scrivi(); return { data: true, error: null }; }
      if (nome === 'posta_togli') { if (!membro) return { data: null, error: { code: '42501', message: 'non abilitato' } }; delete M.postaChiave; delete M.postaQuando; scrivi(); return { data: true, error: null }; }
      return { data: null, error: { code: '42501', message: 'permission denied' } }; },
    channel: () => { const c = { on: (e, filtro, cb) => { ascolti.push(cb); return c; }, subscribe: cb => { window.__ricollega = () => cb && cb('SUBSCRIBED'); setTimeout(() => cb && cb('SUBSCRIBED'), 30); return c; } }; return c; },
    functions: { invoke: async (nome, opz) => { M = leggi(); const id = 'ic-booking-p1-D', oggi = new Date().toISOString(), c = (opz && opz.body) || {};
      M.chiamate.push('fn:' + nome + (c.a ? ':' + c.a : '')); scrivi(); await dopo(null);
      if (nome === 'assistente') {
        if (guasto()) return { data: null, error: { message: 'rete', context: { json: async () => { throw new Error('niente'); } } } };
        if (!M.astChiave) return { data: { ok: false, motivo: 'non-collegato' }, error: null };
        if (M.astChiave.includes('sbagliata')) return { data: { ok: false, motivo: 'chiave' }, error: null };
        if (c.a === 'prova') return { data: { ok: true, modello: 'claude-opus-5-5' }, error: null };
        if (c.a === 'bozza') { M.bozze = (M.bozze || []).concat([c]); scrivi(); if (window.__astAttesa) await new Promise(f => setTimeout(f, window.__astAttesa)); return { data: window.__astBozza || { ok: true, risposta: 'Bozza di prova per: ' + c.testo, controlla: false, motivo: '', lingua: 'it' }, error: null }; }
        return { data: { ok: false, motivo: 'richiesta' }, error: null };
      }
      if (nome === 'posta') {
        /* Fa quello che fa la funzione vera, senza mandare niente. __postaEsiti: le risposte da dare, una per chiamata (con _scrivi l'ordine
           viene segnato lo stesso: è l'email partita la cui risposta si è persa). __postaAttesa: millisecondi prima di rispondere. */
        if (window.__postaAttesa) await new Promise(f => setTimeout(f, window.__postaAttesa));
        M = leggi();
        if (guasto()) return { data: null, error: { message: 'rete', context: { json: async () => { throw new Error('niente'); } } } };
        M.postate = (M.postate || []).concat([c]); scrivi();
        const imp = k => ((M.docs.find(r => r.coll === 'impostazioni' && r.id === k) || {}).data || {}), p = imp('posta'), lav = imp('magazzino').lavanderia || {};
        const segna = () => { if (M.docs.some(r => r.coll === 'ordini' && r.id === c.id)) return null; const r = { coll: 'ordini', id: c.id, data: { tipo: 'biancheria', strutturaId: c.sid, creato: oggi, consegna: c.consegna, righe: c.righe, stato: 'inviato', posta: { id: 'email-finta-' + M.postate.length, quando: oggi } } };
          M.docs.push(r); scrivi(); if (!window.__postaZitto) ascolti.forEach(cb => cb({ eventType: 'INSERT', new: r, old: {} })); return r; };
        /* Come la funzione vera: un esito con un codice di errore (_stato: 400, 401, 500…) arriva alla pagina come errore, con il testo dentro. */
        const risposta = (r, stato) => stato && stato >= 300 ? { data: null, error: { name: 'FunctionsHttpError', context: { status: stato, json: async () => r } } } : { data: r, error: null };
        /* E controlla la richiesta come leggiOrdine: un ordine scritto male non arriva mai al servizio. */
        if (c.a === 'manda' && !(/^[A-Za-z0-9_-]{8,64}$/.test(String(c.id || '')) && /^[A-Za-z0-9_-]{1,80}$/.test(String(c.sid || '')) && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(c.consegna || ''))
            && Array.isArray(c.righe) && c.righe.length && c.righe.length <= 60 && c.righe.every(x => x && Number.isInteger(x.q) && x.q >= 1 && x.q <= 9999 && String(x.nome || '').trim() && /^[A-Za-z0-9_-]{1,120}$/.test(String(x.articoloId || '')))
            && typeof c.aggiunta === 'boolean')) return risposta({ ok: false, motivo: 'richiesta' }, 400);
        const coda = window.__postaEsiti;
        if (coda && coda.length) { const e = coda.shift(); if (e._scrivi && c.a === 'manda') segna(); if (e._guasto) window.__guasto = true; const r = { ...e }; delete r._scrivi; delete r._guasto; delete r._stato; return risposta(r, e._stato); }
        if (!M.postaChiave) return { data: { ok: false, motivo: 'non-collegato' }, error: null };
        if (c.a === 'prova') return { data: p.mittente && p.risposte ? { ok: true, a: p.risposte, da: p.mittente } : { ok: false, motivo: 'impostazioni', manca: p.mittente ? 'risposte' : 'mittente' }, error: null };
        if (c.a !== 'manda') return { data: { ok: false, motivo: 'richiesta' }, error: null };
        const gia = M.docs.find(r => r.coll === 'ordini' && r.id === c.id);
        if (gia) return { data: { ok: true, gia: true, ordine: gia.data }, error: null };
        const r = segna();
        return { data: { ok: true, ordine: r.data, segnato: true, a: lav.contatto, copia: p.risposte }, error: null };
      }
      if (nome === 'alloggiati') {
        /* Fa quello che fa la funzione vera, senza parlare con nessuno: __algEsito, se c'è, è la risposta del portale da simulare. */
        const cred = (M.alg || {})[c.struttura], seg = (M.segreti || {})[c.struttura];
        if (guasto()) return { data: null, error: { message: 'rete', context: { json: async () => { throw new Error('niente'); } } } };
        if (!cred) return { data: { ok: false, motivo: 'non-collegata' }, error: null };
        if (c.a === 'prova') return { data: seg.password === 'sbagliata' ? { ok: false, motivo: 'accesso', testo: 'Utente o password errati' } : { ok: true, utente: cred.utente, tipo: cred.tipo }, error: null };
        if (c.a === 'appartamenti') return { data: { ok: true, appartamenti: [{ id: 101, nome: 'Appartamento di prova, Via Finta 1' }, { id: 102, nome: 'Appartamento di prova, Via Finta 2' }] }, error: null };
        if (c.a !== 'invia') return { data: { ok: false, motivo: 'richiesta' }, error: null };
        M.inviate = (M.inviate || []).concat([c]); scrivi();
        if (window.__algEsito) return { data: window.__algEsito, error: null };
        const r = M.docs.find(x => x.coll === 'prenotazioni' && x.id === c.prenotazione);
        if (!r) return { data: { ok: false, motivo: 'prenotazione' }, error: null };
        if (r.data.schedineInviate) return { data: { ok: false, motivo: 'gia-inviata' }, error: null };
        r.data = { ...r.data, schedineInviate: oggi, alloggiati: { esito: 'ok', inviato: oggi, righe: c.righe.length }, ospiti: (r.data.ospiti || []).map(o => ({ ...o, docNumero: '' })) }; scrivi();
        return { data: { ok: true, inviato: true, valide: c.righe.length, segnata: true }, error: null };
      }
      M.docs = M.docs.filter(r => !(r.coll === 'stato')).concat([{ coll: 'stato', id: 'sync', data: { ultimo: oggi, esiti: { 'p1:booking': { ok: true, n: 1 } }, nuove: 1, annullate: 0, errori: 0 } }]);
      if (!M.docs.some(r => r.id === id)) M.docs.push({ coll: 'prenotazioni', id, data: { unitaId: 'p2', arrivo: '__DAL__', partenza: '__AL__', stato: 'confermata', canale: 'booking', referente: 'Occupata su Booking', adulti: 0, bambini: 0, totale: 0, pagato: false, note: '', ospiti: [], sync: { canale: 'booking', auto: true, daCompletare: true } } });
      scrivi(); return { data: { nuove: 1, annullate: 0, errori: 0 }, error: null }; } }
  };
  window.__finto = { conferma: email => { M = leggi(); M.utenti[email].confermato = true; scrivi(); }, togli: email => { M = leggi(); M.membri = M.membri.filter(x => x !== email); scrivi(); }, aggiungi: email => { M = leggi(); M.membri.push(email); scrivi(); }, membri: () => leggi().membri, docs: () => leggi().docs, chiamate: () => leggi().chiamate, alg: () => leggi().alg || {}, segreti: () => leggi().segreti || {}, astChiave: () => leggi().astChiave || '', postaChiave: () => leggi().postaChiave || '', postate: () => leggi().postate || [],
    postaMetti: chiave => { M = leggi(); if (chiave) { M.postaChiave = chiave; M.postaQuando = new Date().toISOString(); } else { delete M.postaChiave; delete M.postaQuando; } scrivi(); }, bozze: () => leggi().bozze || [], inviate: () => leggi().inviate || [],
    zitto: (r, togli) => { M = leggi(); M.docs = M.docs.filter(x => !(x.coll === r.coll && x.id === r.id)); if (!togli) M.docs.push(r); scrivi(); },   /* come remoto, ma senza l'avviso dal vivo: il dispositivo non lo sa */
    astMetti: chiave => { M = leggi(); if (chiave) { M.astChiave = chiave; M.astQuando = new Date().toISOString(); } else { delete M.astChiave; delete M.astQuando; } scrivi(); },
    remoto: (tipo, r) => { M = leggi(); M.docs = M.docs.filter(x => !(x.coll === r.coll && x.id === r.id)); if (tipo !== 'DELETE') M.docs.push(r); scrivi(); ascolti.forEach(cb => cb({ eventType: tipo, new: tipo === 'DELETE' ? {} : r, old: tipo === 'DELETE' ? { coll: r.coll, id: r.id } : {} })); } };
  window.__GESTIONALE_CONFIG = { url: 'https://prova.supabase.co', key: 'chiave-pubblica-di-prova' };
  window.supabase = { createClient: () => cli };
})();
"""


def finto_supabase(righe, dal, al):
    """Lo script da eseguire prima dell'app. righe: il contenuto iniziale di docs; dal, al: le date della prenotazione che la finta lettura dei portali aggiunge."""
    return FINTO_SUPABASE.replace('__RIGHE__', json.dumps(righe)).replace('__DAL__', dal).replace('__AL__', al)
