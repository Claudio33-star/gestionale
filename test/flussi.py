"""Prova dei flussi principali dell'app, senza database: i dati (di fantasia) stanno nella memoria del browser.

L'app parte in "modalità locale" quando non ha un indirizzo Supabase: è la stessa interfaccia, senza accesso.
Uso: python3 test/flussi.py   (prima: python3 build.py)
"""
import json, datetime, urllib.parse
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, Esito, ESITI, oggi, aspetta, testo as leggi
ESITI.mkdir(exist_ok=True)
page_url = servi()
t = oggi()
d = lambda n: (t + datetime.timedelta(days=n)).isoformat()
data = {
 'strutture': {'pal': {'nome': 'Residenza di prova', 'tassa': 3.5, 'ordine': 1}, 'fon': {'nome': 'Seconda struttura', 'tassa': 0, 'ordine': 2}},
 'unita': {'p1': {'nome': 'Camera 1', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 120, 'ordine': 1, 'attiva': True},
           'p2': {'nome': 'Camera 2', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 160, 'ordine': 2, 'attiva': True},
           'f1': {'nome': 'Appartamento 1', 'strutturaId': 'fon', 'posti': 4, 'prezzoBase': 0, 'ordine': 1, 'attiva': True}},
 'prenotazioni': {
   'a': {'unitaId': 'p1', 'arrivo': d(-1), 'partenza': d(2), 'referente': 'PROVA Uno', 'adulti': 2, 'bambini': 0, 'canale': 'booking', 'totale': 360, 'stato': 'confermata', 'pagato': True, 'ospiti': []},
   'b': {'unitaId': 'p1', 'arrivo': d(2), 'partenza': d(5), 'referente': 'PROVA Due', 'adulti': 2, 'bambini': 1, 'canale': 'airbnb', 'totale': 400, 'stato': 'confermata', 'pagato': False, 'ospiti': []},
   'c': {'unitaId': 'p2', 'arrivo': d(0), 'partenza': d(3), 'referente': 'PROVA Tre', 'adulti': 2, 'bambini': 0, 'canale': 'diretto', 'totale': 480, 'stato': 'opzione', 'pagato': False, 'ospiti': [{'tipo': '16', 'cognome': 'Prova', 'nome': 'Tre', 'sesso': '1', 'nascita': '1980-01-01', 'natoItalia': True}]},
   'e': {'unitaId': 'f1', 'arrivo': d(-3), 'partenza': d(0), 'referente': 'PROVA Quattro', 'adulti': 3, 'bambini': 0, 'canale': 'altro', 'totale': 300, 'stato': 'confermata', 'pagato': True, 'ospiti': []},
   'f': {'unitaId': 'f1', 'arrivo': d(4), 'partenza': d(6), 'referente': 'Occupata su Booking', 'adulti': 2, 'bambini': 0, 'canale': 'booking', 'totale': 0, 'stato': 'confermata', 'pagato': False, 'ospiti': [], 'sync': {'canale': 'booking', 'auto': True, 'daCompletare': True}},
   'g': {'unitaId': 'p2', 'arrivo': d(-20), 'partenza': d(-17), 'referente': 'PROVA Passata', 'adulti': 2, 'bambini': 0, 'canale': 'diretto', 'totale': 300, 'stato': 'confermata', 'pagato': True, 'ospiti': [], 'puliziaFatta': True, 'schedineInviate': 'x'}},
 'eventi': {'e1': {'nome': 'Periodo di prova', 'dal': d(6), 'al': d(9), 'perc': 30}},
 'portali': {'booking-f1': {'canale': 'booking', 'unitaId': 'f1', 'letto': t.isoformat() + 'T10:05:00', 'notti': {d(4): [70, 1], d(12): [50, 1], d(13): [50, 1], d(14): [5000, 1], d(15): [95, 0]}}},
 'impostazioni': {'generale': {'weekendPerc': 10}}, 'tabelle': {'comuni-0': {'tipo': 'comuni', 'righe': ['111111111|VERONA|VR', '111111112|VERONELLA|VR', '111111113|PAESE VECCHIO|VR|1975-12-31', '111111114|PAESE NUOVO|MI|1992-03-05', '111111115|PAESE NUOVO|LO']}, 'stati-0': {'tipo': 'stati', 'righe': ['222222222|ITALIA|', '222222223|ITALIA DI PROVA||1993-01-01']}, 'documenti-0': {'tipo': 'documenti', 'righe': ['ABCDE|DOCUMENTO DI PROVA|']}}}
