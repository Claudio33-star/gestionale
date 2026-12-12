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
        pg.fill(sel, v); pg.dispatch_event(sel, 'change'); w(250)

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
    ok(aperta() and bottone() == 'Riprova a mandare' and pg.evaluate('ui.mag.foglio.invio.id') == in_corso and pg.evaluate("document.querySelector('#mg-q-fed').readOnly"), 'foglio chiuso e riaperto mentre l\'email parte: si riprende lo stesso invio, con lo stesso id', bottone())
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
    tel.close()
    E.chiudi()
