#!/bin/sh
# Costruisce l'app e lancia tutte le prove. Esce con errore se anche una sola fallisce.
#   ./prove.sh                  tutto
#   ./prove.sh --senza-browser  solo le prove veloci (niente Playwright): sono quelle che girano su GitHub
cd "$(dirname "$0")" || exit 1
esito=0
prova() {   # prova "titolo" comando...   mostra solo i controlli falliti e la riga finale
  echo "== $1"; shift
  "$@" > /tmp/prova.$$ 2>&1 || esito=1
  grep -E "^FAIL|ERRORI JS: \[|Traceback|Error:" /tmp/prova.$$
  tail -1 /tmp/prova.$$
  rm -f /tmp/prova.$$
}

prova "Costruzione di docs/" python3 build.py
prova "Logica: date, prezzi, tassa di soggiorno, schedine, calendari" node test/logica.test.js
prova "Magazzino: i conti rifatti a mano su duemila casi generati" node test/magazzino-casi.test.js
prova "Funzione del server che legge Booking e Airbnb" node test/funzione.test.js
prova "Funzione del server che riceve i dati degli ospiti (check-in online)" node test/checkin.test.js
prova "Funzione del server che invia le schedine ad Alloggiati Web" node test/alloggiati.test.js
prova "Funzione del server dell'assistente per gli ospiti (servizio finto)" node test/assistente.test.js
prova "Copie della logica allineate tra app e server" node test/allineamento.test.js
if [ "$1" = "--senza-browser" ]; then
  echo "== Prove nel browser: saltate (--senza-browser)"
elif python3 -c "import playwright" 2>/dev/null; then
  prova "Flussi dell'app nel browser (senza database)" python3 test/flussi.py
  prova "Accesso e dati condivisi (finto database)" python3 test/accesso.py
  prova "Check-in online degli ospiti e invio alla Polizia (tutto finto)" python3 test/checkin.py
  prova "Assistente per gli ospiti: la chat e il gestionale (tutto finto)" python3 test/assistente.py
else
  echo "== Prove nel browser: NON ESEGUITE, manca Playwright (pip install playwright && playwright install chromium)"
  esito=1
fi
echo
[ $esito -eq 0 ] && echo "TUTTE LE PROVE SUPERATE" || echo "QUALCOSA NON VA: guarda sopra"
exit $esito