E = Esito(); ok = E.ok
# Senza indirizzo del database l'app lavora in locale; i dati di prova vengono messi nella memoria del browser prima dell'avvio.
LOCALE = "window.__GESTIONALE_CONFIG = { url: '', key: '' };"
DATI = "localStorage.getItem('gestionale-affitti-v1') || localStorage.setItem('gestionale-affitti-v1', %s)" % json.dumps(json.dumps(data))
arch = "JSON.parse(localStorage.getItem('gestionale-affitti-v1'))"
with sync_playwright() as p:
    b = apri_browser(p)
    pg = nuova_pagina(b, E, prima=(LOCALE, DATI))
    pg.add_init_script("new MutationObserver((m, o) => { if (document.documentElement) { document.documentElement.setAttribute('data-theme', 'light'); o.disconnect(); } }).observe(document, { childList: true });")
    w = lambda ms=250: pg.wait_for_timeout(ms)

    # --- Oggi
    pg.goto(page_url); w(600)
    ok(pg.locator('.hero').count() == 1 and pg.locator('.wg').count() == 3, 'oggi: riquadro scuro e tre riquadri dei numeri')
    ok(pg.locator('.cam').count() == 3, 'oggi: una scheda per unità attiva', pg.locator('.cam').count())
    ok(pg.inner_text('.wg >> nth=0 >> .wg-n') == '1' and pg.inner_text('.wg >> nth=1 >> .wg-n') == '1', 'oggi: 1 arrivo e 1 partenza')
    ok('2 su 3' in pg.inner_text('.hero-n').replace('\n', ' ') and '67%' in pg.text_content('.anello'), 'oggi: occupate stanotte e anello', pg.inner_text('.hero-n') + ' / ' + pg.text_content('.anello'))
    ok(pg.locator('.ciambella circle').count() >= 3 and pg.locator('.leg div').count() == 4, 'oggi: grafico dei canali')
    ok(pg.inner_text('.versione') == pg.evaluate('VERSIONE') and pg.inner_text('.versione').startswith('Versione '), 'colonna: numero di versione visibile', pg.inner_text('.versione'))
    ok(pg.evaluate("document.documentElement.dataset.theme") == 'light' and pg.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(0, 0, 0)', 'aspetto: nero anche se l\'app che mostra la pagina è in chiaro')
    ok(pg.locator('.gc').count() == 30, 'oggi: grafico di 30 notti')
    ok(pg.locator('#nav .cnt').count() >= 1, 'colonna: contatori presenti')
    righe_ck = pg.locator('.c-checkin .riga').count()
    ok(righe_ck == 3 and 'Link da mandare' in pg.inner_text('.c-checkin') and 'Arriva oggi' in pg.inner_text('.c-checkin') and 'Occupata su Booking' not in pg.inner_text('.c-checkin'), 'oggi: riquadro Arrivi e check-in con gli arrivi da ieri a fra tre giorni', righe_ck)
    ok(pg.locator('.c-checkin [data-act=alg-invia]').count() == 0, 'oggi: senza accesso nessun pulsante di invio alla Polizia')
    ok(pg.locator('.c-magazzino').count() == 0, 'oggi: finché il magazzino è vuoto non c\'è il suo riquadro')
    pg.click('.cam >> nth=0'); w()
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.inner_text('#dlg-t') == 'PROVA Uno', 'oggi: la scheda della camera occupata apre la sua prenotazione', pg.inner_text('#dlg-t'))
    pg.keyboard.press('Escape')
    ok(aspetta(pg, "!document.querySelector('#dlg').open && document.querySelector('#dlg').innerHTML === ''"), 'Esc chiude e svuota la scheda')
    pg.click('.todo:has-text("Da completare")'); w()
    ok(pg.evaluate('location.hash') == '#prenotazioni' and pg.get_attribute('.seg button[data-v=dacompletare]', 'aria-pressed') == 'true', 'da fare: porta alle prenotazioni da completare')
    ok(pg.locator('#pren-body .pr').count() == 1, 'da completare: una riga', pg.locator('#pren-body .pr').count())

    # --- Prenotazioni: filtri, mesi, ricerca
    conteggi = {k: int(pg.inner_text(f'.seg button[data-v={k}] .seg-n')) for k in ['prossime', 'dacompletare', 'passate', 'cancellate', 'tutte']}
    ok(conteggi == {'prossime': 5, 'dacompletare': 1, 'passate': 1, 'cancellate': 0, 'tutte': 6}, 'filtri: conteggi', conteggi)
    pg.click('.seg button[data-v=tutte]'); w()
    ok(pg.locator('#pren-body .pr').count() == 6 and pg.locator('#pren-body .pr-mese').count() >= 1, 'tutte: 6 righe con intestazioni di mese')
    pg.goto(page_url + '#oggi'); w(300)
    pg.fill('#cerca-g', 'due'); w(300)
    ok(pg.evaluate('location.hash') == '#prenotazioni' and pg.locator('#pren-body .pr').count() == 1 and 'PROVA Due' in pg.inner_text('#pren-body'), 'ricerca dalla barra in alto: porta ai risultati', pg.locator('#pren-body .pr').count())
    ok(pg.evaluate("document.activeElement.id") == 'cerca-g', 'ricerca: il cursore resta nella casella')
    pg.fill('#cerca-g', 'zzz'); w()
    ok(pg.locator('#pren-body .vuoto-g').count() == 1, 'ricerca senza risultati: messaggio')
    pg.fill('#cerca-g', ''); w()
    ok(pg.locator('#pren-body .pr').count() == 6, 'ricerca svuotata: tornano tutte')

    # --- Planning: scheda, ospiti, conflitto, salvataggio
    pg.goto(page_url + '#planning'); w(400)
    ok(pg.locator('.plan .bar').count() == 5, 'planning: barre visibili', pg.locator('.plan .bar').count())
    pg.click('.bar:has-text("PROVA Tre")'); w()
    ok(pg.inner_text('#dlg-t') == 'PROVA Tre' and pg.inner_text('#r-notti') == '3' and '480' in pg.inner_text('#r-tot'), 'scheda: titolo e riepilogo', pg.inner_text('.riepilogo').replace('\n', ' | '))
    pg.click('details.osp summary'); w(150)
    pg.fill('#o0-comuneNascita', 'vero'); w(200)
    ok(pg.locator('.sugg button').count() == 2, 'ospite: suggerimenti dei comuni')
    pg.dispatch_event('.sugg button >> nth=0', 'pointerdown'); w(150)
    ok(pg.input_value('#o0-comuneNascita') == 'VERONA (VR)', 'ospite: comune scelto')
    # comuni e stati cessati: valgono solo per chi è nato entro la data di fine (l'ospite di prova è nato il 1° gennaio 1980)
    vis = '.sugg:visible button'
    pg.fill('#o0-comuneNascita', 'paese'); w(200)
    ok(pg.locator(vis).count() == 2 and 'PAESE NUOVO (MI)' in pg.inner_text(vis + ' >> nth=0') and 'Nati entro il 05/03/1992' in pg.inner_text(vis + ' >> nth=0') and 'PAESE NUOVO (LO)' in pg.inner_text(vis + ' >> nth=1'),
       'comuni cessati: prima quello valido alla nascita, nascosto quello cessato prima', pg.inner_text('.sugg:visible').replace('\n', ' | '))
    pg.screenshot(path=str(ESITI / 'comuni-cessati.png'))
    pg.dispatch_event(vis + ' >> nth=0', 'pointerdown'); w(150)
    ok(pg.evaluate("draft.ospiti[0].comuneNascita.fine") == '1992-03-05' and pg.input_value('#o0-comuneNascita') == 'PAESE NUOVO (MI)', 'comuni cessati: la data di fine resta nella scheda')
    pg.fill('#o0-nascita', '1995-06-01'); w(150)
    ok(pg.evaluate("G.schedinaRiga(draft.ospiti[0], draft.arrivo, 1, codItalia()).errori.includes('comune di nascita valido alla data di nascita')"), 'comuni cessati: se la data di nascita cambia, la schedina segnala il comune non più valido')
    pg.fill('#o0-comuneNascita', 'paese'); w(200)
    ok(pg.locator(vis).count() == 1 and 'PAESE NUOVO (LO)' in pg.inner_text(vis), 'comuni cessati: per chi è nato dopo resta solo quello attuale', pg.inner_text('.sugg:visible').replace('\n', ' | '))
    pg.fill('#o0-cittadinanza', 'ital'); w(200)
    ok(pg.locator(vis).count() == 1 and pg.inner_text(vis) == 'ITALIA', 'cittadinanza: gli stati cessati non vengono proposti', pg.inner_text('.sugg:visible').replace('\n', ' | '))
    pg.fill('#o0-docLuogo', 'paese'); w(200)
    ok(pg.locator(vis).count() == 3 and 'PAESE NUOVO (LO)' in pg.inner_text(vis + ' >> nth=0') and 'Cessato il 05/03/1992' in pg.inner_text(vis + ' >> nth=1') and 'PAESE VECCHIO' in pg.inner_text(vis + ' >> nth=2'),
       'rilascio del documento: prima gli attuali, poi i cessati con la data', pg.inner_text('.sugg:visible').replace('\n', ' | '))
    pg.fill('#o0-docLuogo', ''); pg.fill('#o0-cittadinanza', ''); pg.fill('#o0-nascita', '1980-01-01'); w(100)
    pg.fill('#o0-comuneNascita', 'vero'); w(200)
    pg.dispatch_event(vis + ' >> nth=0', 'pointerdown'); w(150)
    ok(pg.input_value('#o0-comuneNascita') == 'VERONA (VR)' and pg.evaluate("draft.ospiti[0].comuneNascita.fine === undefined"), 'ospite: di nuovo Verona, senza data di fine')
    pg.fill('#b-ad', '3'); w(150)
    ok(pg.inner_text('#r-ospiti') == '3', 'riepilogo: gli ospiti si aggiornano mentre scrivi')
    pg.fill('#b-ad', '2'); w(100)
    pg.select_option('#b-unita', 'p1'); pg.click('#dlg-form button[type=submit]'); w()
    ok('già occupata' in leggi(pg, '#dlg-err'), 'conflitto: errore accanto ai pulsanti', leggi(pg, '#dlg-err'))
    ok(pg.evaluate("(() => { const e = document.querySelector('#dlg-err').getBoundingClientRect(); return e.top > 0 && e.bottom <= innerHeight; })()"), 'conflitto: errore visibile senza scorrere')
    pg.select_option('#b-unita', 'p2'); pg.click('#dlg-form button[type=submit]'); w(350)
    ok(not pg.evaluate("document.querySelector('#dlg').open"), 'salvataggio: la scheda si chiude')
    ok(pg.evaluate(arch + ".prenotazioni.c.ospiti[0].comuneNascita.c") == '111111111', 'salvataggio: comune registrato')

    # date sbagliate
    pg.click('.bar:has-text("PROVA Due")'); w()
    pg.fill('#b-partenza', d(1)); w(150)
    ok('dopo' in pg.inner_text('#dlg-notti') and pg.inner_text('#r-notti') == '–', 'date invertite: avviso sotto le date')
    pg.click('#dlg-form button[type=submit]'); w()
    ok(pg.evaluate("document.querySelector('#dlg').open") and 'partenza' in leggi(pg, '#dlg-err').lower(), 'date invertite: non salva')
    pg.click('[data-act=dlg-chiudi] >> nth=0'); w()

    # nuova prenotazione da casella libera
    prima = pg.evaluate("Object.keys(" + arch + ".prenotazioni).length")
    pg.click(f'.cell[data-unita=p2][data-data="{d(10)}"]'); w(300)
    ok(pg.inner_text('#dlg-t') == 'Nuova prenotazione' and pg.evaluate("document.activeElement.id") == 'b-ref', 'nuova: titolo e cursore sul nome')
    ok(pg.input_value('#b-arrivo') == d(10) and pg.input_value('#b-unita') == 'p2', 'nuova: unità e data della casella toccata')
    pg.keyboard.type('PROVA Cinque'); w(100)
    ok(pg.inner_text('#dlg-t') == 'PROVA Cinque' and pg.inner_text('#dlg-av').strip() == 'PC', 'nuova: titolo e iniziali seguono il nome', pg.inner_text('#dlg-av'))
    pg.click('[data-act=calcola]'); w(150)
    tot = pg.input_value('#b-tot')
    ok(tot not in ('', '0') and tot in pg.inner_text('#r-tot').replace('.', ''), 'nuova: totale dal listino anche nel riepilogo', tot + ' / ' + pg.inner_text('#r-tot'))
    ok('7,00' in pg.inner_text('#dlg-tassa'), 'nuova: tassa di soggiorno calcolata', pg.inner_text('#dlg-tassa'))
    pg.click('#dlg-form button[type=submit]'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".prenotazioni).length") == prima + 1, 'nuova: salvata')
    pg.click('.barra [data-act=nuova]'); w()
    pg.click('#dlg-form button[type=submit]'); w(150)
    ok('nome' in leggi(pg, '#dlg-err').lower(), 'nuova senza nome: chiede il nome', leggi(pg, '#dlg-err'))
    pg.keyboard.press('Escape'); w()

    # planning: comandi
    t1 = pg.inner_text('.plan-t'); n1 = pg.locator('.plan .hd').count()
    pg.click('[data-act=plan-zoom][data-v=c]'); w()
    n2 = pg.locator('.plan .hd').count()
    ok(n1 == 35 and n2 == 62, 'planning: un mese e due mesi', f'{n1}/{n2}')
    pg.click('[data-act=plan-next]'); pg.click('[data-act=plan-next]'); pg.click('[data-act=plan-next]'); w()
    t2 = pg.inner_text('.plan-t')
    pg.click('[data-act=plan-oggi]'); w()
    ok(t1 != t2 and pg.inner_text('.plan-t') == t1 and pg.locator('.hd.oggi').count() == 1, 'planning: avanti e Oggi', t1 + ' / ' + t2)
    pg.click('[data-act=plan-zoom][data-v=n]'); w(150)

    # completare una prenotazione arrivata dal portale
    pg.click('.bar.dc'); w(300)
    ok(pg.locator('#dlg .avviso').count() == 1 and pg.evaluate("document.activeElement.id") == 'b-ref' and pg.evaluate("getSelection().toString()") == 'Occupata su Booking', 'da completare: avviso e nome già selezionato')
    pg.keyboard.type('PROVA Completata'); pg.click('#dlg-form button[type=submit]'); w(350)
    ok(pg.evaluate(arch + ".prenotazioni.f.sync.daCompletare") is False and pg.locator('.bar.dc').count() == 0, 'da completare: completata')

    # eliminazione in due passaggi
    pg.click('.bar:has-text("PROVA Cinque")'); w()
    pg.click('[data-act=dlg-elimina]'); pg.click('[data-act=dlg-elimina]'); w(450)   # un doppio clic fatto per sbaglio non conferma
    ok(pg.inner_text('[data-act=dlg-elimina]') == 'Conferma eliminazione' and pg.evaluate("document.querySelector('#dlg').open"), 'elimina: chiede conferma')
    pg.click('[data-act=dlg-elimina]'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".prenotazioni).length") == prima, 'elimina: tolta dopo la conferma')

    # --- Pulizie
    pg.goto(page_url + '#pulizie'); w(300)
    ok(pg.locator('#vista input[data-act=pulizia]').count() >= 2, 'pulizie: caselle', pg.locator('#vista input[data-act=pulizia]').count())
    ok('0 di 1' in pg.inner_text('.avanz'), 'pulizie: avanzamento di oggi', pg.inner_text('.avanz'))
    ok(pg.locator('.mg-porta').count() == 0 and 'Da portare' not in pg.inner_text('#vista'), 'pulizie: senza biancheria in magazzino non c\'è la riga con quella da portare')
    pg.check('#vista input[data-act=pulizia][data-id=e]'); w(350)
    ok(pg.evaluate(arch + ".prenotazioni.e.puliziaFatta") is True and '1 di 1' in pg.inner_text('.avanz'), 'pulizie: segnata come fatta')

    # --- Schedine
    pg.goto(page_url + '#schedine'); w(300)
    ok(pg.locator('.passo').count() == 4 and pg.locator('.passo.ora').count() == 1 and 'Collega Alloggiati Web' in pg.inner_text('.passo.ora'), 'schedine: quattro passi, il primo da fare è collegare Alloggiati Web', pg.inner_text('.passi').replace('\n', ' | '))
    n = pg.locator('[data-act=sch-inviata]').count()
    pg.click('[data-act=sch-inviata] >> nth=0'); w(350)
    ok(pg.locator('[data-act=sch-inviata]').count() == n - 1, 'schedine: segna inviata', f'{n} -> {pg.locator("[data-act=sch-inviata]").count()}')

    # --- Check-in online, senza accesso: il link si crea; l'invio alla Polizia aspetta l'accesso
    pg.goto(page_url + '#planning'); w(400)
    pg.click('.bar:has-text("PROVA Due")'); w()
    ok(pg.locator('#dlg-checkin [data-act=ck-crea]').count() == 1 and 'dopo l\'accesso' in pg.inner_text('#dlg-invio') and 'nessun ospite inserito' in pg.inner_text('#dlg-invio'), 'scheda: blocco del check-in online e delle schedine alla Polizia', pg.inner_text('#dlg-invio').replace('\n', ' | '))
    pg.click('[data-act=ck-crea]'); w(350)
    cod = pg.evaluate(arch + ".prenotazioni.b.checkin.codice")
    ok(len(cod) == 32 and cod.isalnum() and pg.input_value('#ck-link').endswith('/checkin.html#' + cod) and pg.input_value('#ck-msg').startswith('Buongiorno PROVA Due,') and 'In attesa degli ospiti' in pg.inner_text('#dlg-checkin'), 'check-in: il link viene creato e scritto subito nella prenotazione')
    pg.click('[data-act=ck-lingua][data-v=en]'); w(150)
    ok(pg.input_value('#ck-msg').startswith('Hello PROVA Due,') and cod in pg.input_value('#ck-msg'), 'check-in: il messaggio cambia lingua')
    pg.click('[data-act=ck-rinnova]'); w(450)
    ok('Conferma' in pg.inner_text('[data-act=ck-rinnova]') and pg.evaluate(arch + ".prenotazioni.b.checkin.codice") == cod, 'check-in: un link nuovo chiede conferma')
    pg.click('[data-act=ck-rinnova]'); w(350)
    cod2 = pg.evaluate(arch + ".prenotazioni.b.checkin.codice")
    ok(cod2 != cod and len(cod2) == 32 and pg.input_value('#ck-link').endswith('#' + cod2), 'check-in: con il link nuovo il vecchio codice non c\'è più')
    pg.select_option('#b-stato', 'cancellata'); w(200)
    ok(pg.locator('#ck-link').count() == 0 and 'cancellata' in pg.inner_text('#dlg-checkin'), 'check-in: per una prenotazione cancellata non serve')
    pg.keyboard.press('Escape'); w()
    ok(pg.evaluate(arch + ".prenotazioni.b.stato") == 'confermata', 'chiudendo senza salvare resta solo il link, non le altre modifiche')
    pg.click('.barra [data-act=nuova]'); w()
    ok('Salva la prenotazione' in pg.inner_text('#dlg-checkin') and pg.locator('[data-act=ck-crea]').count() == 0, 'check-in: per una prenotazione non ancora salvata il link non si può creare')
    pg.keyboard.press('Escape'); w()
    pg.goto(page_url + '#oggi'); w(400)
    ok('check-in in attesa' in pg.inner_text('.arr:has-text("PROVA Due")'), 'oggi: tra i prossimi arrivi si vede chi deve ancora compilare il check-in', pg.inner_text('.arr:has-text("PROVA Due")').replace('\n', ' | '))
    pg.goto(page_url + '#impostazioni'); w(300)
    ok('dopo l\'accesso' in pg.inner_text('#alloggiati') and pg.locator('[data-alg]').count() == 0, 'impostazioni: senza accesso Alloggiati Web non si può collegare')
    pg.goto(page_url + '#risposte'); w(300)
    pg.fill('#ri-privacyTitolare', 'Titolare di prova'); pg.keyboard.press('Tab'); w(350)
    ok(pg.evaluate(arch + ".impostazioni['ospiti-pal'].privacyTitolare") == 'Titolare di prova', 'informazioni per gli ospiti: chi tratta i dati, per la privacy del check-in online')

    # --- Prezzi
    pg.goto(page_url + '#prezzi'); w(300)
    pg.fill('[data-edit="unita:f1:prezzoBase"]', '95'); pg.keyboard.press('Tab'); w(350)
    ok(pg.evaluate(arch + ".unita.f1.prezzoBase") == 95, 'prezzi: prezzo base salvato')
    pg.fill('#ev-nome', 'Prova evento'); pg.fill('#ev-dal', d(20)); pg.fill('#ev-al', d(22)); pg.fill('#ev-perc', '15'); pg.click('[data-act=ev-add]'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".eventi).length") == 2, 'prezzi: periodo aggiunto')
    pg.click('[data-act=elimina][data-coll=eventi] >> nth=0'); w(450)
    pg.click('[data-act=elimina][data-coll=eventi] >> nth=0'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".eventi).length") == 1, 'prezzi: periodo eliminato in due passaggi')
    # Prezzi consigliati: il calendario, la spiegazione di una notte, il prezzo fissato a mano, le regole e gli eventi di partenza
    cella = lambda u, n: pg.locator(f'button.pz[data-unita={u}][data-data="{d(n)}"]')
    ok(pg.locator('.plan.prezzi .hd').count() == 30 and cella('f1', 12).count() == 1 and cella('f1', 12).inner_text().strip().isdigit(), 'prezzi: il calendario mostra il prezzo di ogni notte libera')
    ok(cella('p1', 0).count() == 0 and cella('p1', 3).count() == 0 and pg.locator('.plan.prezzi .pz.occ').count() >= 5, 'prezzi: le notti gia occupate non hanno un prezzo')
    pg.click('[data-act=pz-giorni][data-v="60"]'); w(200)
    ok(pg.locator('.plan.prezzi .hd').count() == 60 and 'Prossime 60 notti' in pg.inner_text('.plan-t') and cella('f1', 45).count() == 1, 'prezzi: il calendario si allunga a 60 notti')
    visto = cella('f1', 45).inner_text().strip(); cella('f1', 45).click(); w(300)
    ok(pg.locator('#dlg[open]').count() == 1 and pg.inner_text('#dlg-t') == 'Appartamento 1' and visto in pg.inner_text('#pz-prezzo') and pg.inner_text('.pz-passi li >> nth=0').split() == ['Prezzo', 'base', '95', '€'], 'prezzi: toccando una notte si vede come nasce il prezzo', pg.inner_text('.pz-passi'))
    pg.click('[data-act=pz-fissa]'); w(200)
    ok(pg.locator('#dlg[open]').count() == 1 and 'Scrivi il prezzo' in pg.inner_text('#toast'), 'prezzi: senza una cifra non si fissa niente')
    pg.fill('#pz-fisso', '222'); pg.click('[data-act=pz-fissa]'); w(450)
    ok(pg.locator('#dlg[open]').count() == 0 and pg.evaluate(arch + f".unita.f1.prezziFissi['{d(45)}']") == 222 and cella('f1', 45).inner_text().strip() == '222' and 'fisso' in cella('f1', 45).get_attribute('class') and 'Prezzo fissato' in pg.inner_text('#toast'), 'prezzi: il prezzo fissato a mano vale per quella notte e si vede nel calendario')
    ok(cella('f1', 46).inner_text().strip() != '222' and 'fisso' not in cella('f1', 46).get_attribute('class'), 'prezzi: la notte dopo resta al prezzo consigliato')
    cella('f1', 45).click(); w(300)
    ok('fissato a mano' in pg.inner_text('#dlg .blocco >> nth=0') and 'Con le regole sarebbe ' + visto in pg.inner_text('#pz-prezzo').replace('\n', ' '), 'prezzi: la notte fissata dice anche quanto darebbero le regole', pg.inner_text('#pz-prezzo'))
    pg.click('[data-act=pz-libera]'); w(450)
    ok(pg.evaluate(arch + f".unita.f1.prezziFissi['{d(45)}']") is None and cella('f1', 45).inner_text().strip() == visto, 'prezzi: si torna al prezzo consigliato')
    pg.click('[data-act=pz-regole]'); w(450)
    ok(pg.evaluate(arch + ".impostazioni.generale.weekendPerc") == 10 and 'Conferma' in pg.inner_text('[data-act=pz-regole]'), 'prezzi: le regole gia scritte non si sostituiscono senza conferma')
    pg.click('[data-act=pz-regole]'); w(450)
    ok(pg.evaluate(arch + ".impostazioni.generale.weekendPerc") == 30 and pg.evaluate(arch + ".impostazioni.generale.mesi.length") == 12 and 'costano il 30% in più' in pg.inner_text('.parole') and pg.input_value('#r-m3') == '40', 'prezzi: le regole consigliate riempiono regole e stagioni, e sono dette a parole', pg.inner_text('.parole'))
    piena = pg.evaluate("(() => { const L = listino(); for (const u of unitaAttive()) for (let i = 0; i < 30; i++) { const g = G.addDays(L.oggi, i); if (!L.occupata(u, g) && L.dettaglio(u, g).passi.some(p => p.t.startsWith('Altri alloggi'))) return [u.id, g]; } return null; })()")
    if piena: pg.click(f'button.pz[data-unita={piena[0]}][data-data="{piena[1]}"]'); w(300)
    ok(bool(piena) and 'Altri alloggi già venduti: 1 su 1' in pg.inner_text('.pz-passi'), 'prezzi: quando l\'altra camera della struttura e\' venduta, quella libera sale e la spiegazione lo dice', piena)
    pg.click('#dlg [data-act=dlg-chiudi] >> nth=0'); w(250)
    pg.fill('#r-m0', '7'); pg.keyboard.press('Tab'); w(350)
    ok(pg.evaluate(arch + ".impostazioni.generale.mesi[0]") == 7 and pg.evaluate(arch + ".impostazioni.generale.mesi[3]") == 40, 'prezzi: il valore di un mese si cambia e si salva')
    pg.fill('[data-edit="unita:f1:prezzoMinimo"]', '900'); pg.keyboard.press('Tab'); w(400)
    cella('f1', 45).click(); w(300)
    ok('900' in pg.inner_text('#pz-prezzo') and 'Non scende sotto il minimo' in pg.inner_text('.pz-passi'), 'prezzi: il minimo ferma la discesa e la spiegazione lo dice', pg.inner_text('.pz-passi'))
    pg.click('#dlg [data-act=dlg-chiudi] >> nth=0'); w(250)
    pg.fill('[data-edit="unita:f1:prezzoMinimo"]', '0'); pg.keyboard.press('Tab'); w(350)
    attesi = pg.evaluate("G.PREZZI_VERONA.eventi.filter(e => e.al >= G.todayStr()).length"); prima_ev = pg.evaluate("Object.keys(" + arch + ".eventi).length")
    pg.click('[data-act=pz-eventi]'); w(900)
    ok(pg.evaluate("Object.keys(" + arch + ".eventi).length") == prima_ev + attesi, 'prezzi: gli eventi di Verona ancora da venire entrano nell\'elenco', attesi)
    pg.click('[data-act=pz-eventi]'); w(500)
    ok(pg.evaluate("Object.keys(" + arch + ".eventi).length") == prima_ev + attesi and 'ci sono già tutti' in pg.inner_text('#toast'), 'prezzi: gli eventi non si aggiungono due volte')
    primo_ev = pg.locator('[data-edit^="eventi:"]').first; id_ev = primo_ev.get_attribute('data-edit').split(':')[1]
    primo_ev.fill('77'); pg.keyboard.press('Tab'); w(350)
    ok(pg.evaluate(arch + f".eventi['{id_ev}'].perc") == 77, 'prezzi: la variazione di un evento si cambia nell\'elenco')
    pg.screenshot(path=str(ESITI / 'prezzi.png'))
    # Confronto con Booking: i prezzi letti sul portale accanto a quelli consigliati, e l'elenco dei cambi da fare
    cl = lambda n: cella('f1', n).get_attribute('class')
    elenco = pg.inner_text('.cambi-c').replace('\xa0', ' ')
    ok(pg.locator('[data-act=pz-vista]').count() == 2 and 'cf-' not in cl(12) and '50 € →' in elenco and '5.000 € →' in elenco and '95 € →' not in elenco and '70 € →' not in elenco, 'confronto: l\'elenco propone solo le notti libere e aperte con una differenza che conta', elenco)
    ok('da alzare' in elenco and '1 da abbassare' in elenco and '1 notte chiusa non si tocca' in elenco and 'alle 10:05' in elenco and 'mai le date chiuse' in elenco, 'confronto: il riepilogo conta le notti e dice quando sono stati letti i prezzi', elenco[:200])
    pg.click('[data-act=pz-vista][data-v=confronto]'); w(250)
    ok('cf-su' in cl(12) and 'cf-giu' in cl(14) and 'cf-chiusa' in cl(15) and cella('f1', 12).inner_text().split()[-1] == '50' and 'chiusa' in cella('f1', 15).inner_text() and 'cf-ignota' in cl(20), 'confronto: nel calendario ogni notte mostra il prezzo di Booking e se va alzato o abbassato', [cl(12), cl(14), cl(15)])
    cella('f1', 12).click(); w(300)
    ok('Su Booking adesso' in pg.inner_text('#dlg') and '50 €' in pg.inner_text('.pz-portale').replace('\xa0', ' ') and 'conviene alzarlo' in pg.inner_text('#dlg'), 'confronto: il foglio della notte dice quanto costa su Booking e che cosa conviene fare')
    # L'avviso in basso: con un foglio aperto sta dentro il foglio (fuori resterebbe coperto), resta se il foglio si ridisegna, torna fuori alla chiusura
    pg.evaluate("toast('PROVA avviso'); riempiDlg(prezzoFoglio())"); w(120)
    r1 = pg.evaluate("[document.querySelector('#dlg').contains(document.querySelector('#toast')), document.querySelector('#toast').classList.contains('on'), document.querySelector('#toast').textContent]")
    pg.click('#dlg [data-act=dlg-chiudi] >> nth=0'); aspetta(pg, "!document.querySelector('#dlg').open && document.querySelector('#dlg').innerHTML === ''")
    r2 = pg.evaluate("[document.querySelector('#toast').parentNode === document.body, document.querySelectorAll('#toast').length, document.querySelector('#dlg').innerHTML]")
    ok(r1 == [True, True, 'PROVA avviso'] and r2 == [True, 1, ''], 'avviso: con un foglio aperto sta dentro il foglio, resta se il foglio si ridisegna e torna nella pagina alla chiusura', [r1, r2])
    cella('f1', 15).click(); w(300)
    ok('Chiusa' in pg.inner_text('.pz-portale') and 'resta chiusa, non si tocca' in pg.inner_text('#dlg'), 'confronto: una notte chiusa su Booking e\' detta chiusa e non riceve proposte')
    pg.click('#dlg [data-act=dlg-chiudi] >> nth=0'); w(250)
    pg.screenshot(path=str(ESITI / 'prezzi-confronto.png'))
    pg.click('[data-act=pz-vista][data-v=consigliati]'); w(200)
    ok('cf-' not in cl(12) and 'confronto' not in pg.get_attribute('.plan.prezzi', 'class'), 'confronto: si torna alla vista dei prezzi consigliati')

    # --- Impostazioni
    pg.goto(page_url + '#impostazioni'); w(300)
    ok(pg.evaluate("document.querySelector('#sync-link').open"), 'impostazioni: link dei calendari aperti finché nessuno è collegato')
    pg.fill('#lb-p1', 'https://esempio.it/x'); pg.keyboard.press('Tab'); w(350)
    ok(pg.evaluate(arch + ".unita.p1.icalBooking") is None and 'non sembra' in pg.inner_text('#toast'), 'link sbagliato: rifiutato con spiegazione', pg.inner_text('#toast'))
    pg.fill('#lb-p1', 'https://ical.booking.com/v1/export?t=prova'); pg.keyboard.press('Tab'); w(400)
    ok(pg.evaluate(arch + ".unita.p1.icalBooking") == 'https://ical.booking.com/v1/export?t=prova', 'link giusto: salvato')
    ok(pg.evaluate("document.querySelector('#sync-link').open"), 'impostazioni: la sezione dei link resta aperta dopo il salvataggio')
    ok(pg.locator('.tbl .pill.ok:has-text("Collegato")').count() == 1, 'impostazioni: stato Collegato')
    pg.fill('#un-nome', 'Camera di prova'); pg.fill('#un-posti', '3'); pg.click('[data-act=un-add]'); w(350)
    ok(pg.evaluate("Object.values(" + arch + ".unita).some(u => u.nome === 'Camera di prova' && u.posti === 3)"), 'impostazioni: unità aggiunta')
    pg.fill('[data-edit="strutture:pal:tassa"]', '4'); pg.keyboard.press('Tab'); w(300)
    ok(pg.evaluate(arch + ".strutture.pal.tassa") == 4, 'impostazioni: tassa salvata')
    sfondo = "getComputedStyle(document.body).backgroundColor"
    ok(pg.get_attribute('[data-act=tema][data-v=dark]', 'aria-pressed') == 'true', 'aspetto: Scuro risulta scelto')
    pg.click('[data-act=tema][data-v=light]'); w(200)
    ok(pg.evaluate("localStorage.getItem('gestionale-tema')") == 'light' and pg.evaluate(sfondo) == 'rgb(245, 245, 247)', 'aspetto: chiaro applicato e ricordato')
    pg.reload(); w(500)
    ok(pg.evaluate(sfondo) == 'rgb(245, 245, 247)', 'aspetto: resta chiaro dopo la riapertura')
    pg.click('[data-act=tema][data-v=auto]'); w(200)
    ok(pg.evaluate(sfondo) == 'rgb(245, 245, 247)', 'aspetto automatico: chiaro se l\'app è in chiaro')
    pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')"); w(200)
    ok(pg.evaluate(sfondo) == 'rgb(0, 0, 0)', 'aspetto automatico: diventa nero quando l\'app passa allo scuro')
    pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')"); w(200)
    pg.click('[data-act=tema][data-v=dark]'); w(200)
    ok(pg.evaluate(sfondo) == 'rgb(0, 0, 0)' and pg.evaluate("document.documentElement.dataset.theme") == 'light', 'aspetto: Scuro resta nero con l\'app in chiaro')
    pg.reload(); w(500)
    ok(pg.evaluate(sfondo) == 'rgb(0, 0, 0)', 'aspetto: nero anche dopo la riapertura')
    pg.goto(page_url + '#oggi'); w(300)
    pg.evaluate("document.querySelector('#main').scrollTop = 400"); w(150)
    ok(pg.evaluate("document.querySelector('#main').classList.contains('giu')") and pg.evaluate("document.querySelector('.barra').getBoundingClientRect().top") == 0, 'barra in alto: resta ferma mentre scorri')
    pg.click('#nav a[href="#pulizie"]'); w(300)
    ok(pg.evaluate("document.querySelector('#main').scrollTop") == 0, 'cambio sezione: riparte dall\'alto')
    for v in ['oggi', 'planning', 'prenotazioni', 'pulizie', 'magazzino', 'risposte', 'schedine', 'prezzi', 'impostazioni']:
        pg.goto(page_url + '#' + v); w(200)

    # Risposte agli ospiti: lingua e argomenti riconosciuti, risposta composta con i dati della prenotazione e della casa
    pg.goto(page_url + '#risposte'); w(300)
    rt = lambda: pg.input_value('#risp-testo')
    scelti = lambda: pg.locator('#risp-arg .chip[aria-pressed=true]').all_inner_texts()
    ok(pg.inner_text('#titolo') == 'Risposte' and pg.locator('#nav a[href="#risposte"][aria-current=page]').count() == 1, 'risposte: la sezione si apre dal menu')
    ok(rt().startswith('Buongiorno,') and scelti() == ['Benvenuto'] and pg.locator('#risp-nota:visible').count() == 0, 'risposte: senza messaggio propone il benvenuto in italiano', rt()[:80])
    pg.fill('#risp-msg', 'Hello, we will arrive by car around 11 pm. Is there a car park nearby?'); w(200)
    ok(pg.inner_text('#risp-lingue .chip[aria-pressed=true]') == 'English' and 'Parcheggio' in scelti() and 'Arrivo in tarda serata' in scelti() and rt().startswith('Hello,'), 'risposte: riconosce inglese, parcheggio e arrivo tardi', scelti())
    pg.select_option('#risp-pren', 'c'); w(250)
    ok(pg.input_value('#risp-msg').startswith('Hello, we will') and rt().startswith('Hello PROVA Tre,'), 'risposte: scelta la prenotazione, il messaggio resta e la risposta saluta per nome', rt()[:60])
    pg.click('#risp-arg .chip[data-v="tassa"]'); w(150)
    ok('The Verona city tax is €' in rt() and ' per person per night' in rt() and ' in total.' in rt() and len(scelti()) == 3, 'risposte: un argomento in più aggiunge la sua parte, con la tassa del soggiorno', rt())
    pg.click('#risp-lingue .chip[data-v="de"]'); w(150)
    ok(rt().startswith('Guten Tag PROVA Tre,') and len(scelti()) == 3, 'risposte: lingua cambiata a mano, argomenti invariati')
    pg.fill('#ri-firma', 'PROVA Firma'); pg.locator('#ri-firma').blur(); w(350)
    ok(pg.evaluate(arch + ".impostazioni['ospiti-pal'].firma") == 'PROVA Firma' and rt().rstrip().endswith('PROVA Firma'), 'risposte: le informazioni per gli ospiti si salvano ed entrano nella risposta', rt()[-60:])
    ok('bestätigen wir Ihnen in Kürze' in rt() and 'vor Ort bezahlt' not in rt(), 'risposte: finché non si dice come si paga la tassa, la risposta non lo afferma', rt())
    pg.select_option('#ri-tassaPagamento', 'struttura'); w(350)
    ok(pg.evaluate(arch + ".impostazioni['ospiti-pal'].tassaPagamento") == 'struttura' and 'wird vor Ort bezahlt' in rt() and pg.input_value('#risp-msg').startswith('Hello, we will'), 'risposte: indicato che la tassa si paga in struttura, la risposta lo dice e il messaggio resta', rt())
    pg.evaluate("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copiato = t; } }, configurable: true })")
    pg.click('[data-act="risp-copia"]'); w(200)
    ok(pg.evaluate('window.__copiato') == rt() and 'Risposta copiata' in pg.inner_text('#toast'), 'risposte: il pulsante copia la risposta')
    # Dove il browser nega la copia di oggi (succede nei browser dentro altre app) si usa quella di una volta
    pg.evaluate("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('negato'); } }, configurable: true }); window.__vecchia = null; document.addEventListener('copy', () => { const a = document.activeElement; window.__vecchia = a && typeof a.value === 'string' ? a.value.slice(a.selectionStart, a.selectionEnd) : ''; }, { once: true })")
    pg.click('[data-act="risp-copia"]'); w(250)
    ok(pg.evaluate('window.__vecchia') == rt() and 'Risposta copiata' in pg.inner_text('#toast') and pg.locator('textarea[aria-hidden]').count() == 0, 'risposte: se la copia di oggi è negata, la risposta si copia nel modo di una volta', str(pg.evaluate('window.__vecchia'))[:60])
    pg.evaluate("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copiato = t; } }, configurable: true })")
    pg.screenshot(path=str(ESITI / 'risposte.png'))
    # Una risposta ritoccata a mano resta quella anche se la pagina si ridisegna; cambia solo quando cambiano messaggio, scelte o dati
    mia = rt().replace('Guten Tag PROVA Tre,', 'Liebe Frau PROVA Tre,')
    pg.fill('#risp-testo', mia); pg.evaluate('render()'); w(150)
    ok(rt() == mia, 'risposte: il ritocco a mano resta dopo un ridisegno della pagina', rt()[:60])
    # Un aggiornamento che arriva mentre si sta premendo "Copia" non deve far perdere il clic
    pg.locator('#risp-testo').focus(); pg.evaluate('window.__copiato = ""; chiediRender()')
    pg.hover('[data-act="risp-copia"]'); pg.mouse.down(); w(120); pg.mouse.up(); w(250)
    ok(pg.evaluate('window.__copiato') == mia, 'risposte: il clic su Copia arriva anche se nel frattempo la pagina doveva ridisegnarsi', pg.evaluate('window.__copiato')[:60])
    pg.click('#risp-arg .chip[data-v="tassa"]'); w(150)
    ok(rt().startswith('Guten Tag PROVA Tre,') and 'Touristensteuer' not in rt() and len(scelti()) == 2, 'risposte: cambiando gli argomenti la risposta si rifà da capo', rt()[:60])
    pg.fill('#risp-msg', 'zzz qqq'); w(200)
    ok(pg.locator('#risp-nota:visible').count() == 1 and 'né la lingua né l' in pg.inner_text('#risp-nota') and scelti() == ['Risposta di cortesia'] and pg.inner_text('#risp-lingue .chip[aria-pressed=true]') == 'English', 'risposte: messaggio non riconosciuto, lo dice e propone una risposta di cortesia in inglese', scelti())
    pg.fill('#risp-msg', 'Hallo, is er parking?'); w(200)
    ok('Non ho riconosciuto la lingua' in pg.inner_text('#risp-nota') and scelti() == ['Parcheggio'] and rt().startswith('Hello PROVA Tre,'), 'risposte: lingua non riconosciuta, risponde in inglese e lo dice', pg.inner_text('#risp-nota'))
    pg.fill('#risp-msg', 'zzz qqq'); w(200)
    pg.evaluate("(() => { const a = document.querySelector('[data-act=risp-claude]'); a.removeAttribute('target'); a.setAttribute('href', '#risposte'); })()")
    pg.click('[data-act="risp-claude"]'); w(200)
    ok('«zzz qqq»' in pg.evaluate('window.__copiato') and '- Struttura: Residenza di prova' in pg.evaluate('window.__copiato') and 'Richiesta copiata' in pg.inner_text('#toast'), 'risposte: la richiesta su misura contiene il messaggio e i dati della casa')
    pg.close()

    # L'assistente aperto da solo, come app a sé
    solo = page_url.replace('index.html', 'risposte.html')
    ps = nuova_pagina(b, E, 390, 844, prima=(LOCALE, DATI))
    ps.goto(solo); ps.wait_for_timeout(500)
    ok(ps.title() == 'Risposte agli ospiti' and ps.inner_text('#titolo') == 'Risposte' and ps.locator('#risp-msg').count() == 1 and not ps.locator('.tabs').is_visible() and not ps.locator('.rail').is_visible() and not ps.locator('[data-act=nuova]').is_visible(), 'assistente da solo: si apre sulle risposte, senza menu')
    ps.goto(solo + '#prezzi'); ps.wait_for_timeout(300)
    ok(ps.inner_text('#titolo') == 'Risposte' and not ps.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth'), 'assistente da solo: resta sulle risposte e non scorre di lato sul telefono')
    ok(ps.evaluate("document.querySelector('link[rel=manifest]').getAttribute('href')") == 'risposte.webmanifest' and ps.evaluate("document.querySelector('link[rel=apple-touch-icon]').getAttribute('href')") == 'risposte-180.png', 'assistente da solo: ha il suo nome e la sua icona per la schermata Home')
    ps.screenshot(path=str(ESITI / 'risposte-solo.png'), full_page=True); ps.close()

    # --- Date chiuse: occupano la camera, senza pulizie, schedine né arrivi
    pg = nuova_pagina(b, E, prima=(LOCALE, DATI))
    w = lambda ms=250: pg.wait_for_timeout(ms)
    pg.goto(page_url + '#planning'); w(400)
    barre = pg.locator('.plan .bar').count()
    # su date già occupate non si chiude niente: la scheda dice perché e torna com'era, senza il segno di data chiusa
    pg.evaluate("apriPren('', { unitaId: 'p1', arrivo: '%s' })" % d(0)); w(300)
    pg.click('[data-act=dlg-chiudi-date]'); w(500)
    r = pg.evaluate("[document.querySelector('#dlg').open, draft && draft.chiusa, draft && draft.referente, draft && draft.adulti]")
    ok(r == [True, None, '', 2] and 'già occupata' in leggi(pg, '#dlg-err'), 'chiudi queste date su date occupate: lo dice e la scheda torna com\'era, senza il segno di data chiusa', [r, leggi(pg, '#dlg-err')])
    pg.keyboard.press('Escape'); aspetta(pg, "!document.querySelector('#dlg').open && document.querySelector('#dlg').innerHTML === ''")
    pg.evaluate("apriPren('', { unitaId: 'f1', arrivo: '%s' })" % d(1)); w(300)
    ok(pg.locator('[data-act=dlg-chiudi-date]').count() == 1, 'scheda nuova: propone di chiudere le date')
    pg.click('[data-act=dlg-chiudi-date]'); w(500)
    chiuse = pg.evaluate("Object.values(%s.prenotazioni).filter(p => p.referente === 'Chiusa' && p.chiusa === true && p.arrivo === '%s' && !p.adulti && !p.telefono && !p.email).length" % (arch, d(1)))
    ok(chiuse == 1 and not pg.evaluate("document.querySelector('#dlg').open") and 'Date chiuse' in pg.inner_text('#toast'), 'chiudi queste date: salva una data chiusa e lo dice', chiuse)
    ok(pg.locator('.plan .bar').count() == barre + 1 and pg.locator('.plan .bar.chiusa').count() == 1 and 'Chiusa' in pg.inner_text('.plan .bar.chiusa'), 'planning: la data chiusa ha la sua barra grigia', pg.locator('.plan .bar.chiusa').count())
    pg.goto(page_url + '#pulizie'); w(300)
    ok('Chiusa' not in pg.inner_text('#vista'), 'pulizie: una data chiusa non crea una pulizia')
    pg.evaluate("ui.sch.data = '%s'" % d(1)); pg.goto(page_url + '#schedine'); w(300)
    ok('Chiusa' not in pg.inner_text('#vista'), 'schedine: una data chiusa non crea schedine')
    pg.goto(page_url + '#oggi'); w(400)
    ok('Chiusa' not in pg.inner_text('.c-checkin') and 'Chiusa' not in pg.inner_text('.c-prossimi'), 'oggi: una data chiusa non è un arrivo')
    pg.goto(page_url + '#prenotazioni'); w(300); pg.click('.seg button[data-v=tutte]'); w()
    ok('Data chiusa' in pg.inner_text('#pren-body'), 'prenotazioni: la data chiusa è segnata come tale')
    pg.click('#pren-body .pr:has-text("Chiusa")'); w(300)
    ok('data chiusa' in pg.inner_text('#dlg-checkin') and pg.locator('[data-act=dlg-chiudi-date]').count() == 0, 'scheda di una data chiusa: niente check-in online')
    pg.click('[data-act=dlg-chiudi]')
    ok(aspetta(pg, "!document.querySelector('#dlg').open && document.querySelector('#dlg').innerHTML === ''"), 'il pulsante Chiudi chiude e svuota la scheda dopo il movimento di uscita')
    pg.evaluate("apriPren('a')"); pg.evaluate("chiudiDlg()"); pg.evaluate("apriPren('b')"); w(400)
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.inner_text('#dlg-t') == 'PROVA Due', 'una scheda aperta mentre un\'altra sta uscendo resta aperta', pg.inner_text('#dlg-t'))
    pg.evaluate("document.querySelector('#dlg').dispatchEvent(new Event('close'))"); w(100)
    ok(pg.evaluate("[document.querySelector('#dlg').open, !!draft && draft.referente, !!document.querySelector('#dlg-t')]") == [True, 'PROVA Due', True], 'l\'evento di chiusura della scheda di prima, arrivato a scheda nuova già aperta, non la svuota')
    pg.keyboard.press('Escape'); w(300)
    pg.close()

    # --- Magazzino: la prima volta, gli articoli consigliati, contare, cambiare un articolo, la lavanderia e le regole
    pg = nuova_pagina(b, E, prima=(LOCALE, DATI))
    w = lambda ms=250: pg.wait_for_timeout(ms)
    GIORNI_IT = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']
    MESI_IT = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
    g = lambda n: t + datetime.timedelta(days=n)
    il_giorno = lambda x: ("l'%d" % x.day if x.day in (8, 11) else 'il %d%s' % (x.day, 'º' if x.day == 1 else '')) + ' ' + MESI_IT[x.month - 1]
    art = lambda nome: pg.evaluate("n => { const A = %s.articoli || {}, id = Object.keys(A).find(k => A[k].nome === n); return id ? { ...A[id], id } : null; }" % arch, nome)
    riga = lambda nome: ' '.join(leggi(pg, '.mg-riga:has-text("%s")' % nome).split())
    conta = lambda nome: pg.click('.mg-riga:has-text("%s") [data-act=mag-conta]' % nome)
    aperta = lambda: pg.evaluate("document.querySelector('#dlg').open")
    avviso = lambda: pg.inner_text('#toast')
    SALVA = '#mag-form [type=submit]'
    def contato(nome, quanti):   # apre il foglio di un articolo, scrive quanti ce ne sono e salva
        conta(nome); w(300); pg.fill('#mg-v', str(quanti)); pg.click(SALVA); w(450)
    pg.goto(page_url + '#oggi'); w(500)
    voci = pg.locator('#nav a').evaluate_all("l => l.map(a => a.getAttribute('href'))")
    ok(voci.index('#magazzino') == voci.index('#pulizie') + 1 and pg.locator('#nav a[href="#magazzino"] svg path').count() == 2, 'colonna: Magazzino viene subito dopo Pulizie, con la sua icona', voci)
    pg.click('#nav a[href="#magazzino"]'); w(350)
    vuoto = pg.inner_text('#vista')
    ok(pg.inner_text('#titolo') == 'Magazzino' and pg.locator('#nav a[href="#magazzino"][aria-current=page]').count() == 1 and pg.locator('.mg-vuoto [data-act=mag-consigliati]').count() == 1 and pg.locator('.mg-vuoto [data-act=mag-nuovo]').count() == 1
       and pg.locator('.mg-riga').count() == 0 and pg.locator('#vista .chips').count() == 0 and 'ordine per la lavanderia' in vuoto and 'lista della spesa' in vuoto and 'Parti dagli articoli consigliati' in vuoto,
       'magazzino, la prima volta: dice che cosa fa e propone gli articoli consigliati', vuoto.replace('\n', ' | ')[:160])
    pg.screenshot(path=str(ESITI / 'magazzino-vuoto.png'))
    pg.click('[data-act=mag-consigliati]'); w(500)
    quanti = lambda: pg.evaluate("Object.keys(%s.articoli).length" % arch)
    elenco = lambda i: pg.locator('.mg-elenco >> nth=%d >> .mg-riga' % i)
    ok(quanti() == 16 and pg.locator('.mg-elenco').count() == 2 and elenco(0).count() == 7 and elenco(1).count() == 9 and '16 articoli aggiunti' in avviso() and pg.locator('.mg-vuoto').count() == 0,
       'articoli consigliati: con un tocco arrivano sette articoli di biancheria e nove prodotti', [quanti(), elenco(0).count(), elenco(1).count(), avviso()])
    ok(pg.locator('.mg-q:has-text("Da contare")').count() == 16 and pg.locator('.mg-riga .pill').count() == 0 and '7 da contare' in pg.inner_text('.mg-elenco >> nth=0 >> .card-h') and '9 da contare' in pg.inner_text('.mg-elenco >> nth=1 >> .card-h')
       and pg.inner_text('#sotto') == '16 articoli, ancora da contare', 'articoli mai contati: "Da contare" al posto del numero, e ogni elenco dice quanti ne mancano', pg.inner_text('#sotto'))
    ok('1 per ospite' in riga('Federa') and '1 ogni 2 ospiti' in riga('Copripiumino') and '1 a ogni cambio' in riga('Tappetino bagno') and '2 per ospite a notte' in riga('Cialde caffè') and '1 ogni 2 notti, per ospite' in riga('Carta igienica')
       and '1 ogni 10 cambi' in riga('Sapone mani') and 'circa 1 ogni 33 cambi' in riga('Sgrassatore'), 'la regola di ogni articolo è detta a parole', riga('Copripiumino'))
    caffe = art('Cialde caffè')
    ok(caffe['tipo'] == 'prodotto' and caffe['quanto'] == 2 and caffe['per'] == 'notte' and caffe['confezione'] == 50 and caffe['minimo'] == 20 and caffe['attivo'] is True and caffe['ordine'] == 8 and 'scorte' not in caffe, 'articoli consigliati: salvati con la loro regola, la confezione e la scorta minima', caffe)
    pg.evaluate("magConsigliati()"); w(400)
    ok(quanti() == 16, 'articoli consigliati: quelli che ci sono già non si aggiungono una seconda volta', quanti())
    ok(pg.locator('#vista .chips .chip').all_inner_texts() == ['Residenza di prova', 'Seconda struttura'] and pg.get_attribute('#vista .chip[aria-pressed=true]', 'data-v') == 'pal', 'strutture: una scelta per ogni struttura con unità attive, la prima è già scelta')
    # un soggiorno in più, che parte fra nove giorni: serve a vedere "Basta per 9 giorni"
    pg.evaluate("salva('prenotazioni', 'm1', { unitaId: 'p2', arrivo: '%s', partenza: '%s', referente: 'PROVA Magazzino', adulti: 2, bambini: 0, canale: 'diretto', totale: 100, stato: 'confermata', pagato: true, ospiti: [] })" % (d(6), d(9))); w(300)

    # contare
    conta('Federa'); w(350)
    ok(aperta() and pg.inner_text('#dlg-t') == 'Federa' and 'Quanti ce ne sono adesso?' in pg.inner_text('#dlg') and pg.input_value('#mg-v') == '' and pg.evaluate("document.activeElement.id") == 'mg-v' and 'Residenza di prova' in pg.inner_text('.dlg-h')
       and 'non è ancora stato contato' in pg.inner_text('#dlg') and pg.inner_text(SALVA) == 'Salva il conteggio', 'conta: il foglio chiede quanti ce ne sono, con il cursore sul numero', pg.inner_text('#dlg').replace('\n', ' | ')[:200])
    pg.click(SALVA); w(200)
    ok(aperta() and 'Scrivi quanti ce ne sono' in pg.inner_text('#mg-e-v'), 'conta: senza un numero non salva, e lo dice sotto il campo', pg.inner_text('#mg-e-v'))
    pg.fill('#mg-v', '-2'); senza = pg.inner_text('#mg-e-v'); pg.click(SALVA); w(200)
    ok(senza == '' and 'sotto zero' in pg.inner_text('#mg-e-v') and aperta(), 'conta: l\'errore sparisce appena si riscrive, e un numero sotto zero non passa', pg.inner_text('#mg-e-v'))
    pg.fill('#mg-v', '2.5'); pg.click(SALVA); w(200)
    ok('pezzi interi' in pg.inner_text('#mg-e-v') and art('Federa').get('scorte') is None, 'conta: la biancheria si conta a pezzi interi', pg.inner_text('#mg-e-v'))
    pg.fill('#mg-v', '100000'); pg.click(SALVA); w(200)
    ok('Sembra troppo' in pg.inner_text('#mg-e-v'), 'conta: un numero assurdo viene fermato', pg.inner_text('#mg-e-v'))
    pg.fill('#mg-v', '10'); pg.click('[data-act=mag-piu]'); pg.click('[data-act=mag-piu]'); pg.click('[data-act=mag-meno]'); w(100)
    su = pg.input_value('#mg-v')
    pg.fill('#mg-v', '0'); pg.click('[data-act=mag-meno]'); w(100)
    ok(su == '11' and pg.input_value('#mg-v') == '0' and pg.evaluate('ui.mag.foglio.b.v') == '0', 'conta: meno e più cambiano il numero di uno, mai sotto zero', su)
    pg.fill('#mg-v', '8'); pg.evaluate("riempiDlg(magFoglio()); render()"); w(150)
    ok(pg.input_value('#mg-v') == '8', 'conta: quello che si sta scrivendo resta se il foglio e la pagina si ridisegnano')
    # mentre il foglio è aperto l'articolo cambia altrove (un altro dispositivo): la pagina sotto si aggiorna, il foglio resta com'è
    pg.evaluate("id => { applica('articoli', id, { ...S.d.articoli[id], nome: 'Federa grande', scorte: { fon: { q: 5, quando: '%s' } } }); chiediRender(); }" % d(-1), art('Federa')['id']); w(300)
    ok(aperta() and pg.input_value('#mg-v') == '8' and 'Federa grande' in pg.inner_text('#vista'), 'un aggiornamento che arriva mentre il foglio è aperto cambia la pagina sotto e non tocca quello che si sta scrivendo')
    pg.locator('#mg-v').press('Enter'); w(500)
    fed = art('Federa grande') or {}; sc = (fed.get('scorte') or {})
    ok(not aperta() and pg.evaluate('ui.mag.foglio') is None and sc.get('pal', {}).get('q') == 8 and sc['pal']['quando'] == d(0) and len(sc['pal']['ora']) == 24 and sc['pal']['ora'].endswith('Z') and sc.get('fon', {}).get('q') == 5
       and 'Conteggio salvato: Federa grande, 8.' in avviso(), 'conta: Invio salva il conteggio di oggi per la struttura scelta, senza perdere quello che è cambiato altrove', sc)
    ok(riga('Federa') == 'Federa grande 1 per ospite 8 contato oggi Basta per 9 giorni Conta' and pg.locator('.mg-riga:has-text("Federa") .pill.ok').count() == 1, 'elenco: il numero grande, il giorno del conteggio e quanto dura', riga('Federa'))
    contato('Lenzuolo matrimoniale', 6); contato('Telo doccia', 0); contato('Asciugamano viso', 30)
    finisce = 'Finisce ' + GIORNI_IT[g(5).weekday()]
    ok(riga('Lenzuolo matrimoniale') == 'Lenzuolo matrimoniale 1 per ospite 6 contato oggi ' + finisce + ' Conta' and pg.locator('.mg-riga:has-text("Lenzuolo matrimoniale") .pill.warn').count() == 1, 'elenco: quello che finisce entro pochi giorni dice il giorno', riga('Lenzuolo matrimoniale'))
    ok('0 contato oggi È finito' in riga('Telo doccia') and pg.locator('.mg-riga:has-text("Telo doccia") .pill.bad').count() == 1 and '30 contato oggi Basta per più di un mese' in riga('Asciugamano viso'), 'elenco: finito, oppure abbastanza per più di un mese', riga('Telo doccia'))
    ok('3 da contare' in pg.inner_text('.mg-elenco >> nth=0 >> .card-h') and pg.inner_text('#sotto') == '16 articoli, 12 da contare', 'elenco: il conto di quelli ancora da contare scende', pg.inner_text('#sotto'))
    # i prodotti si contano anche con la virgola, e si leggono senza
    conta('Sapone mani'); w(300)
    ok(pg.get_attribute('#mg-v', 'inputmode') == 'decimal' and pg.get_attribute('#mg-v', 'type') == 'text' and 'va bene anche la virgola' in pg.inner_text('#dlg'), 'conta: per un prodotto va bene anche un numero con la virgola (un campo di testo: la virgola non la decide il browser)')
    pg.fill('#mg-v', '0.4'); pg.click(SALVA); w(450)
    contato('Detersivo lavatrice', 2.5)
    ok(art('Sapone mani')['scorte']['pal']['q'] == 0.4 and 'meno di 1 contato oggi' in riga('Sapone mani') and 'circa 3 contato oggi' in riga('Detersivo lavatrice'), 'elenco: i decimali non si mostrano, "circa 3" e "meno di 1"', riga('Detersivo lavatrice'))
    # conteggi di qualche giorno fa: la scorta scende da sola a ogni partenza; ogni struttura ha i suoi
    pg.evaluate("([a, b]) => Promise.all([salva('articoli', a, { ...S.d.articoli[a], scorte: { pal: { q: 5, quando: '%s' }, fon: { q: 0, quando: '%s' } } }), salva('articoli', b, { ...S.d.articoli[b], scorte: { ...S.d.articoli[b].scorte, fon: { q: 1, quando: '%s' } } })])" % (d(-18), d(-5), d(-5)),
                [art('Tappetino bagno')['id'], art('Lenzuolo matrimoniale')['id']]); w(300)
    ok('4 contato ' + il_giorno(g(-18)) + ' Basta per più di un mese' in riga('Tappetino bagno'), 'elenco: dall\'ultimo conteggio la scorta è scesa da sola con le partenze', riga('Tappetino bagno'))
    pg.click('#vista .chip[data-v=fon]'); w(300)
    ok(pg.get_attribute('#vista .chip[aria-pressed=true]', 'data-v') == 'fon' and 'mancano 2 contato ' + il_giorno(g(-5)) + ' È finito' in riga('Lenzuolo matrimoniale') and pg.locator('.mg-riga:has-text("Lenzuolo matrimoniale") .mg-q.bad').count() == 1
       and 'manca 1 ' in riga('Tappetino bagno') and '2 contato ieri' in riga('Federa') and 'Da contare' in riga('Telo doccia') and pg.inner_text('#sotto') == '16 articoli, 13 da contare',
       'strutture: ognuna ha i suoi conteggi, e quello che manca è scritto in rosso', riga('Lenzuolo matrimoniale') + ' / ' + riga('Federa'))
    conta('Lenzuolo matrimoniale'); w(350)
    foglio = ' '.join(pg.inner_text('#dlg').split())
    ok('Seconda struttura' in pg.inner_text('.dlg-h') and pg.input_value('#mg-v') == '0' and "Oggi qui c'è una partenza: conta dopo aver preparato le camere." in foglio and 'Ultimo conteggio: 1, ' + il_giorno(g(-5)) + '. Da allora ne sono serviti 3: adesso ne mancano 2.' in foglio,
       'conta: il foglio dice com\'è andata dall\'ultimo conteggio e ricorda di contare dopo aver preparato le camere', foglio[:260])
    pg.keyboard.press('Escape'); w(300)
    ok(not aperta() and pg.evaluate("document.querySelector('#dlg').innerHTML") == '' and pg.evaluate('ui.mag.foglio') is None and art('Lenzuolo matrimoniale')['scorte']['fon']['q'] == 1, 'conta: Esc chiude il foglio senza salvare')
    pg.click('#vista .chip[data-v=pal]'); w(300)

    # cambiare un articolo: errori accanto ai campi, regola detta a parole mentre si scrive, link solo https
    pg.click('.mg-riga:has-text("Cialde caffè") .mg-nome'); w(350)
    val = lambda: [pg.input_value('#mg-' + k) for k in ['nome', 'quanto', 'per', 'minimo', 'confezione', 'link']]
    ok(pg.inner_text('#dlg-t') == 'Cialde caffè' and val() == ['Cialde caffè', '2', 'notte', '20', '50', ''] and pg.get_attribute('[data-act=mag-tipo][data-v=prodotto]', 'aria-pressed') == 'true' and pg.is_visible('#mg-link') and pg.is_checked('#mg-attivo')
       and 'In parole: 2 per ospite a notte. Per esempio, due ospiti che restano tre notti ne usano 12.' in pg.inner_text('#mg-esempio'), 'articolo: il foglio si apre con i suoi dati e la regola detta a parole', val())
    pg.fill('#mg-nome', ' '); pg.fill('#mg-quanto', '0'); pg.fill('#mg-minimo', '-1'); pg.fill('#mg-confezione', '2.5'); pg.fill('#mg-link', 'http://esempio.invalid/cialde'); pg.click(SALVA); w(250)
    err = {k: pg.inner_text('#mg-e-' + k) for k in ['nome', 'quanto', 'minimo', 'confezione', 'link']}
    ok(aperta() and 'Scrivi il nome' in err['nome'] and 'più grande di zero' in err['quanto'] and 'sotto zero' in err['minimo'] and 'numero intero' in err['confezione'] and 'https://' in err['link'] and pg.evaluate('document.activeElement.id') == 'mg-nome'
       and art('Cialde caffè')['quanto'] == 2, 'articolo: ogni errore è spiegato accanto al suo campo, il cursore va sul primo e non si salva niente', err)
    pg.fill('#mg-nome', 'federa GRANDE'); pg.click(SALVA); w(200)
    ok('già un articolo con questo nome' in pg.inner_text('#mg-e-nome'), 'articolo: due articoli non possono avere lo stesso nome', pg.inner_text('#mg-e-nome'))
    pg.fill('#mg-nome', 'Cialde caffè'); pg.fill('#mg-quanto', '3'); w(100)
    es1 = pg.inner_text('#mg-esempio'); pg.select_option('#mg-per', 'ospite'); w(100); es2 = pg.inner_text('#mg-esempio')
    ok('3 per ospite a notte' in es1 and 'ne usano 18' in es1 and 'In parole: 3 per ospite.' in es2 and 'ne usano 6' in es2 and pg.inner_text('#mg-e-quanto') == '', 'articolo: mentre si scrive la regola è detta a parole, con un esempio', es2)
    pg.click('[data-act=mag-tipo][data-v=biancheria]'); w(120)
    ok(not pg.is_visible('#mg-link') and 'pacchi' in pg.inner_text('#mg-conf-et') and 'lavanderia' in pg.inner_text('#mg-tipo-nota') and pg.get_attribute('[data-act=mag-tipo][data-v=biancheria]', 'aria-pressed') == 'true' and pg.input_value('#mg-quanto') == '3',
       'articolo: scegliendo Biancheria il link sparisce e il foglio parla di lavanderia, senza perdere quello che è scritto')
    pg.click('[data-act=mag-tipo][data-v=prodotto]'); w(120)
    pg.evaluate("riempiDlg(magFoglio())"); w(120)
    ok(pg.is_visible('#mg-link') and val() == ['Cialde caffè', '3', 'ospite', '-1', '2.5', 'http://esempio.invalid/cialde'] and 'sotto zero' in pg.inner_text('#mg-e-minimo'), 'articolo: campi ed errori restano anche se il foglio si ridisegna', val())
    pg.select_option('#mg-per', 'notte'); pg.fill('#mg-minimo', '25'); pg.fill('#mg-confezione', '100'); pg.fill('#mg-link', 'esempio.invalid/cialde')
    # nel frattempo, da un altro dispositivo, qualcuno conta lo stesso articolo: salvando qui il conteggio non va perso
    pg.evaluate("id => { applica('articoli', id, { ...S.d.articoli[id], scorte: { pal: { q: 60, quando: '%s' } } }); chiediRender(); }" % d(0), caffe['id']); w(250)
    pg.click(SALVA); w(450)
    caffe = art('Cialde caffè')
    ok(not aperta() and [caffe[k] for k in ['tipo', 'quanto', 'per', 'minimo', 'confezione', 'link', 'attivo', 'ordine']] == ['prodotto', 3, 'notte', 25, 100, 'https://esempio.invalid/cialde', True, 8] and caffe['scorte']['pal']['q'] == 60 and 'Articolo salvato' in avviso()
       and riga('Cialde caffè').startswith('Cialde caffè 3 per ospite a notte 60 contato oggi'), 'articolo: salvato con la regola nuova e il link completato con https, e il conteggio fatto altrove resta', caffe)
    # un articolo che non si usa più resta in elenco, in fondo, senza numero
    pg.click('.mg-riga:has-text("Sgrassatore") .mg-nome'); w(300)
    pg.uncheck('#mg-attivo'); pg.click(SALVA); w(450)
    ok(art('Sgrassatore')['attivo'] is False and riga('Sgrassatore') == 'Sgrassatore circa 1 ogni 33 cambi Non in uso' and 'Sgrassatore' in elenco(1).last.inner_text() and pg.inner_text('#sotto').startswith('15 articoli'), 'articolo: spento, resta in fondo all\'elenco senza numero e senza "Conta"', riga('Sgrassatore'))
    # eliminare chiede un secondo tocco
    pg.click('.mg-riga:has-text("Spugne") .mg-nome'); w(300)
    pg.click('[data-act=mag-elimina]'); pg.click('[data-act=mag-elimina]'); w(450)   # un doppio clic fatto per sbaglio non conferma
    ok(pg.inner_text('[data-act=mag-elimina]') == 'Sì, elimina' and aperta() and art('Spugne') is not None, 'articolo: per eliminarlo serve una conferma')
    pg.click('[data-act=mag-elimina]'); w(450)
    ok(not aperta() and art('Spugne') is None and quanti() == 15 and 'Articolo eliminato' in avviso() and pg.locator('.mg-riga:has-text("Spugne")').count() == 0, 'articolo: eliminato dopo la conferma')
    # un articolo nuovo
    pg.click('.mg-fondo [data-act=mag-nuovo]'); w(350)
    ok(pg.inner_text('#dlg-t') == 'Nuovo articolo' and pg.evaluate('document.activeElement.id') == 'mg-nome' and pg.locator('[data-act=mag-elimina]').count() == 0 and pg.locator('#mg-attivo').count() == 0 and pg.inner_text(SALVA) == 'Aggiungi articolo', 'articolo nuovo: foglio vuoto, cursore sul nome')
    pg.keyboard.type('PROVA Tovaglia'); pg.click('[data-act=mag-tipo][data-v=biancheria]'); pg.fill('#mg-quanto', '0.5'); pg.select_option('#mg-per', 'ospite'); w(100)
    ok('In parole: 1 ogni 2 ospiti.' in pg.inner_text('#mg-esempio') and 'ne usano 1.' in pg.inner_text('#mg-esempio'), 'articolo nuovo: mezzo pezzo per ospite si legge "1 ogni 2 ospiti", e la biancheria si conta a pezzi interi', pg.inner_text('#mg-esempio'))
    pg.dblclick(SALVA); w(450)   # due tocchi di fila sul pulsante salvano una volta sola
    tov = art('PROVA Tovaglia') or {}
    ok(not aperta() and [tov.get(k) for k in ['tipo', 'quanto', 'per', 'minimo', 'confezione', 'attivo']] == ['biancheria', 0.5, 'ospite', 0, 1, True] and 'link' not in tov and tov['ordine'] > art('Tappetino bagno')['ordine'] and quanti() == 16
       and elenco(0).last.inner_text().startswith('PROVA Tovaglia') and 'Da contare' in riga('PROVA Tovaglia') and 'Articolo aggiunto' in avviso(), 'articolo nuovo: salvato una volta sola, in fondo al suo elenco, ancora da contare', tov)

    # la lavanderia e le regole
    pg.click('[data-act=mag-regole]'); w(350)
    giorni = lambda: pg.locator('[data-act=mag-giorno][aria-pressed=true]').evaluate_all("l => l.map(x => x.dataset.v)")
    ok(pg.inner_text('#dlg-t') == 'Lavanderia e regole' and [pg.input_value('#mg-' + k) for k in ['nome', 'contatto', 'anticipo', 'giorniSpesa', 'copertura']] == ['', '', '1', '14', '30'] and pg.locator('[data-act=mag-giorno]').count() == 7 and giorni() == []
       and 'Nessun giorno fisso' in pg.inner_text('#mg-consegna'), 'regole: si parte da un giorno di anticipo, due settimane di lista e un mese di scorta, senza giorni di consegna', pg.inner_text('#mg-consegna'))
    pg.click('[data-act=mag-giorno][data-v="4"]'); pg.click('[data-act=mag-giorno][data-v="1"]'); w(100)
    pross = lambda a: pg.evaluate("a => { const c = G.magazzino.consegne({ giorni: [1, 4], anticipo: a }, G.todayStr()); return [dataLunga(c.prossima), c.entro]; }", a)
    ok(giorni() == ['1', '4'] and pg.inner_text('#mg-consegna').startswith('Consegna il lunedì e il giovedì. La prossima è ' + pross(1)[0] + ':'), 'regole: i giorni di consegna si scelgono con un tocco, e il foglio dice quando è la prossima', pg.inner_text('#mg-consegna'))
    pg.fill('#mg-nome', 'Lavanderia Prova'); pg.fill('#mg-contatto', '000 0000000'); pg.fill('#mg-anticipo', '40'); pg.fill('#mg-copertura', '0'); pg.click(SALVA); w(250)
    ok(aperta() and 'manca il prefisso' in pg.inner_text('#mg-e-contatto') and 'da 0 a 30' in pg.inner_text('#mg-e-anticipo') and 'da 1 a 365' in pg.inner_text('#mg-e-copertura') and pg.evaluate("%s.impostazioni.magazzino === undefined" % arch)
       and pg.evaluate('document.activeElement.id') == 'mg-contatto', 'regole: un contatto senza prefisso e giorni fuori misura vengono spiegati accanto ai campi', pg.inner_text('#mg-e-contatto'))
    pg.fill('#mg-contatto', '+39 000 0000000'); pg.fill('#mg-anticipo', '2'); pg.fill('#mg-copertura', '45'); w(100)
    ok(pg.inner_text('#mg-consegna').startswith('Consegna il lunedì e il giovedì. La prossima è ' + pross(2)[0] + ':') and pg.inner_text('#mg-e-contatto') == '', 'regole: cambiando l\'anticipo cambia anche la prossima consegna utile', pg.inner_text('#mg-consegna'))
    pg.screenshot(path=str(ESITI / 'magazzino-regole.png'))
    pg.click(SALVA); w(450)
    reg = pg.evaluate("%s.impostazioni.magazzino" % arch)
    ok(not aperta() and reg == {'lavanderia': {'nome': 'Lavanderia Prova', 'contatto': '+39 000 0000000', 'giorni': [1, 4], 'anticipo': 2}, 'giorniSpesa': 14, 'copertura': 45} and 'Regole salvate' in avviso(), 'regole: salvate nella scheda del magazzino', reg)
    pg.click('[data-act=mag-regole]'); w(300)
    ok([pg.input_value('#mg-' + k) for k in ['nome', 'contatto', 'anticipo', 'giorniSpesa', 'copertura']] == ['Lavanderia Prova', '+39 000 0000000', '2', '14', '45'] and giorni() == ['1', '4'], 'regole: riaprendo il foglio ci sono quelle salvate')
    pg.keyboard.press('Escape'); w(300)
    ct = pg.evaluate("[magContatto('+39 000 0000000'), magContatto('0039 000-000.0000'), magContatto('lavanderia@example.com'), magContatto(''), magContatto('ciao')].map(x => x.k + ':' + x.v)")
    ok(ct == ['whatsapp:390000000000', 'whatsapp:390000000000', 'email:lavanderia@example.com', ':', 'errore:'], 'contatto della lavanderia: un numero con il prefisso (per WhatsApp) oppure un indirizzo email', ct)
    # le parole che accompagnano i numeri: giorni, quantità, durata, regola
    parole = pg.evaluate("""[ilGiorno('2026-12-08', '2026-12-20'), ilGiorno('2026-12-11', '2026-12-20'), ilGiorno('2026-12-01', '2026-12-20'), ilGiorno('2026-01-31', '2026-12-20'), magGiornoDetto('2026-12-19', '2026-12-20'), magGiornoDetto('2026-12-20', '2026-12-20'),
      magQuanto(null).t, magQuanto(24).t, magQuanto(2.5).t, magQuanto(0.2).t, magQuanto(0).t, magQuanto(-3).t, magQuanto(-0.4).t, magQuanto(-3).k,
      ...[{ oggi: 0 }, { oggi: 5, finisce: null }, { oggi: 5, finisce: '2026-12-21', giorni: 1 }, { oggi: 5, finisce: '2026-12-26', giorni: 6 }, { oggi: 5, finisce: '2026-12-27', giorni: 7 }, { oggi: null }].map(p => (magDurata(p) || { t: '' }).t)]""")
    ok(parole == ["l'8 dicembre", "l'11 dicembre", 'il 1º dicembre', 'il 31 gennaio 2026', 'ieri', 'oggi', 'Da contare', '24', 'circa 3', 'meno di 1', '0', 'mancano 3', 'manca 1', 'bad', 'È finito', 'Basta per più di un mese', 'Finisce domani', 'Finisce sabato', 'Basta per 7 giorni', ''],
       'magazzino: i giorni, le quantità e la durata sono scritti in italiano corretto', parole)
    regole = pg.evaluate("[{ quanto: 1, per: 'ospite' }, { quanto: 2, per: 'notte' }, { quanto: 1, per: 'cambio' }, { quanto: 0.5, per: 'ospite' }, { quanto: 0.75, per: 'ospite' }, { quanto: '0,5', per: 'notte' }, { quanto: 0.03, per: 'cambio' }, { quanto: 1.5, per: 'ospite' }, { quanto: 0 }].map(magRegola)")
    ok(regole == ['1 per ospite', '2 per ospite a notte', '1 a ogni cambio', '1 ogni 2 ospiti', '0,75 per ospite', '1 ogni 2 notti, per ospite', 'circa 1 ogni 33 cambi', '1,5 per ospite', 'Quanto ne serve è da scrivere'], 'magazzino: ogni regola ha le sue parole, anche sotto l\'uno', regole)

    # --- Magazzino: l'ordine alla lavanderia, la lista della spesa, quello che deve arrivare, il riquadro in Oggi, la riga in Pulizie
    lunga = lambda x: GIORNI_IT[x.weekday()] + ' ' + str(x.day) + ' ' + MESI_IT[x.month - 1]
    sett = lambda n: GIORNI_IT[g(n).weekday()]
    carta = lambda sel: ' '.join(leggi(pg, sel).split())
    voci = lambda: [' '.join(x.split()) for x in pg.locator('.mg-ordine .mg-v').all_inner_texts()]
    spesa = lambda: [' '.join(x.split()) for x in pg.locator('.mg-spesa .mg-sp').all_inner_texts()]
    ordini = lambda: pg.evaluate("Object.entries(%s.ordini || {}).map(([id, o]) => ({ ...o, id }))" % arch)
    righe_di = lambda o: [(r['nome'], r['q']) for r in o['righe']]
    def consegne(giorni, anticipo=1):   # i giorni di consegna della lavanderia (1 = lunedì ... 7 = domenica) e i giorni di anticipo
        pg.evaluate("([g, a]) => salva('impostazioni', 'magazzino', { ...S.d.impostazioni.magazzino, lavanderia: { ...S.d.impostazioni.magazzino.lavanderia, giorni: g, anticipo: a } })", [giorni, anticipo]); w(350)
    # la lavanderia consegna fra due giorni e poi dopo una settimana: l'ordine va mandato entro domani
    consegne([g(2).isoweekday()])
    testo = carta('.mg-ordine')
    ok('Ordine alla lavanderia' in testo and 'Lavanderia Prova' in testo and 'Consegna ' + lunga(g(2)) in testo and 'Da ordinare entro domani' in testo and pg.locator('.mg-ordine .oggi').count() == 0,
       'ordine alla lavanderia: la prossima consegna e l\'ultimo giorno per ordinare', testo[:130])
    ok(voci() == ['Lenzuolo matrimoniale 1', 'Copripiumino mai contato 4', 'Telo doccia 7', 'Asciugamano ospite mai contato 7', 'PROVA Tovaglia mai contato 4'],
       'ordine alla lavanderia: quello che serve fino alla consegna dopo, meno quello che c\'è sullo scaffale', voci())
    ok('Mai contati: Copripiumino, Asciugamano ospite e PROVA Tovaglia. Per loro la proposta parte da uno scaffale vuoto. Conta prima di ordinare.' in testo and pg.inner_text('.mg-ordine [data-act=mag-ordine]') == 'Controlla e conferma',
       'ordine alla lavanderia: per la biancheria mai contata la proposta parte da uno scaffale vuoto, e invita a contare prima', testo[-190:])
    contato('Copripiumino', 2); contato('Lenzuolo matrimoniale', 7)
    ok(voci() == ['Copripiumino 2', 'Telo doccia 7', 'Asciugamano ospite mai contato 7', 'PROVA Tovaglia mai contato 4'] and 'Mai contati: Asciugamano ospite e PROVA Tovaglia.' in carta('.mg-ordine'),
       'ordine alla lavanderia: la proposta cambia con il conteggio', voci())
    # senza giorni di consegna lo dice, e c'è il link per scriverli
    consegne([])
    testo = carta('.mg-ordine')
    ok('Nessun giorno di consegna fisso' in testo and 'La proposta copre una settimana, da domani' in testo and pg.inner_text('.mg-ordine [data-act=mag-regole]') == 'Scrivi i giorni della lavanderia' and len(voci()) >= 3,
       'ordine alla lavanderia: senza giorni di consegna lo dice, con il link per scriverli', testo[:150])
    pg.click('.mg-ordine [data-act=mag-regole]'); w(350)
    ok(aperta() and pg.inner_text('#dlg-t') == 'Lavanderia e regole', 'ordine alla lavanderia: il link apre il foglio con i giorni della lavanderia')
    pg.keyboard.press('Escape'); w(300)
    # senza giorni fissi l'ordine è da fare oggi solo se, aspettando, qualcosa finisce prima di poterlo ricevere
    urg = pg.evaluate("""(() => { const c = magContesto(), prova = extra => { const k = { ...c, dati: { ...c.dati, prenotazioni: c.dati.prenotazioni.concat(extra) } }, o = G.magazzino.ordineBiancheria(k.articoli, k.sid, k.oggi, k.regole, k.dati); return o.suRichiesta && magOrdineOggi(k, o); };
      return [prova([]), prova([{ id: 'zz', unitaId: 'p1', arrivo: G.addDays(c.oggi, -2), partenza: G.addDays(c.oggi, 1), referente: 'PROVA Tanti', adulti: 40, stato: 'confermata' }])]; })()""")
    ok(urg == [False, True], 'ordine alla lavanderia: senza giorni fissi diventa urgente solo se la biancheria finisce prima della prima consegna possibile', urg)
    consegne([g(2).isoweekday()])
    # niente prenotazioni, oppure scaffale pieno: una riga calma, senza pulsante in evidenza
    calmo = pg.evaluate("""(() => { const c = magContesto(), el = document.createElement('div'); el.innerHTML = magCardOrdine({ ...c, dati: { ...c.dati, prenotazioni: [] } }); return [el.textContent.replace(/\\s+/g, ' '), el.querySelectorAll('.btn.primary').length, el.querySelector('[data-act=mag-ordine]').textContent]; })()""")
    ok('Per ora non c\'è niente da ordinare' in calmo[0] and 'non ci sono partenze' in calmo[0] and 'Consegna ' + lunga(g(2)) in calmo[0] and 'contal' in calmo[0].lower() and calmo[1] == 0 and calmo[2] == 'Prepara un ordine lo stesso',
       'ordine alla lavanderia: senza partenze in vista una riga calma dice che non c\'è niente da ordinare', calmo[0][:170])
    pieno = pg.evaluate("""(() => { const c = magContesto(), el = document.createElement('div'); el.innerHTML = magCardOrdine({ ...c, articoli: c.articoli.map(a => ({ ...a, scorte: { ...a.scorte, [c.sid]: { q: 999, quando: c.oggi } } })) }); return [el.textContent.replace(/\\s+/g, ' '), el.querySelectorAll('.btn.primary').length]; })()""")
    ok('Per la prossima consegna c\'è già tutto' in pieno[0] and 'c\'è abbastanza per' in pieno[0] and 'Mai contat' not in pieno[0] and pieno[1] == 0,
       'ordine alla lavanderia: con lo scaffale pieno una riga calma dice che c\'è già tutto', pieno[0][:170])

    # "Controlla e conferma": il foglio con le quantità, il messaggio pronto, WhatsApp, "Segna come ordinato"
    pg.evaluate("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copiato = t; } }, configurable: true })")
    LINO = ['Lenzuolo matrimoniale', 'Federa grande', 'Copripiumino', 'Telo doccia', 'Asciugamano viso', 'Asciugamano ospite', 'Tappetino bagno', 'PROVA Tovaglia']
    idd = {n: art(n)['id'] for n in LINO}
    campo = lambda n: '#mg-q-' + idd[n]
    qta = lambda: [pg.input_value(campo(n)) for n in LINO]
    msg = lambda: pg.input_value('#mg-msg')
    atteso = lambda righe: "Buongiorno Lavanderia Prova,\nvi mando l'ordine della biancheria per Residenza di prova, da consegnare %s:\n\n%s\n\nGrazie e buona giornata." % (lunga(g(2)), '\n'.join(righe))
    nel_link = lambda: urllib.parse.unquote(pg.get_attribute('#mg-apri', 'href').split('?text=', 1)[1])
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400)
    ok(aperta() and pg.inner_text('#dlg-t') == 'Ordine alla lavanderia' and 'Residenza di prova' in pg.inner_text('.dlg-h') and 'Consegna ' + lunga(g(2)) in pg.inner_text('.dlg-h') and pg.locator('#mag-form .mg-qr').count() == 8
       and qta() == ['0', '0', '2', '7', '0', '7', '0', '4'] and pg.locator('#mag-form .mg-qr.zero').count() == 4 and pg.inner_text(SALVA) == 'Segna come ordinato' and pg.inner_text('#mg-tot') == 'In tutto 20 pezzi.'
       and 'mai contato, proposti 7' in carta('.mg-qr:has-text("Asciugamano ospite")') and 'non ne servono' in carta('.mg-qr:has-text("Federa grande")'),
       'foglio dell\'ordine: tutta la biancheria in uso con le quantità proposte, a zero quella che non serve', qta())
    ok(msg() == atteso(['2 x Copripiumino', '7 x Telo doccia', '7 x Asciugamano ospite', '4 x PROVA Tovaglia']), 'foglio dell\'ordine: il messaggio per la lavanderia è già pronto, con il giorno di consegna scritto per intero', msg())
    wa = pg.locator('#mg-apri')
    ok(wa.inner_text().strip() == 'Apri WhatsApp' and wa.get_attribute('target') == '_blank' and wa.get_attribute('rel') == 'noopener' and wa.get_attribute('href').startswith('https://wa.me/390000000000?text=') and nel_link() == msg()
       and pg.locator('#mag-form a[href^="mailto:"]').count() == 0, 'foglio dell\'ordine: il contatto è un numero, quindi c\'è il link che apre WhatsApp con il messaggio già scritto', wa.get_attribute('href')[:60])
    pg.click('.mg-qr:has-text("Telo doccia") [data-act=mag-piu]'); w(150)
    ok(pg.input_value(campo('Telo doccia')) == '8' and msg() == atteso(['2 x Copripiumino', '8 x Telo doccia', '7 x Asciugamano ospite', '4 x PROVA Tovaglia']) and nel_link() == msg() and pg.inner_text('#mg-tot') == 'In tutto 21 pezzi.',
       'foglio dell\'ordine: cambiando una quantità cambiano il messaggio, il link e il totale', msg())
    pg.fill(campo('PROVA Tovaglia'), '0'); pg.click('.mg-qr:has-text("PROVA Tovaglia") [data-act=mag-meno]'); w(150)
    ok(pg.input_value(campo('PROVA Tovaglia')) == '0' and 'PROVA Tovaglia' not in msg() and 'zero' in pg.get_attribute('.mg-qr:has-text("PROVA Tovaglia")', 'class') and 'zero' not in pg.get_attribute('.mg-qr:has-text("Telo doccia")', 'class'),
       'foglio dell\'ordine: una riga a zero esce dal messaggio, e non scende sotto zero')
    pg.fill(campo('Copripiumino'), '2.5'); pg.click(SALVA); w(250)
    ok(aperta() and 'pezzi interi' in pg.inner_text('#mg-e-q-' + idd['Copripiumino']) and ordini() == [] and pg.evaluate('document.activeElement.id') == 'mg-q-' + idd['Copripiumino'], 'foglio dell\'ordine: un numero con la virgola viene spiegato accanto al suo campo e non si salva niente', pg.inner_text('#mg-e-q-' + idd['Copripiumino']))
    pg.fill(campo('Copripiumino'), '-3'); pg.click(SALVA); w(250)
    ok(aperta() and 'sotto zero' in pg.inner_text('#mg-e-q-' + idd['Copripiumino']) and ordini() == [], 'foglio dell\'ordine: un numero sotto zero non passa', pg.inner_text('#mg-e-q-' + idd['Copripiumino']))
    pg.fill(campo('Copripiumino'), '2'); pg.locator(campo('Copripiumino')).press('Enter'); w(350)
    ok(aperta() and ordini() == [] and pg.inner_text('#mg-e-q-' + idd['Copripiumino']) == '', 'foglio dell\'ordine: Invio in un campo conferma il numero, non segna l\'ordine come mandato')
    # il foglio si ridisegna, e intanto da un altro dispositivo arriva un conteggio: la pagina sotto cambia, le quantità scritte restano
    pg.evaluate("riempiDlg(magFoglio()); render()"); w(150)
    pg.evaluate("id => { applica('articoli', id, { ...S.d.articoli[id], scorte: { ...S.d.articoli[id].scorte, pal: { q: 31, quando: '%s' } } }); chiediRender(); }" % d(0), idd['Asciugamano viso']); w(300)
    ok(aperta() and qta() == ['0', '0', '2', '8', '0', '7', '0', '0'] and '31 contato oggi' in riga('Asciugamano viso') and nel_link() == msg(), 'foglio dell\'ordine: quello che si sta scrivendo resta se il foglio si ridisegna e se arrivano dati da un altro dispositivo', qta())
    pg.click('[data-act=mag-copia]'); w(250)
    ok(pg.evaluate('window.__copiato') == msg() and 'Messaggio copiato' in avviso() and pg.evaluate("document.querySelector('#dlg').contains(document.querySelector('#toast'))"), 'foglio dell\'ordine: "Copia il messaggio" lo copia e lo dice, dentro il foglio')
    pg.evaluate("document.querySelector('#toast').classList.remove('on'); document.activeElement.blur(); document.querySelector('#dlg .dlg-b').scrollTop = 0")
    pg.set_viewport_size({'width': 1360, 'height': 1180}); w(300)
    pg.screenshot(path=str(ESITI / 'magazzino-ordine.png'))
    pg.set_viewport_size({'width': 1360, 'height': 900}); w(200)
    ok(pg.evaluate("(() => { const m = document.querySelector('#mag-form'); return m.scrollWidth <= m.clientWidth && [...m.querySelectorAll('.mg-qr')].every(r => r.scrollWidth <= r.clientWidth); })()"), 'foglio dell\'ordine: niente esce dalle righe')
    pg.dblclick(SALVA); w(450)   # due tocchi di fila segnano un ordine solo
    o = ordini()
    ok(not aperta() and len(o) == 1 and [o[0][k] for k in ['tipo', 'strutturaId', 'stato', 'consegna']] == ['biancheria', 'pal', 'inviato', d(2)] and o[0]['creato'].endswith('Z') and righe_di(o[0]) == [('Copripiumino', 2), ('Telo doccia', 8), ('Asciugamano ospite', 7)]
       and all(r['articoloId'] == idd[r['nome']] for r in o[0]['righe']) and 'arrivato' not in o[0] and 'Segnato come ordinato' in avviso(), '"Segna come ordinato": salva un ordine solo, con le quantità del foglio, e chiude', o)
    arrivo = carta('.mg-arrivo')
    ok(pg.locator('.mg-arrivo .mg-ord').count() == 1 and 'Biancheria dalla lavanderia' in arrivo and 'Arriva ' + sett(2) in arrivo and '2 × Copripiumino, 8 × Telo doccia, 7 × Asciugamano ospite' in arrivo and 'In ritardo' not in arrivo,
       'in arrivo: l\'ordine confermato compare con che cosa e quando', arrivo)
    testo = carta('.mg-ordine')
    ok('Per ' + lunga(g(2)) + " l'ordine è già partito" in testo and 'Consegna dopo: ' + lunga(g(9)) in testo and 'Da ordinare entro ' + lunga(g(8)) in testo
       and voci() == ['Lenzuolo matrimoniale 2', 'Federa grande 1', 'Copripiumino 1', 'Telo doccia 1', 'Asciugamano ospite mai contato 2', 'PROVA Tovaglia mai contato 5'],
       'ordine alla lavanderia: dopo la conferma la proposta passa alla consegna dopo, e quello che è in arrivo non viene ordinato due volte', voci())
    conta('Telo doccia'); w(350)
    ok('Ce ne sono 8 in arrivo, non ancora segnati come arrivati' in carta('#dlg') and 'segna prima l\'arrivo' in carta('#dlg'), 'conta: se c\'è un ordine in arrivo il foglio lo ricorda, per non contare due volte gli stessi pezzi')
    pg.keyboard.press('Escape'); w(300)

    # la lista della spesa: che cosa sta per finire, quanto comprarne, il link, "Segna come comprati"
    contato('Cialde caffè', 60)
    ok(spesa() == ['Cialde caffè ne restano 60 100 1 confezione da 100 Finisce tra 5 giorni Apri', 'Sapone mani ne resta meno di 1 1 da comprare Scorta bassa'] and '2 prodotti stanno per finire' in carta('.mg-spesa .card-h')
       and pg.locator('.mg-spesa [data-act=mag-spunta]:checked').count() == 2, 'lista della spesa: quanto resta, quando finisce e quanto comprare, a confezioni intere; all\'inizio sono tutti scelti', spesa())
    apri = pg.locator('.mg-sp:has-text("Cialde caffè") a')
    ok(apri.count() == 1 and apri.get_attribute('href') == 'https://esempio.invalid/cialde' and apri.get_attribute('target') == '_blank' and apri.get_attribute('rel') == 'noopener' and pg.locator('.mg-sp:has-text("Sapone mani") a').count() == 0,
       'lista della spesa: "Apri" porta alla pagina del prodotto, solo per chi ha un link')
    ok('4 prodotti non sono ancora stati contati: finché non li conti non possono entrare in lista.' in carta('.mg-spesa') and pg.is_enabled('[data-act=mag-comprati]'), 'lista della spesa: i prodotti mai contati sono detti a parte', carta('.mg-spesa')[-170:])
    pg.click('.mg-sp:has-text("Sapone mani") [data-act=mag-spunta]'); w(200)
    pg.evaluate('render()'); w(150)
    ok(pg.locator('.mg-spesa [data-act=mag-spunta]:checked').count() == 1 and not pg.is_checked('.mg-sp:has-text("Sapone mani") [data-act=mag-spunta]') and '1 su 2 scelti' in carta('.mg-spesa'), 'lista della spesa: tolto il segno a un prodotto, resta così anche se la pagina si ridisegna')
    pg.click('[data-act=mag-comprati]'); w(450)
    comprati = [x for x in ordini() if x['tipo'] == 'prodotti']
    ok(len(comprati) == 1 and [comprati[0][k] for k in ['strutturaId', 'stato', 'consegna']] == ['pal', 'inviato', d(3)] and righe_di(comprati[0]) == [('Cialde caffè', 100)] and comprati[0]['righe'][0]['articoloId'] == art('Cialde caffè')['id']
       and '1 prodotto segnato come comprato' in avviso(), '"Segna come comprati": un ordine di prodotti per quelli scelti, atteso fra tre giorni', comprati)
    arrivo = carta('.mg-arrivo')
    ok(spesa() == ['Sapone mani ne resta meno di 1 1 da comprare Scorta bassa'] and pg.is_checked('.mg-sp:has-text("Sapone mani") [data-act=mag-spunta]') and pg.locator('.mg-arrivo .mg-ord').count() == 2
       and 'Prodotti comprati' in arrivo and 'Arrivano ' + sett(3) in arrivo and '100 × Cialde caffè' in arrivo, 'lista della spesa: quello che è stato comprato esce dalla lista e passa tra le cose in arrivo', spesa())

    # schermate della sezione intera, scura e chiara; niente deve uscire dalle righe
    pg.evaluate("document.querySelector('#toast').classList.remove('on'); document.activeElement.blur(); document.querySelector('#main').scrollTop = 0")
    pg.set_viewport_size({'width': 1360, 'height': 900}); w(200)
    pg.set_viewport_size({'width': 1360, 'height': pg.evaluate("document.querySelector('.barra').offsetHeight + document.querySelector('#vista').scrollHeight + 8")}); w(350)
    pg.screenshot(path=str(ESITI / 'magazzino.png'))
    ok(pg.evaluate("[...document.querySelectorAll('.mg-riga')].every(r => r.scrollWidth <= r.clientWidth) && document.documentElement.scrollWidth <= innerWidth"), 'elenchi: niente esce dalle righe')
    ok(pg.evaluate("[...document.querySelectorAll('.mg-v, .mg-sp, .mg-ord, .mg-ordine .card-b, .mg-spesa .card-b')].every(r => r.scrollWidth <= r.clientWidth)"), 'riquadri: niente esce dalle righe')
    pg.evaluate("ui.tema = 'light'; applicaTema()"); w(250)
    pg.screenshot(path=str(ESITI / 'magazzino-chiaro.png'))
    pg.evaluate("ui.tema = 'dark'; applicaTema()"); pg.set_viewport_size({'width': 1360, 'height': 900}); w(250)

    # "È arrivato": si confermano le quantità arrivate davvero, e la scorta sale da sola
    pg.click('.mg-ord:has-text("Biancheria") [data-act=mag-arrivato]'); w(400)
    arrivati = lambda n: [pg.input_value('#mg-q-%d' % i) for i in range(n)]
    foglio = carta('#dlg')
    ok(aperta() and pg.inner_text('#dlg-t') == 'Biancheria arrivata' and pg.locator('#mag-form .mg-qr').count() == 3 and arrivati(3) == ['2', '8', '7'] and 'ordinati 8' in foglio and pg.inner_text(SALVA) == 'Segna come arrivato'
       and 'In tutto 17 pezzi.' in foglio and 'Oggi hai già contato Copripiumino e Telo doccia.' in foglio and 'qui scrivi zero' in foglio, '"È arrivato": il foglio parte dalle quantità ordinate e avverte se oggi si è già contato', foglio[:260])
    pg.evaluate("document.activeElement.blur()"); pg.screenshot(path=str(ESITI / 'magazzino-arrivo.png'))
    for i in range(3): pg.fill('#mg-q-%d' % i, '0')
    pg.click(SALVA); w(250)
    ok(aperta() and 'Annulla l\'ordine' in pg.inner_text('#mg-e-q-0') and ordini()[0]['stato'] == 'inviato', '"È arrivato": se non è arrivato niente non si segna un arrivo vuoto, si rimanda ad "Annulla l\'ordine"', pg.inner_text('#mg-e-q-0'))
    pg.fill('#mg-q-0', '2'); pg.fill('#mg-q-1', '8'); pg.fill('#mg-q-2', '7')
    pg.click('.mg-qr:has-text("Telo doccia") [data-act=mag-meno]'); pg.click('.mg-qr:has-text("Telo doccia") [data-act=mag-meno]'); w(150)
    ok(arrivati(3) == ['2', '6', '7'] and pg.inner_text('#mg-tot') == 'In tutto 15 pezzi.' and pg.inner_text('#mg-e-q-0') == '', '"È arrivato": si corregge quello che è arrivato in meno', arrivati(3))
    pg.click(SALVA); w(450)
    arr1 = [x for x in ordini() if x['tipo'] == 'biancheria'][0]
    ok(not aperta() and arr1['stato'] == 'arrivato' and arr1['arrivato'] == d(0) and arr1['arrivatoOra'].endswith('Z') and righe_di(arr1) == [('Copripiumino', 2), ('Telo doccia', 6), ('Asciugamano ospite', 7)] and arr1['consegna'] == d(2)
       and 'Segnato come arrivato' in avviso() and pg.locator('.mg-arrivo .mg-ord').count() == 1 and 'Biancheria' not in carta('.mg-arrivo'), '"È arrivato": l\'ordine risulta arrivato oggi, con le quantità arrivate davvero', arr1)
    ok('6 contato oggi' in riga('Telo doccia') and '4 contato oggi' in riga('Copripiumino') and 'Da contare' in riga('Asciugamano ospite') and art('Telo doccia')['scorte']['pal']['q'] == 0,
       '"È arrivato": la scorta sale attraverso i conti, senza riscrivere il conteggio; un articolo mai contato resta da contare', riga('Telo doccia'))
    conta('Telo doccia'); w(350)
    ok(pg.input_value('#mg-v') == '6' and 'Ultimo conteggio: 0, oggi. Da allora ne sono arrivati 6: adesso dovrebbero essercene 6.' in carta('#dlg') and 'in arrivo' not in carta('#dlg'), 'conta: dopo un arrivo il foglio dice quanti ne sono arrivati dall\'ultimo conteggio', carta('#dlg')[:230])
    pg.keyboard.press('Escape'); w(300)
    pg.click('.mg-ord:has-text("Prodotti comprati") [data-act=mag-arrivato]'); w(400)
    pg.click('[data-act=mag-piu]'); su = pg.input_value('#mg-q-0'); pg.click('[data-act=mag-meno]'); pg.click('[data-act=mag-meno]'); giu = pg.input_value('#mg-q-0'); pg.click('[data-act=mag-piu]'); w(100)
    ok(pg.inner_text('#dlg-t') == 'Prodotti arrivati' and 'comprati 100' in carta('#dlg') and [su, giu, pg.input_value('#mg-q-0')] == ['200', '0', '100'] and pg.get_attribute('#mg-q-0', 'inputmode') == 'decimal', 'arrivo dei prodotti: meno e più vanno a confezioni intere', [su, giu])
    pg.click(SALVA); w(450)
    ok(not aperta() and pg.locator('.mg-arrivo').count() == 0 and riga('Cialde caffè').startswith('Cialde caffè 3 per ospite a notte 160 contato oggi') and all(x['stato'] == 'arrivato' for x in ordini()),
       'arrivo dei prodotti: la scorta sale e, senza altri ordini in attesa, il riquadro "In arrivo" sparisce', riga('Cialde caffè'))
    # "Annulla l'ordine" chiede conferma, poi toglie l'ordine: i prodotti tornano in lista
    pg.click('[data-act=mag-comprati]'); w(450)
    vuota = carta('.mg-spesa')
    ok(pg.locator('.mg-spesa .mg-sp').count() == 0 and 'Per ora non manca niente' in vuota and '4 prodotti non sono ancora stati contati' in vuota and pg.locator('[data-act=mag-comprati]').count() == 0 and pg.locator('.mg-arrivo .mg-ord').count() == 1,
       'lista della spesa: quando non manca niente lo dice con una riga calma', vuota)
    pg.click('[data-act=mag-annulla]'); pg.click('[data-act=mag-annulla]'); w(450)   # un doppio tocco fatto per sbaglio non conferma
    ok(pg.inner_text('[data-act=mag-annulla]') == 'Sì, annulla l\'ordine' and len([x for x in ordini() if x['stato'] == 'inviato']) == 1, '"Annulla l\'ordine": chiede conferma')
    pg.click('[data-act=mag-annulla]'); w(450)
    ok(pg.locator('.mg-arrivo').count() == 0 and len(ordini()) == 2 and 'Ordine annullato' in avviso() and spesa() == ['Sapone mani ne resta meno di 1 1 da comprare Scorta bassa'], '"Annulla l\'ordine": dopo la conferma l\'ordine non c\'è più e il prodotto torna nella lista', spesa())

    # in Oggi il riquadro "Magazzino" c'è solo quando c'è qualcosa da fare
    oggi_mag = lambda: [' '.join(x.split()) for x in pg.locator('.c-magazzino .todo').all_inner_texts()]
    pg.goto(page_url + '#oggi'); w(400)
    # nella seconda struttura lenzuola e tappetini mancano già: nessuna consegna arriva prima, e Oggi lo dice
    prossima = pg.evaluate("dataLunga(G.magazzino.consegne(magRegole().lavanderia, G.todayStr()).prossima)")
    ok(oggi_mag() == ['1 prodotto sta per finire Residenza di prova: Sapone mani', 'Biancheria che finisce prima della consegna Seconda struttura: Lenzuolo matrimoniale e Tappetino bagno, prima della consegna di ' + prossima]
       and '2 cose da guardare' in carta('.c-magazzino .card-h') and pg.inner_text('.c-magazzino .card-f [data-act=mag-vai]').strip() == 'Apri il magazzino',
       'oggi: il riquadro Magazzino dice quanti prodotti stanno per finire, e la biancheria che finisce prima della prossima consegna', oggi_mag())
    pg.click('.c-magazzino .todo >> nth=1'); w(400)
    ok(pg.get_attribute('#vista .chip[aria-pressed=true]', 'data-v') == 'fon' and 'Prima della prossima consegna (' + prossima + '): Lenzuolo matrimoniale manca già oggi e Tappetino bagno manca già oggi.' in carta('.mg-ordine')
       and 'chiedi alla lavanderia una consegna in più' in carta('.mg-ordine') and "c'è abbastanza" not in carta('.mg-ordine'), 'ordine alla lavanderia: la biancheria che finisce prima della prossima consegna è detta anche nel riquadro, senza dire che c\'è abbastanza', carta('.mg-ordine')[:300])
    # ricontate, il problema non c'è più
    pg.evaluate("ids => Promise.all(ids.map(a => salva('articoli', a, { ...S.d.articoli[a], scorte: { ...S.d.articoli[a].scorte, fon: { q: 40, quando: G.todayStr() } } })))", [art('Tappetino bagno')['id'], art('Lenzuolo matrimoniale')['id']]); w(300)
    pg.goto(page_url + '#oggi'); w(400)
    ok(oggi_mag() == ['1 prodotto sta per finire Residenza di prova: Sapone mani'] and 'Una cosa da guardare' in carta('.c-magazzino .card-h'), 'oggi: ricontata la biancheria, resta solo il prodotto che sta per finire', oggi_mag())
    pg.click('.c-magazzino .card-f [data-act=mag-vai]'); w(400)
    ok(pg.evaluate('location.hash') == '#magazzino' and pg.inner_text('#titolo') == 'Magazzino', 'oggi: "Apri il magazzino" porta al magazzino')
    pg.click('[data-act=mag-comprati]'); w(450)
    pg.goto(page_url + '#oggi'); w(400)
    ok(pg.locator('.c-magazzino').count() == 0, 'oggi: quando non c\'è niente da fare il riquadro Magazzino non c\'è')
    # tre cose insieme: l'ordine alla lavanderia da mandare entro oggi (in tutte e due le strutture), un prodotto finito, un ordine in ritardo
    pg.goto(page_url + '#magazzino'); w(350)
    consegne([g(1).isoweekday()])
    # nella seconda struttura le lenzuola sono finite oggi: con la consegna di domani c'è ancora tempo, quindi è un ordine e non un allarme
    pg.evaluate("a => salva('articoli', a, { ...S.d.articoli[a], scorte: { ...S.d.articoli[a].scorte, fon: { q: 0, quando: G.todayStr() } } })", art('Lenzuolo matrimoniale')['id']); w(300)
    contato('Detersivo lavatrice', 0)
    pg.evaluate("(() => { const id = Object.keys(S.d.ordini).find(k => S.d.ordini[k].stato === 'inviato'); return salva('ordini', id, { ...S.d.ordini[id], consegna: '%s' }); })()" % d(-1)); w(350)
    ok('Da ordinare entro oggi' in carta('.mg-ordine') and pg.locator('.mg-ordine .mg-cons .oggi').count() == 1 and 'In ritardo' in carta('.mg-arrivo') and 'Dovevano arrivare ieri' in carta('.mg-arrivo') and pg.locator('.mg-arrivo .pill.warn').count() == 1,
       'magazzino: l\'ultimo giorno per ordinare è messo in evidenza, e un ordine che doveva già essere arrivato è segnato "In ritardo"', carta('.mg-arrivo'))
    pg.goto(page_url + '#oggi'); w(400)
    v = oggi_mag()
    ok(len(v) == 4 and v[0].startswith('Ordine alla lavanderia da mandare entro oggi Residenza di prova: consegna ' + lunga(g(1)) + ', ') and v[1] == '1 prodotto sta per finire Residenza di prova: Detersivo lavatrice'
       and v[2] == 'Un ordine è in ritardo Residenza di prova: i prodotti comprati dovevano arrivare ieri' and v[3].startswith('Ordine alla lavanderia da mandare entro oggi Seconda struttura: consegna ' + lunga(g(1))) and '4 cose da guardare' in carta('.c-magazzino .card-h'),
       'oggi: l\'ordine da mandare entro oggi, i prodotti che stanno per finire e l\'ordine in ritardo, struttura per struttura', v)
    pg.evaluate("document.querySelector('.c-magazzino').scrollIntoView({ block: 'center' })"); w(250)
    pg.screenshot(path=str(ESITI / 'oggi-magazzino.png'))
    # toccando una riga si apre il magazzino di quella struttura; lì si sistema tutto, e il riquadro in Oggi se ne va
    pg.click('.c-magazzino .todo >> nth=3'); w(400)
    ok(pg.evaluate('location.hash') == '#magazzino' and pg.get_attribute('#vista .chip[aria-pressed=true]', 'data-v') == 'fon' and 'Da ordinare entro oggi' in carta('.mg-ordine'), 'oggi: una riga del riquadro apre il magazzino della sua struttura')
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400)
    ok('Seconda struttura' in pg.inner_text('.dlg-h') and 'per Seconda struttura, da consegnare ' + lunga(g(1)) in msg(), 'foglio dell\'ordine: è quello della struttura scelta', msg()[:120])
    pg.click(SALVA); w(450)
    pg.goto(page_url + '#oggi'); w(400)
    ok(len(oggi_mag()) == 3 and 'Seconda struttura' not in carta('.c-magazzino'), 'oggi: segnato l\'ordine, la sua riga sparisce', oggi_mag())
    pg.click('.c-magazzino .card-f [data-act=mag-vai]'); w(400)
    ok(pg.get_attribute('#vista .chip[aria-pressed=true]', 'data-v') == 'pal', 'oggi: "Apri il magazzino" apre la struttura che ha qualcosa da fare')
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400); pg.click(SALVA); w(450)
    pg.click('.mg-ord:has-text("In ritardo") [data-act=mag-arrivato]'); w(400); pg.click(SALVA); w(450)
    contato('Detersivo lavatrice', 5)
    pg.goto(page_url + '#oggi'); w(400)
    ok(pg.locator('.c-magazzino').count() == 0, 'oggi: mandato l\'ordine, arrivato quello in ritardo e ricontato il prodotto, il riquadro Magazzino sparisce')

    # in Pulizie, sotto ogni cambio ancora da fare, la biancheria da portare
    pg.goto(page_url + '#pulizie'); w(350)
    porta = lambda chi: ' '.join(pg.inner_text('.riga:has-text("%s") .mg-porta' % chi).split())
    # la camera si prepara per chi arriva dopo: in Appartamento 1 escono in tre e ne arrivano due, in Camera 1 escono in due e ne arrivano tre
    ok(porta('PROVA Quattro') == 'Da portare per 2 ospiti: 2 lenzuola matrimoniali, 2 federe grandi, 1 copripiumino, 2 teli doccia, 2 asciugamani viso, 2 asciugamani ospite, 1 tappetino bagno, 1 PROVA Tovaglia'
       and porta('PROVA Uno') == 'Da portare per 3 ospiti: 3 lenzuola matrimoniali, 3 federe grandi, 2 copripiumini, 3 teli doccia, 3 asciugamani viso, 3 asciugamani ospite, 1 tappetino bagno, 2 PROVA Tovaglia',
       'pulizie: sotto ogni cambio la biancheria da portare, contata su chi arriva dopo', porta('PROVA Quattro'))
    # dopo PROVA Due in Camera 1 non arriva nessuno: si rimette la biancheria di chi parte (erano in tre)
    ok('Nessun arrivo in vista' in pg.inner_text('.riga:has-text("PROVA Due")') and porta('PROVA Due').startswith('Da portare per 3 ospiti: 3 lenzuola matrimoniali, 3 federe grandi, 2 copripiumini,'),
       'pulizie: senza arrivi in vista la biancheria da portare è quella di chi parte', porta('PROVA Due'))
    ok(pg.locator('.mg-porta').count() == pg.locator('#vista input[data-act=pulizia]:not(:checked)').count() >= 4 and pg.evaluate("[...document.querySelectorAll('.riga')].every(r => r.scrollWidth <= r.clientWidth)"), 'pulizie: una riga per ogni cambio ancora da fare, dentro la sua riga', pg.locator('.mg-porta').count())
    pg.evaluate("document.querySelector('#toast').classList.remove('on')"); pg.screenshot(path=str(ESITI / 'pulizie-da-portare.png'))
    pg.click('#vista input[data-act=pulizia][data-id=e]'); w(350)
    ok(pg.locator('.riga:has-text("PROVA Quattro") .mg-porta').count() == 0 and pg.is_checked('#vista input[data-act=pulizia][data-id=e]'), 'pulizie: fatta la pulizia, la riga con la biancheria da portare non serve più')
    pg.goto(page_url + '#magazzino'); w(350)

    # schermate: il foglio per contare, il foglio di un articolo, lo schermo molto largo
    pg.evaluate("document.querySelector('#toast').classList.remove('on'); document.activeElement.blur()")
    conta('Federa'); w(400)
    pg.screenshot(path=str(ESITI / 'magazzino-conta.png'))
    pg.keyboard.press('Escape'); w(300)
    pg.click('.mg-riga:has-text("Cialde caffè") .mg-nome'); w(400)
    pg.screenshot(path=str(ESITI / 'magazzino-articolo.png'))
    pg.keyboard.press('Escape'); w(300)
    # schermo molto largo: ogni articolo sta su una riga sola, con le colonne allineate
    pg.set_viewport_size({'width': 1728, 'height': 1000}); pg.evaluate("document.activeElement.blur()"); w(350)
    xs = pg.evaluate("[...document.querySelectorAll('.mg-elenco:first-of-type .mg-riga:not(.spento)')].map(r => [r.getBoundingClientRect().height < 80, Math.round(r.querySelector('.mg-q').getBoundingClientRect().right), Math.round(r.querySelector('.mg-az').getBoundingClientRect().left)])")
    ok(len(xs) == 8 and all(x[0] for x in xs) and len(set(x[1] for x in xs)) == 1 and len(set(x[2] for x in xs)) == 1, 'schermo largo: una riga per articolo, numeri e pulsanti in colonna', xs[:3])
    pg.screenshot(path=str(ESITI / 'magazzino-largo.png'))
    pg.set_viewport_size({'width': 1360, 'height': 900}); w(250)

    # solo le strutture con unità attive hanno un magazzino
    pg.evaluate("salva('unita', 'f1', { ...S.d.unita.f1, attiva: false })"); w(300)
    ok(pg.locator('#vista .chips').count() == 0 and pg.inner_text('#sotto').startswith('15 articoli') and pg.locator('.mg-riga').count() == 16, 'strutture: se ne resta una sola con unità attive non c\'è niente da scegliere', pg.inner_text('#sotto'))
    pg.evaluate("Promise.all(['p1', 'p2'].map(id => salva('unita', id, { ...S.d.unita[id], attiva: false })))"); w(300)
    ok('Non ci sono ancora unità attive' in pg.inner_text('#vista') and pg.locator('.mg-riga').count() == 0, 'senza unità attive il magazzino lo dice e rimanda alle impostazioni')
    pg.close()

    # --- Magazzino, versione 20: le correzioni della revisione di dicembre, una prova per ognuna (pagina nuova, dati di partenza)
    pg = nuova_pagina(b, E, prima=(LOCALE, DATI))
    w = lambda ms=250: pg.wait_for_timeout(ms)
    pg.goto(page_url + '#magazzino'); w(500)
    pg.click('[data-act=mag-consigliati]'); w(500)
    ok(quanti() == 16 and pg.evaluate("Object.keys(S.d.articoli).every(id => id.startsWith('consigliato-'))") and art('Cialde caffè')['id'] == 'consigliato-cialde-caffe', 'articoli consigliati: ognuno ha un id fisso, ricavato dal nome', art('Cialde caffè')['id'])
    pg.evaluate("magConsigliati()"); w(400)
    ok(quanti() == 16, 'articoli consigliati: premuti di nuovo, non ne arriva nessuno in più')
    oggi_iso = d(0)
    set_conta = lambda nome, q, sid='pal': pg.evaluate("([n, q, s]) => { const a = Object.entries(S.d.articoli).find(([, x]) => x.nome === n); return salva('articoli', a[0], { ...a[1], scorte: { ...(a[1].scorte || {}), [s]: { q, quando: G.todayStr() } } }); }", [nome, q, sid])
    regole = lambda giorni, anticipo=1, nome='Lavanderia B&B #1 + Co', contatto='+39 000 0000000', spesa=14: pg.evaluate("([g, a, n, c, sp]) => salva('impostazioni', 'magazzino', { lavanderia: { nome: n, contatto: c, giorni: g, anticipo: a }, giorniSpesa: sp, copertura: 30 })", [giorni, anticipo, nome, contatto, spesa])
    regole([g(1).isoweekday()]); w(200)

    # i nomi scritti dalle persone finiscono sempre come testo, mai come HTML: in ogni posto dove compaiono
    pg.evaluate("Promise.all([salva('articoli', 'x-html-b', { nome: 'PROVA <i>Telo</i> & \"x\"', tipo: 'biancheria', ordine: 30, attivo: true, quanto: 1, per: 'ospite', minimo: 0, confezione: 1, scorte: { pal: { q: 0, quando: G.todayStr() } } }),"
                " salva('articoli', 'x-html-p', { nome: 'PROVA <i>Sapone</i> & \"y\"', tipo: 'prodotto', ordine: 31, attivo: true, quanto: 1, per: 'cambio', minimo: 5, confezione: 1, scorte: { pal: { q: 0, quando: G.todayStr() } } })])"); w(300)
    TELO, SAP = 'PROVA <i>Telo</i> & "x"', 'PROVA <i>Sapone</i> & "y"'
    nessun_html = "(() => [...document.querySelectorAll('i, b i, small i')].every(x => !/Telo|Sapone/.test(x.textContent)))()"
    testo_di = lambda sel: pg.evaluate("s => [...document.querySelectorAll(s)].map(x => x.textContent).join(' ')", sel)
    pg.goto(page_url + '#magazzino'); w(400)
    ok(pg.evaluate(nessun_html) and TELO in testo_di('.mg-elenco') and SAP in testo_di('.mg-elenco') and TELO in testo_di('.mg-ordine') and SAP in testo_di('.mg-spesa'), 'nomi con < & e virgolette: nell\'elenco, nell\'ordine e nella lista della spesa restano testo')
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400)
    ok(pg.evaluate(nessun_html) and TELO in testo_di('#mag-form .mg-qr') and TELO in pg.input_value('#mg-msg'), 'nomi con < & e virgolette: nel foglio dell\'ordine e nel messaggio restano testo')
    # il link di WhatsApp porta il messaggio intero, anche con & # + nel nome della lavanderia: si legge come lo legge il browser
    letto = pg.evaluate("new URL(document.querySelector('#mg-apri').href).searchParams.get('text')")
    ok(letto == pg.input_value('#mg-msg') and 'Lavanderia B&B #1 + Co' in letto and TELO in letto, 'WhatsApp: il messaggio arriva intero, con & # + e i nomi così come sono scritti', letto[:80])
    pg.keyboard.press('Escape'); w(300)
    pg.click('.mg-riga:has-text("PROVA <i>Telo</i>") [data-act=mag-conta]'); w(350)
    ok(pg.evaluate(nessun_html) and pg.inner_text('#dlg-t') == TELO, 'nomi con < & e virgolette: nel titolo del foglio per contare restano testo', pg.inner_text('#dlg-t'))
    pg.keyboard.press('Escape'); w(300)
    pg.goto(page_url + '#oggi'); w(400)
    ok(pg.evaluate(nessun_html) and SAP in testo_di('.c-magazzino'), 'nomi con < & e virgolette: nel riquadro di Oggi restano testo', testo_di('.c-magazzino')[:200])
    pg.goto(page_url + '#pulizie'); w(400)
    ok(pg.evaluate(nessun_html) and (' ' + TELO) in testo_di('.mg-porta'), 'nomi con < & e virgolette: in «Da portare» restano testo', testo_di('.mg-porta')[:200])
    pg.evaluate("Promise.all([elimina('articoli', 'x-html-b'), elimina('articoli', 'x-html-p')])"); w(300)
    pg.goto(page_url + '#magazzino'); w(400)

    # in un articolo nuovo Invio porta al campo dopo e non salva con i valori di partenza; la biancheria a ogni cambio va a pezzi interi
    pg.click('.mg-fondo [data-act=mag-nuovo]'); w(350)
    pg.keyboard.type('PROVA Coprimaterasso'); pg.keyboard.press('Enter'); w(250)
    ok(aperta() and art('PROVA Coprimaterasso') is None and pg.evaluate('document.activeElement.id') == 'mg-quanto' and pg.get_attribute('#mg-nome', 'enterkeyhint') == 'next', 'articolo nuovo: Invio sul nome passa al campo dopo, senza salvare', pg.evaluate('document.activeElement.id'))
    pg.click('[data-act=mag-tipo][data-v=biancheria]'); pg.select_option('#mg-per', 'cambio'); pg.fill('#mg-quanto', '0,5'); pg.click(SALVA); w(250)
    ok(aperta() and 'pezzi interi' in pg.inner_text('#mg-e-quanto') and art('PROVA Coprimaterasso') is None, 'articolo: la biancheria a ogni cambio non accetta mezzi pezzi', pg.inner_text('#mg-e-quanto'))
    pg.fill('#mg-quanto', '1'); pg.click(SALVA); w(450)
    ok(not aperta() and (art('PROVA Coprimaterasso') or {}).get('quanto') == 1, 'articolo: con un pezzo intero si salva')
    pg.evaluate("salva('articoli', 'x-mezzo', { nome: 'PROVA Mezzo', tipo: 'biancheria', ordine: 40, attivo: true, quanto: 0.5, per: 'cambio', minimo: 0, confezione: 1 })"); w(300)
    ok('1 a ogni cambio' in riga('PROVA Mezzo') and 'ogni 2' not in riga('PROVA Mezzo'), 'articolo salvato prima con mezzo pezzo a ogni cambio: la regola dice quello che fanno i conti, uno a ogni cambio', riga('PROVA Mezzo'))
    # un doppione (nato da un altro dispositivo) resta modificabile: il nome uguale si segnala solo se lo si sta cambiando
    pg.evaluate("salva('articoli', 'x-dop', { ...S.d.articoli['consigliato-federa'] })"); w(300)
    pg.evaluate("magApriArticolo('x-dop')"); w(350)
    pg.fill('#mg-quanto', '2'); pg.click(SALVA); w(450)
    ok(not aperta() and pg.evaluate("S.d.articoli['x-dop'].quanto") == 2, 'articolo doppione: si cambia senza dover prima cambiare il nome')
    pg.evaluate("Promise.all(['x-mezzo', 'x-dop'].map(id => elimina('articoli', id)).concat(elimina('articoli', Object.keys(S.d.articoli).find(k => S.d.articoli[k].nome === 'PROVA Coprimaterasso'))))"); w(300)

    # le etichette della lista della spesa sono frasi intere
    pg.click('[data-act=mag-regole]'); w(350)
    ok(pg.inner_text('label[for=mg-giorniSpesa]') == 'Quanti giorni avanti guarda la lista' and pg.inner_text('label[for=mg-copertura]') == 'Per quanti giorni deve bastare un acquisto' and pg.get_attribute('#mg-anticipo', 'inputmode') == 'numeric',
       'regole: le etichette della lista della spesa si leggono come frasi', pg.inner_text('label[for=mg-giorniSpesa]'))
    pg.keyboard.press('Escape'); w(300)

    # un prodotto sotto la scorta minima non è mai detto in verde nell'elenco
    set_conta('Sapone mani', 0.5); w(300)
    ok(pg.locator('.mg-riga:has-text("Sapone mani") .pill.ok').count() == 0 and pg.inner_text('.mg-riga:has-text("Sapone mani") .pill') == 'Sotto la scorta minima' and 'Sapone mani' in carta('.mg-spesa'),
       'elenco: un prodotto che è nella lista della spesa ha la pillola arancione, non «Basta per più di un mese»', riga('Sapone mani'))
    # in Oggi: fino a quattro prodotti si dicono tutti, oltre «e altri 2» (mai «e altri 1»)
    for n in ['Cialde caffè', 'Carta igienica', 'Bagnoschiuma monodose']: set_conta(n, 0)
    w(300); pg.goto(page_url + '#oggi'); w(400)
    sp = [x for x in pg.locator('.c-magazzino .todo').all_inner_texts() if 'stanno per finire' in x]
    ok(len(sp) == 1 and '4 prodotti stanno per finire' in sp[0] and 'e altri' not in sp[0] and sp[0].count(',') == 2 and ' e ' in sp[0], 'oggi: con quattro prodotti si dicono tutti e quattro', sp)
    set_conta('Spugne', 0); w(300); pg.goto(page_url + '#oggi'); w(400)
    sp = [x for x in pg.locator('.c-magazzino .todo').all_inner_texts() if 'stanno per finire' in x]
    ok(len(sp) == 1 and '5 prodotti stanno per finire' in sp[0] and sp[0].rstrip().endswith('e altri 2'), 'oggi: con cinque prodotti «e altri 2»', sp)
    pg.goto(page_url + '#magazzino'); w(400)

    # i numeri rossi della barra non lampeggiano a ogni ridisegno (per esempio a ogni spunta della lista della spesa)
    pg.evaluate("document.querySelectorAll('#nav .cnt, #tabs .cnt').forEach(x => { x.__segnato = 1; })")
    pg.click('.mg-sp >> nth=0 >> [data-act=mag-spunta]'); w(300); pg.evaluate("render()"); w(100)
    ok(pg.evaluate("['#nav .cnt', '#tabs .cnt'].every(s => document.querySelectorAll(s).length > 0 && [...document.querySelectorAll(s)].every(x => x.__segnato === 1))"), 'barra: un ridisegno lascia stare i numeri rossi della colonna e della barra in basso, che non ricominciano la loro animazione')
    pg.click('.mg-sp >> nth=0 >> [data-act=mag-spunta]'); w(300)
    pg.goto(page_url + '#oggi'); w(500); pg.evaluate("render()"); w(60)
    ok(pg.evaluate("document.querySelectorAll('#vista .conta').length > 0 && [...document.querySelectorAll('#vista .conta')].every(x => getComputedStyle(x).animationName === 'none')"), 'oggi: i numeri dei riquadri si animano entrando nella sezione, non a ogni ridisegno')
    pg.goto(page_url + '#magazzino'); w(400)

    # senza giorni fissi il foglio dell'ordine non parla di una «consegna dopo» che nessuno ha fissato
    regole([]); w(300)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(400)
    t1 = carta('#dlg .blocco >> nth=0')
    ok('per una settimana di partenze, da ' + lunga(g(1)) + ' a ' + lunga(g(7)) in t1 and 'consegna dopo' not in t1, 'ordine su richiesta: il foglio dice che copre una settimana, non una consegna dopo', t1[:200])
    pg.keyboard.press('Escape'); w(300)

    # l'ordine già mandato per la prossima consegna non basta: «Prepara l'aggiunta», con il suo messaggio, e Oggi lo dice se va mandata oggi
    regole([g(1).isoweekday()]); set_conta('Lenzuolo matrimoniale', 0); w(300)
    pg.evaluate("salva('ordini', 'o-poco', { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: '%s', stato: 'inviato', righe: [{ articoloId: 'consigliato-lenzuolo-matrimoniale', nome: 'Lenzuolo matrimoniale', q: 1 }] })" % d(1)); w(400)
    testo = carta('.mg-ordine')
    ok("L'ordine per " + lunga(g(1)) + " è già partito, ma non basta" in testo and 'Da aggiungere per ' + lunga(g(1)) in testo and 'Da mandare entro oggi' in testo and pg.locator('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]').count() == 1
       and pg.locator('.mg-ordine .mg-agg .oggi').count() == 1 and pg.locator('.mg-ordine .mg-calmo:has-text("già partito")').count() == 0, 'aggiunta: il riquadro dice che l\'ordine già mandato non basta, che cosa aggiungere ed entro quando (senza la spunta verde «già partito»)', testo[:300])
    pg.goto(page_url + '#oggi'); w(400)
    ok(any(x.startswith("Aggiunta all'ordine della lavanderia da mandare entro oggi") and "l'ordine per " + lunga(g(1)) + ' non basta: 1 articolo da aggiungere' in x for x in [' '.join(y.split()) for y in pg.locator('.c-magazzino .todo').all_inner_texts()]),
       'oggi: l\'aggiunta da mandare entro oggi compare nel riquadro Magazzino', pg.locator('.c-magazzino .todo').all_inner_texts())
    pg.goto(page_url + '#magazzino'); w(400)
    pg.click('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]'); w(400)
    m = pg.input_value('#mg-msg')
    ok(pg.inner_text('#dlg-t') == "Aggiunta all'ordine" and pg.inner_text(SALVA) == 'Segna come aggiunta' and "all'ordine della biancheria per Residenza di prova da consegnare " + lunga(g(1)) + ' vi chiedo di aggiungere:' in m and 'x Lenzuolo matrimoniale' in m
       and "oltre all'ordine già mandato" in carta('#dlg'), 'aggiunta: il foglio e il messaggio dicono che è un\'aggiunta all\'ordine già mandato', m)
    pg.click(SALVA); w(450)
    agg = [o for o in ordini() if o['consegna'] == d(1) and o['stato'] == 'inviato']
    ok(not aperta() and len(agg) == 2 and 'Aggiunta segnata' in avviso() and 'Da aggiungere' not in carta('.mg-ordine') and "l'ordine è già partito" in carta('.mg-ordine'), 'aggiunta: segnata, il riquadro torna tranquillo per quella consegna', [righe_di(o) for o in agg])
    pg.evaluate("Promise.all(Object.keys(S.d.ordini).map(id => elimina('ordini', id)))"); w(300)
    # l'aggiunta è da mandare oggi solo nell'ultimo giorno utile: con la consegna fra tre giorni Oggi non la dice
    regole([g(3).isoweekday()]); set_conta('Lenzuolo matrimoniale', 3); w(200)
    pg.evaluate("salva('ordini', 'o-poco', { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: '%s', stato: 'inviato', righe: [{ articoloId: 'consigliato-lenzuolo-matrimoniale', nome: 'Lenzuolo matrimoniale', q: 1 }] })" % d(3)); w(400)
    ok('Da aggiungere per ' + lunga(g(3)) in carta('.mg-ordine') and pg.locator('.mg-ordine .mg-agg .oggi').count() == 0 and 'ggiunt' not in pg.evaluate("magCardOggi()"),
       'aggiunta: prima dell\'ultimo giorno utile non è urgente, né nel riquadro né in Oggi', carta('.mg-ordine .mg-agg'))
    pg.evaluate("Promise.all(Object.keys(S.d.ordini).map(id => elimina('ordini', id)))"); w(300)
    # senza giorni fissi l'aggiunta non parla di una «consegna dopo» che nessuno ha fissato; l'email ha un oggetto suo
    regole([], contatto='lavanderia@example.com'); w(200)
    pg.evaluate("salva('ordini', 'o-poco', { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: '%s', stato: 'inviato', righe: [{ articoloId: 'consigliato-lenzuolo-matrimoniale', nome: 'Lenzuolo matrimoniale', q: 1 }] })" % d(1)); w(400)
    testo = carta('.mg-ordine')
    ok('Da aggiungere per ' + lunga(g(1)) in testo and 'consegna dopo' not in testo and 'non basta per le partenze fino a' in testo, 'aggiunta senza giorni fissi: il riquadro parla delle partenze, non di una consegna dopo', testo[:300])
    pg.click('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]'); w(400)
    href = pg.get_attribute('#mg-apri', 'href') or ''
    oggetto = urllib.parse.unquote(href.split('subject=', 1)[1].split('&', 1)[0]) if 'subject=' in href else ''
    ok('consegna dopo' not in carta('#dlg .blocco >> nth=0') and oggetto == "Aggiunta all'ordine della biancheria per " + lunga(g(1)) + ', Residenza di prova', 'aggiunta senza giorni fissi: il foglio non parla di una consegna dopo, e l\'email dice che è un\'aggiunta', [carta('#dlg .blocco >> nth=0')[:160], oggetto])
    pg.keyboard.press('Escape'); w(300)
    pg.evaluate("Promise.all(Object.keys(S.d.ordini).map(id => elimina('ordini', id)))"); w(300)
    regole([g(1).isoweekday()]); set_conta('Lenzuolo matrimoniale', 0); w(300)

    # «È arrivato» con biancheria mai contata: non promette che la scorta è salita, chiede di contare
    pg.evaluate("salva('ordini', 'o-mai', { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: '%s', stato: 'inviato', righe: [{ articoloId: 'consigliato-copripiumino', nome: 'Copripiumino', q: 2 }] })" % d(0)); w(300)
    pg.click('[data-act=mag-arrivato]'); w(400)
    ok('Copripiumino qui non è mai stato contato' in carta('#dlg') and 'non serve contare di nuovo' not in carta('#dlg'), '«È arrivato»: per la biancheria mai contata il foglio dice di contarla, non che la scorta è salita', carta('#dlg')[-200:])
    pg.click(SALVA); w(450)
    ok('Ora conta Copripiumino' in avviso() and 'la scorta è salita' not in avviso(), '«È arrivato»: l\'avviso chiede di contare', avviso())
    pg.evaluate("salva('ordini', 'o-misto', { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: '%s', stato: 'inviato', righe: [{ articoloId: 'consigliato-copripiumino', nome: 'Copripiumino', q: 2 }, { articoloId: 'consigliato-lenzuolo-matrimoniale', nome: 'Lenzuolo matrimoniale', q: 4 }] })" % d(0)); w(300)
    pg.click('[data-act=mag-arrivato]'); w(400)
    ok('tranne quelli di Copripiumino' in carta('#dlg'), '«È arrivato»: con articoli contati e no, dice quali pezzi non entrano nei conti', carta('#dlg')[-220:])
    pg.fill('#mag-form .mg-qr:has-text("Copripiumino") input', '0'); w(100)
    nota0 = carta('#mg-arr-nota')
    pg.fill('#mag-form .mg-qr:has-text("Copripiumino") input', '2'); w(100)
    ok('Copripiumino' not in nota0 and 'Da adesso questi pezzi contano' in nota0 and 'tranne quelli di Copripiumino' in carta('#mg-arr-nota'), '«È arrivato»: la nota in fondo segue i numeri scritti (una riga a zero non c\'entra più)', nota0)
    pg.click(SALVA); w(450)
    ok('la scorta è salita' in avviso() and 'Conta anche Copripiumino' in avviso(), '«È arrivato»: la scorta sale, e l\'avviso ricorda di contare quello mai contato', avviso())
    # un ordine atteso oggi non è in ritardo, né in Oggi né in «In arrivo»
    pg.evaluate("salva('ordini', 'o-oggi', { tipo: 'prodotti', strutturaId: 'pal', creato: new Date().toISOString(), consegna: G.todayStr(), stato: 'inviato', righe: [{ articoloId: 'consigliato-spugne', nome: 'Spugne', q: 3 }] })"); w(300)
    ok('Arrivano oggi' in carta('.mg-arrivo') and pg.locator('.mg-arrivo .pill').count() == 0, 'in arrivo: un ordine atteso oggi non è «In ritardo»', carta('.mg-arrivo'))
    pg.goto(page_url + '#oggi'); w(400)
    ok('ritardo' not in testo_di('.c-magazzino'), 'oggi: un ordine atteso oggi non è un ordine in ritardo', testo_di('.c-magazzino')[:200])
    # una proposta fatta solo di biancheria mai contata, o vuota, non è «da mandare entro oggi»
    r = pg.evaluate("[magOrdineOggi({ oggi: G.todayStr() }, { righe: [{ daContare: true }], suRichiesta: false, entro: G.todayStr() }), magOrdineOggi({ oggi: G.todayStr() }, { righe: [], suRichiesta: false, entro: G.todayStr() }), magOrdineOggi({ oggi: G.todayStr() }, { righe: [{ daContare: false }], suRichiesta: false, entro: G.todayStr() })]")
    ok(r == [False, False, True], 'oggi: si avvisa solo per un ordine con biancheria contata, l\'ultimo giorno utile', r)
    pg.goto(page_url + '#magazzino'); w(400)
    pg.evaluate("Promise.all(Object.keys(S.d.ordini).map(id => elimina('ordini', id)))"); w(300)

    # dove si usa un articolo, e una scorta minima diversa per struttura
    pg.click('.mg-riga:has-text("Tappetino bagno") .mg-nome'); w(400)
    ok(pg.locator('#mg-u-pal').is_checked() and pg.locator('#mg-u-fon').is_checked() and pg.input_value('#mg-m-pal') == '' and pg.get_attribute('#mg-m-pal', 'placeholder') == '0', 'articolo: con due strutture si sceglie dove si usa, e la scorta minima di ognuna parte vuota (vale quella dell\'articolo)')
    pg.uncheck('#mg-u-pal'); pg.uncheck('#mg-u-fon'); pg.click(SALVA); w(250)
    ok(aperta() and 'almeno una struttura' in pg.inner_text('#mg-e-dove'), 'articolo: non si può togliere da tutte le strutture (per quello c\'è «Questo articolo si usa»)', pg.inner_text('#mg-e-dove'))
    pg.check('#mg-u-pal'); pg.fill('#mg-m-pal', '3'); pg.click(SALVA); w(450)
    tap = art('Tappetino bagno')
    ok(not aperta() and tap.get('strutture') == {'fon': False} and tap.get('minimi') == {'pal': 3} and tap['minimo'] == 0, 'articolo: salvati dove non si usa e la scorta minima della struttura', tap)
    pr = pg.evaluate("['pal', 'fon'].map(s => G.magazzino.ordineBiancheria(arr('articoli'), s, G.todayStr(), magRegole(), magDati()).righe.some(r => r.articoloId === 'consigliato-tappetino-bagno'))")
    ok(pr == [True, False], 'ordine: il tappetino si propone solo dove si usa', pr)
    pg.click('#vista .chip[data-v=fon]'); w(300)
    ok('Non si usa qui' in riga('Tappetino bagno') and pg.locator('.mg-riga:has-text("Tappetino bagno") [data-act=mag-conta]').count() == 0 and 'Tappetino' not in carta('.mg-ordine'), 'seconda struttura: il tappetino c\'è ma «Non si usa qui», senza «Conta» e fuori dall\'ordine', riga('Tappetino bagno'))
    pg.goto(page_url + '#pulizie'); w(400)
    ok('tappetin' not in ' '.join(pg.inner_text('.riga:has-text("PROVA Quattro") .mg-porta').split()) and 'tappetino bagno' in ' '.join(pg.inner_text('.riga:has-text("PROVA Uno") .mg-porta').split()), 'pulizie: in «Da portare» il tappetino c\'è solo dove si usa')
    pg.goto(page_url + '#magazzino'); w(400); pg.click('#vista .chip[data-v=pal]'); w(300)
    # riaperto, «Dove si usa» mostra quello che è salvato; togliere anche l'ultima struttura non si può
    pg.click('.mg-riga:has-text("Tappetino bagno") .mg-nome'); w(400)
    ok(pg.locator('#mg-u-pal').is_checked() and not pg.locator('#mg-u-fon').is_checked() and pg.input_value('#mg-m-pal') == '3', 'articolo riaperto: «Dove si usa» e la scorta minima della struttura sono quelli salvati')
    pg.uncheck('#mg-u-pal'); pg.click(SALVA); w(250)
    ok(aperta() and 'almeno una struttura' in leggi(pg, '#mg-e-dove') and pg.evaluate("document.activeElement.id") == 'mg-u-pal' and (art('Tappetino bagno').get('strutture') or {}) == {'fon': False},
       'articolo riaperto: togliendo anche l\'ultima struttura non si salva, e il cursore va sulla prima casella', [leggi(pg, '#mg-e-dove'), pg.evaluate("document.activeElement.id")])
    pg.check('#mg-u-pal')
    # nel frattempo, altrove, cambia la scorta minima dell'altra struttura: salvando qui si scrive solo quella cambiata qui
    pg.evaluate("S.d.articoli['consigliato-tappetino-bagno'] = { ...S.d.articoli['consigliato-tappetino-bagno'], minimi: { pal: 3, fon: 7 } }")
    pg.fill('#mg-m-pal', '4'); pg.click(SALVA); w(450)
    tap = art('Tappetino bagno')
    ok(not aperta() and tap.get('minimi') == {'pal': 4, 'fon': 7} and tap.get('strutture') == {'fon': False}, 'articolo: le scorte minime per struttura si uniscono voce per voce, quella cambiata altrove resta', tap)
    # un articolo nuovo: Invio su una casella non salva; il cursore va sul primo errore della pagina; le scelte per struttura si salvano
    pg.click('.mg-fondo [data-act=mag-nuovo]'); w(350)
    pg.keyboard.type('PROVA Strofinaccio')
    pg.click('#mg-u-pal'); pg.keyboard.press('Enter'); w(250)
    ok(aperta() and art('PROVA Strofinaccio') is None and pg.evaluate("document.activeElement.id") == 'mg-m-pal', 'articolo nuovo: Invio su una casella di «Dove si usa» passa al campo dopo, senza salvare', pg.evaluate("document.activeElement.id"))
    if not aperta():   # salvato per sbaglio (il controllo qui sopra è già fallito): lo si toglie e si riapre, così le prove dopo continuano
        pg.evaluate("elimina('articoli', Object.keys(S.d.articoli).find(k => S.d.articoli[k].nome === 'PROVA Strofinaccio'))"); w(300)
        pg.click('.mg-fondo [data-act=mag-nuovo]'); w(350); pg.keyboard.type('PROVA Strofinaccio'); pg.uncheck('#mg-u-pal')
    pg.fill('#mg-nome', ''); pg.fill('#mg-m-fon', 'abc'); pg.click(SALVA); w(250)
    ok(aperta() and pg.evaluate("document.activeElement.id") == 'mg-nome' and 'Scrivi il nome' in leggi(pg, '#mg-e-nome') and 'Scrivi un numero, oppure lascia vuoto' in leggi(pg, '#mg-e-m-fon'),
       'articolo: con più errori il cursore va sul primo della pagina (il nome), e una scorta minima di struttura scritta a lettere lo dice', [pg.evaluate("document.activeElement.id"), leggi(pg, '#mg-e-m-fon')])
    pg.fill('#mg-nome', 'PROVA Strofinaccio'); pg.fill('#mg-m-fon', '2'); pg.uncheck('#mg-u-fon'); pg.click(SALVA); w(250)
    ok(aperta() and leggi(pg, '#mg-e-dove') == 'Scegli almeno una struttura.' and pg.evaluate("document.activeElement.id") == 'mg-u-pal', 'articolo nuovo: l\'errore «Dove si usa» non parla di una casella che nel foglio non c\'è', leggi(pg, '#mg-e-dove'))
    pg.check('#mg-u-fon'); pg.click(SALVA); w(450)
    st = art('PROVA Strofinaccio') or {}
    ok(not aperta() and st.get('strutture') == {'pal': False} and st.get('minimi') == {'fon': 2}, 'articolo nuovo: dove non si usa e la scorta minima di una struttura si salvano', st)
    # numeri scritti male: a lettere, con il punto delle migliaia
    pg.click('.mg-riga:has-text("Federa") .mg-nome'); w(350)
    pg.fill('#mg-minimo', '5 pezzi'); pg.fill('#mg-m-fon', 'tre'); pg.click(SALVA); w(250)
    ok(aperta() and leggi(pg, '#mg-e-minimo') == 'Scrivi un numero: va bene anche zero.' and 'Scrivi un numero' in leggi(pg, '#mg-e-m-fon') and 'pezzi' not in (pg.get_attribute('#mg-m-pal', 'placeholder') or ''),
       'articolo: una scorta minima scritta a lettere chiede un numero (non dice «sotto zero»), e il suggerimento resta un numero', [leggi(pg, '#mg-e-minimo'), pg.get_attribute('#mg-m-pal', 'placeholder')])
    pg.fill('#mg-minimo', '1.200'); pg.fill('#mg-m-fon', ''); pg.click(SALVA); w(250)
    ok(aperta() and 'senza il punto delle migliaia' in leggi(pg, '#mg-e-minimo'), 'articolo: «1.200» con il punto delle migliaia non diventa 1,2', leggi(pg, '#mg-e-minimo'))
    pg.keyboard.press('Escape'); w(300)
    conta('Cialde caffè'); w(350)
    for scritto, atteso in (('1.200', 'senza il punto delle migliaia'), ('1e3', 'Scrivi quanti ce ne sono'), ('1 000', 'Scrivi quanti ce ne sono')):
        pg.fill('#mg-v', scritto); pg.click(SALVA); w(250)
        ok(aperta() and atteso in leggi(pg, '#mg-e-v') and art('Cialde caffè')['scorte']['pal']['q'] == 0, 'conteggio: «%s» non si salva come un numero sbagliato, lo si dice' % scritto, leggi(pg, '#mg-e-v'))
    pg.keyboard.press('Escape'); w(300)
    # una struttura sola: la scorta minima che si vede è quella della struttura, e si cambia solo quella; un articolo che lì non si usava si può rimettere
    pg.evaluate("Promise.all([salva('unita', 'f1', { ...S.d.unita.f1, attiva: false }), salva('articoli', 'consigliato-federa', { ...S.d.articoli['consigliato-federa'], strutture: { pal: false } })])"); w(400)
    pg.goto(page_url + '#magazzino'); w(400)
    ok(pg.locator('#vista .chips').count() == 0 and 'Non si usa qui' in riga('Federa'), 'una struttura sola: niente scelta della struttura, e l\'articolo segnato altrove dice «Non si usa qui»', riga('Federa'))
    pg.click('.mg-riga:has-text("Tappetino bagno") .mg-nome'); w(350)
    ok(pg.locator('#mg-u-pal').count() == 0 and pg.input_value('#mg-minimo') == '4', 'una struttura sola: il campo della scorta minima mostra quella della struttura', pg.input_value('#mg-minimo'))
    pg.fill('#mg-minimo', '5'); pg.click(SALVA); w(450)
    tap = art('Tappetino bagno')
    ok(not aperta() and tap.get('minimi') == {'pal': 5, 'fon': 7} and tap['minimo'] == 0, 'una struttura sola: si cambia la scorta minima della struttura, non quella dell\'articolo (che vale per le altre)', tap)
    pg.click('.mg-riga:has-text("Federa") .mg-nome'); w(350)
    ok(pg.locator('#mg-u-pal').count() == 1 and not pg.locator('#mg-u-pal').is_checked(), 'una struttura sola: per un articolo che lì risulta non usato c\'è la casella per rimetterlo')
    if pg.locator('#mg-u-pal').count(): pg.check('#mg-u-pal')   # se manca, il controllo qui sopra è già fallito: le prove dopo continuano
    pg.click(SALVA); w(450)
    ok(not aperta() and (art('Federa').get('strutture') or {}).get('pal') is not False and 'Non si usa qui' not in riga('Federa'), 'una struttura sola: rimesso, l\'articolo torna in uso lì', art('Federa').get('strutture'))
    pg.evaluate("salva('unita', 'f1', { ...S.d.unita.f1, attiva: true })"); w(300)
    # la lista della spesa guarda più di trenta giorni: la pillola dice lo stesso giorno della lista, non «Sotto la scorta minima»
    regole([g(1).isoweekday()], spesa=60)
    pg.evaluate("Promise.all([salva('articoli', 'x-lontano', { nome: 'PROVA Sapone lontano', tipo: 'prodotto', ordine: 50, attivo: true, quanto: 1, per: 'cambio', minimo: 5, confezione: 1, scorte: { fon: { q: 6, quando: G.todayStr() } } }),"
                " salva('prenotazioni', 'x-lontana', { unitaId: 'f1', arrivo: '%s', partenza: '%s', referente: 'PROVA Lontana', adulti: 2, bambini: 0, canale: 'diretto', totale: 100, stato: 'confermata', pagato: false, ospiti: [] })])" % (d(40), d(42))); w(400)
    pg.goto(page_url + '#magazzino'); w(300); pg.click('#vista .chip[data-v=fon]'); w(300)
    ok('Scorta bassa tra 42 giorni' in riga('PROVA Sapone lontano') and 'Sotto la scorta minima' not in riga('PROVA Sapone lontano') and 'Scorta bassa tra 42 giorni' in carta('.mg-spesa .mg-sp:has-text("PROVA Sapone lontano")'),
       'elenco: un prodotto che scende sotto la scorta minima fra più di trenta giorni lo dice come la lista della spesa', riga('PROVA Sapone lontano'))
    pg.evaluate("Promise.all([elimina('articoli', 'x-lontano'), elimina('prenotazioni', 'x-lontana')])"); regole([g(1).isoweekday()]); w(300)
    pg.click('#vista .chip[data-v=pal]'); w(300)
    # biancheria che finisce prima della prossima consegna: lo si dice (con che cosa fare quando arriva una consegna in più) e non si dice che c'è abbastanza
    regole([g(3).isoweekday()])
    for n in ['Lenzuolo matrimoniale', 'Federa', 'Copripiumino', 'Telo doccia', 'Asciugamano viso', 'Asciugamano ospite', 'Tappetino bagno']: set_conta(n, 50)
    set_conta('Lenzuolo matrimoniale', 1)
    pg.evaluate("salva('ordini', 'o-tanto', { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: '%s', stato: 'inviato', righe: [{ articoloId: 'consigliato-lenzuolo-matrimoniale', nome: 'Lenzuolo matrimoniale', q: 40 }] })" % d(3)); w(400)
    testo_o = carta('.mg-ordine')
    ok('Lenzuolo matrimoniale finisce' in testo_o and 'Nessun ordine nuovo arriva in tempo' in testo_o and 'Quando arriva, conta la biancheria' in testo_o and "c'è abbastanza" not in testo_o and 'Da aggiungere' not in testo_o,
       'prima della consegna: lo si dice, con che cosa fare se arriva una consegna in più, e non si dice che c\'è abbastanza', testo_o[:400])
    pg.close()

    # la virgola nei numeri non dipende dalla lingua del browser: con un browser in inglese «1,5» resta 1,5 (con un campo "number" diventava 15)
    b_en = apri_browser(p, 'en-US')
    pg = nuova_pagina(b_en, E, 390, 844, prima=(LOCALE, DATI))
    w = lambda ms=250: pg.wait_for_timeout(ms)
    pg.goto(page_url + '#magazzino'); w(500)
    pg.click('[data-act=mag-consigliati]'); w(500)
    conta('Sapone mani'); w(350)
    pg.click('#mg-v'); pg.keyboard.type('1,5'); w(100)
    ok(pg.input_value('#mg-v') == '1,5', 'browser in inglese: nel campo resta «1,5»', pg.input_value('#mg-v'))
    pg.click(SALVA); w(450)
    ok(art('Sapone mani')['scorte']['pal']['q'] == 1.5 and 'Sapone mani, 1,5' in avviso(), 'browser in inglese: «1,5» si salva 1,5, non 15', art('Sapone mani')['scorte'])
    pg.click('.mg-riga:has-text("Detersivo lavatrice") .mg-nome'); w(350)
    pg.fill('#mg-quanto', ''); pg.click('#mg-quanto'); pg.keyboard.type('0,05'); pg.click(SALVA); w(450)
    ok(art('Detersivo lavatrice')['quanto'] == 0.05, 'browser in inglese: «0,05» si salva 0,05, non 5', art('Detersivo lavatrice')['quanto'])
    conta('Sapone mani'); w(350)
    pg.click('[data-act=mag-piu]'); w(100)
    ok(pg.input_value('#mg-v') == '2,5', 'meno e più scrivono il numero con la virgola', pg.input_value('#mg-v'))
    pg.close(); b_en.close()

    # il magazzino sul telefono: ci si arriva da "Altro"
    pg = nuova_pagina(b, E, 390, 844, prima=(LOCALE, DATI))
    pg.goto(page_url); w(500)
    pg.click('.tabs a[href="#altro"]'); w()
    ok(pg.get_attribute('.voce >> nth=0', 'href') == '#magazzino' and 'Magazzino' in pg.inner_text('.voce >> nth=0'), 'telefono: in Altro la prima voce è il Magazzino', pg.inner_text('.voce >> nth=0').replace('\n', ' | '))
    pg.screenshot(path=str(ESITI / 'altro-telefono.png'))
    pg.click('.voce[href="#magazzino"]'); w(350)
    largo = "document.documentElement.scrollWidth > document.documentElement.clientWidth"
    ok(pg.inner_text('#titolo') == 'Magazzino' and pg.locator('.tabs a[href="#altro"][aria-current=page]').count() == 1 and pg.is_visible('[data-act=mag-consigliati]') and not pg.evaluate(largo), 'telefono: il magazzino si apre da Altro, che resta la voce scelta nella barra in basso')
    pg.click('[data-act=mag-consigliati]'); w(500)
    conta('Federa'); w(400)
    r = pg.evaluate("(() => { const f = document.querySelector('.dlg-f').getBoundingClientRect(), p = document.querySelector('.mg-passo').getBoundingClientRect(), m = document.querySelector('#mag-form'); return [Math.round(f.bottom) <= innerHeight + 1, p.left >= 0 && p.right <= innerWidth, m.scrollWidth <= m.clientWidth, [...document.querySelectorAll('.mg-pm, #mag-form .dlg-f .btn')].every(x => x.getBoundingClientRect().height >= 40)]; })()")
    ok(all(r) and not pg.evaluate(largo), 'telefono: il foglio per contare sta nello schermo, con pulsanti grandi e Salva in vista', r)
    pg.fill('#mg-v', '12'); w(100)
    pg.screenshot(path=str(ESITI / 'magazzino-conta-telefono.png'))
    pg.click(SALVA); w(450)
    contato('Lenzuolo matrimoniale', 2); contato('Telo doccia', 0); contato('Cialde caffè', 14)
    pg.evaluate("document.querySelector('#toast').classList.remove('on'); document.activeElement.blur(); document.querySelector('#main').scrollTop = 0"); w(250)
    r = pg.evaluate("[[...document.querySelectorAll('.mg-riga')].every(x => x.scrollWidth <= x.clientWidth), [...document.querySelectorAll('[data-act=mag-conta]')].every(x => x.getBoundingClientRect().height >= 40 && x.getAttribute('aria-label').startsWith('Conta ')), document.querySelectorAll('.mg-riga').length]")
    ok(r == [True, True, 16] and '12 contato oggi' in riga('Federa') and not pg.evaluate(largo), 'telefono: gli elenchi stanno nello schermo, con il numero grande e un pulsante comodo per contare', r)
    pg.screenshot(path=str(ESITI / 'magazzino-telefono.png'))
    pg.evaluate("ui.tema = 'light'; applicaTema()"); w(250)
    pg.screenshot(path=str(ESITI / 'magazzino-telefono-chiaro.png'))
    pg.evaluate("ui.tema = 'dark'; applicaTema()"); w(200)
    # i riquadri in cima: la proposta per la lavanderia e la lista della spesa stanno nello schermo, con pulsanti larghi quanto il riquadro
    r = pg.evaluate("[document.querySelectorAll('.mg-ordine .mg-v').length, document.querySelectorAll('.mg-spesa .mg-sp').length, [...document.querySelectorAll('.mg-v, .mg-sp, .mg-ordine .card-b, .mg-spesa .card-b')].every(x => x.scrollWidth <= x.clientWidth), [...document.querySelectorAll('[data-act=mag-ordine], [data-act=mag-comprati]')].every(x => x.getBoundingClientRect().height >= 44 && x.getBoundingClientRect().width >= 300)]")
    ok(r == [6, 1, True, True] and 'Nessun giorno di consegna fisso' in pg.inner_text('.mg-ordine') and 'Finisce tra 3 giorni' in pg.inner_text('.mg-spesa') and '1 confezione da 50' in pg.inner_text('.mg-spesa') and not pg.evaluate(largo),
       'telefono: l\'ordine alla lavanderia e la lista della spesa stanno nello schermo, con pulsanti comodi', r)
    alto = pg.evaluate("document.querySelector('.barra').offsetHeight + document.querySelector('#vista').scrollHeight + document.querySelector('.tabs').offsetHeight")
    pg.set_viewport_size({'width': 390, 'height': alto}); w(350)
    pg.screenshot(path=str(ESITI / 'magazzino-telefono-lungo.png'))
    pg.set_viewport_size({'width': 390, 'height': 844}); w(250)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    foglio = "(() => { const f = document.querySelector('.dlg-f').getBoundingClientRect(), m = document.querySelector('#mag-form'); return [Math.round(f.bottom) <= innerHeight + 1, m.scrollWidth <= m.clientWidth, [...m.querySelectorAll('.mg-qr, .mg-passo, .mg-msg')].every(x => { const b = x.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }), [...m.querySelectorAll('.mg-pm, .dlg-f .btn, .mg-manda .btn')].every(x => x.getBoundingClientRect().height >= 40)]; })()"
    r = pg.evaluate(foglio)
    ok(all(r) and pg.locator('#mag-form .mg-qr').count() == 7 and pg.locator('#mg-apri').count() == 0 and 'Lavanderia e regole' in pg.inner_text('#dlg') and pg.inner_text(SALVA) == 'Segna come ordinato' and not pg.evaluate(largo),
       'telefono: il foglio dell\'ordine sta nello schermo, con meno e più comodi; senza un contatto della lavanderia dice dove scriverlo', r)
    pg.screenshot(path=str(ESITI / 'magazzino-ordine-telefono.png'))
    pg.keyboard.press('Escape'); w(300)
    # se il contatto della lavanderia è un indirizzo email, il messaggio si apre nella posta
    pg.evaluate("salva('impostazioni', 'magazzino', { lavanderia: { nome: 'Lavanderia Prova', contatto: 'lavanderia@example.com', giorni: [], anticipo: 1 }, giorniSpesa: 14, copertura: 30 })"); w(300)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    posta = pg.locator('#mg-apri'); href = posta.get_attribute('href') or ''
    ok(posta.inner_text().strip() == "Scrivi un'email" and href.startswith('mailto:lavanderia@example.com?subject=Ordine%20della%20biancheria') and urllib.parse.unquote(href.split('&body=', 1)[1]) == pg.input_value('#mg-msg').replace('\n', '\r\n')
       and posta.get_attribute('target') is None and pg.input_value('#mg-msg').startswith('Buongiorno Lavanderia Prova,'), 'foglio dell\'ordine: con un indirizzo email il messaggio si apre già scritto nella posta', href[:70])
    pg.click(SALVA); w(450)
    r = pg.evaluate("(() => { const o = document.querySelector('.mg-ord'); return [!!o && o.scrollWidth <= o.clientWidth, [...document.querySelectorAll('.mg-ord-az button')].every(x => x.getBoundingClientRect().height >= 40)]; })()")
    ok(all(r) and 'Arriva domani' in pg.inner_text('.mg-arrivo') and "l'ordine è già partito" in pg.inner_text('.mg-ordine') and not pg.evaluate(largo), 'telefono: l\'ordine segnato compare tra le cose in arrivo, dentro lo schermo', r)
    pg.click('[data-act=mag-arrivato]'); w(450)
    r = pg.evaluate(foglio)
    ok(all(r) and pg.inner_text('#dlg-t') == 'Biancheria arrivata' and pg.inner_text(SALVA) == 'Segna come arrivato' and not pg.evaluate(largo), 'telefono: il foglio dell\'arrivo sta nello schermo', r)
    pg.screenshot(path=str(ESITI / 'magazzino-arrivo-telefono.png'))
    pg.keyboard.press('Escape'); w(300)
    pg.click('.mg-riga:has-text("Cialde caffè") .mg-nome'); w(400)
    r = pg.evaluate("(() => { const f = document.querySelector('.dlg-f').getBoundingClientRect(), m = document.querySelector('#mag-form'); return [Math.round(f.bottom) <= innerHeight + 1, m.scrollWidth <= m.clientWidth, Math.round(f.right) <= innerWidth]; })()")
    pg.click('[data-act=mag-elimina]'); w(100)
    r2 = pg.evaluate("(() => { const f = document.querySelector('.dlg-f'), u = f.querySelector('[type=submit]').getBoundingClientRect(); return [f.scrollWidth <= f.clientWidth, Math.round(u.right) <= innerWidth]; })()")
    ok(all(r) and all(r2), 'telefono: il foglio di un articolo sta nello schermo, anche mentre chiede la conferma per eliminare', [r, r2])
    pg.keyboard.press('Escape'); w(300)
    pg.close()

    # --- Telefono
    pg = nuova_pagina(b, E, 390, 844, prima=(LOCALE, DATI))
    pg.goto(page_url); w(500)
    ok(pg.locator('.tabs a').count() == 5 and not pg.is_visible('.rail'), 'telefono: barra in basso al posto della colonna')
    pg.click('.tabs a[href="#altro"]'); w()
    ok(pg.locator('.voce').count() == 5 and pg.locator('.voce[href="#risposte"]').count() == 1 and pg.locator('.voce[href="#magazzino"]').count() == 1, 'telefono: Altro elenca le cinque sezioni, Magazzino e Risposte compresi')
    pg.click('.voce[href="#schedine"]'); w()
    ok(pg.inner_text('#titolo') == 'Schedine', 'telefono: Altro porta alle schedine')
    pg.goto(page_url + '#prenotazioni'); w()
    ok(pg.is_visible('#cerca') and not pg.is_visible('#cerca-g'), 'telefono: ricerca dentro la pagina')
    pg.fill('#cerca', 'uno'); w()
    ok(pg.locator('#pren-body .pr').count() == 1, 'telefono: ricerca')
    pg.click('#pren-body .pr'); w(300)
    r = pg.evaluate("(() => { const f = document.querySelector('.dlg-f').getBoundingClientRect(); return [Math.round(f.bottom), innerHeight, document.documentElement.scrollWidth > innerWidth]; })()")
    t = pg.evaluate("(() => { const f = document.querySelector('.tabs').getBoundingClientRect(); return [Math.round(f.bottom), innerHeight]; })()")
    ok(r[0] <= r[1] + 1 and not r[2], 'telefono: pulsanti della scheda sempre in vista', r)
    for v in ['oggi', 'planning', 'prenotazioni', 'pulizie', 'magazzino', 'risposte', 'schedine', 'prezzi', 'impostazioni', 'altro']:
        pg.goto(page_url + '#' + v); w(200)
        if pg.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth'): ok(False, 'telefono: scorrimento orizzontale della pagina in ' + v)
    pg.goto(page_url + '#prezzi'); w(300)
    pg.evaluate("document.querySelector('#dlg').open && document.querySelector('#dlg').close()"); w(150)
    pg.locator('button.pz').first.click(); w(350)
    r = pg.evaluate("(() => { const f = document.querySelector('.dlg-f').getBoundingClientRect(); return [Math.round(f.bottom), innerHeight, document.documentElement.scrollWidth > innerWidth, !!document.querySelector('#pz-fisso')]; })()")
    ok(r[0] <= r[1] + 1 and not r[2] and r[3], 'telefono: il foglio del prezzo sta nello schermo, con Chiudi in vista', r)
    pg.screenshot(path=str(ESITI / 'prezzi-telefono.png'))
    b.close()
E.chiudi()
