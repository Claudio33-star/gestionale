"""Prova dell'email per gli ordini, nel browser, senza toccare né il database né il servizio di posta veri.

Il gestionale con un finto Supabase (test/_base.py), che ha anche una finta funzione "posta": il riquadro delle Impostazioni (indirizzi,
chiave, email di prova) e il foglio dell'ordine alla lavanderia con «Manda l'ordine» (conferma, invio, esiti certi e incerti, stesso
ordine riprovato con lo stesso id, segnare senza mandare). Indirizzi e nomi di fantasia.
Uso: python3 test/posta.py   (prima: python3 build.py)
"""
import json, datetime
from playwright.sync_api import sync_playwright
from _base import servi, apri_browser, nuova_pagina, finto_supabase, Esito, ESITI, oggi, testo as leggi, aspetta
ESITI.mkdir(exist_ok=True)
app_url = servi()
t = oggi(); d = lambda n: (t + datetime.timedelta(days=n)).isoformat()
E = Esito(); ok = E.ok

righe = [
 {'coll': 'strutture', 'id': 'pal', 'data': {'nome': 'Residenza di prova', 'tassa': 3.5, 'ordine': 1}},
 {'coll': 'unita', 'id': 'p1', 'data': {'nome': 'Camera 1', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 100, 'ordine': 1, 'attiva': True}},
 {'coll': 'unita', 'id': 'p2', 'data': {'nome': 'Camera 2', 'strutturaId': 'pal', 'posti': 2, 'prezzoBase': 100, 'ordine': 2, 'attiva': True}},
 {'coll': 'prenotazioni', 'id': 'a', 'data': {'unitaId': 'p1', 'arrivo': d(0), 'partenza': d(3), 'referente': 'PROVA Uno', 'adulti': 2, 'bambini': 0, 'canale': 'booking', 'totale': 240, 'stato': 'confermata', 'pagato': True, 'ospiti': []}},
 {'coll': 'prenotazioni', 'id': 'b', 'data': {'unitaId': 'p2', 'arrivo': d(1), 'partenza': d(4), 'referente': 'PROVA Due', 'adulti': 2, 'bambini': 0, 'canale': 'airbnb', 'totale': 240, 'stato': 'confermata', 'pagato': True, 'ospiti': []}},
 {'coll': 'articoli', 'id': 'len', 'data': {'nome': 'PROVA Lenzuolo', 'tipo': 'biancheria', 'ordine': 1, 'attivo': True, 'quanto': 1, 'per': 'ospite', 'minimo': 2, 'confezione': 1, 'scorte': {'pal': {'q': 0, 'quando': d(-1)}}}},
 {'coll': 'articoli', 'id': 'fed', 'data': {'nome': 'PROVA Federa', 'tipo': 'biancheria', 'ordine': 2, 'attivo': True, 'quanto': 1, 'per': 'ospite', 'minimo': 0, 'confezione': 1, 'scorte': {'pal': {'q': 0, 'quando': d(-1)}}}},
 {'coll': 'impostazioni', 'id': 'generale', 'data': {'tassaMaxNotti': 4}},
 {'coll': 'impostazioni', 'id': 'magazzino', 'data': {'lavanderia': {'nome': 'PROVA Lavanderia', 'contatto': 'ordini@lavanderia.example.com', 'giorni': [], 'anticipo': 0}, 'giorniSpesa': 14, 'copertura': 30}},
]
dentro = "localStorage.getItem('finto-supabase') || localStorage.setItem('finto-supabase', JSON.stringify({ utenti: { 'titolare@example.com': { password: 'x', confermato: true } }, membri: ['titolare@example.com'], docs: %s, sessione: { user: { email: 'titolare@example.com' } }, chiamate: [] }))" % json.dumps(righe)

