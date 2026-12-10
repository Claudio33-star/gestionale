"""Prova del check-in online e dell'invio alla Polizia, nel browser, senza toccare né il database né il portale veri.

Prima parte: la pagina pubblica per gli ospiti (docs/checkin.html), con una finta funzione del server al posto di quella vera.
Seconda parte: il gestionale con un finto Supabase: il link per gli ospiti, i dati che arrivano mentre la scheda è aperta,
il collegamento con Alloggiati Web e l'invio con un tocco.
Uso: python3 test/checkin.py   (prima: python3 build.py)
"""
import json, datetime
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, finto_supabase, Esito, ESITI, RADICE, DOCS, oggi
ESITI.mkdir(exist_ok=True)
app_url = servi()
ospiti_url = app_url.replace('index.html', 'checkin.html')
t = oggi(); d = lambda n: (t + datetime.timedelta(days=n)).isoformat()
conf = json.loads((RADICE / 'config.json').read_text(encoding='utf-8'))
FUNZIONE = conf['url'].rstrip('/') + '/functions/v1/checkin'
CODICE = 'AbCdEfGhJkLmNpQrStUvWxYz23456789'
# Tabelle di fantasia: i codici non sono quelli veri, i nomi degli stati sì (servono a legarli ai paesi nella lingua dell'ospite).
STATI = ['222222222|ITALIA|', '222222224|GERMANIA|', '222222225|FRANCIA|', '222222226|REGNO UNITO|', "222222227|STATI UNITI D'AMERICA|", '222222228|CECOSLOVACCHIA||1992-12-31', '222222999|APOLIDE|']
DOCUMENTI = ["IDENT|CARTA DI IDENTITA'|", "IDELE|CARTA IDENTITA' ELETTRONICA|", 'PASOR|PASSAPORTO ORDINARIO|', 'PATEN|PATENTE DI GUIDA|', 'PASDI|PASSAPORTO DIPLOMATICO|']
COMUNI = ['111111111|VERONA|VR', '111111112|VERONELLA|VR', "111111116|SANT'AMBROGIO DI VALPOLICELLA|VR", '111111113|PAESE VECCHIO|VR|1975-12-31', '111111114|PAESE NUOVO|MI|1992-03-05', '111111115|PAESE NUOVO|LO']
E = Esito(); ok = E.ok

# ---------- La pagina per gli ospiti ----------
srv = {'apri': 'ok', 'salva': 'ok', 'compilati': 0, 'struttura': 'Residenza di prova', 'rete': True, 'ricevute': [], 'fuori': []}
def finta_funzione(route):
    """Risponde come la funzione "checkin" del server, secondo quello che la prova ha deciso in srv."""
    if not srv['rete']:
        route.abort(); return
    corpo = json.loads(route.request.post_data or '{}'); srv['ricevute'].append((corpo, dict(route.request.headers)))
    a, stato = corpo.get('a'), 200
    if corpo.get('c') != CODICE: stato, out = 404, {'ok': False, 'motivo': 'non-valido'}
    elif a == 'apri':
        if srv['apri'] in ('non-valido', 'scaduto'): stato, out = (404 if srv['apri'] == 'non-valido' else 410), {'ok': False, 'motivo': srv['apri']}
        else: out = {'ok': True, 'struttura': srv['struttura'], 'firma': 'Lo staff', 'telefono': '+39 045 000000', 'titolare': 'Titolare di prova', 'email': 'privacy@example.com', 'dal': d(4), 'al': d(6), 'attesi': 2, 'compilati': srv['compilati'], 'chiuso': '' if srv['apri'] == 'ok' else srv['apri']}
    elif a == 'tabelle': out = {'ok': True, 't': corpo.get('t'), 'righe': {'stati': STATI, 'documenti': DOCUMENTI, 'comuni': COMUNI}[corpo.get('t')]}
    elif a == 'salva':
        if srv['salva'] == 'dati': stato, out = 422, {'ok': False, 'motivo': 'dati', 'errori': [{'i': 1, 'campi': ['cittadinanza']}]}
        elif srv['salva'] == 'controllato': stato, out = 409, {'ok': False, 'motivo': 'controllato'}
        else: srv['compilati'] = len(corpo.get('ospiti', [])); out = {'ok': True, 'n': srv['compilati']}
    else: stato, out = 400, {'ok': False, 'motivo': 'richiesta'}
    route.fulfill(status=stato, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}, body=json.dumps(out))

def pagina_ospiti(browser, larghezza=390, altezza=844, lingua='it-IT', tocco=True):
    pg = browser.new_page(viewport={'width': larghezza, 'height': altezza}, locale=lingua, timezone_id='Europe/Rome', has_touch=tocco, is_mobile=tocco)
    # Niente esce verso internet: tutto fermato, tranne il server locale; la funzione del server è finta.
    def tutto(r):
        if r.request.url.startswith('http://127.0.0.1:'): r.continue_()
        else: srv['fuori'].append(r.request.url); r.abort()
    pg.route('**/*', tutto)
    pg.route(FUNZIONE, finta_funzione)
    E.ascolta(pg, anche=('status of 4',))
    return pg

