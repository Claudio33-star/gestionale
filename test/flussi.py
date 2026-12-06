"""Prova dei flussi principali dell'app, senza database: i dati (di fantasia) stanno nella memoria del browser.

L'app parte in "modalità locale" quando non ha un indirizzo Supabase: è la stessa interfaccia, senza accesso.
Uso: python3 test/flussi.py   (prima: python3 build.py)
"""
import json, datetime
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, Esito, ESITI
ESITI.mkdir(exist_ok=True)
page_url = servi()
t = datetime.date.today()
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
    pg.click('.cam >> nth=0'); w()
    ok(pg.evaluate("document.querySelector('#dlg').open") and pg.inner_text('#dlg-t') == 'PROVA Uno', 'oggi: la scheda della camera occupata apre la sua prenotazione', pg.inner_text('#dlg-t'))
    pg.keyboard.press('Escape'); w()
    ok(not pg.evaluate("document.querySelector('#dlg').open") and pg.evaluate("document.querySelector('#dlg').innerHTML") == '', 'Esc chiude e svuota la scheda')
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
    ok('già occupata' in pg.inner_text('#dlg-err'), 'conflitto: errore accanto ai pulsanti', pg.inner_text('#dlg-err'))
    ok(pg.evaluate("(() => { const e = document.querySelector('#dlg-err').getBoundingClientRect(); return e.top > 0 && e.bottom <= innerHeight; })()"), 'conflitto: errore visibile senza scorrere')
    pg.select_option('#b-unita', 'p2'); pg.click('#dlg-form button[type=submit]'); w(350)
    ok(not pg.evaluate("document.querySelector('#dlg').open"), 'salvataggio: la scheda si chiude')
    ok(pg.evaluate(arch + ".prenotazioni.c.ospiti[0].comuneNascita.c") == '111111111', 'salvataggio: comune registrato')

    # date sbagliate
    pg.click('.bar:has-text("PROVA Due")'); w()
    pg.fill('#b-partenza', d(1)); w(150)
    ok('dopo' in pg.inner_text('#dlg-notti') and pg.inner_text('#r-notti') == '–', 'date invertite: avviso sotto le date')
    pg.click('#dlg-form button[type=submit]'); w()
    ok(pg.evaluate("document.querySelector('#dlg').open") and 'partenza' in pg.inner_text('#dlg-err').lower(), 'date invertite: non salva')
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
    ok('nome' in pg.inner_text('#dlg-err').lower(), 'nuova senza nome: chiede il nome', pg.inner_text('#dlg-err'))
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
    pg.click('[data-act=dlg-elimina]'); w(150)
    ok(pg.inner_text('[data-act=dlg-elimina]') == 'Conferma eliminazione' and pg.evaluate("document.querySelector('#dlg').open"), 'elimina: chiede conferma')
    pg.click('[data-act=dlg-elimina]'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".prenotazioni).length") == prima, 'elimina: tolta dopo la conferma')

    # --- Pulizie
    pg.goto(page_url + '#pulizie'); w(300)
    ok(pg.locator('#vista input[data-act=pulizia]').count() >= 2, 'pulizie: caselle', pg.locator('#vista input[data-act=pulizia]').count())
    ok('0 di 1' in pg.inner_text('.avanz'), 'pulizie: avanzamento di oggi', pg.inner_text('.avanz'))
    pg.check('#vista input[data-act=pulizia][data-id=e]'); w(350)
    ok(pg.evaluate(arch + ".prenotazioni.e.puliziaFatta") is True and '1 di 1' in pg.inner_text('.avanz'), 'pulizie: segnata come fatta')

    # --- Schedine
    pg.goto(page_url + '#schedine'); w(300)
    ok(pg.locator('.passo').count() == 4 and pg.locator('.passo.fatto').count() >= 1, 'schedine: quattro passi, tabelle già caricate')
    n = pg.locator('[data-act=sch-inviata]').count()
    pg.click('[data-act=sch-inviata] >> nth=0'); w(350)
    ok(pg.locator('[data-act=sch-inviata]').count() == n - 1, 'schedine: segna inviata', f'{n} -> {pg.locator("[data-act=sch-inviata]").count()}')

    # --- Prezzi
    pg.goto(page_url + '#prezzi'); w(300)
    pg.fill('[data-edit="unita:f1:prezzoBase"]', '95'); pg.keyboard.press('Tab'); w(350)
    ok(pg.evaluate(arch + ".unita.f1.prezzoBase") == 95, 'prezzi: prezzo base salvato')
    pg.fill('#ev-nome', 'Prova evento'); pg.fill('#ev-dal', d(20)); pg.fill('#ev-al', d(22)); pg.fill('#ev-perc', '15'); pg.click('[data-act=ev-add]'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".eventi).length") == 2, 'prezzi: periodo aggiunto')
    pg.click('[data-act=elimina][data-coll=eventi] >> nth=0'); w(150)
    pg.click('[data-act=elimina][data-coll=eventi] >> nth=0'); w(350)
    ok(pg.evaluate("Object.keys(" + arch + ".eventi).length") == 1, 'prezzi: periodo eliminato in due passaggi')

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
    for v in ['oggi', 'planning', 'prenotazioni', 'pulizie', 'risposte', 'schedine', 'prezzi', 'impostazioni']:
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

    # --- Telefono
    pg = nuova_pagina(b, E, 390, 844, prima=(LOCALE, DATI))
    pg.goto(page_url); w(500)
    ok(pg.locator('.tabs a').count() == 5 and not pg.is_visible('.rail'), 'telefono: barra in basso al posto della colonna')
    pg.click('.tabs a[href="#altro"]'); w()
    ok(pg.locator('.voce').count() == 4 and pg.locator('.voce[href="#risposte"]').count() == 1, 'telefono: Altro elenca le quattro sezioni, Risposte compresa')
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
    for v in ['oggi', 'planning', 'prenotazioni', 'pulizie', 'risposte', 'schedine', 'prezzi', 'impostazioni', 'altro']:
        pg.goto(page_url + '#' + v); w(200)
        if pg.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth'): ok(False, 'telefono: scorrimento orizzontale della pagina in ' + v)
    b.close()
E.chiudi()