with sync_playwright() as p:
    b = apri_browser(p)
    pg = nuova_pagina(b, E, prima=(dentro, finto_supabase(righe, d(20), d(22)))); w = lambda ms=300: pg.wait_for_timeout(ms)
    doc = lambda coll, i: pg.evaluate("([c, i]) => (window.__finto.docs().find(r => r.coll === c && r.id === i) || {}).data || null", [coll, i])
    ordini = lambda: pg.evaluate("window.__finto.docs().filter(r => r.coll === 'ordini').map(r => ({ id: r.id, ...r.data }))")
    chiamate = lambda: pg.evaluate('window.__finto.chiamate()')
    postate = lambda: pg.evaluate('window.__finto.postate()')
    carta = lambda: ' '.join(leggi(pg, '#posta').split())
    toast = lambda: pg.inner_text('#toast')
    aperta = lambda: pg.evaluate("document.querySelector('#dlg').open")
    bottone = lambda: leggi(pg, '#mag-form [type=submit]')
    foglio = lambda: ' '.join(leggi(pg, '#mag-form').split())
    def scrivi(sel, v):
        pg.fill(sel, v); pg.dispatch_event(sel, 'change'); w(250); pg.evaluate('document.activeElement && document.activeElement.blur()'); w(150)

    # ----- Impostazioni: finché la parte sul server non c'è, lo dice -----
    pg.goto(app_url + '#impostazioni'); w(1100)
    pg.evaluate('window.__postaManca = true'); pg.evaluate('leggiPosta(true)'); w(300)
    ok('manca l\'ultimo passo sul server' in carta() and pg.locator('#posta-chiave').count() == 0 and 'attiva l\'email per gli ordini' in carta(), 'impostazioni: senza la parte sul server lo dice, e non chiede la chiave', carta()[:160])
    pg.evaluate('window.__postaManca = false'); pg.evaluate("leggiPosta(true)"); w(300)
    ok('Da collegare' in carta() and pg.locator('#posta-chiave').count() == 1 and 'Gli ordini vanno a ordini@lavanderia.example.com (PROVA Lavanderia)' in carta(), 'impostazioni: senza chiave dice «Da collegare» e mostra a chi andranno gli ordini', carta()[:200])
    # gli indirizzi: si scrivono un campo alla volta; uno che non va si tiene, e lo si dice sotto il campo
    scrivi('#posta-mittente', 'ordini@')
    ok(doc('impostazioni', 'posta') == {'mittente': 'ordini@'} and 'Questo indirizzo non va bene' in carta() and 'Da collegare' in carta(), 'impostazioni: un indirizzo scritto male si salva com\'è e il riquadro dice che non va', doc('impostazioni', 'posta'))
    scrivi('#posta-mittente', ' ordini@ordini.example.com ')
    scrivi('#posta-risposte', 'titolare@example.com')
    scrivi('#posta-nome', 'Residenza di prova')
    # con la rete lenta, mentre il primo campo si salva si scrive già nel secondo: niente si perde e il cursore resta lì
    pg.evaluate('window.__lentoScrivi = 400')
    pg.fill('#posta-nome', 'Residenza'); pg.dispatch_event('#posta-nome', 'change'); pg.click('#posta-risposte'); pg.keyboard.press('End'); pg.keyboard.type('x', delay=120); w(900)
    ok(pg.evaluate("document.activeElement && document.activeElement.id") == 'posta-risposte' and pg.input_value('#posta-risposte') == 'titolare@example.comx' and doc('impostazioni', 'posta').get('nome') == 'Residenza',
       'rete lenta: mentre il campo prima si salva, quello che si scrive nel campo dopo resta, e il cursore pure', [pg.evaluate("document.activeElement && document.activeElement.id"), pg.input_value('#posta-risposte')])
    pg.evaluate('window.__lentoScrivi = 0'); pg.fill('#posta-risposte', 'titolare@example.com'); pg.dispatch_event('#posta-risposte', 'change'); w(300); pg.evaluate('document.activeElement.blur()'); w(200)
    scrivi('#posta-nome', 'Residenza di prova')
    ok(doc('impostazioni', 'posta') == {'mittente': 'ordini@ordini.example.com', 'risposte': 'titolare@example.com', 'nome': 'Residenza di prova'} and 'non va bene' not in carta(), 'impostazioni: mittente, risposte e nome nel database', [doc('impostazioni', 'posta'), carta()[300:700]])
    # la chiave: deve sembrare una chiave di Resend; salvata, parte subito l'email di prova (solo a chi riceve le risposte)
    pg.click('#posta-chiave'); pg.fill('#posta-chiave', 'sk-ant-una-chiave-di-un-altro-servizio-0123'); pg.click('[data-act=posta-salva]'); w(300)
    ok('cominciano con re_' in toast() and not pg.evaluate('window.__finto.postaChiave()') and 'rpc:posta_salva' not in chiamate(), 'chiave: una chiave che non è di Resend non si salva', toast())
    pg.fill('#posta-chiave', 're_chiave_finta_di_prova_000001'); pg.click('[data-act=posta-salva]'); w(900)
    ok(pg.evaluate('window.__finto.postaChiave()') == 're_chiave_finta_di_prova_000001' and pg.input_value('#posta-chiave') == '' and 'Pronta' in carta() and 'Collegata' in carta()
       and 'Email di prova mandata a titolare@example.com' in carta() and postate() == [{'a': 'prova'}], 'chiave: salvata (il campo si svuota), poi l\'email di prova parte da sola; il riquadro dice «Pronta»', carta()[-420:])
    pg.screenshot(path=str(ESITI / 'posta-impostazioni.png'))
    pg.click('[data-act=posta-prova]'); w(500)
    ok(len(postate()) == 2 and 'Email di prova mandata' in carta(), 'chiave: «Manda una prova» la rimanda')
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'dominio' }]"); pg.click('[data-act=posta-prova]'); w(500)
    ok('dominio non è ancora verificato su Resend' in carta(), 'prova: se il dominio non è verificato lo dice in parole semplici', carta()[-300:])

    # ----- Il foglio dell'ordine: «Manda l'ordine» -----
    pg.goto(app_url + '#magazzino'); w(900)
    ok('l\'ordine parte per email con un tocco' in leggi(pg, '.mg-ordine') and 'lo mandi tu' not in leggi(pg, '.mg-ordine'), 'magazzino: con l\'email pronta il riquadro dell\'ordine non dice più «lo mandi tu»', leggi(pg, '.mg-ordine')[-140:])
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    q_len, q_fed = pg.input_value('#mg-q-len'), pg.input_value('#mg-q-fed')
    ok(aperta() and bottone() == 'Manda l\'ordine' and 'l\'email parte subito a ordini@lavanderia.example.com, da ordini@ordini.example.com' in foglio() and 'copia arrivano a titolare@example.com' in foglio()
       and pg.locator('#mg-apri').count() == 0 and pg.locator('[data-act=mag-segna]').count() == 1 and int(q_len) > 0, 'ordine: con l\'email pronta il pulsante manda, e il foglio dice a chi, da dove e dove arriva la copia', foglio()[-400:])
    pg.screenshot(path=str(ESITI / 'posta-ordine.png'))
    prima = len(postate())
    pg.click('#mag-form [type=submit]'); w(400)
    ok(aperta() and bottone() == 'Sì, manda l\'ordine a PROVA Lavanderia' and len(postate()) == prima, 'ordine: il primo tocco chiede conferma e non manda niente', bottone())
    pg.click('#mag-form [type=submit]'); w(900)
    ultima = (postate() or [{}])[-1]; o = ordini()
    ok(not aperta() and len(postate()) == prima + 1 and ultima.get('a') == 'manda' and ultima.get('sid') == 'pal' and ultima.get('aggiunta') is False and len(o) == 1 and o[0]['id'] == ultima.get('id')
       and [r['q'] for r in ultima['righe']] == [int(q_len), int(q_fed)] and o[0]['posta']['id'].startswith('email-finta') and 'Ordine mandato a ordini@lavanderia.example.com' in toast(),
       'ordine: il secondo tocco manda; il foglio si chiude, l\'ordine risulta segnato con il suo id e l\'avviso dice a chi è andato', [ultima, toast()])
    ok(pg.locator('.mg-arrivo .mg-ord').count() == 1, 'ordine: la biancheria mandata compare tra quella in arrivo')

    # ----- Esito incerto: le quantità si bloccano, si riprova con lo stesso id, anche dopo aver chiuso il foglio -----
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(o[0]['id'])); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.fill('#mg-q-fed', '7'); pg.dispatch_event('#mg-q-fed', 'input'); w(100)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'rete', daVerificare: true }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    incerto = (postate() or [{}])[-1]
    ok(aperta() and 'non so se l\'email è partita' in foglio() and bottone() == 'Riprova a mandare' and pg.evaluate("document.querySelector('#mg-q-fed').readOnly") and leggi(pg, '[data-act=mag-segna]') == 'La copia è arrivata: segna come ordinato' and not ordini(),
       'esito incerto: lo dice, le quantità si bloccano, restano «Riprova a mandare» e «La copia è arrivata» (niente «segna senza mandare»)', foglio()[:300])
    pg.click('#mg-q-fed ~ [data-act=mag-piu]'); w(100)
    ok(pg.input_value('#mg-q-fed') == '7', 'esito incerto: il più e il meno non cambiano le quantità bloccate')
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.input_value('#mg-q-fed') == '7' and 'non ha avuto una risposta certa' in foglio(), 'esito incerto: riaprendo il foglio dello stesso ordine si riparte da lì, con le stesse quantità', foglio()[:240])
    pg.click('#mag-form [type=submit]'); w(900)
    finale = (postate() or [{}])[-1]
    ok(not aperta() and finale.get('id') == incerto.get('id') and finale.get('righe') == incerto.get('righe') and len(ordini()) == 1 and ordini()[0]['id'] == incerto.get('id'), 'esito incerto: «Riprova a mandare» (un tocco, senza conferma) riprova lo stesso ordine con lo stesso id', [finale.get('id'), incerto.get('id')])
    # partita davvero, ma la risposta si è persa: l'ordine arriva segnato dal server, e riaprendo non si ripropone l'invio incerto
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(finale['id'])); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'servizio', daVerificare: true, _scrivi: true }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    persa = (postate() or [{}])[-1]
    ok(not aperta() and 'è partito e risulta segnato' in toast() and len(ordini()) == 1 and ordini()[0]['id'] == persa.get('id') and pg.locator('.mg-arrivo .mg-ord').count() == 1 and pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0,
       'risposta persa, ma l\'ordine è già arrivato segnato dal server: è partito, il foglio si chiude e lo dice', toast())
    if aperta(): pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(500)
    # lo stesso, con l'ordine segnato che arriva dopo la risposta incerta: il foglio resta su «Riprova a mandare» e l'invio incerto si dimentica
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(persa['id'])); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaZitto = true; window.__postaEsiti = [{ ok: false, motivo: 'servizio', daVerificare: true, _scrivi: true }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    persa = (postate() or [{}])[-1]
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate('Object.keys(ui.mag.invii || {}).join()') == persa.get('id'), 'risposta persa, ordine segnato ma non ancora arrivato qui: resta incerto', bottone())
    pg.evaluate("window.__postaZitto = false; window.__finto.remoto('UPDATE', window.__finto.docs().find(r => r.coll === 'ordini' && r.id === %s))" % json.dumps(persa['id'])); w(500)
    ok(pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0 and not aperta() and 'risulta partito e segnato' in toast(), 'risposta persa: quando l\'ordine segnato arriva, l\'invio incerto è dimenticato e il foglio si chiude dicendolo', toast())
    if aperta(): pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(500)
    ok(len(ordini()) == 1 and ordini()[0]['id'] == persa.get('id') and pg.locator('.mg-arrivo .mg-ord').count() == 1, 'risposta persa: l\'ordine segnato dal server arriva da solo')
    # l'ordine partito viene poi annullato (da un altro dispositivo), prima di riaprire il foglio: riaprendo non si «riprova» un ordine
    # che la lavanderia ha già (lo stesso id farebbe solo rispondere al servizio «già partita», e l'ordine tornerebbe segnato senza che parta niente)
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(persa['id'])); w(500)
    ok(pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0, 'risposta persa: appena l\'ordine compare segnato, l\'invio incerto è dimenticato', pg.evaluate('JSON.stringify(ui.mag.invii)'))
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and 'risposta certa' not in foglio() and bottone() == 'Manda l\'ordine', 'risposta persa e ordine poi annullato: riaprendo il foglio è un ordine nuovo, non un «riprova»', foglio()[:200])
    # lo stesso mentre si guarda un'altra sezione: l'ordine segnato arriva e viene annullato mentre si è in Oggi (il Magazzino non si
    # ridisegna, quindi non c'è il suo elenco degli invii in sospeso a fare pulizia): tornando, il foglio è un ordine nuovo
    pg.evaluate("window.__postaZitto = true; window.__postaEsiti = [{ ok: false, motivo: 'servizio', daVerificare: true, _scrivi: true }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    altrove = (postate() or [{}])[-1]
    pg.evaluate("window.__postaZitto = false")
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate('Object.keys(ui.mag.invii || {}).join()') == altrove.get('id'), 'in un\'altra sezione: prima, l\'invio è incerto', bottone())
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(500)
    pg.evaluate("location.hash = '#oggi'"); w(500)
    pg.evaluate("window.__finto.remoto('UPDATE', window.__finto.docs().find(r => r.coll === 'ordini' && r.id === %s))" % json.dumps(altrove['id'])); w(500)
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(altrove['id'])); w(500)
    ok(pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0 and pg.evaluate("localStorage.getItem('gestionale-invii') || '{}'") == '{}',
       'in un\'altra sezione: l\'ordine segnato che arriva fa dimenticare l\'invio incerto, anche nella memoria del browser', pg.evaluate('JSON.stringify(ui.mag.invii)'))
    pg.evaluate("location.hash = '#magazzino'"); w(600)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and 'risposta certa' not in foglio() and bottone() == 'Manda l\'ordine', 'in un\'altra sezione: tornando nel Magazzino, il foglio è un ordine nuovo, non un «riprova»', foglio()[:200])

    # ----- Esito certo: non è partito niente; si può correggere, e il prossimo invio è un ordine nuovo (con la sua conferma) -----
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'dominio' }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    rifiutato = (postate() or [{}])[-1]
    ok(aperta() and 'dominio non è ancora verificato' in foglio() and bottone() == 'Manda l\'ordine' and not pg.evaluate("document.querySelector('#mg-q-fed').readOnly") and pg.locator('[data-act=mag-segna]').count() == 1,
       'esito certo: lo dice, le quantità restano modificabili, il pulsante torna «Manda l\'ordine»', [foglio()[:240], toast(), postate()[-2:], ordini()])
    pg.click('#mag-form [type=submit]'); w(450)
    ok(bottone().startswith('Sì, manda') and (postate() or [{}])[-1] == rifiutato, 'esito certo: il nuovo invio chiede di nuovo conferma')
    pg.click('#mag-form [type=submit]'); w(800)
    nuovo = (postate() or [{}])[-1]
    ok(not aperta() and nuovo.get('id') != rifiutato.get('id') and len(ordini()) == 1 and ordini()[0]['id'] == nuovo.get('id'), 'esito certo: il nuovo invio è un ordine con un id nuovo')

    # ----- La rete cade mentre si manda: non si sa se è partito -----
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(nuovo['id'])); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate('window.__guasto = true'); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    ok(aperta() and bottone() == 'Riprova a mandare' and 'non so se l\'email è partita' in foglio(), 'rete che cade: l\'esito è incerto e si può solo riprovare', foglio()[:200])
    pg.evaluate('window.__guasto = false')
    # nel frattempo la chiave viene tolta da un altro dispositivo: il foglio resta su «Riprova a mandare», e un tentativo che fallisce di sicuro
    # (senza chiave) non fa dimenticare che il primo potrebbe essere partito
    pg.evaluate("window.__finto.postaMetti('')"); pg.evaluate('leggiPosta(true)'); w(400)
    ok(bottone() == 'Riprova a mandare' and leggi(pg, '[data-act=mag-segna]') == 'La copia è arrivata: segna come ordinato', 'esito incerto e chiave tolta altrove: restano «Riprova a mandare» e «La copia è arrivata» (niente «segna senza mandare»)', bottone())
    dubbio_id = pg.evaluate('ui.mag.foglio.invio.id')
    pg.click('#mag-form [type=submit]'); w(700)
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate("document.querySelector('#mg-q-fed').readOnly") and 'Manca la chiave del servizio' in foglio() and pg.evaluate('ui.mag.foglio.invio.id') == dubbio_id and pg.evaluate('Object.keys(ui.mag.invii || {}).join()') == dubbio_id,
       'esito incerto, poi un tentativo senza chiave: lo dice, ma resta incerto (stesso id, quantità bloccate)', foglio()[:240])
    pg.evaluate("window.__finto.postaMetti('re_chiave_finta_di_prova_000001')"); pg.evaluate('leggiPosta(true)'); w(400)
    pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and len(ordini()) == 1 and ordini()[0]['id'] == dubbio_id, 'rete che cade: tornate rete e chiave, «Riprova a mandare» finisce l\'invio con lo stesso id')

    # ----- Mentre si manda: il pulsante è spento; un ordine segnato altrove per la stessa consegna si dice prima di mandare -----
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(ordini()[0]['id'])); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    consegna = pg.evaluate('ui.mag.foglio.consegna')
    pg.evaluate("window.__finto.remoto('INSERT', { coll: 'ordini', id: 'ord-altrove', data: { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: %s, righe: [{ articoloId: 'len', nome: 'PROVA Lenzuolo', q: 1 }], stato: 'inviato' } })" % json.dumps(consegna)); w(500)
    quante = len(postate())
    pg.click('#mag-form [type=submit]'); w(450)
    ok(aperta() and 'c\'è già un ordine' in toast() and len(postate()) == quante, 'un ordine per la stessa consegna segnato altrove: lo dice prima di mandare', toast())
    pg.click('#mag-form [type=submit]'); w(450)
    pg.evaluate('window.__postaAttesa = 900'); pg.click('#mag-form [type=submit]'); w(250)
    ok(bottone() == 'Invio in corso…' and pg.evaluate("document.querySelector('#mag-form [type=submit]').disabled"), 'mentre l\'email parte il pulsante dice «Invio in corso…» ed è spento', bottone())
    w(1200); pg.evaluate('window.__postaAttesa = 0')
    ok(not aperta() and len(postate()) == quante + 1, 'dopo l\'attesa l\'ordine è partito una volta sola')

    # ----- L'email parte ma la funzione non riesce a segnare l'ordine: lo segna la pagina; se non ci riesce nemmeno lei, si riprova con lo stesso id -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: true, segnato: false, a: 'ordini@lavanderia.example.com' }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    nonsegnato = (postate() or [{}])[-1]; o = ordini()
    ok(not aperta() and len(o) == 1 and o[0]['id'] == nonsegnato.get('id') and o[0]['stato'] == 'inviato' and [x['q'] for x in o[0]['righe']] == [x['q'] for x in nonsegnato['righe']], 'partita ma non segnata dalla funzione: la segna la pagina, con lo stesso id', o)
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: true, segnato: false, _guasto: true }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    nonsegnato = (postate() or [{}])[-1]
    ok(aperta() and bottone() == 'Riprova a mandare' and 'non parte un\'altra email' in foglio() and not ordini(), 'partita, ma non si riesce a segnarla da nessuna parte: il foglio resta su «Riprova a mandare»', foglio()[:220])
    pg.evaluate('window.__guasto = false'); pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and len(ordini()) == 1 and ordini()[0]['id'] == nonsegnato.get('id') and (postate() or [{}])[-1].get('id') == nonsegnato.get('id'), 'tornata la rete, «Riprova a mandare» con lo stesso id: l\'ordine viene segnato')

    # ----- Il foglio chiuso mentre l'email parte: riaprendolo si riprende lo stesso invio, mai uno nuovo -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate('window.__postaAttesa = 2500'); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(300)
    ok(bottone() == 'Invio in corso…' and pg.evaluate("document.querySelector('#mg-q-fed').readOnly") and 'Con «Manda l\'ordine» l\'email parte' in foglio(), 'mentre l\'email parte le quantità sono bloccate, e la frase dice il pulsante giusto', foglio()[-260:])
    pg.click('#mg-q-fed ~ [data-act=mag-piu]'); w(100)
    in_corso = pg.evaluate('ui.mag.foglio.invio.id')
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and bottone() == 'Invio in corso…' and pg.evaluate("document.querySelector('#mag-form [type=submit]').disabled") and pg.evaluate('ui.mag.foglio.invio.id') == in_corso and pg.evaluate("document.querySelector('#mg-q-fed').readOnly")
       and pg.locator('[data-act=mag-segna]').count() == 0 and pg.locator('[data-act=mag-lascia]').count() == 0 and 'sta partendo' in foglio() and 'risposta certa' not in foglio(),
       'foglio chiuso e riaperto mentre l\'email parte: si riprende lo stesso invio, fermo su «Invio in corso…», senza «La copia è arrivata» né «lascia perdere»', [bottone(), foglio()[:200]])
    w(2600); pg.evaluate('window.__postaAttesa = 0')
    ok(not aperta() and len(ordini()) == 1 and ordini()[0]['id'] == in_corso and len([x for x in postate() if x.get('id') == in_corso]) == 1 and 'Ordine mandato' in toast(),
       'quando arriva la risposta del primo invio, il foglio riaperto si chiude da solo: un ordine, una email', [len(ordini()), toast()])
    # la funzione non risponde mai: dopo la scadenza l'esito è incerto, con lo stesso id
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate('window.__postaScadenza = 600; window.__postaAttesa = 3000; window.__postaZitto = true'); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(1100)
    ok(aperta() and bottone() == 'Riprova a mandare' and 'non so se l\'email è partita' in foglio(), 'la funzione non risponde: dopo la scadenza l\'esito è incerto e si può riprovare', bottone())
    w(2500); pg.evaluate('window.__postaScadenza = 0; window.__postaAttesa = 0; window.__postaZitto = false')
    pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and len(ordini()) == 1, 'scaduta: «Riprova a mandare» trova l\'ordine già segnato e chiude', len(ordini()))
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500)
    # chiuso mentre parte, e la risposta è un errore certo: lo si dice lo stesso
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaAttesa = 1200; window.__postaEsiti = [{ ok: false, motivo: 'dominio' }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(200)
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(1500); pg.evaluate('window.__postaAttesa = 0')
    ok('non è partito' in toast() and 'dominio' in toast() and not ordini() and pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0, 'foglio chiuso e risposta certa (non partito): l\'avviso lo dice lo stesso', toast())

    # ----- In dubbio, la copia è arrivata: si segna con lo stesso id e le stesse righe, senza mandare -----
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'rete', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    vista = (postate() or [{}])[-1]
    ok(aperta() and 'La copia è arrivata: segna come ordinato' in leggi(pg, '[data-act=mag-segna]') and 'premi «La copia è arrivata»' in foglio(), 'in dubbio: c\'è «La copia è arrivata: segna come ordinato»', foglio()[:260])
    quante = len(postate())
    pg.click('[data-act=mag-segna]'); w(800)
    o = ordini()
    ok(not aperta() and len(postate()) == quante and len(o) == 1 and o[0]['id'] == vista.get('id') and [x['q'] for x in o[0]['righe']] == [x['q'] for x in vista['righe']] and pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0,
       '«La copia è arrivata»: l\'ordine si segna con lo stesso id e le righe partite, senza mandare niente', o)

    # ----- «Doppio»: il servizio dice che con lo stesso ordine era già partita un'email -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'servizio', daVerificare: true }, { ok: false, motivo: 'doppio', daVerificare: true }]")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800); pg.click('#mag-form [type=submit]'); w(800)
    ok(aperta() and 'era già partita un\'email' in foglio() and 'La copia è arrivata' in foglio() and bottone() == 'Riprova a mandare', '«doppio»: lo dice, e offre di segnarlo con lo stesso id', foglio()[:300])
    pg.click('[data-act=mag-segna]'); w(800)
    ok(not aperta() and len(ordini()) == 1, '«doppio»: segnato con «La copia è arrivata»')

    # ----- Le impostazioni cambiano mentre il foglio è aperto: il pulsante cambia, e un tocco sul pulsante vecchio non fa niente -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    mag = pg.evaluate("window.__finto.docs().find(r => r.coll === 'impostazioni' && r.id === 'magazzino')")
    pg.evaluate("([m]) => window.__finto.remoto('UPDATE', { ...m, data: { ...m.data, lavanderia: { ...m.data.lavanderia, contatto: '+39 333 1234567' } } })", [mag]); w(500)
    ok(aperta() and bottone() == 'Segna come ordinato' and pg.locator('#mg-apri').count() == 1, 'la lavanderia passa a WhatsApp da un altro dispositivo: il foglio aperto torna a «Segna come ordinato»', bottone())
    pg.evaluate("([m]) => window.__finto.remoto('UPDATE', m)", [mag]); w(500)
    ok(bottone() == 'Manda l\'ordine', 'e torna «Manda l\'ordine» quando l\'email della lavanderia torna')
    pg.evaluate('ui.mag.foglio.pronta = false'); quante = len(postate()); n_ord = len(ordini())
    pg.click('#mag-form [type=submit]'); w(500)
    ok(aperta() and 'impostazioni dell\'email sono cambiate' in toast() and len(postate()) == quante and len(ordini()) == n_ord and bottone() == 'Manda l\'ordine', 'un tocco su un pulsante rimasto vecchio non manda e non segna: il foglio si ridisegna e lo dice', toast())
    # un invio riuscito non fa dimenticare l'invio in dubbio di un altro ordine
    pg.evaluate("ui.mag.invii = { ...(ui.mag.invii || {}), xaltro0001: { id: 'xaltro0001', sid: 'altra', consegna: %s, aggiunta: false, righe: [], stato: 'dubbio', quando: Date.now() } }" % json.dumps(d(5)))
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and pg.evaluate('Object.keys(ui.mag.invii).join()') == 'xaltro0001', 'un invio riuscito non fa dimenticare l\'invio in dubbio di un altro ordine', pg.evaluate('Object.keys(ui.mag.invii).join()'))
    pg.evaluate('ui.mag.invii = {}')
    # senza l'avviso dal vivo, l'ordine mandato compare lo stesso subito tra quelli in arrivo
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate('window.__postaZitto = true'); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900); pg.evaluate('window.__postaZitto = false')
    ok(not aperta() and pg.locator('.mg-arrivo .mg-ord').count() == 1, 'mandato con l\'avviso dal vivo perso: compare subito tra la biancheria in arrivo')
    # la prima volta senza chiave (tolta altrove, qui non lo si sapeva ancora): il foglio torna quello di prima
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__finto.postaMetti('')")
    pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    ok(aperta() and 'Manca la chiave' in foglio() and bottone() == 'Segna come ordinato', 'manca la chiave (tolta altrove): lo dice e il foglio torna a «Segna come ordinato»', [bottone(), foglio()[:120]])
    pg.evaluate("window.__finto.postaMetti('re_chiave_finta_di_prova_000001')"); pg.evaluate('leggiPosta(true)'); w(400)
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)

    # ----- Le risposte di errore della funzione vera arrivano come errori (con il codice): 500 resta incerto, 401 è certo -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'errore', _stato: 500 }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    primo500 = (postate() or [{}])[-1].get('id')
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate('ui.mag.foglio.invio && ui.mag.foglio.invio.id') == primo500, 'un 500 della funzione (per esempio l\'accesso non verificabile): incerto, stesso id', bottone())
    pg.click('[data-act=mag-lascia]'); w(450); pg.click('[data-act=mag-lascia]'); w(500)
    ok(not aperta() and pg.evaluate('Object.keys(ui.mag.invii || {}).length') == 0 and 'lasciato perdere' in toast(), '«Non è arrivata: lascia perdere» (con conferma): l\'invio in dubbio si dimentica', toast())
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'non-autorizzato', _stato: 401 }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    ok(aperta() and bottone() == 'Manda l\'ordine' and 'accesso al gestionale è scaduto' in foglio() and 'La copia è arrivata' not in foglio() and not pg.evaluate('ui.mag.foglio.invio'), 'un 401 della funzione (accesso scaduto): certo, niente «La copia è arrivata», il prossimo invio è nuovo', foglio()[:200])
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'limite', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate("document.querySelector('#mg-q-fed').readOnly"), '«limite» con «da verificare» (il primo tentativo era rimasto senza risposta): resta incerto', bottone())
    pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and len(ordini()) == 1, '…e «Riprova a mandare» lo finisce')

    # ----- Il giorno di consegna proposto cambia mentre un invio è in dubbio: riaprendo si ritrova quell'invio, non se ne prepara un altro -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    prima_consegna = pg.evaluate('ui.mag.foglio.consegna')
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'rete', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    in_dubbio = pg.evaluate('ui.mag.foglio.invio.id')
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    mag = pg.evaluate("window.__finto.docs().find(r => r.coll === 'impostazioni' && r.id === 'magazzino')")
    pg.evaluate("([m]) => window.__finto.remoto('UPDATE', { ...m, data: { ...m.data, lavanderia: { ...m.data.lavanderia, anticipo: 3 } } })", [mag]); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and pg.evaluate('ui.mag.foglio.consegna') == prima_consegna and pg.evaluate('ui.mag.foglio.invio.id') == in_dubbio and 'Prima di preparare un ordine nuovo' in foglio() and bottone() == 'Riprova a mandare',
       'la proposta è passata a un altro giorno: il foglio riapre l\'invio in dubbio (il suo giorno, il suo id), non un ordine nuovo', [pg.evaluate('ui.mag.foglio.consegna'), prima_consegna, foglio()[:200]])
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    # il giorno di consegna dell'invio in dubbio è passato: non si può più riprovare; si segna (la copia c'è) o si lascia perdere
    pg.evaluate("ui.mag.invii[%s].consegna = %s" % (json.dumps(in_dubbio), json.dumps(d(-1))))
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and pg.evaluate("document.querySelector('#mag-form [type=submit]').disabled") and 'giorno di consegna di questo invio è passato' in foglio() and pg.locator('[data-act=mag-lascia]').count() == 1, 'giorno di consegna passato: «Riprova a mandare» è spento, e il foglio dice che cosa fare', foglio()[:220])
    quante = len(postate()); pg.evaluate('magSalva()'); w(500)
    ok(aperta() and len(postate()) == quante and 'giorno di consegna di questo invio è passato' in toast(), 'giorno di consegna passato: anche senza il pulsante (per esempio dalla tastiera) non si riprova', toast())
    pg.click('[data-act=mag-lascia]'); w(450); pg.click('[data-act=mag-lascia]'); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(aperta() and bottone() == 'Manda l\'ordine' and pg.evaluate('ui.mag.foglio.consegna') != prima_consegna, 'lasciato perdere: riaprendo c\'è la proposta di adesso', bottone())
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    pg.evaluate("([m]) => window.__finto.remoto('UPDATE', m)", [mag]); w(500)
    # quanto dura il ricordo: a 19 ore si riprende, a 21 ore no
    for ore, atteso in ((19, True), (21, False)):
        pg.evaluate("ui.mag.invii = { xvecchio001: { id: 'xvecchio001', sid: 'pal', consegna: %s, aggiunta: false, righe: [{ articoloId: 'len', nome: 'PROVA Lenzuolo', q: 2 }], stato: 'dubbio', quando: Date.now() - %d * 3600 * 1000 } }" % (json.dumps(pg.evaluate("G.magazzino.ordineBiancheria(magContesto().articoli, 'pal', G.todayStr(), magContesto().regole, magContesto().dati).consegna")), ore))
        pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
        ripreso = pg.evaluate('!!(ui.mag.foglio && ui.mag.foglio.invio && ui.mag.foglio.invio.id === "xvecchio001")')
        ok(ripreso == atteso, 'un invio in dubbio di %d ore fa %s' % (ore, 'si riprende' if atteso else 'non si riprende più (il servizio riconosce i doppioni per 24 ore)'), ripreso)
        pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    pg.evaluate('ui.mag.invii = {}')

    # ----- Sul computer, con il foglio scorso in fondo, l'errore si porta in vista -----
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("const b = document.querySelector('#dlg .dlg-b'); b.scrollTop = b.scrollHeight")
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'dominio' }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    ok(pg.evaluate("(() => { const a = document.querySelector('#dlg .dlg-b .avviso'), b = document.querySelector('#dlg .dlg-b'); if (!a) return false; const r = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return r.top >= q.top - 1 && r.bottom <= q.bottom + 1; })()"),
       'l\'errore scritto in cima al foglio viene portato in vista anche se il foglio era scorso in fondo')
    # chiuso mentre parte e riaperto (fermo su «Riprova a mandare»): se la risposta è che non è partito, il foglio riaperto torna normale
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaAttesa = 1500; window.__postaEsiti = [{ ok: false, motivo: 'dominio' }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(200)
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400); pg.click('.mg-ordine [data-act=mag-ordine]'); w(300)
    ok(bottone() == 'Invio in corso…', 'riaperto mentre il primo invio aspetta la risposta: «Invio in corso…»', bottone())
    w(1500); pg.evaluate('window.__postaAttesa = 0')
    ok(aperta() and bottone() == 'Manda l\'ordine' and 'dominio non è ancora verificato' in foglio() and not pg.evaluate("document.querySelector('#mg-q-fed').readOnly"), 'arriva la risposta «non partito»: il foglio riaperto torna normale e dice perché', [bottone(), foglio()[:160]])
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)

    # ----- L'aggiunta mandata per email -----
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    primo = (ordini() or [{}])[0]
    pg.evaluate("window.__finto.remoto('INSERT', { coll: 'prenotazioni', id: 'c', data: { unitaId: 'p1', arrivo: %s, partenza: %s, referente: 'PROVA Tre', adulti: 2, bambini: 0, canale: 'booking', totale: 200, stato: 'confermata', pagato: true, ospiti: [] } })" % (json.dumps(d(3)), json.dumps(d(5)))); w(600)
    pg.click('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]'); w(450)
    ok(aperta() and bottone() == 'Manda l\'aggiunta' and 'Con «Manda l\'aggiunta» l\'email parte' in foglio(), 'aggiunta: il pulsante è «Manda l\'aggiunta»', bottone())
    pg.click('#mag-form [type=submit]'); w(450)
    ok(bottone() == 'Sì, manda l\'aggiunta a PROVA Lavanderia', 'aggiunta: la conferma dice che è un\'aggiunta e a chi va', bottone())
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'servizio', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(800)
    agg = (postate() or [{}])[-1]
    ok(agg.get('aggiunta') is True and agg.get('consegna') == primo.get('consegna') and bottone() == 'Riprova a mandare', 'aggiunta: alla funzione arriva come aggiunta, per la consegna dell\'ordine già mandato', agg)
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)
    pg.click('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]'); w(450)
    ok(aperta() and pg.evaluate('ui.mag.foglio.aggiunta') is True and pg.evaluate('ui.mag.foglio.invio.id') == agg.get('id') and bottone() == 'Riprova a mandare', 'aggiunta in dubbio: riaprendo l\'aggiunta si riprende quella, con lo stesso id')
    pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and 'Aggiunta mandata' in toast() and len(ordini()) == 2 and (postate() or [{}])[-1].get('aggiunta') is True, 'aggiunta: riprovata e mandata, l\'avviso dice «Aggiunta mandata»', toast())
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'prenotazioni', id: 'c', data: {} })"); w(300)

    # ----- Invio in dubbio e, intanto, un altro ordine per lo stesso giorno (dal Mac): il foglio lo dice e chiede un secondo tocco -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'rete', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    cons = pg.evaluate('ui.mag.foglio.consegna'); x_id = pg.evaluate('ui.mag.foglio.invio.id')
    ok('L\'ordine per' in leggi(pg, '.mg-ordine') and 'senza una risposta certa' in leggi(pg, '.mg-ordine'), 'il riquadro del Magazzino ricorda l\'invio da chiarire', leggi(pg, '.mg-ordine')[:200])
    pg.evaluate("window.__finto.remoto('INSERT', { coll: 'ordini', id: 'ord-dal-mac', data: { tipo: 'biancheria', strutturaId: 'pal', creato: new Date().toISOString(), consegna: %s, righe: [{ articoloId: 'len', nome: 'PROVA Lenzuolo', q: 6 }], stato: 'inviato', posta: { id: 'altra', quando: '' } } })" % json.dumps(cons)); w(600)
    ok(aperta() and 'risulta già un altro ordine' in foglio(), 'arriva un altro ordine per lo stesso giorno: il foglio in dubbio lo dice subito', foglio()[:240])
    quante = len(postate())
    pg.click('#mag-form [type=submit]'); w(450)
    ok(len(postate()) == quante and bottone() == 'Sì, riprova lo stesso', '«Riprova a mandare» con un altro ordine per lo stesso giorno: il primo tocco chiede conferma e non manda', bottone())
    pg.click('[data-act=mag-segna]'); w(450)
    ok(aperta() and leggi(pg, '[data-act=mag-segna]') == 'Sì, segnalo lo stesso' and not pg.evaluate("!!window.__finto.docs().find(r => r.coll === 'ordini' && r.id === %s)" % json.dumps(x_id)), '«La copia è arrivata» con un altro ordine per lo stesso giorno: il primo tocco chiede conferma e non segna', leggi(pg, '[data-act=mag-segna]'))
    pg.click('[data-act=mag-lascia]'); w(450); pg.click('[data-act=mag-lascia]'); w(500)
    ok(not aperta() and len(postate()) == quante and len([o for o in ordini() if o['consegna'] == cons]) == 1, 'lasciato perdere: per quel giorno resta solo l\'ordine mandato dal Mac, e non è partito niente')

    # ----- L'invio in dubbio sopravvive a una ricarica della pagina (sull'iPhone, passando all'app Mail per cercare la copia) -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'servizio', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(800)
    ricaricato = pg.evaluate('ui.mag.foglio.invio.id')
    pg.reload(); w(1300)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(500)
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate('ui.mag.foglio.invio.id') == ricaricato and 'La copia è arrivata' in foglio(), 'dopo una ricarica della pagina l\'invio in dubbio si ritrova, con lo stesso id', [bottone(), pg.evaluate('ui.mag.foglio.invio && ui.mag.foglio.invio.id'), ricaricato])
    ok('gestionale-invii' in pg.evaluate('Object.keys(localStorage).join()') and 'PROVA Uno' not in pg.evaluate("localStorage.getItem('gestionale-invii')"), 'nella memoria del browser c\'è solo l\'invio (struttura, giorno, righe): niente dati degli ospiti')
    # dubbio, poi un tentativo che fallisce di sicuro perché le email del giorno sono finite: prima di tutto si ricorda il primo invio
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'quota' }]"); pg.click('#mag-form [type=submit]'); w(800)
    ok(aperta() and 'il primo potrebbe esserlo' in foglio() and 'Copia il messaggio»' not in leggi(pg, '#dlg .avviso') and bottone() == 'Riprova a mandare', 'in dubbio, poi «email del giorno finite»: dice che il primo potrebbe essere partito e non consiglia di mandarlo a mano', leggi(pg, '#dlg .avviso'))
    pg.click('#mag-form [type=submit]'); w(900)
    ok(not aperta() and len(ordini()) == 1 and ordini()[0]['id'] == ricaricato, '…e alla fine «Riprova a mandare» lo finisce con lo stesso id')

    # ----- Un'aggiunta: i testi sono al femminile -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(900)
    pg.evaluate("window.__finto.remoto('INSERT', { coll: 'prenotazioni', id: 'c', data: { unitaId: 'p1', arrivo: %s, partenza: %s, referente: 'PROVA Tre', adulti: 2, bambini: 0, canale: 'booking', totale: 200, stato: 'confermata', pagato: true, ospiti: [] } })" % (json.dumps(d(3)), json.dumps(d(5)))); w(600)
    pg.click('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]'); w(450)
    pg.evaluate("window.__postaAttesa = 1200; window.__postaEsiti = [{ ok: false, motivo: 'rete', daVerificare: true }]"); pg.click('#mag-form [type=submit]'); w(450); pg.click('#mag-form [type=submit]'); w(200)
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(1500); pg.evaluate('window.__postaAttesa = 0')
    ok('Non so se l\'aggiunta per' in toast() and 'è partita' in toast() and 'è partito' not in toast(), 'aggiunta incerta a foglio chiuso: l\'avviso è al femminile', toast())
    pg.click('.mg-ordine [data-act=mag-ordine][data-v=aggiunta]'); w(450)
    ok('partita senza una risposta certa' in foglio() and 'partito senza' not in foglio(), 'il foglio dell\'aggiunta in dubbio è al femminile', foglio()[:300])
    pg.click('[data-act=mag-segna]'); w(700)
    ok(not aperta() and 'Segnata come aggiunta' in toast(), '«La copia è arrivata» per un\'aggiunta: «Segnata come aggiunta»', toast())
    pg.evaluate("window.__finto.remoto('DELETE', { coll: 'prenotazioni', id: 'c', data: {} })"); w(300)

    # ----- Le impostazioni cambiate senza avviso dal vivo: tornando sull'app (caricaTutto) il foglio aperto cambia pulsante -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    mag = pg.evaluate("window.__finto.docs().find(r => r.coll === 'impostazioni' && r.id === 'magazzino')")
    pg.evaluate("([m]) => window.__finto.zitto({ ...m, data: { ...m.data, lavanderia: { ...m.data.lavanderia, contatto: '+39 333 1234567' } } })", [mag]); w(200)
    ok(bottone() == 'Manda l\'ordine', 'il cambio non è ancora arrivato: il pulsante è quello di prima')
    pg.evaluate('caricaTutto(false)'); w(700)
    ok(bottone() == 'Segna come ordinato', 'rilette tutte le schede (come tornando sull\'app), il foglio aperto cambia pulsante', bottone())
    pg.evaluate("([m]) => window.__finto.remoto('UPDATE', m)", [mag]); w(500)
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)

    # ----- «Segna come ordinato senza mandare»: per chi l'ha già mandato in un altro modo -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    w(500); pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    quante = len(postate())
    pg.click('[data-act=mag-segna]'); w(800)
    ok(not aperta() and len(postate()) == quante and len(ordini()) == 1 and 'posta' not in ordini()[0], '«segna come ordinato senza mandare»: segnato, nessuna email', ordini())

    # ----- Senza chiave il foglio torna quello di prima, con un suggerimento -----
    for r in ordini(): pg.evaluate("window.__finto.remoto('DELETE', { coll: 'ordini', id: %s, data: {} })" % json.dumps(r['id']))
    pg.evaluate("window.__finto.postaMetti('')"); pg.evaluate('leggiPosta(true)'); w(500)
    pg.click('.mg-ordine [data-act=mag-ordine]'); w(450)
    ok(bottone() == 'Segna come ordinato' and pg.locator('#mg-apri').count() == 1 and 'collega l\'email nelle Impostazioni' in foglio() and pg.locator('[data-act=mag-segna]').count() == 0, 'senza chiave: il foglio di prima (scrivi l\'email, segna come ordinato) con il suggerimento di collegarla', foglio()[-300:])
    # la chiave arriva da un altro dispositivo mentre il foglio è aperto: il pulsante cambia, le quantità scritte restano
    pg.fill('#mg-q-fed', '9'); pg.dispatch_event('#mg-q-fed', 'input')
    pg.evaluate("window.__finto.postaMetti('re_chiave_finta_di_prova_000002')"); pg.evaluate('leggiPosta(true)'); w(500)
    ok(bottone() == 'Manda l\'ordine' and pg.input_value('#mg-q-fed') == '9', 'la chiave scritta altrove: il foglio aperto passa a «Manda l\'ordine» senza perdere le quantità scritte', bottone())
    pg.click('#mag-form [data-act=dlg-chiudi] >> nth=-1'); w(400)

    # ----- Impostazioni: togliere la chiave -----
    pg.goto(app_url + '#impostazioni'); w(900)
    pg.click('[data-act=posta-togli]'); w(450)
    ok(pg.evaluate('window.__finto.postaChiave()') != '' and 'Conferma' in leggi(pg, '[data-act=posta-togli]'), 'togli la chiave: il primo tocco chiede conferma')
    pg.click('[data-act=posta-togli]'); w(700)
    ok(pg.evaluate('window.__finto.postaChiave()') == '' and 'Da collegare' in carta() and 'Chiave tolta' in toast(), 'togli la chiave: tolta, il riquadro torna «Da collegare»', toast())
    # la lavanderia con WhatsApp: le email non hanno a chi andare, e il riquadro lo dice
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'impostazioni', id: 'magazzino', data: { lavanderia: { nome: 'PROVA Lavanderia', contatto: '+39 333 1234567', giorni: [], anticipo: 0 } } })"); w(500)
    ok('Manca l\'email della lavanderia' in carta(), 'lavanderia con il solo numero WhatsApp: il riquadro dice che manca la sua email', carta()[:400])
    ok(pg.evaluate("getComputedStyle(document.querySelector('#posta .mg-avv a')).color") == pg.evaluate("(() => { const s = document.createElement('span'); s.style.color = 'var(--accent)'; document.body.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; })()"),
       'il link «Vai al Magazzino» ha il colore dell\'app, non quello di serie del browser')
    # la prova con la lavanderia senza email: non dice «è tutto pronto»
    pg.evaluate("window.__finto.postaMetti('re_chiave_finta_di_prova_000001')"); pg.evaluate('leggiPosta(true)'); w(400)
    pg.click('[data-act=posta-prova]'); w(600)
    ok('Email di prova mandata' in carta() and 'manca solo l\'email della lavanderia' in carta() and 'è tutto pronto' not in carta(), 'prova riuscita ma senza l\'email della lavanderia: lo dice, invece di «è tutto pronto»', carta()[-300:])
    # l'indirizzo degli esempi di Resend: lo si segnala sotto il campo e nella prova, e il riquadro non dice «Pronta»
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'impostazioni', id: 'magazzino', data: { lavanderia: { nome: 'PROVA Lavanderia', contatto: 'ordini@lavanderia.example.com', giorni: [], anticipo: 0 } } })"); w(400)
    scrivi('#posta-mittente', 'onboarding@resend.dev')
    ok('indirizzo degli esempi di Resend' in carta() and 'Da completare' in carta() and 'Pronta' not in carta() and not pg.evaluate('postaPronta()'), 'mittente con l\'indirizzo degli esempi di Resend: il riquadro lo segnala, dice «Da completare», e l\'ordine non parte per email', carta()[:120])
    pg.click('[data-act=posta-prova]'); w(600)
    ok('gli ordini non arriverebbero alla lavanderia' in carta() and 'è tutto pronto' not in carta(), 'la prova da quell\'indirizzo non dice «è tutto pronto»')
    scrivi('#posta-mittente', 'ordini@ordini.example.com')
    # il nome che vede la lavanderia è facoltativo: si può svuotare
    scrivi('#posta-nome', '')
    ok((doc('impostazioni', 'posta') or {}).get('nome') == '' and 'non può essere vuoto' not in toast(), 'il nome che vede la lavanderia si può svuotare (vale quello di partenza)', doc('impostazioni', 'posta'))
    pg.evaluate("window.__finto.remoto('UPDATE', { coll: 'impostazioni', id: 'magazzino', data: { lavanderia: { nome: 'PROVA Lavanderia', contatto: '+39 333 1234567', giorni: [], anticipo: 0 } } })"); w(400)
    # la prova senza una risposta certa: non promette niente, dice di guardare nella posta
    pg.evaluate("window.__postaEsiti = [{ ok: false, motivo: 'errore', _stato: 500 }]"); pg.click('[data-act=posta-prova]'); w(600)
    ok('Non so se la prova è partita' in carta() and 'Riprova a mandare' not in carta(), 'una prova senza risposta certa: «Non so se la prova è partita», senza i pulsanti degli ordini', carta()[-300:])
    # una chiave incollata con un carattere invisibile non si salva
    chiamate_prima = len([x for x in chiamate() if x == 'rpc:posta_salva'])
    pg.click('#posta-chiave'); pg.fill('#posta-chiave', 're_chiave_finta_di_prova_000009\u200b'); pg.click('[data-act=posta-salva]'); w(400)
    ok('non sembra una chiave completa' in toast() and len([x for x in chiamate() if x == 'rpc:posta_salva']) == chiamate_prima, 'una chiave con un carattere invisibile non si salva, e lo dice', toast())
    pg.fill('#posta-chiave', '')
    pg.evaluate("window.__finto.postaMetti('')"); pg.evaluate('leggiPosta(true)'); w(300)
    # uscendo dalle Impostazioni una chiave scritta e non salvata si dimentica
    pg.click('#posta-chiave'); pg.fill('#posta-chiave', 're_non_salvata_00000000000001'); pg.dispatch_event('#posta-chiave', 'input')
    pg.goto(app_url + '#oggi'); w(400); pg.goto(app_url + '#impostazioni'); w(600)
    ok(pg.input_value('#posta-chiave') == '', 'una chiave scritta e non salvata non resta nella pagina dopo aver cambiato sezione')

    # ----- Sul telefono -----
    tel = nuova_pagina(b, E, 390, 844, prima=(dentro, finto_supabase(righe, d(20), d(22))))
    tel.goto(app_url + '#impostazioni'); tel.wait_for_timeout(1100)
    tel.evaluate("window.__finto.postaMetti('re_chiave_finta_di_prova_000003')"); tel.evaluate("window.__finto.remoto('UPDATE', { coll: 'impostazioni', id: 'posta', data: { mittente: 'ordini@ordini.example.com', risposte: 'titolare@example.com' } })"); tel.evaluate('leggiPosta(true)'); tel.wait_for_timeout(500)
    tel.locator('#posta').scroll_into_view_if_needed(); tel.wait_for_timeout(200)
    ok(tel.evaluate("document.documentElement.scrollWidth <= innerWidth") and 'Pronta' in ' '.join(leggi(tel, '#posta').split()), 'telefono: il riquadro sta nella larghezza dello schermo')
    tel.screenshot(path=str(ESITI / 'posta-impostazioni-tel.png'))
    tel.goto(app_url + '#magazzino'); tel.wait_for_timeout(900)
    tel.click('.mg-ordine [data-act=mag-ordine]'); tel.wait_for_timeout(600)
    ok(leggi(tel, '#mag-form [type=submit]') == 'Manda l\'ordine' and tel.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'telefono: il foglio dell\'ordine con «Manda l\'ordine» sta nello schermo')
    tel.screenshot(path=str(ESITI / 'posta-ordine-tel.png'))
    tel.click('#mag-form [type=submit]'); tel.wait_for_timeout(300)
    ok(leggi(tel, '#mag-form [type=submit]') == 'Sì, manda' and tel.evaluate("document.querySelector('#mag-form [type=submit]').getBoundingClientRect().right <= innerWidth"), 'telefono: la conferma è corta e sta nello schermo', leggi(tel, '#mag-form [type=submit]'))
    tel.screenshot(path=str(ESITI / 'posta-conferma-tel.png'))
    tel.close()
    E.chiudi()
