# Gestionale affitti

App privata per gestire alloggi in affitto breve: planning, prenotazioni, pulizie, risposte agli ospiti in cinque lingue, schedine per Alloggiati Web, prezzi consigliati notte per notte e tassa di soggiorno. Legge da sola i calendari di Booking e Airbnb.

Questo archivio contiene solo il programma. I dati (prenotazioni, ospiti, impostazioni) stanno in un database separato e si vedono solo dopo l'accesso con email e password, da un indirizzo abilitato.

## Com'è fatto

- **L'app** è una pagina sola, senza framework. I sorgenti stanno in `src/`; `build.py` li unisce in `docs/index.html`, che GitHub Pages pubblica, e ne ricava `docs/risposte.html`: la stessa app aperta solo sulle risposte agli ospiti.
- **I dati** stanno su Supabase: una tabella, regole di accesso per riga, aggiornamenti dal vivo tra i dispositivi.
- **I portali** li legge una funzione sul server, ogni 15 minuti.

## Lavorarci

```
python3 build.py     costruisce docs/
./prove.sh           costruisce e lancia tutte le prove
```

Servono Python 3 e Node. Per le prove nel browser serve anche Playwright con Chrome o Chromium.

Le istruzioni complete, con le regole da rispettare, sono in [CLAUDE.md](CLAUDE.md).
