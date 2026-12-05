"""Attrezzi comuni alle prove che aprono l'app in un browser vero (Playwright)."""
import functools, http.server, os, pathlib, shutil, socketserver, sys, threading

RADICE = pathlib.Path(__file__).resolve().parent.parent
DOCS = RADICE / 'docs'
ESITI = RADICE / 'test' / 'esiti'   # schermate prodotte dalle prove: non vanno nell'archivio


def servi(cartella=DOCS):
    """Serve la cartella con un piccolo server locale, come fa il sito vero. Restituisce l'indirizzo della pagina."""
    class Muto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Muto, directory=str(cartella)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return 'http://127.0.0.1:%d/index.html' % srv.server_address[1]


def apri_browser(p):
    """Avvia il browser: quello indicato in CHROME, poi Chrome o Chromium di sistema, infine quello di Playwright."""
    candidati = [os.environ.get('CHROME'), '/usr/bin/google-chrome', shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('chromium-browser')]
    for c in candidati:
        if c and os.path.exists(c):
            return p.chromium.launch(executable_path=c, args=['--no-sandbox'])
    return p.chromium.launch(args=['--no-sandbox'])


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


class Esito:
    """Raccoglie i controlli e stampa il riepilogo. L'ultima riga è sempre 'ESITO: TUTTO OK' oppure 'ESITO: n FALLITI'."""
    def __init__(self):
        self.esiti, self.errori = [], []

    def ok(self, condizione, testo, extra=''):
        self.esiti.append(bool(condizione))
        print(('ok   ' if condizione else 'FAIL ') + testo + (' -> ' + str(extra) if extra != '' else ''))

    def ascolta(self, pagina):
        """Registra gli errori JavaScript della pagina (non quelli di rete verso siti esterni, assenti nelle prove)."""
        rumore = ('fonts.g', 'ERR_', 'jsdelivr')
        pagina.on('console', lambda m: self.errori.append(m.text) if m.type == 'error' and not any(r in m.text for r in rumore) else None)
        pagina.on('pageerror', lambda e: self.errori.append('PAGEERROR ' + str(e)))

    def chiudi(self):
        print('ERRORI JS:', self.errori if self.errori else 'nessuno')
        bene = all(self.esiti) and not self.errori
        print('ESITO:', 'TUTTO OK' if bene else '%d FALLITI' % (self.esiti.count(False) + (1 if self.errori else 0)))
        sys.exit(0 if bene else 1)
