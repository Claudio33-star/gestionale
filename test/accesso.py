"""Prova dell'accesso e dei dati condivisi, con un finto Supabase in memoria: nessun contatto con il database vero.

Copre: accesso e registrazione, indirizzi non abilitati, dati che arrivano da un altro dispositivo, salvataggi
falliti, lettura dei portali, cadute di rete, password dimenticata, uscita.
Uso: python3 test/accesso.py   (prima: python3 build.py)
"""
import json, datetime
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, Esito, ESITI
page_url = servi()
ESITI.mkdir(exist_ok=True)
t = datetime.date.today(); d = lambda n: (t + datetime.timedelta(days=n)).isoformat()
righe = [
 {'coll': 'strutture', 'id': 'pal', 'data': {'nome': 'Residenza di prova', 'tassa': 3.5, 'ordine': 1}},
 {'coll': 'unita', 'id': 'p1', 'data': {'nome': 'Camera 1', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 120, 'ordine': 1, 'attiva': True, 'icalBooking': 'https://ical.booking.com/v1/export?t=prova'}},
 {'coll': 'unita', 'id': 'p2', 'data': {'nome': 'Camera 2', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 160, 'ordine': 2, 'attiva': True}},
 {'coll': 'prenotazioni', 'id': 'a', 'data': {'unitaId': 'p1', 'arrivo': d(0), 'partenza': d(2), 'referente': 'PROVA Uno', 'adulti': 2, 'bambini': 0, 'canale': 'airbnb', 'totale': 300, 'stato': 'confermata', 'pagato': True, 'ospiti': []}},
 {'coll': 'impostazioni', 'id': 'generale', 'data': {'tassaMaxNotti': 0}},
 {'coll': 'tabelle', 'id': 'stati-0', 'data': {'tipo': 'stati', 'righe': ['222222222|ITALIA|']}},
]
mock = """
(() => {
  const K = 'finto-supabase', leggi = () => JSON.parse(localStorage.getItem(K) || 'null') || { utenti: {}, membri: ['titolare@example.com'], docs: %s, sessione: null, chiamate: [] };
  let M = leggi(); const scrivi = () => localStorage.setItem(K, JSON.stringify(M));
  const ascolti = [], auth = [];
  const guasto = () => window.__guasto || localStorage.getItem('finto-guasto') === '1';
  const dopo = v => new Promise(r => setTimeout(() => r(v), 25));
  const q = (tab) => { const f = []; let op = 'select', riga = null, da = 0, a = 1e9;
    const esegui = () => { M = leggi(); M.chiamate.push(tab + ':' + op); scrivi();
      if (!M.sessione) return { data: null, error: { code: '42501', message: 'permission denied for table docs' } };
      const membro = M.membri.includes(M.sessione.user.email);
      if (tab !== 'docs') return { data: null, error: { code: 'PGRST205', message: 'tabella sconosciuta' } };
      if (!membro) return op === 'select' ? { data: [], error: null, count: 0 } : { error: { code: '42501', message: 'row-level security' } };
      if (guasto()) return op === 'select' ? { data: null, error: { message: 'rete' } } : { error: { message: 'rete' } };
      if (op === 'select') { const tutte = M.docs.filter(r => f.every(x => x(r))).sort((x, y) => (x.coll + '|' + x.id < y.coll + '|' + y.id ? -1 : 1)); return { data: tutte.slice(da, Math.min(a + 1, da + 3)).map(r => JSON.parse(JSON.stringify(r))), error: null, count: tutte.length }; }
      if (op === 'upsert') { M.docs = M.docs.filter(r => !(r.coll === riga.coll && r.id === riga.id)).concat([JSON.parse(JSON.stringify(riga))]); scrivi(); return { error: null }; }
      if (op === 'delete') { M.docs = M.docs.filter(r => !f.every(x => x(r))); scrivi(); return { error: null }; }
    };
    const o = { select: () => o, limit: () => o, order: () => o, range: (x, y) => { da = x; a = y; return o; }, neq: (c, v) => { f.push(r => r[c] !== v); return o; }, eq: (c, v) => { f.push(r => r[c] === v); return o; },
      upsert: r => { op = 'upsert'; riga = r; return o; }, delete: () => { op = 'delete'; return o; }, then: (ok, ko) => dopo(null).then(() => esegui()).then(ok, ko) };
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
    rpc: async nome => { M = leggi(); M.chiamate.push('rpc:' + nome); scrivi(); await dopo(null);
      if (guasto()) return { data: null, error: { message: 'rete' } };
      if (!M.sessione) return { data: null, error: { code: '42501', message: 'permission denied for function ' + nome } };
      return nome === 'e_membro' ? { data: M.membri.includes(M.sessione.user.email), error: null } : { data: null, error: { code: '42501', message: 'permission denied' } }; },
    channel: () => { const c = { on: (e, filtro, cb) => { ascolti.push(cb); return c; }, subscribe: cb => { window.__ricollega = () => cb && cb('SUBSCRIBED'); setTimeout(() => cb && cb('SUBSCRIBED'), 30); return c; } }; return c; },
    functions: { invoke: async (nome) => { M = leggi(); const id = 'ic-booking-p1-D', oggi = new Date().toISOString();
      M.docs = M.docs.filter(r => !(r.coll === 'stato')).concat([{ coll: 'stato', id: 'sync', data: { ultimo: oggi, esiti: { 'p1:booking': { ok: true, n: 1 } }, nuove: 1, annullate: 0, errori: 0 } }]);
      if (!M.docs.some(r => r.id === id)) M.docs.push({ coll: 'prenotazioni', id, data: { unitaId: 'p2', arrivo: '%s', partenza: '%s', stato: 'confermata', canale: 'booking', referente: 'Occupata su Booking', adulti: 0, bambini: 0, totale: 0, pagato: false, note: '', ospiti: [], sync: { canale: 'booking', auto: true, daCompletare: true } } });
      scrivi(); return { data: { nuove: 1, annullate: 0, errori: 0 }, error: null }; } }
  };
  window.__finto = { conferma: email => { M = leggi(); M.utenti[email].confermato = true; scrivi(); }, togli: email => { M = leggi(); M.membri = M.membri.filter(x => x !== email); scrivi(); }, aggiungi: email => { M = leggi(); M.membri.push(email); scrivi(); }, membri: () => leggi().membri, docs: () => leggi().docs, chiamate: () => leggi().chiamate,
    remoto: (tipo, r) => { M = leggi(); M.docs = M.docs.filter(x => !(x.coll === r.coll && x.id === r.id)); if (tipo !== 'DELETE') M.docs.push(r); scrivi(); ascolti.forEach(cb => cb({ eventType: tipo, new: tipo === 'DELETE' ? {} : r, old: tipo === 'DELETE' ? { coll: r.coll, id: r.id } : {} })); } };
  window.__GESTIONALE_CONFIG = { url: 'https://prova.supabase.co', key: 'chiave-pubblica-di-prova' };
  window.supabase = { createClient: () => cli };
})();
""" % (json.dumps(righe), d(6), d(8))
E = Esito(); ok = E.ok
with sync_playwright() as p:
    b = apri_browser(p)
    pg = nuova_pagina(b, E, prima=(mock,))
    w = lambda ms=300: pg.wait_for_timeout(ms)
    pg.goto(page_url); w(700)
    ok(pg.is_visible('#accesso') and pg.is_visible('#acc-email'), 'apertura: chiede email e password')
    pg.screenshot(path=str(ESITI / 'accesso.png'))
    pg.fill('#acc-email', 'titolare@example.com'); pg.fill('#acc-pass', 'sbagliata1'); pg.click('#acc-entra'); w()
    ok('non corretti' in pg.inner_text('#acc-msg'), 'accesso sbagliato: lo dice', pg.inner_text('#acc-msg'))
    pg.fill('#acc-pass', 'corta'); pg.click('[data-act=acc-crea]'); w()
    ok('almeno 8' in pg.inner_text('#acc-msg'), 'password corta: rifiutata')
    pg.fill('#acc-pass', 'password-di-prova'); pg.click('[data-act=acc-crea]'); w()
    ok('email di conferma' in pg.inner_text('#acc-msg'), 'prima volta: manda la conferma', pg.inner_text('#acc-msg'))
    pg.click('#acc-entra'); w()
    ok('conferma' in pg.inner_text('#acc-msg').lower(), 'senza conferma non entra', pg.inner_text('#acc-msg'))
    pg.evaluate("window.__finto.conferma('titolare@example.com')")
    pg.click('#acc-entra'); w(900)
    ok(not pg.is_visible('#accesso') and pg.locator('.hero').count() == 1 and pg.locator('.cam').count() == 2, 'dopo la conferma entra e vede i dati', pg.locator('.cam').count())
    ch = pg.evaluate('window.__finto.chiamate()')
    ok(ch.count('rpc:e_membro') == 1 and ch.count('docs:select') == 2, 'ingresso: chiede se è abilitato e legge tutte le righe a pagine', ch)
    ok(pg.evaluate("typeof T !== 'undefined' && T.stati.length === 1"), 'tabelle dei codici caricate')
    ok(pg.locator('#vista .avviso').count() == 0 and 'sincronizzati' in pg.inner_text('#rail-foot'), 'stato: dati sincronizzati', pg.inner_text('#rail-foot').replace('\n', ' | '))
    ok(pg.inner_text('.versione') == 'Versione 11', 'versione visibile')
    pg.screenshot(path=str(ESITI / 'oggi.png'))
    # scrittura
    pg.click('.barra [data-act=nuova]'); w()
    pg.keyboard.type('PROVA Nuova'); pg.select_option('#b-unita', 'p2'); pg.click('#dlg-form button[type=submit]'); w(500)
    ok(pg.evaluate("window.__finto.docs().some(r => r.coll === 'prenotazioni' && r.data.referente === 'PROVA Nuova')"), 'nuova prenotazione: scritta nel database')
    # modifica arrivata da un altro dispositivo
    pg.goto(page_url + '#prenotazioni'); w(700)
    n = pg.locator('#pren-body .pr').count()
    pg.evaluate("window.__finto.remoto('INSERT', { coll: 'prenotazioni', id: 'altro', data: { unitaId: 'p1', arrivo: '%s', partenza: '%s', referente: 'PROVA Altro Dispositivo', adulti: 2, bambini: 0, canale: 'diretto', totale: 100, stato: 'confermata', pagato: false, ospiti: [] } })" % (d(10), d(12))); w(400)
    ok(pg.locator('#pren-body .pr').count() == n + 1 and 'PROVA Altro Dispositivo' in pg.inner_text('#pren-body'), 'modifica da un altro dispositivo: compare da sola')
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'prenotazioni', id: 'altro' })"); w(400)
    ok(pg.locator('#pren-body .pr').count() == n, 'cancellazione da un altro dispositivo: sparisce da sola')
    # scrittura fallita: torna com'era e lo dice
    pg.goto(page_url + '#pulizie'); w(600)
    pg.reload(); w(900)
    ok(not pg.is_visible('#accesso') and pg.inner_text('#titolo') == 'Pulizie', 'riapertura: resta dentro senza chiedere di nuovo la password')
    pg.goto(page_url + '#prezzi'); w(600)
    pg.evaluate('window.__guasto = true')
    pg.fill('[data-edit="unita:p2:prezzoBase"]', '999'); pg.keyboard.press('Tab'); w(500)
    ok('Non sono riuscito a salvare' in pg.inner_text('#toast') and pg.input_value('[data-edit="unita:p2:prezzoBase"]') == '160', 'salvataggio fallito: avvisa e rimette il valore di prima', pg.input_value('[data-edit="unita:p2:prezzoBase"]'))
    pg.evaluate('window.__guasto = false')
    # portali
    pg.goto(page_url + '#impostazioni'); w(600)
    ok('ogni 15 minuti' in pg.inner_text('.card >> nth=0') and pg.locator('[data-act=installa]').count() == 0, 'portali: lettura automatica spiegata, nessun pulsante di Claude')
    pg.click('[data-act=sync-ora]'); w(700)
    ok('Portali letti' in pg.inner_text('#toast') and 'Portali letti' in pg.inner_text('#rail-foot') and pg.evaluate("window.__finto.docs().filter(r => r.coll === 'prenotazioni').length") == 3, 'leggi i portali adesso: nuova prenotazione e ora aggiornata', pg.inner_text('#toast'))
    ok('Sei entrato come titolare@example.com' in pg.inner_text('#vista') and pg.locator('[data-act=esci]').count() == 1, 'impostazioni: mostra con quale email sei entrato')
    pg.screenshot(path=str(ESITI / 'impostazioni.png'))
    # uscita
    pg.click('[data-act=esci]'); w(500)
    ok(pg.is_visible('#accesso') and pg.evaluate("document.querySelectorAll('.cam, .pr, .bar').length") == 0, 'uscita: torna all\'accesso e toglie i dati dallo schermo')
    # chi ha già una password e prova a crearne un'altra
    pg.fill('#acc-email', 'titolare@example.com'); pg.fill('#acc-pass', 'un-altra-password'); pg.click('[data-act=acc-crea]'); w()
    ok('ha già una password' in pg.inner_text('#acc-msg'), 'crea la password due volte: spiega che esiste già', pg.inner_text('#acc-msg'))
    # indirizzo non abilitato: non può nemmeno registrarsi
    pg.fill('#acc-email', 'estraneo@example.com'); pg.fill('#acc-pass', 'password-estranea'); pg.click('[data-act=acc-crea]'); w()
    ok(pg.is_visible('#accesso') and 'non è abilitato' in pg.inner_text('#acc-msg'), 'indirizzo fuori elenco: non può registrarsi', pg.inner_text('#acc-msg'))
    # indirizzo tolto dall'elenco dopo la registrazione: resta fuori e non vede dati
    pg.evaluate("window.__finto.togli('titolare@example.com')")
    pg.fill('#acc-email', 'titolare@example.com'); pg.fill('#acc-pass', 'password-di-prova'); pg.click('#acc-entra'); w(900)
    ok(pg.is_visible('#accesso') and 'non è abilitato' in pg.inner_text('#acc-msg') and pg.evaluate("document.querySelectorAll('.cam, .pr, .bar').length") == 0, 'indirizzo tolto dall\'elenco: resta fuori', pg.inner_text('#acc-msg'))
    pg.evaluate("window.__finto.aggiungi('titolare@example.com')")
    # senza rete all'apertura: l'accesso resta valido e riparte da solo
    pg.fill('#acc-pass', 'password-di-prova'); pg.click('#acc-entra'); w(900)
    ok(not pg.is_visible('#accesso'), 'rientra dopo essere stato rimesso in elenco')
    pg.evaluate("localStorage.setItem('finto-guasto', '1')"); pg.reload(); w(900)
    ok(pg.is_visible('#accesso') and 'riprovo da solo' in pg.inner_text('#acc-msg'), 'apertura senza rete: lo dice e aspetta', pg.inner_text('#acc-msg'))
    pg.evaluate("localStorage.removeItem('finto-guasto')"); pg.evaluate("window.dispatchEvent(new Event('online'))"); w(1200)
    pg.evaluate("location.hash = '#oggi'"); w(400)
    ok(not pg.is_visible('#accesso') and pg.locator('.cam').count() == 2, 'torna la rete: entra da solo senza chiedere la password', pg.locator('.cam').count())
    # collegamento dal vivo caduto e ripartito: rilegge i dati
    pg.evaluate("(() => { const k = 'finto-supabase', m = JSON.parse(localStorage.getItem(k)); m.docs.push({ coll: 'unita', id: 'p3', data: { nome: 'Camera 3', strutturaId: 'pal', posti: 2, prezzoBase: 90, ordine: 3, attiva: true } }); localStorage.setItem(k, JSON.stringify(m)); })()")
    pg.evaluate('window.__ricollega()'); w(900)
    ok(pg.locator('.cam').count() == 3, 'collegamento dal vivo ripartito: rilegge e mostra le novità', pg.locator('.cam').count())
    # password dimenticata: il link dell'email apre l'app sulla scelta della nuova password
    pg.click('[data-act=esci]') if pg.locator('[data-act=esci]').count() else pg.evaluate("esci()"); w(500)
    pg.fill('#acc-email', 'titolare@example.com'); pg.click('[data-act=acc-reset]'); w()
    ok('email' in pg.inner_text('#acc-msg') and 'Apri il link' in pg.inner_text('#acc-testo') and pg.is_visible('#acc-link') and not pg.is_visible('#acc-pass') and not pg.is_visible('#acc-email') and pg.inner_text('#acc-entra') == 'Continua', 'password dimenticata: dice di aprire il link e offre dove incollare l\'indirizzo se la pagina non si carica', pg.inner_text('#acc-testo'))
    # il link porta su una pagina che non si carica: si incolla il suo indirizzo
    pg.click('#acc-entra'); w(200)
    ok('Incolla qui' in pg.inner_text('#acc-msg'), 'indirizzo incollato: vuoto, lo chiede', pg.inner_text('#acc-msg'))
    pg.fill('#acc-link', 'una cosa a caso'); pg.click('#acc-entra'); w(200)
    ok('Non riconosco' in pg.inner_text('#acc-msg') and pg.is_visible('#acc-link'), 'indirizzo incollato: se non è quello giusto lo dice', pg.inner_text('#acc-msg'))
    pg.fill('#acc-link', 'http://localhost:3000/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); pg.click('#acc-entra'); w(200)
    ok('già stato usato o è scaduto' in pg.inner_text('#acc-msg') and pg.input_value('#acc-link') == '', 'indirizzo incollato: un link già usato viene detto, e il campo si svuota', pg.inner_text('#acc-msg'))
    pg.fill('#acc-link', 'localhost:3000/#access_token=chiave-sbagliata&expires_in=3600&refresh_token=rinnovo-finto&token_type=bearer&type=recovery'); pg.click('#acc-entra'); w(300)
    ok('già stato usato o è scaduto' in pg.inner_text('#acc-msg') and pg.is_visible('#accesso') and pg.evaluate("document.querySelectorAll('.cam, .pr, .bar').length") == 0, 'indirizzo incollato: chiavi non valide, resta fuori', pg.inner_text('#acc-msg'))
    pg.click('[data-act=acc-indietro]'); w(200)
    ok(pg.is_visible('#acc-email') and pg.is_visible('#acc-pass') and not pg.is_visible('#acc-link') and pg.inner_text('#acc-entra') == 'Entra' and pg.input_value('#acc-email') == 'titolare@example.com', 'torna all\'accesso: di nuovo email e password, con l\'email già scritta')
    pg.click('[data-act=acc-link]'); w(200)
    pg.fill('#acc-link', ' http://localhost:3000/#access_token=chiave-finta&expires_at=1&expires_in=3600&refresh_token=rinnovo-finto&token_type=bearer&type=recovery '); pg.click('#acc-entra'); w(500)
    ok(pg.is_visible('#accesso') and 'nuova password' in pg.inner_text('#acc-testo') and not pg.is_visible('#acc-link') and pg.evaluate("document.querySelectorAll('.cam, .pr, .bar').length") == 0 and 'chiave-finta' not in pg.content(), 'indirizzo della pagina non caricata: porta a scegliere la nuova password, senza mostrare i dati e senza conservare le chiavi', pg.inner_text('#acc-testo'))
    pg.fill('#acc-pass', 'password-incollata-1'); pg.click('#acc-entra'); w(1000)
    ok(not pg.is_visible('#accesso') and pg.locator('.hero').count() == 1, 'nuova password dopo l\'indirizzo incollato: entra nell\'app')
    pg.evaluate("esci()"); w(500)
    pg.fill('#acc-email', 'titolare@example.com'); pg.fill('#acc-pass', 'password-incollata-1'); pg.click('#acc-entra'); w(900)
    ok(not pg.is_visible('#accesso'), 'la password scelta così funziona')
    pg.evaluate("esci()"); w(500)
    pg.click('[data-act=acc-link]'); w(200)
    pg.fill('#acc-link', 'https://prova.supabase.co/auth/v1/verify?token=gettone-finto&type=recovery&redirect_to=http://localhost:3000'); pg.click('#acc-entra'); w(500)
    ok(pg.is_visible('#accesso') and 'nuova password' in pg.inner_text('#acc-testo') and pg.evaluate("document.querySelectorAll('.cam, .pr, .bar').length") == 0, 'link dell\'email incollato senza aprirlo: porta anche lui alla nuova password', pg.inner_text('#acc-testo'))
    pg.evaluate("esci()"); w(500)
    pg.fill('#acc-email', 'titolare@example.com'); pg.click('[data-act=acc-reset]'); w()
    pg.goto(page_url.replace('index.html', 'index.html?r=1') + '#access_token=finto&type=recovery'); w(900)
    ok(pg.is_visible('#accesso') and 'nuova password' in pg.inner_text('#acc-testo') and not pg.is_visible('#acc-email') and pg.evaluate("document.querySelectorAll('.cam, .pr, .bar').length") == 0, 'link di recupero: chiede la nuova password prima di mostrare i dati', pg.inner_text('#acc-testo'))
    pg.fill('#acc-pass', 'nuova-password-1'); pg.click('#acc-entra'); w(1000)
    ok(not pg.is_visible('#accesso') and pg.locator('.hero').count() == 1, 'nuova password salvata: entra nell\'app')
    pg.evaluate("esci()"); w(500)
    pg.fill('#acc-email', 'titolare@example.com'); pg.fill('#acc-pass', 'password-di-prova'); pg.click('#acc-entra'); w(400)
    ok('non corretti' in pg.inner_text('#acc-msg'), 'la password vecchia non vale più')
    pg.fill('#acc-pass', 'nuova-password-1'); pg.click('#acc-entra'); w(900)
    ok(not pg.is_visible('#accesso'), 'la password nuova funziona')
    pg.close()
    # telefono
    pg = nuova_pagina(b, E, 390, 844, prima=(mock,))
    pg.goto(page_url); pg.wait_for_timeout(700)
    pg.screenshot(path=str(ESITI / 'accesso-tel.png'))
    r = pg.evaluate("(() => { const f = document.querySelector('.acc').getBoundingClientRect(); return [Math.round(f.left), Math.round(f.right), innerWidth, document.documentElement.scrollWidth > innerWidth]; })()")
    ok(r[0] >= 16 and r[1] <= r[2] - 16 and not r[3], 'telefono: la scheda di accesso sta nello schermo', r)
    b.close()
E.chiudi()
