"""Prova dell'assistente per gli ospiti, nel browser, senza toccare né il database né il servizio di intelligenza artificiale veri.

Prima parte: la pagina pubblica della chat (docs/chat.html), con una finta funzione del server al posto di quella vera.
Seconda parte: il gestionale con un finto Supabase: la chiave del servizio, il link della chat, le conversazioni da rileggere,
la bozza di una risposta scritta dall'assistente.
Uso: python3 test/assistente.py   (prima: python3 build.py)
"""
import json, datetime
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, finto_supabase, Esito, ESITI, RADICE, oggi
ESITI.mkdir(exist_ok=True)
app_url = servi()
chat_url = app_url.replace('index.html', 'chat.html')
t = oggi(); d = lambda n: (t + datetime.timedelta(days=n)).isoformat()
conf = json.loads((RADICE / 'config.json').read_text(encoding='utf-8'))
FUNZIONE = conf['url'].rstrip('/') + '/functions/v1/assistente'
CODICE = 'AbCdEfGhJkLmNpQrStUvWxYz23456789'
E = Esito(); ok = E.ok

# ---------- La pagina della chat ----------
srv = {'attivo': True, 'chiedi': 'ok', 'risposta': 'Il check-in è dalle 15:00 alle 20:00.', 'persona': False, 'rete': True, 'ricevute': [], 'fuori': [], 'telefono': '+39 045 000000', 'titolare': 'Prova S.r.l.', 'email': 'privacy@example.com'}
def finta_funzione(route):
    """Risponde come la funzione "assistente" del server, secondo quello che la prova ha deciso in srv."""
    if not srv['rete']:
        route.abort(); return
    corpo = json.loads(route.request.post_data or '{}'); srv['ricevute'].append((corpo, dict(route.request.headers)))
    a, stato, contatti = corpo.get('a'), 200, {'struttura': 'Residenza di prova', 'firma': 'Lo staff di prova', 'telefono': srv['telefono']}
    if corpo.get('c') != CODICE: stato, out = 404, {'ok': False, 'motivo': 'non-valido'}
    elif a == 'apri': out = dict(contatti, ok=True, attivo=srv['attivo'], titolare=srv['titolare'] or contatti['struttura'], email=srv['email'])
    elif a == 'chiedi':
        m = srv['chiedi']
        if m == 'ok': out = {'ok': True, 'risposta': srv['risposta'], 'persona': srv['persona']}
        else: stato, out = {'troppe': 429, 'pieno': 429, 'lunga': 429, 'spento': 503, 'servizio': 502}[m], dict(contatti, ok=False, motivo=m)
    else: stato, out = 400, {'ok': False, 'motivo': 'richiesta'}
    route.fulfill(status=stato, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}, body=json.dumps(out))

def instrada(pg):
    # Niente esce verso internet: tutto fermato, tranne il server locale; la funzione del server è finta.
    def tutto(r):
        if r.request.url.startswith('http://127.0.0.1:'): r.continue_()
        else: srv['fuori'].append(r.request.url); r.abort()
    pg.route('**/*', tutto)
    pg.route(FUNZIONE, finta_funzione)
    E.ascolta(pg, anche=('status of 4', 'status of 5'))
    return pg

def pagina_chat(browser, larghezza=390, altezza=844, lingua='it-IT', tocco=True):
    return instrada(browser.new_page(viewport={'width': larghezza, 'height': altezza}, locale=lingua, timezone_id='Europe/Rome', has_touch=tocco, is_mobile=tocco))

