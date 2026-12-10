"""Prova dell'accesso e dei dati condivisi, con un finto Supabase in memoria: nessun contatto con il database vero.

Copre: accesso e registrazione, indirizzi non abilitati, dati che arrivano da un altro dispositivo, salvataggi
falliti, lettura dei portali, cadute di rete, password dimenticata, uscita.
Uso: python3 test/accesso.py   (prima: python3 build.py)
"""
import json, datetime
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, finto_supabase, Esito, ESITI, oggi
page_url = servi()
ESITI.mkdir(exist_ok=True)
t = oggi(); d = lambda n: (t + datetime.timedelta(days=n)).isoformat()
righe = [
 {'coll': 'strutture', 'id': 'pal', 'data': {'nome': 'Residenza di prova', 'tassa': 3.5, 'ordine': 1}},
 {'coll': 'unita', 'id': 'p1', 'data': {'nome': 'Camera 1', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 120, 'ordine': 1, 'attiva': True, 'icalBooking': 'https://ical.booking.com/v1/export?t=prova'}},
 {'coll': 'unita', 'id': 'p2', 'data': {'nome': 'Camera 2', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 160, 'ordine': 2, 'attiva': True}},
 {'coll': 'prenotazioni', 'id': 'a', 'data': {'unitaId': 'p1', 'arrivo': d(0), 'partenza': d(2), 'referente': 'PROVA Uno', 'adulti': 2, 'bambini': 0, 'canale': 'airbnb', 'totale': 300, 'stato': 'confermata', 'pagato': True, 'ospiti': []}},
 {'coll': 'impostazioni', 'id': 'generale', 'data': {'tassaMaxNotti': 0}},
 {'coll': 'tabelle', 'id': 'stati-0', 'data': {'tipo': 'stati', 'righe': ['222222222|ITALIA|']}},
]
mock = finto_supabase(righe, d(6), d(8))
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
    ok(pg.inner_text('.versione') == 'Versione 19', 'versione visibile')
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
    # magazzino: articoli e conteggi sono dati condivisi come tutti gli altri
    pg.goto(page_url + '#magazzino'); w(600)
    ok(pg.locator('.mg-vuoto').count() == 1 and pg.locator('.mg-riga').count() == 0, 'magazzino: senza articoli nel database parte dalla schermata vuota')
    articolo = {'nome': 'PROVA Lenzuolo', 'tipo': 'biancheria', 'ordine': 1, 'attivo': True, 'quanto': 1, 'per': 'ospite', 'minimo': 0, 'confezione': 1}
    remoto = lambda tipo, data: pg.evaluate("([t, d]) => window.__finto.remoto(t, { coll: 'articoli', id: 'art1', data: d })", [tipo, data])
    nel_db = lambda: pg.evaluate("(window.__finto.docs().find(r => r.coll === 'articoli' && r.id === 'art1') || {}).data || null")
    remoto('INSERT', articolo); w(400)
    ok(pg.locator('.mg-riga').count() == 1 and 'PROVA Lenzuolo' in pg.inner_text('.mg-riga') and 'Da contare' in pg.inner_text('.mg-riga'), 'magazzino: un articolo aggiunto da un altro dispositivo compare da solo')
    pg.click('[data-act=mag-conta]'); w(350); pg.fill('#mg-v', '12')
    remoto('UPDATE', dict(articolo, nome='PROVA Lenzuolo grande')); w(400)
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.input_value('#mg-v') == '12' and 'PROVA Lenzuolo grande' in pg.inner_text('.mg-riga'), 'magazzino: una modifica che arriva mentre si conta aggiorna la pagina sotto e lascia nel foglio quello che si sta scrivendo')
    pg.click('#mag-form [type=submit]'); w(600)
    a = nel_db() or {}
    ok(not pg.evaluate("document.querySelector('#dlg').open") and a.get('nome') == 'PROVA Lenzuolo grande' and (a.get('scorte') or {}).get('pal', {}).get('q') == 12 and a['scorte']['pal']['quando'] == d(0) and '12' in pg.inner_text('.mg-riga .mg-q'), 'magazzino: il conteggio arriva nel database senza cancellare la modifica fatta altrove', a)
    pg.reload(); w(900)
    ok(pg.inner_text('#titolo') == 'Magazzino' and pg.locator('.mg-riga').count() == 1 and '12' in pg.inner_text('.mg-riga .mg-q'), 'magazzino: riaprendo l\'app, articoli e conteggi si rileggono dal database')
    # salvataggio fallito: il foglio resta aperto con quello che c'era scritto
    pg.click('[data-act=mag-conta]'); w(350); pg.fill('#mg-v', '9')
    pg.evaluate('window.__guasto = true'); pg.click('#mag-form [type=submit]'); w(600)
    ok('Non sono riuscito a salvare' in pg.inner_text('#toast') and pg.evaluate("document.querySelector('#dlg').contains(document.querySelector('#toast'))") and pg.evaluate("document.querySelector('#dlg').open") and pg.input_value('#mg-v') == '9' and nel_db()['scorte']['pal']['q'] == 12,
       'magazzino, salvataggio fallito: lo dice dentro il foglio, che resta aperto con il numero scritto', pg.inner_text('#toast'))
    pg.evaluate('window.__guasto = false'); pg.click('#mag-form [type=submit]'); w(600)
    ok(not pg.evaluate("document.querySelector('#dlg').open") and nel_db()['scorte']['pal']['q'] == 9, 'magazzino: tornata la rete, lo stesso foglio salva')
    # gli ordini sono dati condivisi: quello che un altro dispositivo segna come ordinato o come arrivato qui non si raddoppia
    ordini_db = lambda: pg.evaluate("window.__finto.docs().filter(r => r.coll === 'ordini').map(r => ({ ...r.data, id: r.id }))")
    ordine = {'tipo': 'biancheria', 'strutturaId': 'pal', 'creato': d(0) + 'T08:00:00.000Z', 'consegna': d(1), 'stato': 'inviato', 'righe': [{'articoloId': 'art1', 'nome': 'PROVA Lenzuolo grande', 'q': 3}]}
    remoto_ordine = lambda tipo, data: pg.evaluate("([t, d]) => window.__finto.remoto(t, { coll: 'ordini', id: 'ord-altro', data: d })", [tipo, data])
    ok('c\'è già tutto' in pg.inner_text('.mg-ordine') and pg.locator('.mg-ordine .mg-v').count() == 0 and pg.locator('.mg-arrivo').count() == 0, 'magazzino: con lo scaffale pieno non c\'è niente da ordinare', pg.inner_text('.mg-ordine').replace('\n', ' | '))
    remoto('UPDATE', dict(articolo, nome='PROVA Lenzuolo grande', scorte={'pal': {'q': 1, 'quando': d(-1)}})); w(400)
    ok(' '.join(pg.inner_text('.mg-ordine .mg-v').split()) == 'PROVA Lenzuolo grande 3' and pg.inner_text('.mg-ordine [data-act=mag-ordine]') == 'Controlla e conferma', 'magazzino: un conteggio fatto da un altro dispositivo cambia la proposta per la lavanderia', pg.inner_text('.mg-ordine').replace('\n', ' | '))
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400)
    remoto_ordine('INSERT', ordine); w(400)
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.input_value('#mg-q-art1') == '3' and pg.locator('.mg-arrivo .mg-ord').count() == 1, 'magazzino: un ordine segnato altrove compare tra le cose in arrivo, anche a foglio aperto')
    pg.click('#mag-form [type=submit]'); w(600)
    ok('c\'è già un ordine' in pg.inner_text('#toast') and pg.evaluate("document.querySelector('#dlg').open") and len(ordini_db()) == 1, 'magazzino: se per quella consegna l\'ordine è già stato segnato altrove, il foglio lo dice e non ne aggiunge un secondo', pg.inner_text('#toast'))
    pg.keyboard.press('Escape'); w(400)
    # l'ordine viene segnato come arrivato da un altro dispositivo mentre qui il foglio "È arrivato" è aperto
    pg.click('[data-act=mag-arrivato]'); w(400)
    remoto_ordine('UPDATE', dict(ordine, stato='arrivato', arrivato=d(0), arrivatoOra=d(0) + 'T09:00:00.000Z')); w(400)
    pg.click('#mag-form [type=submit]'); w(700)
    db = ordini_db()
    ok('già arrivato' in pg.inner_text('#toast') and not pg.evaluate("document.querySelector('#dlg').open") and len(db) == 1 and db[0]['arrivatoOra'] == d(0) + 'T09:00:00.000Z' and ' '.join(pg.inner_text('.mg-riga .mg-q').split()).startswith('4 ')
       and pg.locator('.mg-arrivo').count() == 0, 'magazzino: un ordine già segnato come arrivato altrove non viene contato una seconda volta', pg.inner_text('#toast'))
    # un ordine segnato qui arriva nel database, e annullandolo sparisce anche da lì
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400)
    pg.click('[data-act=mag-piu]'); pg.click('[data-act=mag-piu]'); pg.click('#mag-form [type=submit]'); w(700)
    miei = [o for o in ordini_db() if o['stato'] == 'inviato']
    ok(len(miei) == 1 and miei[0]['tipo'] == 'biancheria' and miei[0]['strutturaId'] == 'pal' and miei[0]['righe'] == [{'articoloId': 'art1', 'nome': 'PROVA Lenzuolo grande', 'q': 2}] and pg.locator('.mg-arrivo .mg-ord').count() == 1, 'magazzino: l\'ordine segnato qui arriva nel database', miei)
    pg.evaluate('window.__guasto = true'); pg.click('[data-act=mag-arrivato]'); w(400); pg.click('#mag-form [type=submit]'); w(700)
    ok('Non sono riuscito a salvare' in pg.inner_text('#toast') and pg.evaluate("document.querySelector('#dlg').open") and [o for o in ordini_db() if o['stato'] == 'inviato'] == miei and pg.locator('.mg-arrivo .mg-ord').count() == 1,
       'magazzino, arrivo non salvato: lo dice, il foglio resta aperto e l\'ordine resta in arrivo', pg.inner_text('#toast'))
    pg.evaluate('window.__guasto = false'); pg.keyboard.press('Escape'); w(400)
    pg.click('[data-act=mag-annulla]'); w(500); pg.click('[data-act=mag-annulla]'); w(700)
    ok([o for o in ordini_db() if o['stato'] == 'inviato'] == [] and pg.locator('.mg-arrivo').count() == 0 and 'Ordine annullato' in pg.inner_text('#toast'), 'magazzino: un ordine annullato sparisce anche dal database')
    pg.evaluate("Promise.all(Object.keys(S.d.ordini).map(id => elimina('ordini', id)))"); w(600)   # il database torna senza ordini, per le prove che seguono
    ok(ordini_db() == [], 'magazzino: tolti gli ordini di prova, nel database non ne resta nessuno')
    # l'articolo viene eliminato altrove mentre qui lo si sta cambiando
    pg.click('.mg-nome'); w(350); pg.fill('#mg-minimo', '3')
    remoto('DELETE', None); w(400)
    pg.click('#mag-form [type=submit]'); w(600)
    ok('non c\'è più' in pg.inner_text('#toast') and not pg.evaluate("document.querySelector('#dlg').open") and nel_db() is None and pg.locator('.mg-vuoto').count() == 1, 'magazzino: un articolo eliminato altrove non torna in vita salvando il foglio rimasto aperto', pg.inner_text('#toast'))
    # gli articoli consigliati si salvano tutti insieme: devono arrivare tutti nel database
    articoli_db = lambda: pg.evaluate("window.__finto.docs().filter(r => r.coll === 'articoli').length")
    pg.click('[data-act=mag-consigliati]'); w(900)
    ok(articoli_db() == 16 and pg.locator('.mg-riga').count() == 16 and '16 articoli aggiunti' in pg.inner_text('#toast'), 'magazzino: gli articoli consigliati arrivano tutti nel database', articoli_db())
    pg.evaluate("Promise.all(Object.keys(S.d.articoli).map(id => elimina('articoli', id)))"); w(700)   # il database torna com'era, per le prove che seguono
    ok(articoli_db() == 0 and pg.locator('.mg-vuoto').count() == 1, 'magazzino: tolti gli articoli, nel database non ne resta nessuno', articoli_db())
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
    # cambio della password da dentro, senza email
    pg.fill('#pw-nuova', 'corta'); pg.click('[data-act=pw-cambia]'); w()
    ok('almeno 8' in pg.inner_text('#toast'), 'cambia password: rifiuta una password corta', pg.inner_text('#toast'))
    pg.fill('#pw-nuova', 'password-nuova-1'); pg.fill('#pw-conferma', 'password-nuova-2'); pg.click('[data-act=pw-cambia]'); w()
    ok('non sono uguali' in pg.inner_text('#toast'), 'cambia password: le due scritture devono essere uguali', pg.inner_text('#toast'))
    pg.evaluate("render()"); w(100)
    ok(pg.input_value('#pw-nuova') == 'password-nuova-1', 'cambia password: quello che si sta scrivendo resta se la pagina si ridisegna')
    vecchia = pg.evaluate("JSON.parse(localStorage.getItem('finto-supabase')).utenti['titolare@example.com'].password")
    pg.fill('#pw-conferma', 'password-nuova-1'); pg.click('[data-act=pw-cambia]'); w(400)
    nuova = pg.evaluate("JSON.parse(localStorage.getItem('finto-supabase')).utenti['titolare@example.com'].password")
    ok('Password cambiata' in pg.inner_text('#toast') and nuova == 'password-nuova-1' and pg.input_value('#pw-nuova') == '' and pg.evaluate("ui.pw.a") == '', 'cambia password: salvata, campi svuotati', nuova)
    pg.fill('#pw-nuova', vecchia); pg.fill('#pw-conferma', vecchia); pg.click('[data-act=pw-cambia]'); w(400)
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