with sync_playwright() as p:
    b = apri_browser(p)
    pg = pagina_ospiti(b); w = lambda ms=250: pg.wait_for_timeout(ms)
    testo = lambda sel='#pagina': pg.inner_text(sel)

    # link senza codice, o con un codice che non può essere vero: non chiede niente al server
    pg.goto(ospiti_url); w(400)
    ok('Questo link non funziona' in testo() and not srv['ricevute'], 'senza codice: il link non funziona, e il server non viene nemmeno chiamato', testo().replace('\n', ' | '))
    pg.goto(ospiti_url + '#troppo-corto'); pg.reload(); w(400)
    ok('Questo link non funziona' in testo() and not srv['ricevute'], 'codice impossibile: lo stesso')

    # apertura con il codice giusto
    pg.goto(ospiti_url + '#' + CODICE); pg.reload(); w(800)
    ok(pg.inner_text('.pass h1') == 'Residenza di prova' and pg.locator('.capo b').count() == 2 and '2 notti' in testo('.pass') and '2 ospiti' in testo('.pass'), 'apertura: il biglietto del soggiorno con struttura, date, notti e ospiti', testo('.pass').replace('\n', ' | '))
    ok(pg.locator('section[id^=osp-]').count() == 2 and pg.evaluate('S.lingua') == 'it' and pg.evaluate('document.documentElement.lang') == 'it', 'apertura: un riquadro per ogni ospite atteso, nella lingua del telefono')
    primi = [c for c, _ in srv['ricevute']]
    ok(sorted(x.get('a') + ':' + x.get('t', '') for x in primi) == ['apri:', 'tabelle:comuni', 'tabelle:documenti', 'tabelle:stati'] and all(x.get('c') == CODICE for x in primi), 'apertura: chiede il soggiorno e le tabelle (in italiano anche i comuni)', [x.get('a') + ':' + x.get('t', '') for x in primi])
    h = srv['ricevute'][0][1]
    ok(h.get('apikey') == conf['key'] and 'authorization' not in h and h.get('content-type') == 'application/json', 'richieste: solo la chiave pubblica, nessun accesso', {k: h[k] for k in h if k in ('apikey', 'authorization', 'content-type')})
    ok(not srv['fuori'], 'la pagina non chiama nessun altro sito', srv['fuori'])
    csp = pg.evaluate("document.querySelector('meta[http-equiv=Content-Security-Policy]').content")
    ok("default-src 'none'" in csp and 'connect-src ' + conf['url'].rstrip('/') in csp and 'googleapis' not in csp and 'jsdelivr' not in csp, 'regole di sicurezza: la pagina può parlare solo con il database', csp)
    ok(pg.evaluate("document.querySelector('meta[name=robots]').content").startswith('noindex') and pg.evaluate("document.querySelector('meta[name=referrer]').content") == 'no-referrer', 'la pagina non finisce nei motori di ricerca e non dice da dove si arriva')
    r = pg.evaluate("[document.documentElement.scrollWidth, innerWidth, Math.min(...Array.from(document.querySelectorAll('.f input:not([type=checkbox]), .f select')).map(x => parseFloat(getComputedStyle(x).fontSize)))]")
    ok(r[0] <= r[1] and r[2] >= 16, 'telefono: niente scorrimento di lato, e campi abbastanza grandi da non far ingrandire la pagina', r)
    pg.screenshot(path=str(ESITI / 'checkin-tel.png'), full_page=True)
    pg.reload(); w(800)   # la schermata a pagina intera toglie al browser di prova il "dito": ricaricando torna

    # invio a vuoto: dice che cosa manca, senza chiamare il server
    n0 = len(srv['ricevute'])
    ok('Mancano 9 dati' in testo('#osp-0') and 'Mancano 6 dati' in testo('#osp-1') and '0 di 2 ospiti completi' in testo('#avanz'), 'all\'inizio: quanti dati mancano a ognuno', testo('#avanz'))
    pg.tap('#invia'); w(500)
    ok(len(srv['ricevute']) == n0 and pg.locator('#modulo .f.ko').count() == 15 and 'Mancano alcuni dati' in testo('#avviso') and 'Scrivi il cognome' in testo('#osp-0') and pg.is_visible('#privacy-e'), 'invio a vuoto: segna i campi, non manda niente', pg.locator('#modulo .f.ko').count())

    # primo ospite: nato in Italia
    pg.fill('#o0-cognome', 'Prova'); pg.fill('#o0-nome', 'Uno'); pg.tap('#o0-sesso-1')
    pg.fill('#o0-gg', '12x'); pg.select_option('#o0-mm', '3'); pg.fill('#o0-aaaa', '1985'); w(150)
    ok(pg.input_value('#o0-gg') == '12' and pg.evaluate('dataISO(S.ospiti[0])') == '1985-03-12' and pg.locator('#osp-0 .f.ko').count() == 5, 'i campi sistemati smettono di essere segnati; nel giorno entrano solo cifre', pg.locator('#osp-0 .f.ko').count())
    pg.tap('#o0-comune'); pg.keyboard.type('vero', delay=30); w(900)
    ok(pg.locator('#o0-comune-l li').count() == 2 and testo('#o0-comune-l li >> nth=0') == 'Verona (VR)' and pg.get_attribute('#o0-comune', 'aria-expanded') == 'true', 'comune di nascita: scrivendo compaiono i comuni', testo('#o0-comune-l').replace('\n', ' | '))
    su = pg.evaluate("[Math.round(document.querySelector('#o0-comune').getBoundingClientRect().top), Math.round(scrollY), tocco()]")
    ok(su[0] < 200, 'telefono: il campo sale in cima, così la tastiera non copre l\'elenco', su)
    pg.tap('#o0-comune-l li >> nth=0'); w(300)
    ok(pg.input_value('#o0-comune') == 'Verona (VR)' and pg.input_value('#o0-citt') == 'Italia' and pg.evaluate('S.ospiti[0].comune.c') == '111111111' and pg.get_attribute('#o0-doc-it', 'aria-checked') == 'true', 'comune scelto: la cittadinanza italiana e il documento rilasciato in Italia vengono proposti')
    pg.fill('#o0-comune', 'paese'); w(300)
    voci = lambda: [x.strip() for x in testo('#o0-comune-l').split('\n') if x.strip()]
    ok(voci() == ['Paese Nuovo (MI)', 'fino al 05/03/1992', 'Paese Nuovo (LO)'], 'comuni cessati: per chi è nato nel 1985 viene prima quello che valeva allora, con la data; quello cessato prima non compare', voci())
    pg.fill('#o0-aaaa', '1995'); pg.fill('#o0-comune', 'paese'); w(300)
    ok(voci() == ['Paese Nuovo (LO)'], 'comuni cessati: per chi è nato dopo resta solo quello attuale', voci())
    pg.fill('#o0-aaaa', '1960'); pg.fill('#o0-comune', 'paese v'); w(300)
    ok(voci() == ['Paese Vecchio (VR)', 'fino al 31/12/1975'], 'comuni cessati: per chi è nato nel 1960 c\'è anche quello cessato nel 1975', voci())
    pg.fill('#o0-aaaa', '1985'); pg.fill('#o0-comune', "sant'amb"); w(300)
    pg.keyboard.press('Enter'); w(300)
    ok(pg.input_value('#o0-comune') == "Sant'Ambrogio di Valpolicella (VR)", 'il tasto di conferma della tastiera sceglie la prima voce; i nomi sono scritti in modo leggibile', pg.input_value('#o0-comune'))
    pg.select_option('#o0-docTipo', 'IDENT'); pg.fill('#o0-docNumero', 'ca 123-45 xy')
    pg.fill('#o0-docComune', 'verona'); w(300); pg.tap('#o0-privacy-fuori') if pg.locator('#o0-privacy-fuori').count() else pg.evaluate("document.querySelector('#o0-docComune').blur()"); w(400)
    ok(pg.input_value('#o0-docComune') == 'Verona (VR)' and pg.evaluate('S.ospiti[0].docComune.c') == '111111111', 'chi scrive il nome per intero e passa oltre ha scelto lo stesso, se quel nome è uno solo', pg.input_value('#o0-docComune'))
    ok('Completo' in testo('#osp-0-p') and '1 di 2 ospiti completi' in testo('#avanz'), 'primo ospite completo', testo('#avanz'))

    # secondo ospite: nato all'estero, niente documento
    pg.fill('#o1-cognome', 'Prova'); pg.fill('#o1-nome', 'Due'); pg.tap('#o1-sesso-2')
    pg.fill('#o1-gg', '3'); pg.select_option('#o1-mm', '11'); pg.fill('#o1-aaaa', '2015')
    pg.tap('#o1-nato-estero'); w(200)
    ok(pg.locator('#o1-paese').count() == 1 and pg.locator('#o1-comune').count() == 0 and pg.locator('#o1-docTipo').count() == 0, 'nato all\'estero: si sceglie il paese; a chi accompagna non si chiede il documento')
    pg.tap('#o1-paese'); w(250)
    pg.keyboard.type('deut', delay=30); w(300)
    ok(testo('#o1-paese-l').strip() == 'Germania', 'paesi: si trovano in qualunque lingua (Deutschland)', testo('#o1-paese-l'))
    pg.fill('#o1-paese', 'ital'); w(250)
    ok('Nessun risultato' in testo('#o1-paese-l'), 'nato all\'estero: l\'Italia non è tra i paesi (per quella c\'è «In Italia»)', testo('#o1-paese-l'))
    pg.fill('#o1-paese', 'cecos'); w(250)
    ok('Nessun risultato' in testo('#o1-paese-l'), 'gli stati cessati non vengono proposti agli ospiti', testo('#o1-paese-l'))
    pg.fill('#o1-paese', 'usa'); w(250); pg.tap('#o1-paese-l li >> nth=0'); w(300)
    ok(pg.input_value('#o1-paese') == 'Stati Uniti' and pg.input_value('#o1-citt') == 'Stati Uniti' and pg.evaluate('codicePaese(S.ospiti[1].citt)') == '222222227', 'paese scelto: la stessa cittadinanza viene proposta', pg.input_value('#o1-citt'))
    pg.fill('#o1-citt', 'apol'); w(250); pg.tap('#o1-citt-l li >> nth=0'); w(300)
    ok(pg.input_value('#o1-citt') == 'Apolide' and pg.input_value('#o1-paese') == 'Stati Uniti', 'cittadinanza: si può cambiare a mano, e c\'è anche Apolide')
    pg.fill('#o1-citt', 'franc'); w(250); pg.tap('#o1-citt-l li >> nth=0'); w(300)
    ok('2 di 2 ospiti completi' in testo('#avanz') and pg.locator('#modulo .f.ko').count() == 0, 'tutti e due completi', testo('#avanz'))

    # quello che si è scritto resta se la pagina si ricarica
    w(500); pg.reload(); w(800)
    ok(pg.input_value('#o0-cognome') == 'Prova' and pg.input_value('#o1-paese') == 'Stati Uniti' and pg.input_value('#o0-comune') == "Sant'Ambrogio di Valpolicella (VR)" and '2 di 2 ospiti completi' in testo('#avanz'), 'ricaricando la pagina i dati scritti ci sono ancora', testo('#avanz'))

    # informativa e invio
    pg.tap('#invia'); w(400)
    ok('Conferma di aver letto' in testo('#privacy-e') and srv['compilati'] == 0, 'senza la casella della privacy non parte')
    pg.tap('[data-az=informativa]'); w(300)
    ok(pg.evaluate("document.querySelector('#informativa').open") and 'Titolare di prova' in testo('#informativa') and 'privacy@example.com' in testo('#informativa') and 'art. 109' in testo('#informativa'), 'informativa: dice chi tratta i dati, perché e come scrivergli')
    pg.tap('[data-az=chiudi-inf]'); w(200)
    pg.tap('#privacy-ok'); pg.tap('#invia'); w(700)
    inviato = [c for c, _ in srv['ricevute'] if c.get('a') == 'salva'][-1]
    ok(inviato['gruppo'] == 'famiglia' and inviato['lingua'] == 'it' and len(inviato['ospiti']) == 2, 'invio: partono due ospiti, come famiglia, con la lingua usata')
    ok(inviato['ospiti'][0] == {'cognome': 'Prova', 'nome': 'Uno', 'sesso': '1', 'nascita': '1985-03-12', 'natoItalia': True, 'cittadinanza': '222222222', 'comuneNascita': '111111116', 'docTipo': 'IDENT', 'docNumero': 'ca 123-45 xy', 'docLuogo': '111111111'}, 'invio: del primo ospite partono i dati e i codici dei luoghi, non i nomi', inviato['ospiti'][0])
    ok(inviato['ospiti'][1] == {'cognome': 'Prova', 'nome': 'Due', 'sesso': '2', 'nascita': '2015-11-03', 'natoItalia': False, 'cittadinanza': '222222225', 'statoNascita': '222222227'}, 'invio: chi accompagna non ha documento', inviato['ospiti'][1])
    ok('Fatto, grazie!' in testo() and 'Dati ricevuti' in testo('.pass') and 'Portate con voi i documenti' in testo() and pg.locator('#modulo').count() == 0, 'dopo l\'invio: conferma, e il promemoria dei documenti', testo('.esito').replace('\n', ' | '))
    ok(pg.evaluate("sessionStorage.length") == 0, 'dopo l\'invio nel telefono non resta niente di quello che è stato scritto')
    pg.screenshot(path=str(ESITI / 'checkin-fatto.png'))
    pg.tap('[data-az=correggi]'); w(300)
    ok(pg.input_value('#o0-cognome') == 'Prova' and pg.locator('#modulo .f.ko').count() == 0, 'correggi: si torna al modulo con i dati appena scritti')
    pg.reload(); w(800)
    ok(pg.input_value('#o0-cognome') == '' and 'Abbiamo già ricevuto i dati di 2 ospiti' in testo('.nota'), 'riaprendo il link i dati non si rileggono: il server non li restituisce a chi ha solo il link', testo('.nota'))

    # un ospite in più, in gruppo; errore visto solo dal server
    pg.tap('[data-az=aggiungi]'); w(400)
    ok(pg.locator('section[id^=osp-]').count() == 3 and '3 ospiti' in testo('.pass'), 'aggiungi un ospite')
    pg.fill('#o2-cognome', 'Prova'); pg.tap('[data-az=rimuovi][data-i="2"]'); w(200)
    ok(pg.locator('section[id^=osp-]').count() == 3 and testo('[data-az=rimuovi][data-i="2"]').strip().endswith('?'), 'togliere un ospite già scritto chiede un secondo tocco')
    pg.tap('[data-az=rimuovi][data-i="2"]'); w(300)
    ok(pg.locator('section[id^=osp-]').count() == 2 and pg.locator('[data-az=rimuovi][data-i="0"]').count() == 0, 'ospite tolto; il primo non si può togliere')
    pg.tap('#og-gruppo-gruppo'); w(150)
    ok(pg.evaluate('S.gruppo') == 'gruppo', 'viaggiano come gruppo')
    for i, (c, n, s, a) in enumerate([('Prova', 'Tre', '1', '1970'), ('Prova', 'Quattro', '2', '1972')]):
        pg.fill(f'#o{i}-cognome', c); pg.fill(f'#o{i}-nome', n); pg.tap(f'#o{i}-sesso-{s}'); pg.fill(f'#o{i}-gg', '1'); pg.select_option(f'#o{i}-mm', '1'); pg.fill(f'#o{i}-aaaa', a)
        pg.tap(f'#o{i}-nato-estero'); w(150); pg.fill(f'#o{i}-paese', 'germ'); w(250); pg.tap(f'#o{i}-paese-l li >> nth=0'); w(250)
    pg.select_option('#o0-docTipo', 'PASOR'); pg.fill('#o0-docNumero', 'C01X00T47'); w(150)
    ok(pg.get_attribute('#o0-doc-estero', 'aria-checked') == 'true' and pg.input_value('#o0-docPaese') == 'Germania' and '2 di 2' in testo('#avanz'), 'cittadino tedesco: il passaporto rilasciato in Germania viene proposto', pg.input_value('#o0-docPaese'))
    srv['salva'] = 'dati'; pg.tap('#privacy-ok'); pg.tap('#invia'); w(700)
    ok(pg.locator('#osp-1 .f.ko[data-campo=cittadinanza]').count() == 1 and 'Mancano alcuni dati' in testo('#avviso') and pg.locator('#modulo').count() == 1, 'un errore visto solo dal server finisce sul campo giusto', testo('#avviso'))
    srv['salva'] = 'controllato'; pg.fill('#o1-nome', 'Quattro'); pg.tap('#invia'); w(700)
    ok('È tutto a posto' in testo() and pg.locator('#modulo').count() == 0, 'se nel frattempo i documenti sono stati controllati, il modulo si chiude')
    srv['salva'] = 'ok'

    # altre lingue
    pg.close(); pg = pagina_ospiti(b, lingua='de-DE'); w = lambda ms=250: pg.wait_for_timeout(ms); testo = lambda sel='#pagina': pg.inner_text(sel)
    n1 = len(srv['ricevute'])
    pg.goto(ospiti_url + '#' + CODICE); w(800)
    ok('Online-Check-in' in testo('.cima') and 'Nachname' in testo('#osp-0') and pg.get_attribute('#o0-nato-estero', 'aria-checked') == 'true' and 'Nächte' in testo('.pass') and 'Anreise' in testo('.pass'), 'telefono in tedesco: pagina in tedesco, e si parte da «nato all\'estero»', testo('.cima b'))
    ok(not any(c.get('t') == 'comuni' for c, _ in srv['ricevute'][n1:]), 'chi non è italiano non scarica l\'elenco dei comuni finché non gli serve')
    pg.tap('#o0-paese'); w(350)
    ok([x.strip() for x in testo('#o0-paese-l').split('\n') if x.strip()] == ['Deutschland'], 'paesi: prima di scrivere vengono proposti quelli più probabili per la lingua (tra quelli della tabella)', testo('#o0-paese-l').replace('\n', ' | '))
    pg.select_option('#lingua', 'en'); w(300)
    ok('Online check-in' in testo('.cima') and 'Surname' in testo('#osp-0') and pg.evaluate('document.documentElement.lang') == 'en' and 'nights' in testo('.pass'), 'la lingua si cambia dalla pagina')
    pg.tap('#o0-nato-it'); w(200); pg.tap('#o0-comune'); pg.keyboard.type('vero', delay=30); w(600)
    ok(any(c.get('t') == 'comuni' for c, _ in srv['ricevute'][n1:]) and testo('#o0-comune-l li >> nth=0') == 'Verona (VR)', 'nato in Italia: l\'elenco dei comuni arriva quando serve')
    pg.select_option('#lingua', 'fr'); w(250); fr = testo()
    pg.select_option('#lingua', 'es'); w(250)
    ok('Enregistrement en ligne' in fr and 'Check-in online' in testo('.cima') and 'Apellidos' in testo('#osp-0') and not any(x in testo() + fr for x in ('undefined', '[object', 'NaN')), 'francese e spagnolo: testi al loro posto')

    # link chiuso, scaduto, sbagliato, rete assente, nomi con caratteri strani
    srv['apri'] = 'controllato'; pg.reload(); w(700)
    ok('Todo está en orden' in testo() and pg.locator('#modulo').count() == 0 and pg.locator('.pass').count() == 1, 'documenti già controllati: niente modulo, solo la conferma')
    pg.select_option('#lingua', 'it'); w(200)
    srv['apri'] = 'scaduto'; pg.reload(); w(700)
    ok('Link scaduto' in testo() and pg.locator('#modulo').count() == 0, 'soggiorno finito: il link è scaduto')
    srv['apri'] = 'non-valido'; pg.reload(); w(700)
    ok('Questo link non funziona' in testo(), 'codice che il server non conosce: il link non funziona')
    srv['apri'] = 'ok'; srv['rete'] = False; pg.reload(); w(900)
    ok('Non riesco a collegarmi' in testo() and pg.locator('[data-az=riprova]').count() == 1, 'senza rete: lo dice e offre di riprovare')
    srv['rete'] = True; srv['struttura'] = '<img src=x onerror="window.__bucato=1">Residenza & "Prova"'; pg.tap('[data-az=riprova]'); w(900)
    ok(pg.inner_text('.pass h1') == '<img src=x onerror="window.__bucato=1">Residenza & "Prova"' and pg.evaluate('window.__bucato') is None and pg.locator('.pass img').count() == 0, 'riprova: la pagina si apre; un nome con caratteri strani resta testo')
    srv['struttura'] = 'Residenza di prova'
    pg.close()

    # computer
    pg = pagina_ospiti(b, 1360, 900, 'en-GB', tocco=False); w = lambda ms=250: pg.wait_for_timeout(ms)
    pg.goto(ospiti_url + '#' + CODICE); w(800)
    pg.click('#o0-paese'); pg.keyboard.type('unit', delay=20); w(250); pg.keyboard.press('ArrowDown'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('Enter'); w(300)
    ok(pg.input_value('#o0-paese') == 'United States' and pg.evaluate("document.activeElement.id") == 'o0-paese', 'computer: l\'elenco si usa con le frecce e Invio, e il cursore resta nel campo', pg.input_value('#o0-paese'))
    pg.focus('#o0-sesso-1'); pg.keyboard.press('ArrowRight'); w(150)
    ok(pg.evaluate('S.ospiti[0].sesso') == '2' and pg.evaluate("document.activeElement.id") == 'o0-sesso-2', 'computer: le scelte a due voci si cambiano con le frecce')
    r = pg.evaluate("[Math.round(document.querySelector('.pass').getBoundingClientRect().width), document.documentElement.scrollWidth <= innerWidth]")
    ok(520 <= r[0] <= 600 and r[1], 'computer: una colonna stretta al centro', r)
    pg.screenshot(path=str(ESITI / 'checkin.png'), full_page=True)
    pg.close()

    # la memoria dell'app non deve mai tenere la pagina degli ospiti al posto del gestionale
    sw = (DOCS / 'sw.js').read_text(encoding='utf-8')
    guscio = sw.split('GUSCIO = ')[1].split(']')[0]
    ok("/\\/(checkin|chat)\\.html$/.test(u.pathname)) return;" in sw and 'checkin.html' not in guscio and 'chat.html' not in guscio, 'le pagine per gli ospiti (check-in e chat) non vengono tenute in memoria dall\'app')

    # ---------- Il gestionale ----------
    ospite = {'tipo': '17', 'cognome': 'PROVA', 'nome': 'OSPITE', 'sesso': '1', 'nascita': '1980-01-01', 'natoItalia': True, 'comuneNascita': {'c': '111111111', 'd': 'VERONA', 'p': 'VR'}, 'cittadinanza': {'c': '222222222', 'd': 'ITALIA', 'p': ''}, 'docTipo': 'IDENT', 'docNumero': 'AA1234567', 'docLuogo': {'c': '111111111', 'd': 'VERONA', 'p': 'VR'}}
    ospite2 = {'tipo': '19', 'cognome': 'PROVA', 'nome': 'SECONDA', 'sesso': '2', 'nascita': '1985-05-05', 'natoItalia': False, 'statoNascita': {'c': '222222224', 'd': 'GERMANIA', 'p': ''}, 'cittadinanza': {'c': '222222224', 'd': 'GERMANIA', 'p': ''}}
    righe = [
     {'coll': 'strutture', 'id': 'pal', 'data': {'nome': 'Residenza di prova', 'tassa': 3.5, 'ordine': 1}},
     {'coll': 'unita', 'id': 'p1', 'data': {'nome': 'Camera 1', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 120, 'ordine': 1, 'attiva': True}},
     {'coll': 'unita', 'id': 'p2', 'data': {'nome': 'Camera 2', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 160, 'ordine': 2, 'attiva': True}},
     {'coll': 'prenotazioni', 'id': 'a', 'data': {'unitaId': 'p1', 'arrivo': d(0), 'partenza': d(2), 'referente': 'PROVA Uno', 'telefono': '+49 151 0000000', 'adulti': 2, 'bambini': 0, 'canale': 'booking', 'totale': 300, 'stato': 'confermata', 'pagato': True, 'note': '', 'ospiti': []}},
     {'coll': 'prenotazioni', 'id': 'k', 'data': {'unitaId': 'p2', 'arrivo': d(0), 'partenza': d(1), 'referente': 'PROVA Pronta', 'adulti': 1, 'bambini': 0, 'canale': 'diretto', 'totale': 100, 'stato': 'confermata', 'pagato': True, 'note': '', 'ospiti': [dict(ospite, tipo='16')]}},
     {'coll': 'prenotazioni', 'id': 'z', 'data': {'unitaId': 'p2', 'arrivo': d(5), 'partenza': d(7), 'referente': 'PROVA Futura', 'adulti': 1, 'bambini': 0, 'canale': 'diretto', 'totale': 100, 'stato': 'confermata', 'pagato': True, 'note': '', 'ospiti': [dict(ospite, tipo='16')]}},
     {'coll': 'impostazioni', 'id': 'generale', 'data': {'tassaMaxNotti': 4}},
     {'coll': 'impostazioni', 'id': 'ospiti-pal', 'data': {'firma': 'Lo staff della Residenza'}},
     {'coll': 'tabelle', 'id': 'stati-0', 'data': {'tipo': 'stati', 'righe': ['222222222|ITALIA|', '222222224|GERMANIA|']}},
     {'coll': 'tabelle', 'id': 'comuni-0', 'data': {'tipo': 'comuni', 'righe': ['111111111|VERONA|VR']}},
     {'coll': 'tabelle', 'id': 'documenti-0', 'data': {'tipo': 'documenti', 'righe': ["IDENT|CARTA DI IDENTITA'|"]}},
    ]
    # Si parte già dentro: la sessione è nel finto database.
    dentro = "localStorage.getItem('finto-supabase') || localStorage.setItem('finto-supabase', JSON.stringify({ utenti: { 'titolare@example.com': { password: 'x', confermato: true } }, membri: ['titolare@example.com'], docs: %s, sessione: { user: { email: 'titolare@example.com' } }, chiamate: [] }))" % json.dumps(righe)
    pg = nuova_pagina(b, E, prima=(dentro, finto_supabase(righe, d(20), d(22)))); w = lambda ms=300: pg.wait_for_timeout(ms)
    pg.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    doc = lambda i: pg.evaluate("window.__finto.docs().find(r => r.coll === 'prenotazioni' && r.id === '%s').data" % i)
    pg.goto(app_url + '#prenotazioni'); w(1000)
    ok(not pg.is_visible('#accesso') and pg.inner_text('.versione') == 'Versione 19', 'gestionale: dentro, versione 19')

    # il link per gli ospiti
    pg.click('[data-act=apri][data-id=a]'); w(400)
    ok(pg.locator('[data-act=ck-crea]').count() == 1 and pg.locator('#ck-link').count() == 0 and 'Collega Alloggiati Web' in pg.inner_text('#dlg-invio'), 'scheda: si può creare il link; per inviare manca ancora il collegamento con Alloggiati Web', pg.inner_text('#dlg-invio').replace('\n', ' | '))
    pg.click('[data-act=ck-crea]'); w(500)
    codice = doc('a').get('checkin', {}).get('codice', '')
    ok(len(codice) == 32 and codice.isalnum() and pg.input_value('#ck-link') == ospiti_url + '#' + codice and pg.evaluate("document.querySelector('#dlg').open") and 'In attesa degli ospiti' in pg.inner_text('#dlg-checkin'), 'link creato: scritto subito nella prenotazione, la scheda resta aperta', len(codice))
    ok(pg.get_attribute('[data-act=ck-lingua][data-v=de]', 'aria-pressed') == 'true' and pg.input_value('#ck-msg').startswith('Guten Tag PROVA Uno,') and (ospiti_url + '#' + codice) in pg.input_value('#ck-msg') and pg.input_value('#ck-msg').endswith('Lo staff della Residenza'), 'messaggio pronto: nella lingua del prefisso telefonico, con nome, link e firma')
    pg.click('[data-act=ck-lingua][data-v=it]'); w(150)
    pg.click('[data-act=ck-copia-msg]'); w(300)
    ok(pg.evaluate('navigator.clipboard.readText()') == pg.input_value('#ck-msg') and pg.input_value('#ck-msg').startswith('Buongiorno PROVA Uno,') and 'Messaggio copiato' in pg.inner_text('#toast'), 'copia il messaggio: finisce negli appunti, nella lingua scelta')
    pg.click('[data-act=ck-copia-link]'); w(300)
    ok(pg.evaluate('navigator.clipboard.readText()') == ospiti_url + '#' + codice and 'Link copiato' in pg.inner_text('#toast'), 'copia il link')
    # con la scheda aperta l'avviso in basso deve vedersi: sta dentro la scheda, sopra ai pulsanti in fondo, e niente lo copre
    visto = "(() => { const t = document.querySelector('#toast'), r = t.getBoundingClientRect(); t.style.pointerEvents = 'auto'; const sopra = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); t.style.pointerEvents = ''; const f = document.querySelector('.dlg-f').getBoundingClientRect(), s = document.querySelector('#dlg').getBoundingClientRect(); return [sopra === t, t.classList.contains('on'), r.bottom <= f.top, r.left >= s.left && r.right <= s.right]; })()"
    ok(all(pg.evaluate(visto)), 'con la scheda aperta l\'avviso si vede: sta dentro la scheda, sopra ai pulsanti in fondo', pg.evaluate(visto))
    pg.screenshot(path=str(ESITI / 'scheda-avviso.png'))
    # dove il browser non lascia copiare nel modo di oggi (succede nel browser dentro Claude) si copia nel modo di una volta
    pg.evaluate("void (navigator.clipboard.writeText = async () => { throw new DOMException('negato', 'NotAllowedError'); })")
    pg.click('[data-act=ck-copia-msg]'); w(300)
    ok(pg.evaluate('navigator.clipboard.readText()') == pg.input_value('#ck-msg') and 'Messaggio copiato' in pg.inner_text('#toast') and pg.locator('textarea[aria-hidden]').count() == 0, 'copia negata dal browser: il messaggio finisce lo stesso negli appunti, e non resta niente in giro')
    pg.click('#ck-link'); w(300)
    ok(pg.evaluate('navigator.clipboard.readText()') == ospiti_url + '#' + codice and 'Link copiato' in pg.inner_text('#toast'), 'premere sul link lo copia')
    pg.evaluate("void (document.execCommand = () => false)")
    pg.click('[data-act=ck-copia-msg]'); w(300)
    r = pg.evaluate("[document.activeElement.id, document.activeElement.selectionStart, document.activeElement.selectionEnd === document.activeElement.value.length]")
    ok('non riesco a copiare' in pg.inner_text('#toast') and r == ['ck-msg', 0, True] and pg.evaluate('navigator.clipboard.readText()') == ospiti_url + '#' + codice, 'se non si può copiare in nessun modo lo dice, e lascia il testo selezionato per copiarlo a mano', r)
    pg.evaluate("delete document.execCommand; delete navigator.clipboard.writeText"); w(100)

    # gli ospiti compilano mentre la scheda è aperta e chi la usa sta scrivendo una nota
    pg.fill('#b-note', 'Arrivano alle 18'); w(100)
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'prenotazioni', id: 'a', data: Object.assign({}, window.__finto.docs().find(r => r.id === 'a').data, { ospiti: %s, checkin: { n: 2, lingua: 'de', gruppo: 'famiglia', compilato: new Date().toISOString(), creato: 'x', codice: '%s' } }) })" % (json.dumps([ospite, ospite2]), codice)); w(500)
    ok(pg.locator('#dlg-ospiti details.osp').count() == 2 and 'Compilato: 2 ospiti' in pg.inner_text('#dlg-checkin') and 'check-in online' in pg.inner_text('#toast') and pg.input_value('#b-note') == 'Arrivano alle 18', 'gli ospiti compilano: i loro dati entrano nella scheda aperta, e la nota che si stava scrivendo resta', pg.inner_text('#dlg-checkin').replace('\n', ' | ')[:80])
    pg.click('#dlg-form button[type=submit]'); w(600)
    x = doc('a')
    ok(len(x['ospiti']) == 2 and x['checkin'].get('compilato') and x['note'] == 'Arrivano alle 18' and x['ospiti'][0]['docNumero'] == 'AA1234567', 'salvando la scheda i dati degli ospiti non vengono cancellati')
    # stessa cosa se l'aggiornamento dal vivo si è perso: prima di salvare si rilegge
    pg.click('[data-act=apri][data-id=a]'); w(400)
    pg.fill('#b-note', 'Arrivano alle 19')
    pg.evaluate("(() => { const k = 'finto-supabase', m = JSON.parse(localStorage.getItem(k)), r = m.docs.find(x => x.id === 'a'); r.data.ospiti[1].nome = 'CAMBIATA ALTROVE'; r.data.pagato = false; localStorage.setItem(k, JSON.stringify(m)); })()")
    pg.click('#dlg-form button[type=submit]'); w(700)
    x = doc('a')
    ok(x['ospiti'][1]['nome'] == 'CAMBIATA ALTROVE' and x['pagato'] is False and x['note'] == 'Arrivano alle 19', 'un cambiamento arrivato senza avviso non viene sovrascritto: prima di salvare la scheda rilegge', [x['ospiti'][1]['nome'], x['pagato'], x['note']])

    # finché Alloggiati Web non è collegato, dall'elenco delle schedine non si può inviare
    pg.goto(app_url + '#schedine'); w(700)
    schedine_prima = pg.locator('[data-act=alg-invia]').count()
    # collegare Alloggiati Web
    pg.goto(app_url + '#impostazioni'); w(700)
    ok('Da collegare' in pg.inner_text('#alloggiati') and pg.locator('[data-alg]').count() == 0 and pg.locator('[data-act=alg-cambia]').count() == 1, 'impostazioni: Alloggiati Web da collegare, con un solo pulsante per struttura')
    pg.click('[data-act=alg-cambia]'); w(250)
    ok(pg.locator('#alg-password-pal[type=password]').count() == 1 and pg.locator('#alg-wskey-pal[type=password]').count() == 1 and pg.locator('#alg-utente-pal').count() == 1, 'collega questa struttura: compaiono i tre campi; password e chiave non si leggono sullo schermo')
    pg.click('[data-act=alg-salva]'); w(300)
    ok('Servono tutti e tre' in pg.inner_text('#toast') and pg.evaluate('window.__finto.alg()') == {}, 'senza i tre dati non salva niente')
    pg.fill('#alg-utente-pal', 'PROVA01'); pg.click('#alg-password-pal'); pg.keyboard.type('sbagliata'); pg.click('#alg-wskey-pal'); pg.keyboard.type('CHIAVE-di-PROVA+/=='); w(150)
    # un aggiornamento che arriva mentre si scrive non deve cancellare i campi
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'impostazioni', id: 'generale', data: { tassaMaxNotti: 4, cancellaDoc: true } })"); pg.click('#titolo'); w(400)
    ok(pg.input_value('#alg-utente-pal') == 'PROVA01' and pg.input_value('#alg-wskey-pal') == 'CHIAVE-di-PROVA+/==', 'la pagina si ridisegna senza perdere quello che si stava scrivendo')
    pg.click('[data-act=alg-salva]'); w(900)
    ok(pg.evaluate('window.__finto.segreti()') == {'pal': {'password': 'sbagliata', 'wskey': 'CHIAVE-di-PROVA+/=='}} and 'non ha accettato l\'accesso' in pg.inner_text('#alloggiati') and 'Utente o password errati' in pg.inner_text('#alloggiati'), 'credenziali sbagliate: salvate, ma la verifica dice che il portale non le accetta', pg.inner_text('#alloggiati .avviso').replace('\n', ' | '))
    pg.click('[data-act=alg-cambia]'); w(200)
    pg.fill('#alg-utente-pal', ' PROVA01 '); pg.click('#alg-password-pal'); pg.keyboard.type('password-del-portale'); pg.click('#alg-wskey-pal'); pg.keyboard.type(' CHIAVE-di-PROVA+/== ')
    pg.click('[data-act=alg-salva]'); w(900)
    ok(pg.evaluate('window.__finto.segreti()') == {'pal': {'password': 'password-del-portale', 'wskey': 'CHIAVE-di-PROVA+/=='}} and pg.evaluate('window.__finto.alg().pal.utente') == 'PROVA01', 'credenziali giuste: salvate senza gli spazi finiti per sbaglio prima e dopo')
    ok('Collegata con l\'utente PROVA01' in pg.inner_text('#alloggiati') and 'Collegamento riuscito' in pg.inner_text('#alloggiati') and pg.locator('#alg-password-pal').count() == 0, 'collegata: lo dice, e i campi spariscono', pg.inner_text('#alloggiati .alg-str').replace('\n', ' | ')[:120])
    tutto = pg.evaluate("document.documentElement.outerHTML + JSON.stringify(ui) + JSON.stringify(S.alg) + JSON.stringify(Object.keys(localStorage).filter(k => k !== 'finto-supabase').map(k => localStorage.getItem(k)))")
    ok('password-del-portale' not in tutto and 'CHIAVE-di-PROVA' not in tutto, 'dopo il salvataggio password e chiave non restano da nessuna parte nell\'app')
    ch = pg.evaluate('window.__finto.chiamate()')
    ok(ch.count('rpc:alloggiati_salva') == 2 and 'fn:alloggiati:prova' in ch and 'rpc:alloggiati_credenziali' not in ch, 'l\'app salva e verifica, ma non chiede mai di rileggere le credenziali')
    pg.screenshot(path=str(ESITI / 'alloggiati.png'))

    # invio con un tocco dalla scheda
    pg.goto(app_url + '#schedine'); w(700)
    ok('Collega Alloggiati Web' in pg.inner_text('.passo.fatto') and pg.locator('[data-act=alg-invia]').count() == 2 and schedine_prima == 0, 'schedine: primo passo fatto, e le prenotazioni pronte hanno il pulsante per inviare', pg.locator('[data-act=alg-invia]').count())
    pg.screenshot(path=str(ESITI / 'schedine.png'))
    pg.click('[data-act=apri][data-id=z] >> nth=0') if pg.locator('[data-act=apri][data-id=z]').count() else pg.evaluate("apriPren('z')"); w(400)
    ok(pg.locator('[data-act=ck-invia]').count() == 0 and 'dal giorno dell\'arrivo' in pg.inner_text('#dlg-invio'), 'arrivo futuro: non si può inviare prima, e la scheda spiega perché')
    pg.keyboard.press('Escape'); w(200)
    pg.click('[data-act=apri][data-id=a] >> nth=0'); w(400)
    ok('2 schedine pronte' in pg.inner_text('#dlg-invio') and pg.locator('[data-act=ck-invia]').count() == 1, 'scheda: schedine pronte e pulsante per inviare')
    pg.screenshot(path=str(ESITI / 'scheda-invio.png'))
    # il portale trova un errore: non registra niente, e la scheda dice a chi
    pg.evaluate("window.__algEsito = { ok: false, motivo: 'righe', valide: 1, dettaglio: [{ ok: true, testo: '' }, { ok: false, testo: 'Codice dello stato di nascita errato' }] }")
    pg.click('[data-act=ck-invia]'); pg.click('[data-act=ck-invia]'); w(450)
    ok('Conferma' in pg.inner_text('[data-act=ck-invia]') and pg.evaluate('window.__finto.inviate().length') == 0, 'invio: chiede conferma, e un doppio clic fatto per sbaglio non invia')
    pg.click('[data-act=ck-invia]'); w(900)
    x = doc('a'); inv = pg.evaluate('window.__finto.inviate()')
    ok(len(inv) == 1 and inv[0]['struttura'] == 'pal' and inv[0]['prenotazione'] == 'a' and len(inv[0]['righe']) == 2 and all(len(r) == 168 for r in inv[0]['righe']) and inv[0]['righe'][0].startswith('17') and 'idAppartamento' not in inv[0], 'invio: partono le righe della prenotazione, il capofamiglia per primo')
    ok(not x.get('schedineInviate') and x['checkin'].get('controllato') and 'PROVA CAMBIATA ALTROVE: Codice dello stato di nascita errato' in pg.inner_text('#dlg-invio') and 'non ha registrato niente' in pg.inner_text('#dlg-invio'), 'errore del portale: niente è segnato come inviato, la scheda dice a chi e perché; i documenti risultano controllati', pg.inner_text('#dlg-invio').replace('\n', ' | ')[:160])
    ok('chiuso' in pg.inner_text('#dlg-checkin') and pg.locator('#ck-link').count() == 0, 'dopo il controllo dei documenti il link per gli ospiti è chiuso')
    # secondo tentativo: va
    pg.evaluate("window.__algEsito = null")
    pg.click('[data-act=ck-invia]'); w(450); pg.click('[data-act=ck-invia]'); w(1000)
    x = doc('a')
    ok(x.get('schedineInviate') and x['alloggiati']['esito'] == 'ok' and x['alloggiati']['righe'] == 2 and x['ospiti'][0]['docNumero'] == '' and x['note'] == 'Arrivano alle 19', 'invio riuscito: la prenotazione è segnata dal server, i numeri dei documenti cancellati')
    ok('Inviate alla Polizia' in pg.inner_text('#dlg-invio') and 'Con Alloggiati Web' in pg.inner_text('#dlg-invio') and pg.locator('[data-act=ck-invia]').count() == 0 and 'Inviata' in pg.inner_text('#dlg-ospiti') and 'Schedine inviate' in pg.inner_text('#toast'), 'la scheda lo mostra da sola', pg.inner_text('#dlg-invio').replace('\n', ' | '))
    pg.click('[data-act=dlg-chiudi] >> nth=0'); w(300)

    # invio dall'elenco delle schedine
    ok(pg.locator('[data-act=alg-invia]').count() == 1 and pg.locator('[data-act=alg-invia][data-id=k]').count() == 1, 'elenco: resta da inviare l\'altra prenotazione')
    pg.click('[data-act=alg-invia][data-id=k]'); w(450)
    ok('Conferma' in pg.inner_text('[data-act=alg-invia][data-id=k]'), 'elenco: chiede se i documenti sono stati visti')
    pg.click('[data-act=alg-invia][data-id=k]'); w(1000)
    ok(doc('k').get('schedineInviate') and pg.locator('[data-act=alg-invia]').count() == 0 and '1 schedina inviata' in pg.inner_text('#vista .avviso.ok'), 'elenco: inviata, sparisce dall\'elenco e resta scritto l\'esito', pg.inner_text('#vista .avviso.ok') if pg.locator('#vista .avviso.ok').count() else '')
    # portale che non risponde
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'prenotazioni', id: 'k', data: Object.assign({}, window.__finto.docs().find(r => r.id === 'k').data, { schedineInviate: '', alloggiati: null, ospiti: %s }) })" % json.dumps([dict(ospite, tipo='16')])); w(400)
    pg.evaluate("window.__algEsito = { ok: false, motivo: 'servizio', testo: 'Servizio momentaneamente non disponibile.', daVerificare: true }")
    pg.click('[data-act=alg-invia][data-id=k]'); w(450); pg.click('[data-act=alg-invia][data-id=k]'); w(1000)
    ok('non ha confermato' in pg.inner_text('#vista .avviso.bad') and 'guarda sul portale' in pg.inner_text('#vista .avviso.bad') and not doc('k').get('schedineInviate'), 'se il portale non conferma dopo che l\'invio è partito, dice di controllare sul portale prima di riprovare', pg.inner_text('#vista .avviso.bad'))
    pg.evaluate("window.__algEsito = null")

    # scollegare
    pg.goto(app_url + '#impostazioni'); w(700)
    pg.click('[data-act=alg-togli]'); w(450); pg.click('[data-act=alg-togli]'); w(800)
    ok(pg.evaluate('window.__finto.alg()') == {} and pg.evaluate('window.__finto.segreti()') == {} and 'Da collegare' in pg.inner_text('#alloggiati'), 'scollega: le credenziali vengono tolte dal database')
    pg.close()

    # telefono: la scheda con il check-in sta nello schermo
    pg = nuova_pagina(b, E, 390, 844, prima=(dentro, finto_supabase(righe, d(20), d(22)))); w = lambda ms=300: pg.wait_for_timeout(ms)
    pg.goto(app_url + '#prenotazioni'); w(1000)
    pg.evaluate("apriPren('a')"); w(400); pg.click('[data-act=ck-crea]'); w(500)
    pg.evaluate("document.querySelector('#dlg-checkin').scrollIntoView({ block: 'start' })"); w(200)
    r = pg.evaluate("[document.querySelector('#dlg').scrollWidth <= innerWidth, document.querySelector('.dlg-b').scrollWidth <= document.querySelector('.dlg-b').clientWidth, Math.round(document.querySelector('#ck-msg').getBoundingClientRect().right)]")
    ok(r[0] and r[1] and r[2] <= 390, 'telefono: link e messaggio stanno nello schermo', r)
    pg.screenshot(path=str(ESITI / 'scheda-checkin-tel.png'))
    pg.click('#ck-link'); w(300)
    r = pg.evaluate("(() => { const t = document.querySelector('#toast').getBoundingClientRect(), f = document.querySelector('.dlg-f').getBoundingClientRect(); return [document.querySelector('#dlg').contains(document.querySelector('#toast')), Math.round(t.left) >= 0, Math.round(t.right) <= innerWidth, t.bottom <= f.top, document.querySelector('#toast').classList.contains('on')]; })()")
    ok(all(r) and 'Link copiato' in pg.inner_text('#toast'), 'telefono: l\'avviso sta nello schermo, sopra ai pulsanti in fondo', r)
    pg.screenshot(path=str(ESITI / 'scheda-avviso-tel.png'))

    # un soggiorno già finito: non si propone un link che non si aprirebbe, e quello già creato risulta scaduto
    pg.evaluate("chiudiDlg()"); w(250)
    passata = {'unitaId': 'p2', 'arrivo': d(-4), 'partenza': d(-1), 'referente': 'PROVA Passata', 'adulti': 1, 'bambini': 0, 'canale': 'diretto', 'totale': 100, 'stato': 'confermata', 'pagato': True, 'note': '', 'ospiti': []}
    pg.evaluate("Promise.all([salva('prenotazioni', 'v', %s), salva('prenotazioni', 'w', %s)])" % (json.dumps(passata), json.dumps(dict(passata, unitaId='p1', arrivo=d(-9), partenza=d(-7), checkin={'codice': 'B' * 32, 'creato': '2026-01-01T10:00:00.000Z'})))); w(300)
    pg.evaluate("apriPren('v')"); w(350)
    ok(pg.locator('[data-act=ck-crea]').count() == 0 and 'già finito' in pg.inner_text('#dlg-checkin'), 'soggiorno finito: non si propone di creare un link', pg.inner_text('#dlg-checkin'))
    pg.evaluate("chiudiDlg()"); w(250); pg.evaluate("apriPren('w')"); w(350)
    ok(pg.locator('#ck-link').count() == 0 and pg.locator('[data-act=ck-copia-msg]').count() == 0 and 'Link scaduto' in pg.inner_text('#dlg-checkin') and 'non si apre più' in pg.inner_text('#dlg-checkin'), 'soggiorno finito con il link già creato: dice che è scaduto e non lo fa più copiare', pg.inner_text('#dlg-checkin').replace('\n', ' | '))
    pg.screenshot(path=str(ESITI / 'scheda-link-scaduto-tel.png'))
    b.close()
E.chiudi()