with sync_playwright() as p:
    b = apri_browser(p)
    pg = pagina_chat(b); w = lambda ms=300: pg.wait_for_timeout(ms)
    testo = lambda sel='#pagina': ' '.join(pg.inner_text(sel).split())
    bolle = lambda: pg.locator('#msg .m').evaluate_all("l => l.map(x => (x.classList.contains('o') ? 'o:' : x.classList.contains('err') ? 'e:' : 'a:') + x.firstChild.textContent)")
    chieste = lambda: [c for c, _ in srv['ricevute'] if c.get('a') == 'chiedi']

    # link senza codice, o con un codice che non può essere vero: non chiede niente al server
    pg.goto(chat_url); w(400)
    ok('Questo link non è valido' in testo() and not srv['ricevute'] and not pg.is_visible('#fondo'), 'senza codice: il link non è valido, e il server non viene nemmeno chiamato', testo()[:90])
    pg.goto(chat_url + '#troppo-corto'); w(400)
    ok('Questo link non è valido' in testo() and not srv['ricevute'], 'un codice malformato non arriva al server')
    pg.goto(chat_url + '#' + 'Z' * 32); w(500)
    ok('Questo link non è valido' in testo() and len(srv['ricevute']) == 1 and not pg.is_visible('#fondo'), 'un codice che il server non conosce: link non valido', testo()[:90])

    # il link giusto: si vede di chi è l'assistente, il saluto, le domande pronte, la nota che dice che è automatico
    srv['ricevute'].clear()
    pg.goto(chat_url + '#' + CODICE); w(600)
    intest = srv['ricevute'][0][1]
    ok(pg.inner_text('#str') == 'Residenza di prova' and 'Assistente, risponde a ogni ora' in pg.inner_text('#sotto') and bolle() == ["a:Ciao! Sono l'assistente di Residenza di prova. Chiedimi quello che vuoi sul soggiorno: orari, come arrivare, parcheggio, Wi-Fi."]
       and pg.locator('.chip').count() == 4 and pg.is_visible('#t') and pg.is_disabled('#invia'), 'chat: nome della struttura, saluto, quattro domande pronte', bolle())
    ok('assistente automatico (intelligenza artificiale)' in pg.inner_text('#nota') and 'Lo staff di prova' in pg.inner_text('#nota') and 'numeri di carta' in pg.inner_text('#nota'), 'chat: la nota dice che è un assistente automatico e a chi chiedere conferma', pg.inner_text('#nota'))
    ok(srv['ricevute'][0][0] == {'a': 'apri', 'c': CODICE} and intest.get('apikey') == conf['key'] and 'authorization' not in intest and not srv['fuori'], 'chat: una sola richiesta, alla funzione del server, con la chiave pubblica e senza accessi', srv['ricevute'][0][0])
    csp = pg.get_attribute('meta[http-equiv="Content-Security-Policy"]', 'content')
    ok("default-src 'none'" in csp and conf['url'].split('//')[1] in csp and pg.locator('script[src], link[rel=stylesheet], img[src^=http]').count() == 0, 'chat: la pagina non carica niente da altri siti')
    pg.screenshot(path=str(ESITI / 'chat-tel.png'))
    # la nota sulla privacy: chi tratta i dati, chi scrive le risposte, a chi rivolgersi
    pg.click('#privacy-apri'); w(400)
    nota = ' '.join(pg.inner_text('#privacy').split())
    ok(pg.evaluate("document.querySelector('#privacy').open") and 'Prova S.r.l. Contatto: privacy@example.com.' in nota and 'Anthropic' in nota and 'intelligenza artificiale' in nota and 'garanteprivacy.it' in nota and pg.locator('#privacy-b h3').count() == 4,
       'chat: la nota sulla privacy dice chi tratta i dati, che risponde un\'intelligenza artificiale e a chi rivolgersi', nota[:140])
    ok('{' not in nota and '}' not in nota and '..' not in nota and 'undefined' not in nota, 'chat: nella nota sulla privacy non resta nessun segnaposto, e un nome che finisce con il punto non ne prende due', nota[:140])
    pg.screenshot(path=str(ESITI / 'chat-privacy-tel.png'))
    pg.click('#privacy-chiudi'); w(300)
    ok(not pg.evaluate("document.querySelector('#privacy').open"), 'chat: la nota sulla privacy si chiude')

    # una domanda pronta: parte, arriva la risposta
    pg.click('.chip >> nth=0'); w(500)
    c = chieste()[0]
    ok(bolle()[1:] == ['o:A che ora è il check-in?', 'a:Il check-in è dalle 15:00 alle 20:00.'] and c['testo'] == 'A che ora è il check-in?' and c['c'] == CODICE and len(c['conv']) == 24 and c['conv'].isalnum()
       and not pg.is_visible('#chips') and pg.is_visible('#nuova') and pg.locator('.puntini').count() == 0, 'chat: la domanda parte con il numero della conversazione e la risposta compare', bolle()[1:])
    # una domanda scritta, mandata con Invio; la risposta rimanda a una persona: compare il numero da chiamare
    srv['risposta'], srv['persona'] = 'Lo chiedo a chi gestisce la casa. Come ti chiami?', True
    pg.fill('#t', 'Posso lasciare la camera alle 14?'); ok(pg.is_enabled('#invia'), 'chat: scrivendo, il pulsante per inviare si accende')
    pg.press('#t', 'Enter'); w(500)
    tel = pg.locator('.persona .tel')
    ok(bolle()[-1] == 'a:Lo chiedo a chi gestisce la casa. Come ti chiami?' and chieste()[1]['conv'] == c['conv'] and pg.input_value('#t') == '' and tel.count() == 1 and tel.get_attribute('href') == 'tel:+39045000000' and 'Chiama +39 045 000000' in tel.inner_text(),
       'chat: quando serve una persona, sotto la risposta c\'è il numero da chiamare', [bolle()[-1], tel.count()])
    pg.screenshot(path=str(ESITI / 'chat-persona-tel.png'))
    # quello che arriva dal server è sempre testo, mai codice
    srv['risposta'], srv['persona'] = 'Ecco <img src=x onerror="window.__colpito=1"> <b>fatto</b>', False
    pg.fill('#t', '<script>window.__colpito=2</script>'); pg.click('#invia'); w(500)
    ok(pg.evaluate('window.__colpito') is None and pg.locator('#msg img, #msg b, #msg script').count() == 0 and bolle()[-1].startswith('a:Ecco <img') and bolle()[-2] == 'o:<script>window.__colpito=2</script>', 'chat: domande e risposte finiscono nella pagina come testo')
    # riaprendo il link la conversazione c'è ancora, con lo stesso numero
    pg.reload(); w(600)
    ok(len(bolle()) == 7 and bolle()[1] == 'o:A che ora è il check-in?' and pg.locator('.persona .tel').count() == 1 and not pg.is_visible('#chips'), 'chat: riaprendo il link si ritrova la conversazione', len(bolle()))
    srv['risposta'] = 'Certo.'
    pg.fill('#t', 'Grazie'); pg.click('#invia'); w(500)
    ok(chieste()[-1]['conv'] == c['conv'], 'chat: dopo aver riaperto il link la conversazione continua con lo stesso numero')
    # "Ricomincia": conversazione nuova
    pg.click('#nuova'); w(300)
    ok(len(bolle()) == 1 and pg.is_visible('#chips') and not pg.is_visible('#nuova'), 'chat: «Ricomincia» svuota la conversazione')
    pg.fill('#t', 'Di nuovo'); pg.click('#invia'); w(500)
    ok(chieste()[-1]['conv'] != c['conv'] and len(chieste()[-1]['conv']) == 24, 'chat: una conversazione nuova ha un numero nuovo')

    # quando qualcosa non va: lo si dice, e dove ha senso si può riprovare senza riscrivere
    srv['chiedi'] = 'servizio'
    pg.fill('#t', 'C\'è la colazione?'); pg.click('#invia'); w(500)
    ok(bolle()[-1].startswith('e:Non sono riuscito a rispondere') and bolle()[-2] == 'o:C\'è la colazione?' and pg.locator('.m.err button').count() == 1 and pg.locator('.persona .tel').count() == 1, 'chat: se il servizio non risponde lo dice, offre di riprovare e dà il numero', bolle()[-2:])
    srv['chiedi'] = 'ok'; n = len(chieste())
    pg.click('.m.err button'); w(500)
    ok(bolle()[-2:] == ['o:C\'è la colazione?', 'a:Certo.'] and len(chieste()) == n + 1 and chieste()[-1]['testo'] == 'C\'è la colazione?' and pg.locator('.m.err').count() == 0, 'chat: «Riprova» rimanda la stessa domanda senza doverla riscrivere', bolle()[-2:])
    ok(pg.locator('.persona').count() == 0, 'chat: dopo un «Riprova» riuscito non resta la riga con il numero da chiamare, come se la risposta rimandasse a una persona', pg.locator('.persona').count())
    srv['rete'] = False
    pg.fill('#t', 'E il parcheggio?'); pg.click('#invia'); w(600)
    ok(bolle()[-1].startswith('e:Non riesco a collegarmi') and pg.locator('.m.err button').count() == 1, 'chat: senza rete lo dice e si può riprovare', bolle()[-1])
    srv['rete'] = True
    for motivo, frase in (('troppe', 'molte domande in poco tempo'), ('pieno', 'Per oggi ho finito le risposte'), ('lunga', 'Questa conversazione è diventata lunga')):
        srv['chiedi'] = motivo
        pg.fill('#t', 'ancora'); pg.click('#invia'); w(450)
        ok(frase in bolle()[-1] and pg.locator('.m.err button').count() == 0, 'chat: ' + motivo + ', lo dice con parole semplici e non offre di riprovare subito', bolle()[-1])
    ok(pg.locator('.m.err').count() == 1 and pg.locator('.persona').count() == 1, 'chat: dopo più tentativi andati male resta un solo avviso e una sola riga con il numero', [pg.locator('.m.err').count(), pg.locator('.persona').count()])
    srv['chiedi'] = 'spento'
    pg.fill('#t', 'ci sei?'); pg.click('#invia'); w(450)
    ok('L\'assistente non è attivo in questo momento' in testo() and not pg.is_visible('#scrivi') and not pg.is_visible('#chips') and pg.locator('.stato .tel').count() == 1, 'chat: se l\'assistente viene spento la pagina lo dice e dà il numero', testo()[:120])
    copia = "localStorage.getItem('chat-' + location.hash.slice(1, 11))"
    ok(pg.inner_text('#sotto').strip() == '' and pg.is_visible('#privacy-apri') and not pg.is_visible('#nota') and pg.is_visible('#nuova') and 'C\'è la colazione?' in (pg.evaluate(copia) or ''),
       'chat: ad assistente spento restano la voce «Privacy» e «Ricomincia», e sopra non c\'è più scritto che risponde a ogni ora', [pg.inner_text('#sotto'), pg.is_visible('#nuova')])
    pg.click('#privacy-apri'); w(350)
    ok(pg.evaluate("document.querySelector('#privacy').open") and 'Prova S.r.l.' in pg.inner_text('#privacy'), 'chat: la nota sulla privacy si apre anche ad assistente spento')
    pg.click('#privacy-chiudi'); w(250); pg.click('#nuova'); w(300)
    ok(pg.evaluate(copia) is None and not pg.is_visible('#nuova') and 'L\'assistente non è attivo in questo momento' in testo(), 'chat: ad assistente spento «Ricomincia» toglie la conversazione dal dispositivo, e la pagina resta com\'è', pg.evaluate(copia))
    srv['chiedi'] = 'ok'; srv['attivo'] = False
    pg.reload(); w(600)
    ok('L\'assistente non è attivo in questo momento' in testo() and not pg.is_visible('#scrivi') and pg.is_visible('#privacy-apri') and not pg.is_visible('#nuova') and pg.get_attribute('.stato .tel', 'href') == 'tel:+39045000000', 'chat: assistente spento, la pagina dice di contattare la struttura', testo()[:120])
    pg.screenshot(path=str(ESITI / 'chat-spento-tel.png'))
    srv['attivo'] = True
    ok(not srv['fuori'], 'chat: niente è uscito verso altri siti', srv['fuori'][:3])
    pg.close()

    # in un'altra lingua: i testi della pagina seguono il telefono dell'ospite
    te = pagina_chat(b, lingua='de-DE'); te.goto(chat_url + '#' + CODICE); te.wait_for_timeout(600)
    te.click('#privacy-apri'); te.wait_for_timeout(350); tedesco = te.inner_text('#privacy'); te.click('#privacy-chiudi'); te.wait_for_timeout(250)
    ok('Datenschutz' in tedesco and 'Prova S.r.l. Kontakt: privacy@example.com.' in tedesco and 'künstlicher Intelligenz' in tedesco, 'chat: anche la nota sulla privacy è nella lingua del telefono', tedesco[:80])
    ok('Hallo! Ich bin der Assistent von Residenza di prova' in te.inner_text('#msg') and te.get_attribute('#t', 'placeholder') == 'Ihre Frage' and te.inner_text('.chip >> nth=0') == 'Wann ist der Check-in?' and te.evaluate('document.documentElement.lang') == 'de',
       'chat: su un telefono in tedesco la pagina è in tedesco', te.inner_text('#msg')[:60])
    te.close()
    gia = pagina_chat(b, lingua='ja-JP'); gia.goto(chat_url + '#' + CODICE); gia.wait_for_timeout(600)
    ok('Hi! I\'m the assistant of Residenza di prova' in gia.inner_text('#msg'), 'chat: una lingua che non c\'è passa all\'inglese')
    gia.close()
    # la nota sulla privacy nelle altre lingue; se la struttura non ha indicato chi tratta i dati vale il suo nome, con il telefono
    srv['titolare'], srv['email'] = '', ''
    for codice_lingua, titolo, frase, contatto in (('en-GB', 'Privacy', 'artificial intelligence', 'Residenza di prova. Contact: +39 045 000000.'), ('fr-FR', 'Confidentialité', 'intelligence artificielle', 'Residenza di prova. Contact : +39 045 000000.'), ('es-ES', 'Privacidad', 'inteligencia artificial', 'Residenza di prova. Contacto: +39 045 000000.')):
        al = pagina_chat(b, lingua=codice_lingua); al.goto(chat_url + '#' + CODICE); al.wait_for_timeout(600)
        al.click('#privacy-apri'); al.wait_for_timeout(350); nota = ' '.join(al.inner_text('#privacy').split())
        ok(al.inner_text('#privacy-apri') == titolo and nota.startswith(titolo) and frase in nota and contatto in nota and 'Anthropic' in nota and 'garanteprivacy.it' in nota and '{' not in nota and '..' not in nota and al.locator('#privacy-b h3').count() == 4,
           'chat: la nota sulla privacy in ' + codice_lingua[:2] + ', con il nome della struttura e il telefono quando non c\'è altro', nota[:120])
        al.keyboard.press('Escape'); al.wait_for_timeout(250)
        ok(not al.evaluate("document.querySelector('#privacy').open"), 'chat: la nota sulla privacy si chiude anche con Esc (' + codice_lingua[:2] + ')')
        al.close()
    srv['titolare'], srv['email'], srv['telefono'] = '', '', ''
    al = pagina_chat(b); al.goto(chat_url + '#' + CODICE); al.wait_for_timeout(600)
    al.click('#privacy-apri'); al.wait_for_timeout(350); nota = ' '.join(al.inner_text('#privacy-b').split())
    ok(nota.startswith('Chi tratta i dati Residenza di prova. Che cosa, e perché') and 'Contatto' not in nota, 'chat: senza nessun contatto la nota dice solo chi tratta i dati', nota[:90])
    al.close()
    srv['titolare'], srv['email'], srv['telefono'] = 'Prova S.r.l.', 'privacy@example.com', '+39 045 000000'
    # ---- altri casi della chat, su una pagina nuova ----
    cz = pagina_chat(b); wz = lambda ms=300: cz.wait_for_timeout(ms)
    bz_ = lambda: cz.locator('#msg .m').evaluate_all("l => l.map(x => (x.classList.contains('o') ? 'o:' : x.classList.contains('err') ? 'e:' : 'a:') + x.firstChild.textContent)")
    srv['ricevute'].clear(); srv['risposta'], srv['persona'] = 'Certo.', False
    cz.goto(chat_url + '#' + CODICE); wz(600)
    # il numero da chiamare: il campo del telefono è testo libero
    # tutti i modi di scrivere il telefono sono provati in test/logica.test.js; qui, che la pagina usi la stessa funzione
    casi = {'045 8000000 (9-20)': '0458000000', '+39 333 123 45 67 WhatsApp': '+393331234567', '045 8001234, 333 1234567': '0458001234', 'Tel.333 1234567': '3331234567', 'chiedi in portineria': ''}
    usciti = cz.evaluate("casi => casi.map(c => { const x = numeroDaChiamare(c); return x ? x.n : ''; })", list(casi))
    ok(usciti == list(casi.values()), 'chat: il pulsante «Chiama» compone solo il numero, anche se nel campo c\'è un orario o altro; se non si capisce, il pulsante non c\'è', list(zip(casi, usciti)))
    srv['telefono'], srv['persona'] = '045 8000000 (9-20)', True
    cz.reload(); wz(600); cz.fill('#t', 'Mi serve una persona'); cz.click('#invia'); wz(500)
    ok(cz.get_attribute('.persona .tel', 'href') == 'tel:0458000000' and cz.inner_text('.persona .tel').strip() == 'Chiama 045 8000000', 'chat: con un orario scritto accanto al telefono il pulsante chiama il numero giusto, e mostra il numero che compone', [cz.get_attribute('.persona .tel', 'href'), cz.inner_text('.persona .tel')])
    # un telefono da cui non si capisce un numero: niente pulsante, ma il testo si legge
    srv['telefono'] = 'chiedi alla reception'
    cz.reload(); wz(600); cz.fill('#t', 'Mi serve ancora una persona'); cz.click('#invia'); wz(500)
    ok(cz.locator('.persona .tel').count() == 0 and cz.inner_text('.persona .tel-testo') == 'chiedi alla reception', 'chat: se dal telefono non si capisce un numero, niente pulsante ma il telefono scritto com\'è', cz.inner_text('.persona'))
    srv['telefono'], srv['persona'] = '+39 045 000000', False
    # Invio: anche sui telefoni vecchi (senza requestSubmit), e mai per il tasto che conferma una parola in composizione
    cz.evaluate("HTMLFormElement.prototype.requestSubmit = undefined"); n = len(srv['ricevute'])
    cz.fill('#t', 'Con il tasto Invio'); cz.press('#t', 'Enter'); wz(500)
    ok(bz_()[-2:] == ['o:Con il tasto Invio', 'a:Certo.'] and cz.input_value('#t') == '', 'chat: il tasto Invio manda il messaggio anche dove il browser non ha requestSubmit', bz_()[-2:])
    n = len(srv['ricevute']); cz.fill('#t', 'parola in composizione')
    cz.evaluate("document.querySelector('#t').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, which: 229, bubbles: true, cancelable: true }))"); wz(350)
    ok(len(srv['ricevute']) == n and cz.input_value('#t') == 'parola in composizione', 'chat: il tasto che conferma una parola in composizione non manda il messaggio a metà')
    cz.fill('#t', '')
    # quando si apre la tastiera lo spazio si accorcia: l'ultima risposta resta in vista
    for i in range(4):
        cz.fill('#t', 'Domanda numero %d, abbastanza lunga da occupare un paio di righe sullo schermo del telefono' % i); cz.click('#invia'); wz(350)
    cz.focus('#t'); cz.set_viewport_size({'width': 390, 'height': 430}); wz(400)
    ok(cz.evaluate("(() => { const m = document.querySelector('#msg'); return m.scrollHeight - m.scrollTop - m.clientHeight; })()") < 4, 'chat: aprendo la tastiera l\'ultima risposta resta in vista')
    cz.set_viewport_size({'width': 390, 'height': 844}); wz(300)
    # due schede sullo stesso link continuano la stessa conversazione
    stesso = b.new_context(viewport={'width': 390, 'height': 844}, locale='it-IT', timezone_id='Europe/Rome', has_touch=True, is_mobile=True)
    una = instrada(stesso.new_page()); una.goto(chat_url + '#' + CODICE); una.wait_for_timeout(600)
    due = instrada(stesso.new_page()); due.goto(chat_url + '#' + CODICE); due.wait_for_timeout(600)   # aperta prima che la prima scriva
    righe_una = lambda: una.locator('#msg .m').evaluate_all("l => l.map(x => x.firstChild.textContent)")
    ok(una.evaluate('S.conv') == due.evaluate('S.conv') and len(una.evaluate('S.conv')) == 24, 'chat: due schede aperte sullo stesso link hanno lo stesso numero di conversazione già prima di scrivere')
    una.fill('#t', 'Dalla prima scheda'); una.click('#invia'); una.wait_for_timeout(600)
    mia = [c for c, _ in srv['ricevute'] if c.get('a') == 'chiedi'][-1]['conv']
    due.fill('#t', 'Dalla seconda scheda'); due.click('#invia'); due.wait_for_timeout(600); una.wait_for_timeout(300)
    ok([c for c, _ in srv['ricevute'] if c.get('a') == 'chiedi'][-1]['conv'] == mia and righe_una()[-4:] == ['Dalla prima scheda', 'Certo.', 'Dalla seconda scheda', 'Certo.'],
       'chat: due schede aperte sullo stesso link continuano la stessa conversazione, e ognuna vede quello che scrive l\'altra', righe_una()[-4:])
    # domande sovrapposte: la risposta della prima scheda arriva dopo quella della seconda, e niente si perde
    una.evaluate("(() => { const f = window.fetch; window.fetch = (u, o) => (o && String(o.body || '').includes('domanda lenta') ? new Promise(r => setTimeout(r, 1500)).then(() => f(u, o)) : f(u, o)); })()")
    una.fill('#t', 'domanda lenta'); una.click('#invia'); una.wait_for_timeout(200)
    due.fill('#t', 'domanda veloce'); due.click('#invia'); due.wait_for_timeout(2200); una.wait_for_timeout(300)
    righe_due = due.locator('#msg .m').evaluate_all("l => l.map(x => x.firstChild.textContent)")
    memoria = json.loads(una.evaluate("localStorage.getItem('chat-' + location.hash.slice(1, 11))"))['messaggi']
    ok(all(any(m['t'] == x for m in memoria) for x in ['domanda lenta', 'domanda veloce']) and len([m for m in memoria if m['d'] == 'a']) == len([m for m in memoria if m['d'] == 'o'])
       and 'domanda veloce' in righe_una() and 'domanda lenta' in righe_due and len(righe_una()) == len(righe_due),
       'chat: con due schede che aspettano insieme, la risposta che arriva per ultima non cancella la domanda e la risposta dell\'altra', [x['t'] for x in memoria][-5:])
    una.evaluate("(() => { const f = window.fetch; window.fetch = (u, o) => (o && String(o.body || '').includes('domanda che fallisce') ? new Promise((r, no) => setTimeout(() => no(new TypeError('rete')), 1500)) : f(u, o)); })()")
    una.fill('#t', 'domanda che fallisce'); una.click('#invia'); una.wait_for_timeout(200)
    due.fill('#t', 'domanda di B'); due.click('#invia'); due.wait_for_timeout(2000)
    una.fill('#t', 'domanda dopo l\'errore'); una.click('#invia'); una.wait_for_timeout(700); due.wait_for_timeout(300)
    memoria = [m['t'] for m in json.loads(una.evaluate("localStorage.getItem('chat-' + location.hash.slice(1, 11))"))['messaggi']]
    righe_due = due.locator('#msg .m').evaluate_all("l => l.map(x => x.firstChild.textContent)")
    ok('domanda di B' in memoria and 'domanda dopo l\'errore' in memoria and 'domanda di B' in righe_due and 'domanda dopo l\'errore' in righe_due,
       'chat: dopo un errore in una scheda, la domanda successiva non cancella quello che ha scritto l\'altra', memoria[-5:])
    stesso.close()
    # una copia vecchia più di trenta giorni non resta nel dispositivo
    cz.evaluate("localStorage.setItem('chat-' + location.hash.slice(1, 11), JSON.stringify({ v: 1, conv: 'v'.repeat(24), quando: Date.now() - 31 * 86400000, messaggi: [{ d: 'o', t: 'domanda di un mese fa' }] }))")
    cz.reload(); wz(600)
    ok(len(bz_()) == 1 and 'domanda di un mese fa' not in (cz.evaluate("localStorage.getItem('chat-' + location.hash.slice(1, 11))") or ''), 'chat: una conversazione più vecchia di trenta giorni viene tolta dal dispositivo')
    # un link che non vale più: quello che era rimasto nel dispositivo viene tolto
    cz.evaluate("localStorage.setItem('chat-ZZZZZZZZZZ', JSON.stringify({ v: 1, conv: 'z'.repeat(24), quando: Date.now(), messaggi: [{ d: 'o', t: 'domanda sul vecchio link' }] }))")
    cz.goto(chat_url + '#' + 'Z' * 32); wz(700)
    ok('Questo link non è valido' in ' '.join(cz.inner_text('#pagina').split()) and cz.evaluate("localStorage.getItem('chat-ZZZZZZZZZZ')") is None and not cz.is_visible('#nuova') and cz.inner_text('#sotto').strip() == '',
       'chat: se il link non vale più, la conversazione rimasta nel dispositivo viene tolta', cz.evaluate("localStorage.getItem('chat-ZZZZZZZZZZ')"))
    ok(not srv['fuori'], 'chat: niente è uscito verso altri siti nemmeno in questi casi', srv['fuori'][:3])
    cz.close()

    # su uno schermo largo la colonna resta stretta e leggibile
    la = pagina_chat(b, 1280, 800, tocco=False); la.goto(chat_url + '#' + CODICE); la.wait_for_timeout(600)
    la.fill('#t', 'Dove parcheggio?'); la.press('#t', 'Enter'); la.wait_for_timeout(500)
    ok(la.evaluate("document.querySelector('.pagina').getBoundingClientRect().width") <= 640 and la.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'chat: sul computer la colonna resta stretta, senza scorrere di lato')
    la.screenshot(path=str(ESITI / 'chat.png')); la.close()

    # ---------- Il gestionale ----------
    righe = [
     {'coll': 'strutture', 'id': 'pal', 'data': {'nome': 'Residenza di prova', 'tassa': 3.5, 'ordine': 1}},
     {'coll': 'strutture', 'id': 'fon', 'data': {'nome': 'Seconda struttura', 'tassa': 0, 'ordine': 2}},
     {'coll': 'unita', 'id': 'p1', 'data': {'nome': 'Camera 1', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 100, 'ordine': 1, 'attiva': True}},
     {'coll': 'prenotazioni', 'id': 'a', 'data': {'unitaId': 'p1', 'arrivo': d(2), 'partenza': d(4), 'referente': 'PROVA Uno', 'telefono': '+39 000 111', 'email': 'ospite@example.com', 'adulti': 2, 'bambini': 0, 'canale': 'booking', 'totale': 240, 'stato': 'confermata', 'pagato': True, 'note': '', 'ospiti': []}},
     {'coll': 'impostazioni', 'id': 'generale', 'data': {'tassaMaxNotti': 4}},
     {'coll': 'impostazioni', 'id': 'ospiti-pal', 'data': {'firma': 'Lo staff di prova', 'telefono': '+39 045 000000', 'indirizzo': 'Via di Prova 1', 'checkinDa': '15:00', 'checkoutEntro': '10:30', 'wifiNome': 'Rete-Prova'}},
    ]
    dentro = "localStorage.getItem('finto-supabase') || localStorage.setItem('finto-supabase', JSON.stringify({ utenti: { 'titolare@example.com': { password: 'x', confermato: true } }, membri: ['titolare@example.com'], docs: %s, sessione: { user: { email: 'titolare@example.com' } }, chiamate: [] }))" % json.dumps(righe)
    pg = nuova_pagina(b, E, prima=(dentro, finto_supabase(righe, d(20), d(22)))); w = lambda ms=300: pg.wait_for_timeout(ms)
    pg.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    doc = lambda coll, i: pg.evaluate("([c, i]) => (window.__finto.docs().find(r => r.coll === c && r.id === i) || {}).data || null", [coll, i])
    chiamate = lambda: pg.evaluate('window.__finto.chiamate()')
    carta = lambda sel='#assistente': ' '.join(pg.inner_text(sel).split())
    toast = lambda: pg.inner_text('#toast')
    CHIAVE = 'sk-ant-chiave-di-prova-0123456789'
    nota_ast = lambda: pg.inner_text('#ast-nota') if pg.locator('#ast-nota').count() else ''   # la riga sopra la risposta, o niente se non c'è
    pg.goto(app_url + '#impostazioni'); w(1100)

    # finché la parte sul server non è stata attivata l'app lo dice, e non fa scrivere una chiave che non si potrebbe salvare
    pg.evaluate("window.__astManca = true; leggiAssistente(true)"); w(500)
    ok('manca l\'ultimo passo sul server' in carta() and 'Ultimo passo da fare' in carta() and pg.locator('#ast-chiave').count() == 0 and pg.locator('#ast-attivo').count() == 0 and pg.locator('[data-act=ast-link]').count() == 0,
       'impostazioni: se il server non conosce ancora l\'assistente, il riquadro lo dice e non chiede la chiave', carta()[:200])
    pg.evaluate("document.querySelector('#assistente').scrollIntoView()"); w(300); pg.screenshot(path=str(ESITI / 'assistente-ultimo-passo.png'))
    pg.goto(app_url + '#risposte'); w(500)
    ok(pg.locator('[data-act=ast-bozza]').count() == 0 and pg.locator('[data-act=risp-claude]').count() == 1 and pg.locator('.c-chat').count() == 0, 'risposte: senza la parte sul server resta tutto com\'era')
    pg.goto(app_url + '#impostazioni'); w(500)
    pg.evaluate("window.__astManca = false; leggiAssistente(true)"); w(500)

    # da collegare: si spiega che cosa serve, e l'assistente non si può accendere
    ok('Assistente per gli ospiti' in carta() and 'Da collegare' in carta() and 'console.anthropic.com' in carta() and pg.is_disabled('#ast-attivo') and 'rpc:assistente_stato' in chiamate(), 'impostazioni: l\'assistente è da collegare, e finché manca la chiave non si accende', carta()[:120])
    pg.click('#ast-chiave'); pg.fill('#ast-chiave', 'corta'); pg.click('[data-act=ast-salva]'); w(350)
    ok('non sembra una chiave completa' in toast() and 'rpc:assistente_salva' not in chiamate(), 'impostazioni: una chiave troppo corta non viene nemmeno mandata', toast())
    pg.fill('#ast-chiave', CHIAVE); pg.click('[data-act=ast-salva]'); w(900)
    ok(pg.evaluate('window.__finto.astChiave()') == CHIAVE and 'fn:assistente:prova' in chiamate() and 'Collegamento riuscito' in carta() and 'Collegato' in carta() and pg.input_value('#ast-chiave') == '' and CHIAVE not in pg.content()
       and CHIAVE not in pg.evaluate('JSON.stringify([S, ui]) + JSON.stringify(localStorage)').replace(json.dumps(CHIAVE)[1:-1], '', 1) and pg.is_enabled('#ast-attivo'),
       'impostazioni: la chiave va nel deposito del database, viene verificata e nella pagina non resta', carta()[:160])
    ok(pg.evaluate("JSON.stringify(window.__finto.docs())").find(CHIAVE) == -1, 'impostazioni: la chiave non finisce tra i dati del gestionale')
    # accendere, scegliere qualità e limite
    pg.click('#ast-attivo'); w(450)
    ok(doc('impostazioni', 'assistente') == {'attivo': True} and 'Acceso' in carta(), 'impostazioni: l\'assistente si accende con una spunta', doc('impostazioni', 'assistente'))
    pg.select_option('#ast-modello', 'claude-haiku-5-5'); w(400); pg.fill('#ast-max', '40'); pg.press('#ast-max', 'Tab'); w(450)
    r = doc('impostazioni', 'assistente')
    ok(r == {'attivo': True, 'modello': 'claude-haiku-5-5', 'maxGiorno': 40} and pg.input_value('#ast-modello') == 'claude-haiku-5-5' and 'Economica' in carta(), 'impostazioni: qualità e limite al giorno si salvano', r)
    for sbagliato in ['', '0', '-5', '2.5', '1.000', '5000']:
        pg.fill('#ast-max', sbagliato); pg.press('#ast-max', 'Tab'); w(400)
        ok(doc('impostazioni', 'assistente')['maxGiorno'] == 40 and pg.input_value('#ast-max') == '40' and 'da 1 a 2000' in toast(), 'impostazioni: il limite al giorno «' + sbagliato + '» non si salva, e il campo torna com\'era', [doc('impostazioni', 'assistente'), pg.input_value('#ast-max')])
    # un cambio fatto su un altro dispositivo e non ancora arrivato qui non viene annullato da chi scrive un altro campo
    pg.evaluate("r => window.__finto.zitto(r)", {'coll': 'impostazioni', 'id': 'assistente', 'data': {'attivo': True, 'modello': 'claude-sonnet-5-5', 'maxGiorno': 40}})
    pg.fill('#ast-max', '41'); pg.press('#ast-max', 'Tab'); w(500)
    ok(doc('impostazioni', 'assistente') == {'attivo': True, 'modello': 'claude-sonnet-5-5', 'maxGiorno': 41}, 'impostazioni: cambiando il limite non si annulla la qualità scelta nel frattempo su un altro dispositivo', doc('impostazioni', 'assistente'))
    pg.select_option('#ast-modello', 'claude-haiku-5-5'); w(450); pg.fill('#ast-max', '40'); pg.press('#ast-max', 'Tab'); w(450)
    # il link della chat, struttura per struttura
    blocco = '#assistente .alg-str:has-text("Residenza di prova")'
    ok(pg.locator(blocco + ' [data-act=ast-link]').count() == 1 and 'Senza link' in carta(blocco), 'impostazioni: una struttura parte senza link')
    pg.click(blocco + ' [data-act=ast-link]'); w(500)
    cod = doc('impostazioni', 'ospiti-pal').get('chatCodice', '')
    ok(len(cod) == 32 and cod.isalnum() and pg.input_value('#ast-link-pal').endswith('/chat.html#' + cod) and doc('impostazioni', 'ospiti-pal')['firma'] == 'Lo staff di prova' and 'Link pronto' in carta(blocco), 'impostazioni: il link viene creato, senza toccare le altre informazioni della struttura')
    pg.click(blocco + ' button[data-act=ast-copia-link]'); w(350)
    ok(pg.evaluate('navigator.clipboard.readText()').endswith('/chat.html#' + cod) and 'Link copiato' in toast(), 'impostazioni: il link si copia')
    pg.click(blocco + ' [data-act=ast-copia-invito]'); w(350)
    invito = pg.evaluate('navigator.clipboard.readText()')
    ok(invito.count('/chat.html#' + cod) == 2 and 'Per qualsiasi domanda' in invito and 'For any question' in invito, 'impostazioni: l\'invito per gli ospiti, in italiano e in inglese, porta il link', invito[:70])
    pg.click(blocco + ' [data-act=ast-link-nuovo]'); w(450)   # un secondo tocco troppo vicino vale come doppio clic, non come conferma
    ok(doc('impostazioni', 'ospiti-pal')['chatCodice'] == cod, 'impostazioni: per cambiare il link serve un secondo tocco di conferma')
    pg.click(blocco + ' [data-act=ast-link-nuovo]'); w(500)
    cod2 = doc('impostazioni', 'ospiti-pal')['chatCodice']
    ok(cod2 != cod and len(cod2) == 32 and pg.input_value('#ast-link-pal').endswith('#' + cod2), 'impostazioni: il link nuovo prende il posto del vecchio')
    pg.click(blocco + ' input[type=checkbox]'); w(400); pg.fill('#ast-note-pal', 'Il mercato è il sabato.'); pg.press('#ast-note-pal', 'Tab'); w(450)
    info = doc('impostazioni', 'ospiti-pal')
    ok(info.get('chatWifi') is True and info.get('chatNote') == 'Il mercato è il sabato.' and info['chatCodice'] == cod2, 'impostazioni: la scelta sul Wi-Fi e le note per l\'assistente si salvano', [info.get('chatWifi'), info.get('chatNote')])
    pg.evaluate("r => window.__finto.zitto(r)", {'coll': 'impostazioni', 'id': 'ospiti-pal', 'data': dict(info, firma='Firma cambiata altrove', telefono='+39 045 111111')})
    pg.fill('#ast-note-pal', 'Il mercato è il sabato mattina.'); pg.press('#ast-note-pal', 'Tab'); w(500)
    info = doc('impostazioni', 'ospiti-pal')
    ok(info['firma'] == 'Firma cambiata altrove' and info['telefono'] == '+39 045 111111' and info['chatNote'] == 'Il mercato è il sabato mattina.' and info['chatCodice'] == cod2,
       'impostazioni: scrivendo le note per l\'assistente non si annullano le informazioni cambiate nel frattempo su un altro dispositivo', [info.get('firma'), info.get('chatNote')])
    pg.evaluate("r => window.__finto.zitto(r)", {'coll': 'impostazioni', 'id': 'ospiti-pal', 'data': dict(info, firma='Lo staff di prova', telefono='+39 045 000000')})
    pg.click(blocco + ' [data-act=ast-link-nuovo]'); w(450); pg.click(blocco + ' [data-act=ast-link-nuovo]'); w(500)
    info = doc('impostazioni', 'ospiti-pal'); cod2 = info['chatCodice']
    ok(info['firma'] == 'Lo staff di prova' and info['chatNote'] == 'Il mercato è il sabato mattina.' and len(cod2) == 32, 'impostazioni: anche il link nuovo si scrive senza annullare le informazioni cambiate altrove', info.get('firma'))
    ok('quasi vuote' in carta('#assistente .alg-str:has-text("Seconda struttura")') and 'quasi vuote' not in carta(blocco), 'impostazioni: avvisa quando le informazioni per gli ospiti di una struttura sono quasi vuote')
    ok(pg.evaluate("document.querySelector('#main').scrollWidth <= document.querySelector('#main').clientWidth"), 'impostazioni: il riquadro non esce di lato')
    pg.evaluate("document.querySelector('#toast').classList.remove('on'); document.querySelector('#assistente').scrollIntoView()"); w(300)
    pg.evaluate("document.querySelectorAll('#assistente input[readonly][id^=ast-link]').forEach(x => { x.value = x.value.replace(/#.*/, '#…'); })")   # il codice del link non va nelle schermate
    pg.screenshot(path=str(ESITI / 'assistente-impostazioni.png'))

    # nelle informazioni per gli ospiti, sotto il telefono: che numero comporrà il pulsante della chat
    pg.goto(app_url + '#risposte'); w(600)
    ok('Nella chat il pulsante «Chiama» comporrà +39 045 000000.' in pg.inner_text('#ri-tel-nota'), 'risposte: sotto il telefono si vede che numero comporrà il pulsante della chat', pg.inner_text('#ri-tel-nota'))
    pg.fill('#ri-telefono', '045 800 12 34, 333 1234567 dalle 9'); pg.press('#ri-telefono', 'Tab'); w(500)
    ok('comporrà 045 800 12 34.' in pg.inner_text('#ri-tel-nota'), 'risposte: con due numeri e un orario nel campo, l\'anteprima dice quale viene composto', pg.inner_text('#ri-tel-nota'))
    pg.fill('#ri-telefono', 'chiedi alla reception'); pg.press('#ri-telefono', 'Tab'); w(500)
    ok('non si potrà chiamare con un tocco' in pg.inner_text('#ri-tel-nota'), 'risposte: se non si capisce un numero, l\'anteprima lo dice', pg.inner_text('#ri-tel-nota'))
    pg.fill('#ri-telefono', '+39 045 000000'); pg.press('#ri-telefono', 'Tab'); w(500)
    pg.goto(app_url + '#impostazioni'); w(600)

    # le conversazioni: quelle in cui serve una persona si vedono subito
    ok(pg.locator('#nav a[href="#risposte"] .cnt').count() == 0, 'colonna: senza conversazioni da guardare la voce Risposte non ha numeri')
    conv = {'strutturaId': 'pal', 'creata': d(0) + 'T08:00:00.000Z', 'aggiornata': d(0) + 'T08:05:00.000Z', 'lingua': 'it', 'n': 2, 'daGuardare': True, 'vista': False, 'motivo': 'Chiede il late check-out: non è tra le informazioni. Si chiama PROVA Due, Camera 1.',
            'messaggi': [{'d': 'o', 't': 'A che ora è il check-in?', 'q': d(0) + 'T08:00:00.000Z'}, {'d': 'a', 't': 'Dalle 15:00.', 'q': d(0) + 'T08:00:05.000Z'}, {'d': 'o', 't': 'Posso uscire alle 14? <img src=x onerror="window.__colpito=1">', 'q': d(0) + 'T08:05:00.000Z'}, {'d': 'a', 't': 'Lo chiedo a chi gestisce la casa.', 'q': d(0) + 'T08:05:04.000Z'}]}
    remoto = lambda tipo, i, data: pg.evaluate("([t, i, d]) => window.__finto.remoto(t, { coll: 'conversazioni', id: i, data: d })", [tipo, i, data])
    remoto('INSERT', 'pal-c1', conv); remoto('INSERT', 'pal-c2', dict(conv, daGuardare=False, motivo='', aggiornata=d(-1) + 'T10:00:00.000Z', messaggi=conv['messaggi'][:2], n=1)); w(500)
    ok(pg.inner_text('#nav a[href="#risposte"] .cnt') == '1', 'colonna: una conversazione in cui serve una persona fa comparire il numero sulla voce Risposte')
    pg.goto(app_url + '#risposte'); w(600)
    primo = pg.evaluate("document.querySelector('#vista').firstElementChild.classList.contains('c-chat') || document.querySelector('#vista > .avviso + .c-chat') !== null")
    ok(primo and pg.locator('.c-chat .todo').count() == 2 and 'Serve una persona' in carta('.c-chat .todo >> nth=0') and '1 da guardare' in carta('.c-chat') and 'Serve una persona' not in carta('.c-chat .todo >> nth=1') and pg.evaluate('window.__colpito') is None,
       'risposte: le chat con gli ospiti stanno in cima quando ce n\'è una da guardare', carta('.c-chat')[:150])
    pg.click('.c-chat .todo >> nth=0'); w(450)
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.inner_text('#dlg-t') == 'Chat con un ospite' and pg.locator('#dlg .ch-m').count() == 4 and pg.locator('#dlg .ch-m.ch-o').count() == 2 and 'Serve una persona.' in carta('#dlg .avviso')
       and 'PROVA Due, Camera 1' in carta('#dlg .avviso') and pg.locator('#dlg img').count() == 0 and pg.evaluate('window.__colpito') is None, 'conversazione: i messaggi, e perché serve una persona; quello che ha scritto l\'ospite resta testo', carta('#dlg .avviso')[:120])
    pg.screenshot(path=str(ESITI / 'assistente-conversazione.png'))
    remoto('UPDATE', 'pal-c1', dict(conv, aggiornata=d(0) + 'T08:09:00.000Z', n=3, messaggi=conv['messaggi'] + [{'d': 'o', 't': 'Mi chiamo PROVA Due', 'q': d(0) + 'T08:09:00.000Z'}])); w(500)
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.locator('#dlg .ch-m').count() == 5 and 'Mi chiamo PROVA Due' in carta('#dlg .ch-msg'), 'conversazione: un messaggio che arriva mentre è aperta compare da solo')
    # nel database è arrivato un altro messaggio, ma questo dispositivo non lo sa ancora: segnarla come vista non lo deve cancellare
    ancora = dict(conv, aggiornata=d(0) + 'T08:12:00.000Z', n=4, messaggi=conv['messaggi'] + [{'d': 'o', 't': 'Mi chiamo PROVA Due', 'q': d(0) + 'T08:09:00.000Z'}, {'d': 'o', 't': 'Ci sei?', 'q': d(0) + 'T08:12:00.000Z'}])
    pg.evaluate("r => window.__finto.zitto(r)", {'coll': 'conversazioni', 'id': 'pal-c1', 'data': ancora})
    pg.click('#dlg [data-act=ast-vista]'); w(700)
    c1 = doc('conversazioni', 'pal-c1')
    ok(c1['vista'] is False and c1['daGuardare'] is True and len(c1['messaggi']) == 6 and pg.evaluate("document.querySelector('#dlg').open") and 'Ci sei?' in carta('#dlg .ch-msg') and 'Sono arrivati altri messaggi' in toast(),
       'conversazione: se nel frattempo è arrivato un messaggio, non viene segnata come vista e il messaggio compare', [c1['vista'], len(c1['messaggi']), toast()])
    # lo stesso, con un messaggio arrivato nello stesso istante dell'ultimo (la data dell'aggiornamento non cambia, i messaggi sì)
    stessa = dict(ancora, n=5, messaggi=ancora['messaggi'] + [{'d': 'o', 't': 'Arrivato nello stesso istante', 'q': d(0) + 'T08:12:00.000Z'}])
    pg.evaluate("r => window.__finto.zitto(r)", {'coll': 'conversazioni', 'id': 'pal-c1', 'data': stessa})
    pg.click('#dlg [data-act=ast-vista]'); w(700)
    c1 = doc('conversazioni', 'pal-c1')
    ok(c1['vista'] is False and len(c1['messaggi']) == 7 and 'Arrivato nello stesso istante' in carta('#dlg .ch-msg'), 'conversazione: anche un messaggio arrivato nello stesso istante non viene cancellato da «Segna come vista»', [c1['vista'], len(c1['messaggi'])])
    pg.click('#dlg [data-act=ast-vista]'); w(700)
    c1 = doc('conversazioni', 'pal-c1')
    ok(c1['vista'] is True and c1['daGuardare'] is False and len(c1['messaggi']) == 7 and not pg.evaluate("document.querySelector('#dlg').open") and pg.locator('#nav a[href="#risposte"] .cnt').count() == 0 and 'Serve una persona' not in carta('.c-chat'),
       'conversazione: segnata come vista, il numero sparisce e i messaggi restano', [c1['vista'], len(c1['messaggi'])])
    pg.click('.c-chat .todo >> nth=1'); w(450); pg.click('#dlg [data-act=ast-elimina]'); w(450)
    ok(doc('conversazioni', 'pal-c2') is not None, 'conversazione: per eliminarla serve un secondo tocco di conferma')
    pg.click('#dlg [data-act=ast-elimina]'); w(800)
    ok(doc('conversazioni', 'pal-c2') is None and pg.locator('.c-chat .todo').count() == 1 and 'Conversazione eliminata' in toast(), 'conversazione: eliminata, sparisce anche dal database')
    # eliminata da un altro dispositivo mentre qui è aperta
    remoto('INSERT', 'pal-c3', dict(conv, aggiornata=d(0) + 'T09:00:00.000Z')); w(500)
    pg.click('.c-chat .todo >> nth=0'); w(450)
    pg.evaluate("r => window.__finto.zitto(r, true)", {'coll': 'conversazioni', 'id': 'pal-c3'})
    pg.click('#dlg [data-act=ast-vista]'); w(700)
    ok(doc('conversazioni', 'pal-c3') is None and not pg.evaluate("document.querySelector('#dlg').open") and 'non c\'è più' in toast() and pg.locator('.c-chat .todo').count() == 1,
       'conversazione: se è stata eliminata altrove, «Segna come vista» non la fa rinascere', [doc('conversazioni', 'pal-c3') is None, toast()])
    # una conversazione lunga: un aggiornamento che non la riguarda non riporta in cima chi la sta leggendo
    lunga = dict(conv, daGuardare=False, motivo='', aggiornata=d(0) + 'T09:30:00.000Z', n=20, messaggi=[{'d': 'o' if i % 2 == 0 else 'a', 't': 'Messaggio numero %d, scritto abbastanza lungo da occupare un po\' di spazio nella finestra.' % i, 'q': d(0) + 'T09:00:00.000Z'} for i in range(40)])
    remoto('INSERT', 'pal-c4', lunga); w(500)
    pg.click('.c-chat .todo >> nth=0'); w(500)
    giu = pg.evaluate("(() => { const b = document.querySelector('#dlg .dlg-b'); return b.scrollHeight - b.scrollTop - b.clientHeight; })()")
    pg.evaluate("(() => { const b = document.querySelector('#dlg .dlg-b'); b.scrollTop = 300; b.__segno = 1; })()")
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'prenotazioni', id: 'a', data: Object.assign({}, window.__finto.docs().find(r => r.id === 'a').data, { note: 'cambiata' }) })"); w(500)
    ok(giu < 4 and pg.evaluate("(() => { const b = document.querySelector('#dlg .dlg-b'); return b.__segno === 1 && Math.abs(b.scrollTop - 300) < 2; })()"),
       'conversazione: si apre sull\'ultimo messaggio, e un aggiornamento che non la riguarda non la riporta in cima', giu)
    pg.click('#dlg [data-act=dlg-chiudi] >> nth=0'); w(400)
    remoto('DELETE', 'pal-c4', {}); w(300)
    # più di trenta conversazioni: quella in cui serve una persona resta in elenco anche se è la più vecchia
    pg.evaluate("([c, d]) => { for (let i = 0; i < 31; i++) window.__finto.remoto('INSERT', { coll: 'conversazioni', id: 'pal-m' + i, data: Object.assign({}, c, { daGuardare: false, motivo: '', aggiornata: d + 'T10:' + String(i).padStart(2, '0') + ':00.000Z' }) }); }", [conv, d(0)])
    remoto('INSERT', 'pal-vecchia', dict(conv, aggiornata=d(-5) + 'T08:00:00.000Z', motivo='Richiesta vecchia di PROVA Cinque.')); w(600)
    ok(pg.locator('.c-chat .todo').count() == 30 and 'Serve una persona' in carta('.c-chat .todo >> nth=0') and pg.inner_text('#nav a[href="#risposte"] .cnt') == '1' and '30 su 33' in carta('.c-chat'),
       'conversazioni: con più di trenta, quella in cui serve una persona resta in elenco anche se è la più vecchia', [pg.locator('.c-chat .todo').count(), carta('.c-chat')[-80:]])
    pg.evaluate("() => { for (let i = 0; i < 31; i++) window.__finto.remoto('DELETE', { coll: 'conversazioni', id: 'pal-m' + i }); window.__finto.remoto('DELETE', { coll: 'conversazioni', id: 'pal-vecchia' }); }"); w(500)

    # la bozza di una risposta, scritta dall'assistente per un messaggio arrivato altrove
    ok(pg.locator('[data-act=ast-bozza]').count() == 1 and pg.locator('[data-act=risp-claude]').count() == 0, 'risposte: con l\'assistente collegato c\'è «Scrivi con l\'assistente»')
    pg.click('[data-act=ast-bozza]'); w(350)
    ok('Incolla prima il messaggio' in toast() and 'fn:assistente:bozza' not in chiamate(), 'bozza: senza messaggio non parte niente', toast())
    pg.select_option('#risp-pren', 'a'); w(350)
    pg.fill('#risp-msg', 'Buongiorno, possiamo arrivare alle 23?'); w(300)
    pg.evaluate("window.__astBozza = { ok: true, risposta: 'Buongiorno PROVA Uno,\\nvi confermiamo a breve.\\nLo staff di prova', controlla: true, motivo: 'L\\'arrivo dopo le 20 non è tra le informazioni.', lingua: 'it' }")
    pg.click('[data-act=ast-bozza]'); w(700)
    bz = pg.evaluate('window.__finto.bozze()')[-1]
    ok(pg.input_value('#risp-testo') == 'Buongiorno PROVA Uno,\nvi confermiamo a breve.\nLo staff di prova' and 'Prima di mandarla controlla: L\'arrivo dopo le 20 non è tra le informazioni.' in nota_ast(), 'bozza: la risposta dell\'assistente arriva nel riquadro, con quello che c\'è da controllare', nota_ast())
    ok(bz['struttura'] == 'pal' and bz['testo'] == 'Buongiorno, possiamo arrivare alle 23?' and bz['pren'] == {'nome': 'PROVA Uno', 'arrivo': d(2), 'partenza': d(4), 'unita': 'Camera 1', 'ospiti': 2, 'canale': 'booking'} and '000 111' not in json.dumps(bz) and 'ospite@example.com' not in json.dumps(bz),
       'bozza: al server vanno il messaggio e solo nome, date, alloggio, ospiti e canale della prenotazione', bz.get('pren'))
    pg.click('[data-act=risp-copia]'); w(350)
    ok(pg.evaluate('navigator.clipboard.readText()').startswith('Buongiorno PROVA Uno,'), 'bozza: «Copia la risposta» copia la bozza dell\'assistente')
    pg.evaluate("window.__astBozza = { ok: false, motivo: 'credito' }")
    pg.click('[data-act=ast-bozza]'); w(700)
    ok('non c\'è credito' in nota_ast() and pg.input_value('#risp-testo').startswith('Buongiorno PROVA Uno,'), 'bozza: se il servizio non può rispondere lo dice, e la risposta che c\'era resta', nota_ast())
    pg.evaluate("window.__astBozza = null")
    pg.evaluate("document.querySelector('#toast').classList.remove('on')"); pg.screenshot(path=str(ESITI / 'assistente-risposte.png'))
    pg.evaluate("window.__astBozza = { ok: true, risposta: 'Bozza per il messaggio di prima.', controlla: false, motivo: '', lingua: 'it' }; window.__astAttesa = 700")
    pg.click('[data-act=ast-bozza]'); w(150); pg.fill('#risp-msg', 'Un altro messaggio: c\'è il parcheggio?'); w(1000)
    # mentre si scrive la pagina non si ridisegna (il cursore resta dov'è): l'avviso compare uscendo dal campo
    pg.evaluate("document.activeElement.blur()"); w(400)
    ok(pg.input_value('#risp-testo') != 'Bozza per il messaggio di prima.' and 'Nel frattempo il messaggio' in nota_ast(), 'bozza: se mentre arriva il messaggio è cambiato, non prende il posto della risposta e lo dice', nota_ast())
    # durante l'attesa si ritocca la risposta e si esce dal campo: il ritocco resta
    pg.click('[data-act=ast-bozza]'); w(100); pg.click('#risp-testo'); pg.keyboard.press('End'); pg.keyboard.type(' (ritocco mio)'); pg.evaluate("document.activeElement.blur()"); w(1100)
    ok(pg.input_value('#risp-testo').endswith(' (ritocco mio)') and 'Nel frattempo il messaggio o la risposta' in nota_ast(), 'bozza: se durante l\'attesa la risposta è stata ritoccata, il ritocco resta e la bozza non lo sostituisce', [pg.input_value('#risp-testo')[-30:], nota_ast()])
    # quando arriva si è dentro il riquadro della risposta, anche senza aver scritto: la bozza non finisce sotto il cursore
    prima_t = pg.input_value('#risp-testo')
    pg.click('[data-act=ast-bozza]'); w(100); pg.click('#risp-testo'); w(1100); pg.keyboard.type('X'); pg.evaluate("document.activeElement.blur()"); w(400)
    ok(pg.input_value('#risp-testo').startswith(prima_t[:20]) and 'Bozza per il messaggio di prima.' not in pg.input_value('#risp-testo') and 'Nel frattempo' in nota_ast(), 'bozza: se arriva mentre si è nel riquadro della risposta, non viene cancellata da un tasto né si mescola al testo', [pg.input_value('#risp-testo')[-30:], nota_ast()])
    pg.evaluate("window.__astAttesa = 0"); pg.click('[data-act=ast-bozza]'); w(700)
    ok(pg.input_value('#risp-testo') == 'Bozza per il messaggio di prima.' and 'Bozza scritta dall\'assistente' in nota_ast(), 'bozza: chiesta di nuovo, arriva')
    # ritoccata a mano resta una bozza dell'assistente, con la sua riga
    pg.click('#risp-testo'); pg.keyboard.press('End'); pg.keyboard.type(' Ciao!'); pg.evaluate("document.activeElement.blur()"); w(300)
    pg.goto(app_url + '#oggi'); w(400); pg.goto(app_url + '#risposte'); w(500)   # la pagina si ridisegna da capo
    ok(pg.input_value('#risp-testo') == 'Bozza per il messaggio di prima. Ciao!' and 'Bozza scritta dall\'assistente' in nota_ast(), 'bozza: ritoccata a mano, la riga che dice che l\'ha scritta l\'assistente resta', pg.input_value('#risp-testo'))
    pg.click('#risp-lingue [data-v=de]'); w(400)
    ok(pg.input_value('#risp-testo') != 'Bozza per il messaggio di prima. Ciao!' and pg.locator('#ast-nota').count() == 0, 'bozza: cambiando la lingua torna la risposta pronta, e la riga «Bozza scritta dall\'assistente» sparisce', pg.locator('#ast-nota').count())
    # arriva mentre si è in un'altra sezione: tornando, la bozza c'è e con lei l'avviso di che cosa controllare
    pg.click('#risp-lingue [data-v=it]'); w(300)
    pg.evaluate("window.__astBozza = { ok: true, risposta: 'Bozza arrivata mentre ero altrove.', controlla: true, motivo: 'L\\'orario non è tra le informazioni.', lingua: 'it' }; window.__astAttesa = 800")
    pg.click('[data-act=ast-bozza]'); w(150); pg.goto(app_url + '#oggi'); w(1100); pg.goto(app_url + '#risposte'); w(500)
    ok(pg.input_value('#risp-testo') == 'Bozza arrivata mentre ero altrove.' and 'Prima di mandarla controlla: L\'orario non è tra le informazioni.' in nota_ast(),
       'bozza: arrivata mentre si era in un\'altra sezione, al ritorno c\'è insieme all\'avviso di che cosa controllare', [pg.input_value('#risp-testo'), pg.locator('#ast-nota').count()])
    pg.goto(app_url + '#oggi'); w(400); pg.goto(app_url + '#risposte'); w(400)
    ok(pg.locator('#ast-nota').count() == 1 and 'Prima di mandarla controlla' in nota_ast(), 'bozza: l\'avviso resta con la bozza anche uscendo e tornando')
    pg.evaluate("window.__astBozza = null; window.__astAttesa = 0")
    testi = pg.evaluate("['tetto', 'rifiutata', 'limite'].map(m => testoAssistente({ motivo: m }))")
    ok('tetto di spesa' in testi[0] and 'Riprova tra poco' not in testi[0] and 'limite di spesa' in testi[1] and 'tetto di spesa' not in testi[2], 'risposte: il tetto di spesa e una richiesta rifiutata si spiegano con parole loro, non come un guasto passeggero', testi)

    # la chiave sbagliata, e poi tolta
    pg.goto(app_url + '#impostazioni'); w(700)
    pg.click('#ast-chiave'); pg.fill('#ast-chiave', 'sk-ant-chiave-sbagliata-0123456789'); pg.click('[data-act=ast-salva]'); w(900)
    ok('non riconosce la chiave' in carta(), 'impostazioni: una chiave che il servizio rifiuta viene detta con parole semplici', carta()[200:330])
    pg.click('[data-act=ast-togli]'); w(450)
    ok(pg.evaluate('window.__finto.astChiave()') != '', 'impostazioni: per togliere la chiave serve un secondo tocco di conferma')
    pg.click('[data-act=ast-togli]'); w(800)
    ok(pg.evaluate('window.__finto.astChiave()') == '' and 'Da collegare' in carta() and pg.is_disabled('#ast-attivo') and 'Chiave tolta' in toast() and 'spento' in toast() and doc('impostazioni', 'assistente')['attivo'] is False,
       'impostazioni: tolta la chiave, l\'assistente si spegne e torna da collegare', [toast(), doc('impostazioni', 'assistente')])
    pg.click('#ast-chiave'); pg.fill('#ast-chiave', CHIAVE); pg.click('[data-act=ast-salva]'); w(900)
    ok(doc('impostazioni', 'assistente')['attivo'] is False and 'Spento' in carta() and not pg.is_checked('#ast-attivo') and pg.is_enabled('#ast-attivo'), 'impostazioni: rimettendo una chiave l\'assistente resta spento finché qualcuno non lo accende', doc('impostazioni', 'assistente'))
    # acceso senza chiave, per esempio da un altro dispositivo che questo non ha ancora sentito: una chiave nuova non lo fa ripartire da solo
    pg.evaluate("window.__finto.astMetti('')"); pg.evaluate("r => window.__finto.zitto(r)", {'coll': 'impostazioni', 'id': 'assistente', 'data': {'attivo': True, 'modello': 'claude-haiku-5-5', 'maxGiorno': 40}})
    pg.evaluate("astLetturaIl = 0"); pg.goto(app_url + '#risposte'); w(500); pg.goto(app_url + '#impostazioni'); w(700)
    pg.click('#ast-chiave'); pg.fill('#ast-chiave', CHIAVE); pg.click('[data-act=ast-salva]'); w(1000)
    ok(doc('impostazioni', 'assistente')['attivo'] is False and 'Spento' in carta(), 'impostazioni: una chiave scritta mentre nel database risultava acceso senza chiave non lo fa ripartire da solo', doc('impostazioni', 'assistente'))
    # acceso senza chiave, e questo dispositivo lo sa: la spunta si può sempre togliere
    pg.evaluate("window.__finto.astMetti('')"); pg.evaluate("r => window.__finto.remoto('UPDATE', r)", {'coll': 'impostazioni', 'id': 'assistente', 'data': {'attivo': True, 'modello': 'claude-haiku-5-5', 'maxGiorno': 40}})
    pg.evaluate("astLetturaIl = 0"); pg.goto(app_url + '#risposte'); w(500); pg.goto(app_url + '#impostazioni'); w(700)
    ok('Da collegare' in carta() and pg.is_enabled('#ast-attivo') and pg.is_checked('#ast-attivo'), 'impostazioni: se risulta acceso senza chiave, la spunta si può togliere', carta()[:120])
    pg.click('#ast-attivo'); w(500)
    ok(doc('impostazioni', 'assistente')['attivo'] is False and pg.is_disabled('#ast-attivo'), 'impostazioni: tolta la spunta, è spento; senza chiave non si riaccende', doc('impostazioni', 'assistente'))
    # la chiave tolta da un altro dispositivo: tornando nelle Impostazioni il riquadro lo sa
    pg.evaluate("window.__finto.astMetti('sk-ant-chiave-di-prova-0123456789')"); pg.evaluate("astLetturaIl = 0"); pg.goto(app_url + '#risposte'); w(500); pg.goto(app_url + '#impostazioni'); w(700)
    ok('Collegato' in carta(), 'impostazioni: una chiave scritta da un altro dispositivo si vede appena si torna qui', carta()[:120])
    pg.evaluate("window.__finto.astMetti('')"); pg.evaluate("astLetturaIl = 0"); pg.goto(app_url + '#risposte'); w(500); pg.goto(app_url + '#impostazioni'); w(700)
    ok('Da collegare' in carta() and 'Collegato' not in carta(), 'impostazioni: una chiave tolta da un altro dispositivo si vede appena si torna qui', carta()[:120])
    pg.goto(app_url + '#risposte'); w(600)
    ok(pg.locator('[data-act=ast-bozza]').count() == 0 and pg.locator('[data-act=risp-claude]').count() == 1, 'risposte: senza chiave torna il pulsante di prima')
    # uscita decisa da fuori (un altro dispositivo, la sessione scaduta) con una conversazione aperta: la finestra si chiude
    remoto('INSERT', 'pal-c5', dict(conv, aggiornata=d(0) + 'T11:00:00.000Z')); w(500)
    pg.click('.c-chat .todo >> nth=0'); w(450)
    ok(pg.evaluate("document.querySelector('#dlg').open"), 'conversazione aperta prima dell\'uscita')
    pg.evaluate("sb.auth.signOut()"); w(600)
    ok(not pg.evaluate("document.querySelector('#dlg').open") and 'PROVA Due' not in pg.inner_text('body'), 'uscita: la conversazione aperta non resta leggibile sopra la schermata di accesso')
    pg.close()

    # lo stato della chiave non si riesce a leggere: il riquadro lo dice, invece di chiedere la chiave come se mancasse
    gu = nuova_pagina(b, E, prima=(dentro, finto_supabase(righe, d(20), d(22)), 'window.__astGuasto = true')); wg = lambda ms=300: gu.wait_for_timeout(ms)
    gu.goto(app_url + '#impostazioni'); wg(1100)
    cg = ' '.join(gu.inner_text('#assistente').split())
    ok('Da verificare' in cg and 'Non riesco a sapere se la chiave c\'è' in cg and 'Da collegare' not in cg, 'impostazioni: se non si riesce a sapere se la chiave c\'è, il riquadro lo dice', cg[:160])
    gu.evaluate("window.__astGuasto = false"); gu.click('[data-act=ast-rileggi]'); wg(500)
    cg = ' '.join(gu.inner_text('#assistente').split())
    ok('Da verificare' not in cg and 'Da collegare' in cg, 'impostazioni: con «Riprova» il riquadro torna a dire com\'è', cg[:120])
    gu.close()

    # sul telefono: il riquadro delle impostazioni sta nello schermo, la conversazione si apre come un foglio
    tel = nuova_pagina(b, E, 390, 844, prima=(dentro, finto_supabase(righe, d(20), d(22)))); wt = lambda ms=300: tel.wait_for_timeout(ms)
    tel.goto(app_url + '#impostazioni'); wt(1100)
    ok(tel.evaluate("document.querySelector('#main').scrollWidth <= document.querySelector('#main').clientWidth") and tel.is_visible('#assistente'), 'telefono: il riquadro dell\'assistente sta nello schermo')
    tel.evaluate("window.__finto.remoto('INSERT', { coll: 'conversazioni', id: 'pal-c9', data: %s })" % json.dumps(conv)); wt(500)
    ok(tel.inner_text('.tabs a[href="#altro"] .cnt') == '1', 'telefono: la conversazione da guardare si vede sulla voce Altro', tel.inner_text('.tabs a[href="#altro"]'))
    tel.goto(app_url + '#risposte'); wt(600); tel.click('.c-chat .todo >> nth=0'); wt(500)
    ok(tel.evaluate("document.querySelector('#dlg').open") and tel.locator('#dlg .ch-m').count() == 4 and tel.evaluate("[...document.querySelectorAll('#dlg .ch-m')].every(m => m.getBoundingClientRect().right <= innerWidth && m.getBoundingClientRect().left >= 0)"), 'telefono: la conversazione sta nello schermo')
    tel.screenshot(path=str(ESITI / 'assistente-conversazione-tel.png'))
    tel.click('#dlg [data-act=dlg-chiudi] >> nth=0'); wt(400)
    tel.evaluate("window.__finto.remoto('INSERT', { coll: 'conversazioni', id: 'pal-c8', data: %s })" % json.dumps(dict(conv, aggiornata=d(0) + 'T12:00:00.000Z', messaggi=[{'d': 'o' if i % 2 == 0 else 'a', 't': 'Messaggio numero %d, abbastanza lungo da occupare un po\' di spazio sullo schermo del telefono.' % i, 'q': d(0) + 'T12:00:00.000Z'} for i in range(30)] + [{'d': 'o', 't': 'ULTIMO MESSAGGIO', 'q': d(0) + 'T12:00:00.000Z'}]))); wt(500)
    tel.click('.c-chat .todo >> nth=0'); wt(600)
    ok(tel.evaluate("(() => { const m = [...document.querySelectorAll('#dlg .ch-m')].pop(), r = m.getBoundingClientRect(); return m.textContent.includes('ULTIMO MESSAGGIO') && r.bottom <= innerHeight && r.top >= 0; })()"),
       'telefono: una conversazione lunga si apre sull\'ultimo messaggio')
    tel.close()
    b.close()
E.chiudi()
