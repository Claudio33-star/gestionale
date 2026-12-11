#!/bin/sh
# Costruisce l'app e lancia tutte le prove. Esce con errore se anche una sola fallisce.
#   ./prove.sh                  tutto
#   ./prove.sh --senza-browser  solo le prove veloci (niente Playwright): sono quelle che girano su GitHub
# Due prove hanno bisogno di un programma in più e, dove manca, vengono saltate (lo dice la loro riga):
#   le migrazioni del database vogliono PostgreSQL; le funzioni dell'assistente e delle email nel motore del server vogliono Deno
#   (per averlo senza installarlo nel sistema: npm install --prefix /tmp/deno deno, poi DENO=/tmp/deno/node_modules/.bin/deno ./prove.sh)
cd "$(dirname "$0")" || exit 1
esito=0; saltate=0
prova() {   # prova "titolo" comando...   mostra solo i controlli falliti e la riga finale
  echo "== $1"; shift
  "$@" > /tmp/prova.$$ 2>&1 || esito=1
  grep -E "^FAIL|ERRORI JS: \[|Traceback|Error:" /tmp/prova.$$
  tail -1 /tmp/prova.$$
  rm -f /tmp/prova.$$
}

facoltativa() {   # come prova, ma per quello che ha bisogno di un programma in più: se manca (uscita 2) la prova è saltata e non conta come errore
  echo "== $1"; shift
  "$@" > /tmp/prova.$$ 2>&1; e=$?
  [ $e -ne 0 ] && [ $e -ne 2 ] && esito=1
  [ $e -eq 2 ] && saltate=$((saltate+1))
  grep -E "^NO |^ERROR" /tmp/prova.$$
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
prova "Funzione del server che manda l'ordine alla lavanderia per email (servizio finto)" node test/posta.test.js
prova "Copie della logica allineate tra app e server" node test/allineamento.test.js
facoltativa "Migrazioni del database su un database locale e vuoto (serve PostgreSQL)" sh test/migrazioni.sh
facoltativa "Funzione dell'assistente nel motore del server, con le librerie vere (serve Deno)" node test/assistente-deno.cjs
facoltativa "Funzione che manda l'ordine per email nel motore del server, con la libreria vera (serve Deno)" node test/posta-deno.cjs
if [ "$1" = "--senza-browser" ]; then
  echo "== Prove nel browser: saltate (--senza-browser)"
elif python3 -c "import playwright" 2>/dev/null; then
  prova "Flussi dell'app nel browser (senza database)" python3 test/flussi.py
  prova "Accesso e dati condivisi (finto database)" python3 test/accesso.py
  prova "Check-in online degli ospiti e invio alla Polizia (tutto finto)" python3 test/checkin.py
  prova "Assistente per gli ospiti: la chat e il gestionale (tutto finto)" python3 test/assistente.py
  prova "Email per gli ordini: le Impostazioni e «Manda l'ordine» (tutto finto)" python3 test/posta.py
else
  echo "== Prove nel browser: NON ESEGUITE, manca Playwright (pip install playwright && playwright install chromium)"
  esito=1
fi
echo
[ $saltate -gt 0 ] && echo "Prove saltate perché manca un programma: $saltate (vedi sopra)"
[ $esito -eq 0 ] && echo "TUTTE LE PROVE SUPERATE" || echo "QUALCOSA NON VA: guarda sopra"
exit $esito
