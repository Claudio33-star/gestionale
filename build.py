#!/usr/bin/env python3
"""Costruisce l'app: unisce i file di src/ in una pagina sola e la mette in docs/, insieme alla pagina per gli ospiti (src/ospiti/).

Uso:  python3 build.py            costruisce docs/
      python3 build.py --verifica  non scrive niente: dice solo se docs/ è allineata ai sorgenti

docs/ è la cartella che GitHub Pages pubblica. Non si modifica a mano: si modifica src/ e si ricostruisce.
"""
import json, pathlib, shutil, sys

RADICE = pathlib.Path(__file__).resolve().parent
SRC, DOCS = RADICE / 'src', RADICE / 'docs'


def pagina():
    """La pagina completa, come testo."""
    conf = json.loads((RADICE / 'config.json').read_text(encoding='utf-8'))
    url, chiave = conf['url'].rstrip('/'), conf['key']
    # Nel sito può stare solo la chiave pubblica di Supabase. Una chiave segreta qui sarebbe visibile a tutti.
    if not chiave.startswith('sb_publishable_'):
        sys.exit('config.json: "key" deve essere la chiave pubblica (sb_publishable_...), mai una chiave segreta.')
    if not url.startswith('https://'):
        sys.exit('config.json: "url" deve cominciare con https://')
    leggi = lambda p: (SRC / p).read_text(encoding='utf-8')
    moduli = sorted(p.name for p in (SRC / 'js').glob('*.js'))
    assert moduli[0] == '00-logica.js', 'manca src/js/00-logica.js'
    # 00-logica.js va in un blocco suo (le prove lo leggono da lì); gli altri, in ordine di nome, formano l'app.
    app = ''.join(leggi('js/' + m) for m in moduli[1:])
    testo = leggi('pagina.html')
    for segno, valore in (('{{STILE}}', leggi('stile.css')), ('{{LOGICA}}', leggi('js/00-logica.js')), ('{{APP}}', app)):
        assert testo.count(segno) == 1, 'in pagina.html il segnaposto %s deve comparire una volta sola' % segno
        testo = testo.replace(segno, valore)
    testo = (testo.replace('%%SUPABASE_HOST%%', url[len('https://'):])
                  .replace('%%SUPABASE_URL%%', url).replace('%%SUPABASE_KEY%%', chiave))
    assert '%%SUPABASE' not in testo and '{{STILE}}' not in testo
    return testo


def pagina_risposte(testo):
    """La stessa app aperta da sola come assistente per le risposte: cambia solo l'intestazione (titolo, icona, nome sulla schermata Home)."""
    cambi = [('<title>Gestionale affitti</title>', '<title>Risposte agli ospiti</title>'),
             ('<meta name="apple-mobile-web-app-title" content="Gestionale">', '<meta name="apple-mobile-web-app-title" content="Risposte">'),
             ('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="risposte.webmanifest">'),
             ('<link rel="icon" type="image/png" sizes="192x192" href="icona-192.png">', '<link rel="icon" type="image/png" sizes="192x192" href="risposte-192.png">'),
             ('<link rel="apple-touch-icon" href="icona-180.png">', '<link rel="apple-touch-icon" href="risposte-180.png">')]
    for vecchio, nuovo in cambi:
        assert testo.count(vecchio) == 1, "nell'intestazione della pagina manca o è doppio: %s" % vecchio
        testo = testo.replace(vecchio, nuovo)
    return testo


def pagina_ospiti():
    """La pagina pubblica per gli ospiti (check-in online): un file solo, con la logica del gestionale e i suoi script.

    Non contiene dati: si apre con il link di una prenotazione e parla solo con la funzione "checkin" del server."""
    conf = json.loads((RADICE / 'config.json').read_text(encoding='utf-8'))
    url, chiave = conf['url'].rstrip('/'), conf['key']
    assert chiave.startswith('sb_publishable_') and url.startswith('https://')
    cartella = SRC / 'ospiti'
    leggi = lambda p: (cartella / p).read_text(encoding='utf-8')
    app = ''.join(leggi('js/' + m) for m in sorted(p.name for p in (cartella / 'js').glob('*.js')))
    testo = leggi('pagina.html')
    for segno, valore in (('{{STILE}}', leggi('stile.css')), ('{{LOGICA}}', (SRC / 'js' / '00-logica.js').read_text(encoding='utf-8')), ('{{APP}}', app)):
        assert testo.count(segno) == 1, 'in ospiti/pagina.html il segnaposto %s deve comparire una volta sola' % segno
        testo = testo.replace(segno, valore)
    testo = (testo.replace('%%SUPABASE_HOST%%', url[len('https://'):])
                  .replace('%%SUPABASE_URL%%', url).replace('%%SUPABASE_KEY%%', chiave))
    assert '%%SUPABASE' not in testo and '{{' not in testo.split('<script id="logica">')[0]
    return testo


def pagina_chat():
    """La pagina pubblica della chat con l'assistente: un file solo, con i suoi testi e il suo script.

    Non contiene dati: si apre con il link di una struttura e parla solo con la funzione "assistente" del server."""
    conf = json.loads((RADICE / 'config.json').read_text(encoding='utf-8'))
    url, chiave = conf['url'].rstrip('/'), conf['key']
    assert chiave.startswith('sb_publishable_') and url.startswith('https://')
    cartella = SRC / 'chat'
    leggi = lambda p: (cartella / p).read_text(encoding='utf-8')
    app = ''.join(leggi('js/' + m) for m in sorted(p.name for p in (cartella / 'js').glob('*.js')))
    testo = leggi('pagina.html')
    for segno, valore in (('{{STILE}}', leggi('stile.css')), ('{{APP}}', app)):
        assert testo.count(segno) == 1, 'in chat/pagina.html il segnaposto %s deve comparire una volta sola' % segno
        testo = testo.replace(segno, valore)
    testo = (testo.replace('%%SUPABASE_HOST%%', url[len('https://'):])
                  .replace('%%SUPABASE_URL%%', url).replace('%%SUPABASE_KEY%%', chiave))
    assert '%%SUPABASE' not in testo and '{{' not in testo
    return testo


def file_previsti():
    """Tutti i file di docs/ con il loro contenuto: le pagine più i file di contorno copiati così come sono."""
    testo = pagina()
    previsti = {'index.html': testo.encode('utf-8'), 'risposte.html': pagina_risposte(testo).encode('utf-8'), 'checkin.html': pagina_ospiti().encode('utf-8'), 'chat.html': pagina_chat().encode('utf-8')}
    for f in sorted((SRC / 'statici').iterdir()):
        if f.is_file():
            previsti[f.name] = f.read_bytes()
    return previsti


def main():
    previsti = file_previsti()
    attuali = {f.name: f.read_bytes() for f in DOCS.iterdir() if f.is_file()} if DOCS.is_dir() else {}
    if '--verifica' in sys.argv:
        diversi = sorted(n for n in set(previsti) | set(attuali) if previsti.get(n) != attuali.get(n))
        if diversi:
            sys.exit('docs/ non è allineata ai sorgenti (%s): esegui python3 build.py' % ', '.join(diversi))
        print('docs/ è allineata ai sorgenti')
        return
    if DOCS.is_dir():
        shutil.rmtree(DOCS)
    DOCS.mkdir()
    for nome, dati in previsti.items():
        (DOCS / nome).write_bytes(dati)
    print('docs/ costruita: %d file, index.html %d byte' % (len(previsti), len(previsti['index.html'])))


if __name__ == '__main__':
    main()
