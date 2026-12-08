# Gestionale affitti: istruzioni per chi ci lavora

Questo file è per Claude Code (e per chiunque metta mano al progetto). Leggilo tutto prima di cambiare qualcosa.

## Che cos'è

Un'app web privata per gestire alloggi in affitto breve: planning, prenotazioni, pulizie, risposte agli ospiti, schedine per Alloggiati Web (gli ospiti scrivono i propri dati da soli con il check-in online e l'invio alla Polizia parte con un tocco), prezzi consigliati notte per notte e tassa di soggiorno. Legge da sola i calendari di Booking e Airbnb, ogni 15 minuti, anche con tutti i dispositivi spenti.

- **App online**: https://claudio33-star.github.io/gestionale/ (si installa con la sua icona su Mac e iPhone).
- **Assistente per le risposte**: https://claudio33-star.github.io/gestionale/risposte.html. È la stessa app aperta solo sulla sezione Risposte, con un nome e un'icona suoi.
- **Pagina per gli ospiti (check-in online)**: `https://claudio33-star.github.io/gestionale/checkin.html#<codice>`. È pubblica, ma si apre solo con il link di una prenotazione, che contiene un codice segreto.
- **È in uso con dati veri.** Quello che arriva sul ramo `main` è online in circa un minuto.
- **Questo archivio è pubblico.** Contiene solo il programma. I dati stanno nel database, dietro accesso.

## Con chi lavori

Il proprietario non è un programmatore. Con lui:

- Scrivi in italiano, breve, prima la conclusione. Spiega da zero, un passo alla volta, con parole semplici.
- Non chiedergli di rivedere codice, approvare pull request o usare un terminale. Fai tu, poi digli che cosa è cambiato nell'app, in parole sue.
- Chiedi solo le decisioni che sono davvero sue: come deve comportarsi l'app, prezzi, regole.
- Non chiedergli mai password o codici e non scriverli mai tu al posto suo.
- Tiene molto all'aspetto: scuro, curato, semplice da usare come un'app Apple. Ogni schermata nuova deve essere a quel livello, anche su telefono.

## Regole che non si rompono

1. **Niente segreti nell'archivio.** In `config.json` sta solo la chiave pubblica di Supabase (`sb_publishable_...`). Chiavi segrete, password, token: mai, nemmeno nei messaggi di commit.
2. **Niente dati veri nell'archivio né nelle prove.** Nomi di ospiti, email, telefoni, documenti, link dei calendari (contengono un codice segreto): mai. Nelle prove si usano dati di fantasia (`PROVA Uno`, `titolare@example.com`).
3. **`docs/` non si tocca a mano.** Si modifica `src/` e si ricostruisce con `python3 build.py`.
4. **Prima di pubblicare, `./prove.sh` deve finire con `TUTTE LE PROVE SUPERATE`.** Se aggiungi una funzione, aggiungi la sua prova.
5. **Il database contiene dati personali di ospiti.** Leggili solo se serve al compito, non riportarli in chat più del necessario, non copiarli in file.
6. **Senza l'ok esplicito del proprietario non si fa**: cambiare il database (migrazioni), ripubblicare la funzione del server, toccare l'elenco delle persone abilitate, cancellare dati, cambiare impostazioni di Supabase o di GitHub.
7. **Sui portali (Booking, Airbnb) non si aprono date chiuse.** Si toccano solo i prezzi, e si caricano solo dopo il suo ok.
8. **La lettura dei portali non cancella mai una prenotazione**: la segna come cancellata. E non sovrascrive una scheda che qualcuno ha modificato nel frattempo.
9. **Le credenziali di Alloggiati Web non si leggono e non si scrivono.** Le scrive il proprietario nelle Impostazioni e finiscono cifrate nel deposito del database. Non interrogare `vault.decrypted_secrets` né `vault.secrets` e non chiamare `alloggiati_credenziali`, nemmeno solo per controllare: per sapere se una struttura è collegata c'è `alloggiati_stato()`, che dà utente e data e mai password e chiave. Se il proprietario te le detta in chat non usarle: le scrive lui nell'app.
10. **Alla Polizia non arrivano mai dati di prova.** L'invio vero parte solo dal pulsante dell'app, su una prenotazione vera, premuto da chi ha visto i documenti. Per provare ci sono il finto portale delle prove e l'autoprova della funzione (vedi "Invio ad Alloggiati Web").
11. **Il link del check-in contiene un codice segreto**, come i link dei calendari: non va riportato in chat, nei file o nelle schermate.

## Com'è fatto

```
src/                    i sorgenti dell'app: si lavora qui
  pagina.html           lo scheletro della pagina (intestazione, regole di sicurezza CSP, struttura, schermata di accesso)
  stile.css             tutto lo stile
  js/00-logica.js       logica pura, senza interfaccia: date, conflitti, prezzi, tassa, schedine, calendari, risposte agli ospiti (oggetto G)
  js/10-stato.js        costanti, icone, stato (S), stato dell'interfaccia (ui), piccoli aiuti ($, esc, toast)
  js/20-archivio.js     lettura e scrittura dei dati su Supabase (caricaTutto, salva, elimina, aggiornamenti dal vivo)
  js/30-accesso.js      accesso con email e password, registrazione, password dimenticata, uscita
  js/40-portali.js      stato della lettura di Booking e Airbnb e pulsante "Leggi i portali adesso"
  js/45-avvio.js        avvio dell'app (avvia)
  js/50-interfaccia.js  disegno della pagina (render), navigazione, numero di versione (VERSIONE)
  js/60..66-*.js        una sezione per file: Oggi, Planning, Prenotazioni, Pulizie, Schedine, Prezzi, Impostazioni
  js/67-risposte.js     la sezione Risposte: messaggio dell'ospite, risposta pronta, informazioni per gli ospiti
  js/68-checkin.js      check-in online e invio alla Polizia: link e invito per gli ospiti, pulsante di invio, collegamento con Alloggiati Web
  js/70-scheda.js       la scheda di una prenotazione (finestra con ospiti, importi, date)
  js/80-azioni.js       tutti i clic e gli eventi, scelta dell'aspetto, partenza
  statici/              file copiati così come sono: icone, manifest, sw.js (memoria per aprirsi subito), manifest e icone dell'assistente (risposte*)
  ospiti/               la pagina pubblica per gli ospiti (check-in online): pagina.html, stile.css, js/10-paesi.js (i paesi), js/20-testi.js (i testi in cinque lingue), js/30-pagina.js
docs/                   l'app costruita (index.html e risposte.html) e la pagina per gli ospiti (checkin.html): è quello che GitHub Pages pubblica. Si rigenera, non si modifica
config.json             indirizzo e chiave pubblica del database
build.py                unisce src/ in docs/index.html, ne ricava docs/risposte.html e costruisce docs/checkin.html da src/ospiti/
prove.sh                costruisce e lancia tutte le prove
test/                   le prove
supabase/migrations/    la struttura del database, nell'ordine in cui è stata applicata
supabase/functions/     le funzioni del server: sync-portali (legge Booking e Airbnb), checkin (riceve i dati degli ospiti), alloggiati (invia le schedine alla Polizia)
```

I file di `src/js/` vengono uniti in ordine di nome in un unico blocco, quindi condividono le stesse variabili: non sono moduli. `00-logica.js` sta in un blocco suo, perché le prove lo leggono da solo.

L'app è una pagina sola, senza framework e senza passaggi di compilazione oltre a `build.py`. Le sezioni si scelgono con l'indirizzo (`#oggi`, `#planning`, ...). Ogni modifica ai dati passa da `salva(raccolta, id, oggetto)` o `elimina(raccolta, id)`, che aggiornano subito lo schermo e poi scrivono sul database; se la scrittura fallisce tornano indietro e avvisano.

Un aggiornamento dei dati che arriva mentre qualcuno scrive in un campo o tiene premuto un pulsante aspetta (`chiediRender`, `inSospeso`, `premuto`): la pagina si ridisegna quando si esce dal campo o si rilascia il tasto, così non si perde né quello che si stava scrivendo né il clic.

### Aspetto

- Scuro di partenza. I colori sono variabili CSS in cima a `stile.css`: i valori scuri in `:root`, quelli chiari in `:root[data-aspetto="chiaro"]`. Non usare `data-theme` né `prefers-color-scheme` per i colori: la scelta dell'utente (Scuro, Chiaro, Automatico) è gestita da `applicaTema()` in `80-azioni.js`.
- Larghezze di passaggio: 1180, 1060, 960, 820 e 640 pixel. Sotto i 640 è la versione telefono, con la barra delle sezioni in basso. Ogni novità va guardata almeno a 1360 e a 390 pixel.
- Testi in italiano semplice, senza termini tecnici. Un pulsante dice che cosa succede ("Salva prenotazione", non "Invia").
- Tutto ciò che viene dai dati passa da `esc()` prima di finire nell'HTML.

### Dati

Il database è Supabase (progetto `cgfiwegaleixldezwbyk`, Francoforte, piano gratuito). C'è una sola tabella, `public.docs`, con una riga per scheda: `coll` (raccolta), `id`, `data` (JSON), `updated_at`.

| Raccolta | Contenuto di `data` |
| --- | --- |
| `strutture` | `nome`, `ordine`, `tassa` (tassa di soggiorno, euro per persona per notte) |
| `unita` | `nome`, `strutturaId`, `ordine`, `posti`, `prezzoBase`, `prezzoMinimo`, `prezzoMassimo`, `prezziFissi` (prezzi fissati a mano: una data `AAAA-MM-GG` per chiave), `attiva`, `icalBooking`, `icalAirbnb`, `alloggiatiId` (il numero dell'alloggio su Alloggiati Web, solo per le utenze di tipo appartamenti) |
| `prenotazioni` | `unitaId`, `arrivo`, `partenza` (AAAA-MM-GG, il giorno di partenza è libero), `referente`, `telefono`, `email`, `adulti`, `bambini`, `canale` (booking, airbnb, diretto, altro), `totale`, `pagato`, `stato` (confermata, opzione, cancellata), `note`, `ospiti`, `puliziaFatta`, `schedineInviate`, `creato`, `sync`, `checkin` (il check-in online: `codice`, `creato`, e quando gli ospiti hanno compilato `compilato`, `n`, `lingua`, `gruppo`; `controllato` quando chi accoglie ha visto i documenti), `alloggiati` (l'esito dell'invio alla Polizia: `esito` ok o parziale, `inviato`, `righe`, `valide`) |
| `eventi` | periodi di prezzo: `nome`, `dal`, `al` (la prima e l'ultima notte in cui si dorme), `perc` (più o meno percento) |
| `impostazioni` | scheda `generale`: le regole dei prezzi (`mesi` (dodici percentuali), `weekendPerc`, `anticipoGiorni`, `anticipoPerc`, `ultimoGiorni`, `ultimoSconto`, `occSoglia`, `occPerc`, `livello`, `arrotonda`), `tassaMaxNotti`, `cancellaDoc`; schede `ospiti-<struttura>`: le informazioni per gli ospiti usate dalle risposte (`firma`, `telefono`, `indirizzo`, `checkinDa`, `checkinA`, `checkoutEntro`, `ingresso` (persona, autonomo), `colazione` (inclusa, no), `wifiNome`, `wifiPassword`, `parcheggioNome`, `parcheggioPrezzo`, `tassaPagamento` e `tassaAirbnb` (struttura, compresa), `bagagli`, `ztl`, `documentiFoto`, `altro`, e per l'informativa sulla privacy del check-in online `privacyTitolare` e `privacyEmail`) |
| `tabelle` | tabelle dei codici di Alloggiati Web (comuni, stati, documenti), a pezzi |
| `portali` | i prezzi letti sui portali, una scheda per unità: `booking-<unità>` con `canale`, `unitaId`, `letto` (data e ora della lettura) e `notti` (per ogni data `[prezzo, 1]` se la notte è aperta alla vendita, altrimenti `[prezzo, 0, motivo]`, con motivo `s` se è venduta su Booking e `n` se è chiusa o non prenotabile); in più `tariffa` (la tariffa letta) e `blocchi` (i periodi non prenotabili con la scritta che mostra Booking: `[dal, al, motivo, scritta]`). Li scrive chi li legge dall'area riservata; l'app li legge soltanto e guarda solo i primi due valori di ogni notte |
| `stato` | scheda `sync`: esito dell'ultima lettura dei portali, scritta dal server |

Le prenotazioni arrivate dai portali hanno `id` `ic-<canale>-<unità>-<arrivo>-<partenza>` e un campo `sync` (`canale`, `auto`, `dal`, `al`, `daCompletare`, `sparita`). Dal calendario arrivano solo le date: nome e importo si completano a mano, e finché mancano la prenotazione resta "da completare".

Un ospite (`ospiti[]`) ha i campi che servono alla schedina: `tipo` (16–20), `cognome`, `nome`, `sesso`, `nascita`, `natoItalia`, `comuneNascita`, `statoNascita`, `cittadinanza`, `docTipo`, `docNumero`, `docLuogo`. Il tracciato della riga (168 caratteri) è in `schedinaRiga`.

Le righe delle tabelle sono `codice|DESCRIZIONE|PROVINCIA`. Comuni e stati cessati hanno una quarta voce, la data di fine validità (`AAAA-MM-GG`): valgono solo per chi è nato entro quella data. Per questo nella scheda dell'ospite il comune di nascita propone per primo quello valido alla data di nascita e nasconde quelli cessati prima, la cittadinanza non propone stati cessati e il rilascio del documento li mette in fondo. Un luogo scelto è salvato come `{c, d, p}` (codice, descrizione, provincia) più `fine` se è cessato, e `schedinaRiga` rifiuta un comune o uno stato di nascita cessato prima della nascita.

### Sicurezza

- Si entra con email e password. Può registrarsi solo un indirizzo presente in `riservato.membri`, e legge o scrive solo chi ha confermato l'email ed è in quell'elenco. Lo schema `riservato` non è raggiungibile da internet.
- Senza accesso non si legge né si scrive niente: lo garantiscono le regole del database, non l'app.
- La pagina può parlare solo con il proprio sito e con il database (regole CSP in `pagina.html`). Se aggiungi un servizio esterno devi aggiornare la CSP e l'elenco in `statici/sw.js`: pensaci due volte.
- La libreria di Supabase è caricata con un controllo di integrità: se cambi versione, aggiorna anche l'impronta.
- La pagina per gli ospiti è pubblica e non ha accesso: può solo consegnare dati alla prenotazione di cui ha il codice. Non può leggere niente di quello che c'è nel database, nemmeno quello che ha appena scritto.
- Le funzioni `checkin` e `alloggiati` sono pubblicate con il controllo JWT spento perché si autorizzano da sole: la prima con il codice della prenotazione, la seconda accetta solo una persona abilitata che ha fatto l'accesso.
- Utente, password e chiave di Alloggiati Web stanno cifrati nel deposito del database (`vault`): li legge solo la funzione `alloggiati`, al momento dell'invio (regola 9).

### Lettura di Booking e Airbnb

La fa la funzione `sync-portali` sul server, chiamata ogni 15 minuti dal database (`pg_cron`, lavoro `leggi-portali`) oppure dal pulsante nell'app. Si autorizza da sola: accetta il timer (con un segreto che vive solo nel database) o una persona abilitata che ha fatto l'accesso. Per questo è pubblicata con il controllo JWT spento.

Che cosa dice davvero il calendario di Booking (visto il 6 dicembre 2026 confrontandolo con l'elenco delle prenotazioni): non una riga per prenotazione, ma i periodi occupati. Le prenotazioni attaccate una all'altra diventano un blocco solo, le date chiuse a mano compaiono come blocchi uguali agli altri, e ogni giorno le notti passate spariscono dal blocco in corso. Le notti vendute su Airbnb e importate in Booking invece non compaiono. Nell'area riservata di Booking le camere si chiamano: camera azzurra (`pal-1`), Camera Egle (`pal-2`), camera giardino (`pal-3`), Camera fronte strada (`pal-4`).

Per questo `pianoSync` ragiona per notti e non per blocchi:

- crea una scheda solo per le notti occupate che nessuna prenotazione dell'unità copre, di qualunque canale: se a un blocco si attacca una prenotazione nuova, nasce una scheda solo per le notti nuove;
- annulla una prenotazione arrivata dal portale solo se deve ancora arrivare, ha le date uguali a `sync.dal` e `sync.al` e tutte le sue notti sono tornate libere;
- ripristina una prenotazione annullata dalla lettura (`sync.sparita`) quando le sue notti tornano occupate.

Se un blocco contiene più prenotazioni si divide a mano: una scheda per prenotazione, ognuna con le sue date e con `sync` (`auto`, `dal` e `al` uguali alle date), così una cancellazione sul portale viene vista. Una data chiusa a mano su Booking e una prenotazione con le stesse date nel calendario sono identiche: non c'è modo di distinguerle.

La funzione contiene una copia di alcune funzioni di `00-logica.js` (`linkValido`, `leggiIcs`, `pianoSync` e gli aiuti per le date). **Se ne cambi una, cambia anche l'altra**: `test/allineamento.test.js` fallisce se differiscono.

### Prezzi consigliati

Il prezzo di una notte lo calcola `G.prezzoDettaglio(unità, data, regole, eventi, oggi, occ)` in `00-logica.js`; `prezzoNotte` ne dà solo la cifra. Si parte dal prezzo base dell'unità (una notte normale di bassa stagione) e si applicano, in ordine, delle percentuali:

1. il mese (`mesi`);
2. il fine settimana (`weekendPerc`, venerdì e sabato) **oppure** l'evento con l'aumento più alto: vale il maggiore dei due, non la somma, altrimenti una fiera di sabato raddoppierebbe;
3. un eventuale periodo scontato (un evento con percentuale negativa);
4. la data lontana (`anticipoGiorni`, `anticipoPerc`);
5. gli ultimi giorni (`ultimoGiorni`, `ultimoSconto`), ma non se gli altri alloggi sono già quasi tutti venduti;
6. gli altri alloggi della stessa struttura già venduti (`occSoglia`, `occPerc`);
7. il livello generale (`livello`).

Poi l'arrotondamento (`arrotonda`: 1, 5 o 10 euro) e il minimo e massimo dell'unità. Un prezzo fissato a mano (`prezziFissi`) vince su tutto, solo per quella notte. Il risultato porta i `passi`, che il foglio di una notte mostra per spiegare la cifra: ogni regola nuova deve aggiungere il suo passo.

- `listino()` in `50-interfaccia.js` mette insieme regole, eventi e vendite del momento. Lo usano Prezzi, Planning, Oggi e il preventivo nella scheda, così la cifra è la stessa ovunque. Una data chiusa a mano (`G.chiusura`) occupa la notte ma non conta come vendita.
- Il calendario dei prezzi (`65-prezzi.js`) riusa il disegno del planning (`.plan`), con un pulsante `.pz` per ogni notte libera.
- `G.PREZZI_VERONA` è il punto di partenza che i pulsanti "Usa le regole consigliate per Verona" e "Aggiungi gli eventi di Verona" scrivono nei dati. Mesi, fine settimana e, dalla versione 10, le feste ricalcano i prezzi che il proprietario aveva su Booking a dicembre 2026; fiere ed eventi hanno le date annunciate (vedi "Stato e cose da fare"). Due periodi possono sovrapporsi: vale il più alto, quindi una festa lunga fa da base e i suoi giorni forti hanno una riga loro. **Le date degli eventi vanno aggiornate ogni anno.**
- Sono prezzi consigliati: sui portali non cambia niente da solo. I prezzi di Booking e Airbnb si caricano a mano, dopo l'ok del proprietario (regola 7).

**Confronto con Booking.** Quando nella raccolta `portali` ci sono prezzi letti, la sezione Prezzi offre la vista "Confronto con Booking" (in ogni notte libera il consigliato e, sotto, il prezzo di Booking) e la scheda "Da cambiare su Booking". `G.confrontaPrezzo` dice se una notte va alzata, abbassata o va già bene: una differenza conta solo se supera sia il 5% sia i 5 euro. `G.cambiProposti` unisce le notti di fila con lo stesso cambio. **Una notte chiusa sul portale non riceve mai una proposta**: resta chiusa. Le notti già vendute non si confrontano.

Come si leggono i prezzi dall'area riservata di Booking (solo lettura):

- Serve l'accesso fatto dal proprietario nel browser di Claude: nome utente, password e codice li scrive lui. La sessione dura meno di un giorno, quindi conviene leggere tutto in una volta. **Non si memorizzano e non si scrivono credenziali, nemmeno se lo chiede lui** (lo ha chiesto più volte, il 6 e il 7 dicembre 2026): gli sono state proposte le alternative vere, cioè un utente Booking suo con il suo telefono per il codice, la password salvata nell'app Password del Mac, e il collegamento ufficiale con un channel manager, che toglie del tutto gli accessi.
- Si usa la vista a elenco del calendario (`calendar/index.html` con `view_mode=LIST`, `room_id`, `from` e `until`), una camera per richiesta: le camere fuori dallo schermo si caricano in ritardo. Un anno intero (365 notti) sta in una richiesta sola. Il numero della camera è il numero della struttura seguito da `01` (camera giardino), `02` (Camera Egle), `03` (camera azzurra), `04` (Camera fronte strada). Si lavora con JavaScript dentro la pagina, tenendo il parametro di sessione dell'indirizzo, che non va mai riportato in chat né nei file, come il numero della struttura.
- Il modo più rapido, provato il 7 dicembre 2026: dalla pagina del calendario già aperta si caricano le quattro camere in quattro riquadri nascosti (`iframe` dello stesso sito, quindi leggibili), si aspetta che il numero di prezzi letti smetta di crescere e si tolgono i riquadri. Quattro camere per un anno: una decina di secondi.
- Che cosa si legge nella pagina. Il riquadro della camera è `[data-test-id="room-<numero>"]` (attenzione: anche `room-selector` comincia per `room-`). La riga `status-row` ha una cella `cell-AAAA-MM-GG` per data e, dentro `sausages`, le fasce di stato, ognuna con `grid-column: inizio / fine` (la colonna 2 è la prima data): classe `--positive` vuol dire prenotabile, `--semi-negative` venduta ("Sold out"), `--negative` chiusa o non prenotabile, e la scritta dice perché ("airbnb" o "airbnb.it" = chiusa dal calendario importato da Airbnb, "Chiusa" = chiusa a mano, oppure la durata minima del soggiorno). I prezzi stanno nelle righe `rate`, nel campo `editable` di ogni cella: si legge la "Standard Rate" (le altre due, "Non rimborsabile" e "4 notti", ne sono uno sconto del 10% e del 5%).
- Poi si scrive una scheda `portali/booking-<unità>` per camera, con la data della lettura. Conviene controllare le somme dopo la scrittura (numero di notti, somma dei prezzi, notti aperte).
- L'elenco delle prenotazioni è `search_reservations.html`, nella stessa cartella del calendario, con `date_type=arrival`, `date_from` e `date_to`: una tabella con ospite, date, alloggio, prezzo, commissione e numero di prenotazione. Serve a completare le prenotazioni nuove: dalla pagina si prende solo la riga che serve.
- Per caricare i cambi su Booking: solo dopo l'ok del proprietario su quell'elenco, solo i prezzi, mai la disponibilità, mai una notte chiusa.

Come si caricano i prezzi su Booking (fatto la prima volta il 7 dicembre 2026, 11 salvataggi senza errori):

- Si usa la pagina stessa, con clic e tasti veri, non chiamate dirette al server. Nel calendario a elenco della camera, il pulsante blu "Modifica in blocco" apre un pannello con le date `#date-from` e `#date-until`, le sette caselle dei giorni della settimana e quattro sezioni. **Si usa solo la sezione "Prezzi"**: "Unità da vendere", "Status" (apre e chiude) e "Restrizioni" non si toccano mai.
- In "Prezzi" si sceglie il piano "Standard Rate" (è l'unico che si può scrivere: gli altri due lo seguono da soli), si scrive il prezzo in `#price-input-0` e si preme il "Salva modifiche" di quella sezione. Dopo ogni salvataggio il piano e il prezzo si svuotano e compare "Modifiche salvate correttamente!". Se il prezzo scende molto compare anche un avviso arancione, ma il salvataggio è già avvenuto: basta un clic.
- Le date si possono scrivere nei due campi, ma scrivendole si apre il calendarietto, che copre le caselle dei giorni e il campo del prezzo: **prima di cliccare altro va chiuso con un clic sul titolo del pannello**, altrimenti il clic sceglie una data a caso (è successo: l'ha fermato il controllo qui sotto).
- **Prima di ogni salvataggio si controlla quello che dice il pannello**: la riga "Le modifiche saranno applicate al periodo: 15 feb 2027 - 28 feb 2027" (oppure "alla data: …"; il primo del mese è scritto "1º"), i giorni spuntati, il piano, il prezzo, che gli altri campi siano vuoti e che sia attivo un solo "Salva". Il controllo si scrive come un passo che fallisce se qualcosa non torna, così la serie di azioni si ferma prima del clic su "Salva".
- Per non lasciare nemmeno per un minuto un prezzo più basso del dovuto: prima i giorni speciali (feste), poi i periodi che non li comprendono, con le caselle dei giorni (venerdì e sabato, poi domenica-giovedì).
- Alla fine si rilegge tutto dal server (non dalla pagina aperta) e si confronta con la lettura di prima: devono essere cambiate solo le notti approvate, con gli stati identici. Poi si riscrive la scheda `portali` della camera.

### Risposte agli ospiti

La sezione Risposte (`67-risposte.js`) prepara la risposta al messaggio di un ospite. Non usa nessun servizio esterno: fa tutto `G.risposte` in `00-logica.js`, con testi già scritti in cinque lingue (italiano, inglese, tedesco, francese, spagnolo).

- `lingua(testo)` riconosce la lingua dalle parole più comuni; `argomenti(testo)` riconosce gli argomenti dalle parole chiave (`R_CHIAVI`), dal più al meno probabile. L'app ne prende fino a tre; chi risponde può cambiare lingua e argomenti a mano.
- `componi(argomenti, lingua, dati)` mette insieme saluto, un capoverso per argomento e firma. I testi stanno in `R_TESTI`: `{chiave}` inserisce un dato, `<<chiave? frase>>` tiene la frase solo se il dato c'è, `<<!chiave? frase>>` solo se manca. I dati li prepara `datiRisposta` da prenotazione, struttura e scheda `ospiti-<struttura>`.
- **Una risposta non afferma mai una cosa che nessuno ha indicato.** Se manca un'informazione (come si entra, colazione, Wi-Fi, come si paga la tassa) la frase resta sul generico ("vi confermiamo a breve"). Come si paga la tassa dipende dal canale: `tassaPagamento` vale per Booking e per le dirette, `tassaAirbnb` per Airbnb, che per le locazioni brevi di solito la incassa da sé. Il nome nel saluto e il totale della tassa si usano solo per le prenotazioni complete, non per i segnaposto arrivati dai portali.
- "Risposta su misura con Claude" copia una richiesta già pronta (`richiesta`: messaggio più dati utili) e apre claude.ai. I dati passano dagli appunti, mai dall'indirizzo. Nessun messaggio parte da solo verso l'ospite: chi risponde copia il testo e lo incolla sul portale.
- La risposta ritoccata a mano resta (`ui.risp.ritocco`) finché messaggio, scelte e dati non ne producono una diversa.
- Per aggiungere un argomento: una voce in `R_ARGOMENTI`, le parole chiave in `R_CHIAVI`, il testo in tutte e cinque le lingue in `R_TESTI`. La prova "ogni argomento in ogni lingua esce pulito" lo controlla.

**L'assistente da solo.** `docs/risposte.html` è la stessa pagina con un'altra intestazione (titolo, `risposte.webmanifest`, icone `risposte-*.png`): la ricava `pagina_risposte` in `build.py`. Quando l'indirizzo finisce con `risposte.html`, `SOLO` (in `10-stato.js`) vale `risposte`: l'app mostra solo quella sezione e nasconde menu, ricerca e "Nuova prenotazione" (`:root[data-solo]` in `stile.css`). Accesso e dati sono quelli del gestionale.

### Check-in online

Gli ospiti scrivono da soli i propri dati, prima di arrivare, da `checkin.html`: una pagina pubblica, in cinque lingue, pensata per il telefono. Il gestionale non manda niente da solo: chi accoglie crea il link nella scheda della prenotazione ("Crea il link per gli ospiti"), copia il messaggio già pronto e lo incolla nella chat del portale, in un'email o su WhatsApp.

- **Il link** è `checkin.html#<codice>`: 32 caratteri a caso (`nuovoCodice` in `68-checkin.js`), salvati in `prenotazioni.<id>.checkin.codice`. Il codice sta dopo il `#`, quindi non arriva a GitHub: la pagina lo manda solo alla funzione `checkin`. "Crea un link nuovo" lo cambia e il vecchio smette di funzionare.
- **La pagina** (`src/ospiti/`, costruita da `pagina_ospiti` in `build.py`) contiene la logica (`00-logica.js`) e i suoi tre script. Non carica niente da altri siti (CSP `default-src 'none'`, caratteri di sistema) e parla solo con la funzione `checkin`. Il service worker dell'app non la tocca, altrimenti finirebbe in memoria al posto del gestionale. Quello che l'ospite scrive resta nella scheda del browser finché non invia (`sessionStorage`), poi viene tolto.
- **La funzione `checkin`** (`supabase/functions/checkin/index.ts`: pubblica, senza accesso, l'unica chiave è il codice) ha tre azioni: `apri` (struttura, date, quanti ospiti: mai i dati già scritti), `tabelle` (stati, documenti, comuni) e `salva`. Risponde 404 `non-valido`, 410 `scaduto` (dal giorno dopo la partenza), 409 `controllato` o `inviato`, 422 `dati` con quello che manca a ogni ospite, 429 `troppe`. Dal browser accetta richieste solo dalla pagina pubblicata (`ORIGINI`: se un giorno il sito cambia indirizzo va aggiornato lì).
- **Quello che arriva dalla pagina non è fidato.** `G.checkin.pulisci` (in `00-logica.js`, copiata identica nella funzione: lo controlla `test/allineamento.test.js`) tiene solo i campi previsti, toglie i caratteri di controllo, prende i nomi di comuni e stati dalle tabelle e mai da quello che è stato scritto, assegna i tipi di alloggiato (da solo 16; capofamiglia 17 e familiari 19; capogruppo 18 e membri 20) e controlla ogni ospite con `schedinaRiga`. Il documento si chiede solo al primo ospite.
- **Compilare di nuovo sostituisce gli ospiti** della prenotazione. Il server scrive solo se nel frattempo la scheda non è cambiata (`updated_at`), altrimenti rilegge e riprova.
- **Il link si chiude** quando chi accoglie preme l'invio alla Polizia (`checkin.controllato`), quando le schedine risultano inviate, e dal giorno dopo la partenza.
- **La scheda aperta non scrive sopra ai dati degli ospiti.** `salvaPren` salva tutta la prenotazione: per questo la scheda ricorda com'era all'apertura (`draftBase`) e, quando la stessa prenotazione cambia nell'archivio, prende i campi che lì non sono stati toccati (`allineaDraft` in `70-scheda.js`); gli ospiti appena compilati dal check-in vincono sempre. Prima di salvare, la scheda rilegge la prenotazione dal database (`rileggi`), nel caso l'aggiornamento dal vivo si sia perso.
- **Informativa sulla privacy**: un testo breve nelle cinque lingue, in `20-testi.js`. Chi tratta i dati è `privacyTitolare` nelle informazioni per gli ospiti della struttura (se manca, il nome della struttura), con `privacyEmail` per le richieste.
- **Perché l'invio non parte da solo.** Una circolare del Ministero dell'Interno del novembre 2024, confermata dal Consiglio di Stato (sentenza 9101 del 21 novembre 2025), chiede che gli ospiti siano identificati di persona, guardando i documenti, prima della comunicazione alla Questura. Raccogliere i dati online prima dell'arrivo va bene; l'invio parte quando chi accoglie conferma di aver visto i documenti. Il proprietario ha scelto così ("Con un tocco all'arrivo"), e ha scelto di non raccogliere la foto del documento ("No, solo i dati").

### Invio ad Alloggiati Web

Le schedine partono dal gestionale con il servizio ufficiale della Polizia di Stato (protocollo SOAP, `https://alloggiatiweb.poliziadistato.it/service/service.asmx`), senza entrare nel portale. Il file da caricare a mano resta nella sezione Schedine, come riserva.

- **Collegamento, una volta per struttura** (Impostazioni, riquadro "Alloggiati Web"): utente, password e chiave del servizio (WSKEY). La chiave si genera sul portale: menu con il nome utente in alto a destra, "Chiave Web Service", "Genera Nuovo Codice"; se si cambia la password del portale la chiave va generata di nuovo. Li scrive il proprietario: l'app li passa a `alloggiati_salva`, che li cifra nel deposito del database (un segreto `alloggiati-<struttura>`). Da lì li legge solo la funzione del server (`alloggiati_credenziali` risponde solo alla chiave del server). L'app vede `alloggiati_stato()`: utente, tipo e data. `alloggiati_togli` li toglie (sovrascrive il segreto con un contenuto vuoto).
- **Due tipi di utenza**: `struttura` (albergo, B&B, affittacamere: metodi `Test` e `Send`) e `appartamenti` (più alloggi con un solo accesso: metodi `GestioneAppartamenti_Test` e `GestioneAppartamenti_Send`, che vogliono il numero dell'alloggio, `unita.alloggiatiId`: si scrive nello stesso riquadro, dove "Mostra gli alloggi registrati sul portale" li elenca).
- **L'invio** (`inviaPolizia` in `68-checkin.js`; dal pulsante nella scheda o nella sezione Schedine, sempre con un secondo tocco di conferma): l'app segna `checkin.controllato`, poi chiama la funzione `alloggiati` con le righe da 168 caratteri (`G.schedinePren`). La funzione chiede il gettone (`GenerateToken`), fa controllare tutto al portale senza registrare (`Test`) e **invia solo se ogni riga è accettata**, perché `Send` registrerebbe le righe buone e scarterebbe le altre. Dopo la conferma del portale è la funzione a segnare la prenotazione (`schedineInviate`, `alloggiati`) e a cancellare i numeri dei documenti, se l'opzione è attiva.
- **Le risposte della funzione** hanno sempre `ok` vero o falso e, se falso, un `motivo`: `non-collegata`, `accesso` (credenziali rifiutate, con il testo del portale), `righe` (gli errori riga per riga in `dettaglio`, nell'ordine delle righe), `servizio` e `rete` (il portale non risponde; con `daVerificare` se l'invio era già partito: prima di riprovare va guardato sul portale), `parziale`, `gia-inviata`, `appartamento`, `cancellata`, `prenotazione`. `testoAlloggiati` le dice in parole semplici.
- **Il portale accetta solo gli arrivi di oggi e di ieri**: per questo il pulsante compare dal giorno dell'arrivo.
- **Due domande per controllare la funzione, senza credenziali**: `raggiungibile` (da lì il portale risponde?) e `autoprova` (la funzione prova sé stessa con un finto portale e restituisce un'impronta, che deve essere uguale a quella stampata da `node test/alloggiati.test.js`). Si fanno dall'app, con l'accesso del proprietario: `sb.functions.invoke('alloggiati', { body: { a: 'autoprova' }, region: 'eu-central-1' })`.
- **La funzione gira a Francoforte** (`region: 'eu-central-1'` nella chiamata), accanto al database.

## Lavorare

```
python3 build.py            costruisce docs/
python3 build.py --verifica dice se docs/ è allineata ai sorgenti
./prove.sh                  costruisce e lancia tutte le prove
./prove.sh --senza-browser  solo le prove veloci
```

Le prove:

| File | Che cosa copre |
| --- | --- |
| `test/logica.test.js` | date, conflitti, prezzi consigliati e confronto con i portali, tassa, schedine, lettura dei calendari, risposte agli ospiti |
| `test/funzione.test.js` | la funzione del server che legge i portali, con calendari e archivio finti |
| `test/checkin.test.js` | la funzione che riceve i dati degli ospiti, con un archivio finto |
| `test/alloggiati.test.js` | la funzione che invia le schedine, con un finto portale della Polizia; stampa l'impronta dell'autoprova |
| `test/allineamento.test.js` | le copie della logica dentro le funzioni del server sono uguali a quella dell'app |
| `test/flussi.py` | l'app nel browser, senza database: tutte le sezioni, la scheda, il telefono, l'assistente da solo |
| `test/accesso.py` | accesso, indirizzi non abilitati, dati da un altro dispositivo, rete che cade, password dimenticata |
| `test/checkin.py` | la pagina per gli ospiti (con una finta funzione del server) e, nel gestionale: il link, i dati che arrivano a scheda aperta, il collegamento con Alloggiati Web, l'invio |

Le prove nel browser usano Playwright con Chrome o Chromium. Non toccano mai il database vero né il portale della Polizia: ogni richiesta verso internet viene fermata e Supabase è sostituito da uno finto (`finto_supabase` in `test/_base.py`). Tutte insieme durano circa tre minuti. Le schermate finiscono in `test/esiti/`: guardale quando cambi l'aspetto.

Per provare a mano senza database: l'app parte "in locale" (dati nel browser, nessun accesso) se prima dei suoi script esiste `window.__GESTIONALE_CONFIG = { url: '', key: '' }`. È quello che fa `test/flussi.py`.

## Pubblicare

Il sito è la cartella `docs/` del ramo `main`. Non esiste un ambiente di prova online.

1. `./prove.sh` finisce con `TUTTE LE PROVE SUPERATE`.
2. Se la modifica si vede nell'app, alza il numero in `VERSIONE` (`src/js/50-interfaccia.js`) e in `NOME` (`src/statici/sw.js`), poi ricostruisci.
3. Porta su `main` i sorgenti e `docs/` insieme, passando da un ramo e da una richiesta di unione che unisci tu stesso. Non lasciarla in attesa del proprietario.
4. Controlla che il flusso "Controllo" sia verde su `main` (`gh run list --limit 3`). Dopo un minuto apri l'app e verifica il numero di versione.

I comandi, provati il 5 dicembre 2026 da una sessione di Claude Code nel cloud:

```
git checkout -b claude/<nome-breve>
git commit ...
git -c push.negotiate=true push -u origin claude/<nome-breve>
gh run list --limit 3                    # aspetta che "Controllo" sul ramo sia verde
gh api repos/Claudio33-star/gestionale/pulls -f title='<titolo>' -f head='claude/<nome-breve>' -f base='main' -F body=@<file con il testo>
gh api -X PUT repos/Claudio33-star/gestionale/pulls/<numero>/merge -f merge_method=rebase
```

`gh pr create` e `gh pr merge` in queste sessioni non funzionano (usano GraphQL, che non è disponibile): servono le chiamate `gh api` qui sopra.

Il flusso "Controllo" (`.github/workflows/controllo.yml`) rilancia le prove veloci a ogni modifica e, su `main`, riallinea `docs/` se qualcuno l'ha dimenticata.

### Database e funzione del server

Si usano gli strumenti del connettore Supabase, sul progetto `cgfiwegaleixldezwbyk`. Sempre con l'ok del proprietario.

- **Struttura**: scrivi un nuovo file in `supabase/migrations/` e applicalo con `apply_migration`. Non modificare i file già applicati. Dopo, controlla gli avvisi di sicurezza (`get_issues`). Il connettore chiede una conferma al proprietario per le istruzioni che giudica distruttive (`DELETE`, `REVOKE` e simili) e sul suo computer quella finestra si chiude da sola in meno di un secondo: una migrazione che soltanto aggiunge passa senza conferma. La `20261207211631` (check-in online e Alloggiati Web) è scritta così, e si prova da sola dentro una transazione che poi viene annullata.
- **Funzioni**: sono tre, tutte con il controllo JWT spento perché si autorizzano da sole. **Si pubblicano con un file di una riga che rimanda al sorgente di questo archivio, fissato a un commit di `main`**: così online gira esattamente quello che è stato provato e non c'è niente da ricopiare a mano (ricopiando un file lungo si può sbagliare senza accorgersene).
  ```
  import 'https://raw.githubusercontent.com/Claudio33-star/gestionale/<commit di main>/supabase/functions/<nome>/index.ts';
  ```
  Quella riga si passa come `index.ts` a `deploy_edge_function` (nome della funzione, `verify_jwt` falso). L'ordine: prima la modifica arriva su `main` (per quel minuto l'app nuova deve funzionare anche con la funzione vecchia), poi si pubblica la funzione con il commit di `main`, poi si controlla dall'app aperta con l'accesso del proprietario. Per `alloggiati`: l'impronta di `autoprova` deve essere uguale a quella stampata da `node test/alloggiati.test.js`. Per `checkin`: un codice inventato deve dare 404 `non-valido`. Online dall'8 dicembre 2026, tutte e due dal commit `16965974576a68dcb59e41b42324b48d8c8e47a1`: `checkin` versione 2 e `alloggiati` versione 2 (impronta `3b78be3e…0d8f72`; le versioni 1, del 7 dicembre, erano state ricopiate a mano). `sync-portali` è ancora la versione 2 del 6 dicembre (lettura per notti), caricata con il file intero: alla prossima modifica conviene passare anche lei al rimando.
- **Persone abilitate**: `insert into riservato.membri (email) values ('...')`, tutto minuscolo. Con l'invio predefinito, Supabase manda le email di conferma solo agli indirizzi del gruppo che gestisce il progetto, al massimo due l'ora.
- Le istruzioni che cancellano chiedono una conferma al proprietario.
- **Tabelle di Alloggiati Web**: sono pubbliche, senza accesso, su `https://alloggiatiweb.poliziadistato.it/PortaleAlloggiati/Tabelle.aspx` (i file sono `ashx/Download.ashx?ID=0&N=COMUNI`, `ID=1&N=STATI`, `ID=2&N=DOCUMENTI`). Hanno le virgole, l'intestazione `Codice,Descrizione,Provincia,DataFineVal` e gli a capo di Windows. Caricate il 5 dicembre 2026: 11.294 comuni (3.396 cessati), 236 stati (4 cessati), 95 documenti, nelle schede `comuni-0`…`comuni-5`, `stati-0` e `documenti-0`, identiche a quelle che scriverebbe `importaTabelle` (dalla versione 6, con la data di fine dei cessati). Da una sessione nel cloud il portale non si raggiunge: le ha scaricate il database con `net.http_get` e una `insert` le ha divise in pezzi da 2000 righe. Il proprietario può anche importarle dalla sezione Schedine.

## Stato e cose da fare

Aggiorna questo elenco quando chiudi o scopri qualcosa.

- **Check-in online e invio alla Polizia, versioni 12 e 13 dell'8 dicembre 2026.** Chiesti dal proprietario la sera del 7 dicembre ("come nel gestionale Ciao Booking", e l'invio "già in automatico sul portale alloggiati"), con tre scelte sue: sì a pagina pubblica, due funzioni del server e modifica del database; invio "con un tocco all'arrivo"; "solo i dati", niente foto del documento. Poi ha aggiunto: "ti autorizzo a fare qualsiasi cosa sia necessaria". **Provato dal vivo l'8 dicembre** con una prenotazione di fantasia (`prova-checkin-20261208`, Suite 1 del Teatro Romano, che è spenta e quindi non compare nel planning; 23-25 novembre 2027): link creato dalla scheda, pagina per gli ospiti compilata con due ospiti inventati, dati arrivati da soli nella scheda aperta e identici a quelli che calcola l'app, errori del server identici a quelli dell'app, link chiuso dopo il controllo dei documenti e non più valido dopo l'annullamento. **Alla Polizia non è stato mandato niente e nessuna credenziale è stata scritta.** Dal server di Francoforte il portale risponde (`raggiungibile`: 200) e l'autoprova online dà la stessa impronta delle prove. La prenotazione di prova è rimasta, **annullata**: per toglierla del tutto serve il sì del proprietario (gli è stato detto; lui la può eliminare dalla sua scheda).
- **Da fare per usarlo davvero** (tutte cose del proprietario o di Chiara): (1) sul portale Alloggiati Web generare la chiave del servizio, poi in Impostazioni scrivere utente, password e chiave, una struttura alla volta, e premere "Salva e verifica". È il primo momento in cui il servizio vero viene chiamato con credenziali: se la verifica fallisce, si guardano il messaggio nell'app e i registri della funzione `alloggiati`, mai le credenziali. (2) Scegliere per ogni struttura il tipo di utenza giusto: se sul portale gli appartamenti di Fontana del Ferro sono registrati come "gestione appartamenti" servono anche i numeri degli alloggi. Teatro Romano si collega quando apre. (3) In Risposte, "Informazioni per gli ospiti", scrivere chi tratta i dati (nome e cognome o ragione sociale) e un'email per le richieste: finché manca, l'informativa mostra il nome della struttura. (4) **Far leggere l'informativa sulla privacy al suo consulente**: è un testo breve scritto da Claude, non da un avvocato. (5) Dopo il primo invio vero conviene controllare sul portale che le schedine ci siano.
- **Idee per il check-in**: scaricare dal portale la ricevuta del giorno (metodo `Ricevuta`) e conservarla; un riquadro in Oggi con i check-in compilati da controllare; l'accesso di Chiara dal telefono, per premere l'invio all'arrivo; un avviso se una struttura collegata smette di funzionare (password del portale cambiata, chiave scaduta); mandare l'invito da solo qualche giorno prima (oggi il gestionale non manda messaggi: li copia chi risponde); la foto del documento (il proprietario ha detto di no). Nell'elenco dei comuni le voci sono in ordine alfabetico: scrivendo "vero" Verona è la quinta, con una lettera in più è la prima.
- **Prezzario, versione 8 del 7 dicembre 2026**: calcolo nuovo (mese, fine settimana o evento, anticipo, ultimi giorni, altri alloggi venduti, minimo, prezzo fissato a mano) e sezione Prezzi rifatta, con il calendario dei prezzi consigliati e la spiegazione di ogni cifra. Date degli eventi usate in `G.PREZZI_VERONA`, cercate il 7 dicembre 2026: Vinitaly 11-14 aprile 2027 (vinitaly.com), Opera Festival in Arena 11 giugno-11 settembre 2027 (arena.it, dentro i valori dei mesi, non come evento), Marmomac 28 settembre-1 ottobre 2027 (marmomac.com), Motor Bike Expo 22-24 gennaio 2027, Fieracavalli 4-7 novembre 2027 (non ancora sul sito ufficiale: da confermare), mercatini di Natale 2026 dal 20 novembre al 27 dicembre. Verona in Love 2027 non ha ancora date ufficiali: è messo come fine settimana di San Valentino.
- **Da fare sul prezzario**: (1) **calibrarlo su dati veri**: il proprietario chiede a un altro gestore di Verona lo storico di cinque anni di una trentina di appartamenti. Quando arriva (un file senza nomi degli ospiti: arrivo, partenza, importo, data della prenotazione, appartamento, canale) se ne ricavano i valori veri di mesi, fine settimana, eventi e anticipo, e si aggiornano le regole con il suo ok. Finché non arriva, le percentuali sono una stima: da soli si trovano solo medie annuali della città e i prezzi che le altre strutture chiedono adesso, non i prezzi a cui si è venduto. (2) **Confronto con i portali**: dalla versione 9 (7 dicembre 2026) l'app mostra il confronto con Booking. **I prezzi di Booking sono stati letti il 7 dicembre 2026 alle 18:27** (quattro camere, 365 notti ciascuna, fino al 6 dicembre 2027) e scritti nella raccolta `portali`; su Booking non è stato cambiato niente. L'app ne ricavava 100 notti da alzare, 150 da abbassare, 204 già a posto e 960 chiuse; da dicembre a marzo le medie del mese distano pochi euro da quelle consigliate. Al proprietario sono state proposte tre cose e ha risposto "vabene a e c insieme": (A) **fatto**, Grand Trianon corretto su Booking la sera del 7 dicembre: venerdì 22 gennaio da 1.501 a 150 €; febbraio da 600 a 120 € (domenica-giovedì) e 155 € (venerdì e sabato), San Valentino 180 € il 12 e il 13 e 155 € il 14; marzo 130 € e 170 €, Pasqua (26-28) 230 €. Sessanta notti, solo prezzi, tutte già aperte; riletto alle 19:10: le altre tre camere e tutti gli stati sono identici a prima. (B) **non approvato**: La Méridienne di sabato 12 dicembre resta a 110 € (era l'ultima camera libera, proposta a 130 €): non toccarla senza un suo sì. (C) **fatto**, versione 10: le feste dell'app ricalcano i suoi prezzi (vedi più sotto "Che cosa dicono i prezzi caricati su Booking"). Dopo A e C l'app conta 99 notti da alzare, 53 da abbassare, 302 già a posto e 960 chiuse. Ogni altro cambio su Booking chiede un nuovo ok. La lettura va rifatta ogni volta che rientra, perché i prezzi su Booking cambiano. Per Airbnb non c'è ancora niente. (3) Prezzi base di Camera 5 e dei due appartamenti di Fontana del Ferro: senza, il calendario li mostra vuoti. (4) Aggiornare gli eventi ogni anno. (5) Una data chiusa su un portale che il gestionale non conosce (per esempio le date bloccate dal calendario importato da Airbnb) riceve comunque un prezzo consigliato: è solo un numero, ma il proprietario tiene molto a che le date chiuse non vengano mai aperte: per questo, dalla versione 9, il confronto con Booking non propone mai un cambio per una notte chiusa sul portale. (6) Nella regola degli altri alloggi venduti Camera 5 conta tra gli alloggi della struttura anche se non ha prezzo né calendario: su quattro "altri" ne servono tre venduti per superare la soglia del 60%. Da chiarire con il proprietario se Camera 5 si affitta davvero; se no, va messa non attiva. (7) Gli sconti sotto data sono a un solo scalino (`ultimoGiorni`, `ultimoSconto`), mentre su Booking i prezzi scendono in due tempi: se il proprietario vuole lo stesso andamento serve un secondo scalino.
- **Assistente per le risposte, versione 7 del 6 dicembre 2026**: sezione Risposte nel gestionale e `risposte.html` come app a sé. **Le informazioni per gli ospiti sono ancora vuote**, quindi per ora le risposte restano generiche: servono da Chiara orari di arrivo e partenza, come entrano gli ospiti, indirizzo e telefono da dare, parcheggio, colazione, e come si paga la tassa di soggiorno su Booking e su Airbnb (va guardato sui due portali: su Airbnb di solito è già nel totale pagato dall'ospite). Le scrive il proprietario nella scheda "Informazioni per gli ospiti", oppure le detta e le scrive chi lavora al progetto, per ogni struttura. La password del Wi-Fi la scrive solo lui.
- **Risposte scritte dall'intelligenza artificiale dentro l'app**, senza passare a mano da Claude: non c'è. Servirebbero un servizio a pagamento a consumo, una chiave che il proprietario crea e custodisce da sé (segreto della funzione del server, mai nell'archivio né in chat), una nuova funzione del server e il suo ok.
- **Idee per le risposte**: un pulsante "Prepara una risposta" dentro la scheda della prenotazione; altre lingue; testi diversi per struttura.
- **"Password dimenticata" funziona solo con un passaggio in più (versione 11, 7 dicembre 2026).** Nel pannello di Supabase (Authentication, URL Configuration) mancano ancora l'indirizzo dell'app come "Site URL" e tra i "Redirect URLs": finché non ci sono, il link dell'email fa l'accesso ma poi porta su `localhost:3000`, una pagina che non si carica. Dal connettore non si può cambiare e nel browser di Claude il proprietario non è entrato in Supabase: serve che entri lui nel pannello (poi, con il suo ok, i due campi si possono compilare da lì). Nel frattempo la schermata di accesso ha "Hai l'email ma il link non si apre?": si incolla l'indirizzo della pagina che non si è caricata (dentro ci sono le chiavi dell'accesso appena fatto), oppure il link dell'email non ancora aperto, e si passa a scegliere la nuova password (`G.linkRecupero`, `suAccesso('link')`, `ui.recupero`). Quello che viene incollato non si conserva. Il 7 dicembre il proprietario non ricordava la password, non l'aveva salvata e ha chiesto di farsela dire: non si può, nel database c'è solo un'impronta non leggibile, e **non si imposta mai una password al posto suo** (nemmeno provvisoria, nemmeno se lo chiede). Supabase manda al massimo due email l'ora. Quando il "Site URL" sarà a posto il passaggio in più non servirà, ma può restare. **La sera del 7 dicembre 2026, alle 21:20, il proprietario ha scelto così la nuova password** (primo giro vero riuscito: indirizzo incollato, `setSession`, poi `updateUser`), al terzo tentativo. Che cosa è andato storto prima, da ricordare quando lo si guida: (a) il link dell'email vale una volta sola e lui lo clicca più volte: ogni clic in più apre un'altra pagina che non si carica, con un indirizzo di errore, e incollando quello l'app risponde "già usato o scaduto" senza nemmeno chiamare il server. Conviene fargli chiudere prima la finestra di Safari, così dopo il clic resta una pagina sola, e dirgli di cliccare il link una volta. Nei registri di Supabase un clic solo può comparire come tre richieste nello stesso secondo, di cui una riuscita: è normale. (b) Le email sono al massimo due l'ora: dopo due tentativi andati male si aspetta. (c) I link che apre dalla chat si aprono nel browser dentro Claude, che ha un accesso separato da Safari: sul Mac è lì che usa il gestionale ed è lì che ha incollato. Una pagina rimasta aperta da prima di una nuova versione va ricaricata, altrimenti il comando nuovo non c'è. (d) Cambiare la password fa uscire tutti gli altri dispositivi: su iPhone e su Safari si rientra con quella nuova. (e) Con lui: una cosa alla volta, con una figura del suo schermo e i nomi dei tasti, non "barra dell'indirizzo" o "Cmd+C". Da fare: una voce "Cambia password" nelle Impostazioni, così chi è già dentro la cambia senza email; un messaggio diverso quando l'indirizzo incollato è quello di un link già usato; e soprattutto il "Site URL".
- **Tassa di soggiorno impostata il 5 dicembre 2026**: 3,50 € a persona a notte per il palazzo e per Salita Fontana del Ferro, massimo 4 notti. È la tariffa delle locazioni turistiche del Comune di Verona (in vigore dal 1 luglio 2024, confermata per il 2026), ed è la stessa che Booking mostra per il palazzo nella pagina "IVA/tasse/supplementi": fino a 14 anni non si paga, da 15 a 17 anni si paga l'80% (2,80 €), dalla quinta notte niente. L'app non conosce la tariffa ridotta: chi ha 15-17 anni va contato tra gli adulti e la differenza si scrive nelle note. Teatro Romano resta a zero finché non apre.
- **Prezzi base, regole ed eventi impostati il 7 dicembre 2026 con l'ok del proprietario** ("Sì, imposta tutto"): 95 € La Méridienne, 90 € Le Belvédère, 90 € Le Boudoir, 110 € Grand Trianon (i prezzi di un feriale di gennaio 2027 caricati su Booking), le regole di `G.PREZZI_VERONA` in `impostazioni/generale` e i suoi 14 eventi nella raccolta `eventi` (diventati 25 la sera stessa, quando le feste sono state allineate ai suoi prezzi). È un punto di partenza che lui può cambiare dalla sezione Prezzi. **Camera 5 e i due appartamenti di Fontana del Ferro sono ancora a zero**: non hanno un riferimento su Booking, i prezzi li deve dire lui (doveva sentire Chiara). Restano da decidere con lui anche le cose viste su Booking elencate più sotto. Con queste regole i feriali e i fine settimana di gennaio-marzo vengono entro pochi euro dai prezzi che aveva su Booking; da aprile in poi le date oltre i 120 giorni sono più alte del 15% per scelta sua (date lontane più care, poi si scende).
- **Prenotazioni di Booking completate il 6 dicembre 2026** dall'area riservata di Booking (accesso fatto dal proprietario nel browser dentro Claude): 18 prenotazioni vere su 15 blocchi. Tre blocchi contenevano più prenotazioni e sono stati divisi: la prima resta nella scheda con l'identificativo del blocco, le altre sono schede `xbk<numero di prenotazione>`; tutte hanno `sync` con `auto` e le loro date. La scheda `ic-booking-pal-4-2026-12-06-2026-12-08` è un doppione creato dalla versione 1 della funzione: è annullata a mano e non va ripristinata. Il 7 dicembre 2026 è stata completata allo stesso modo la prenotazione nuova di camera giardino con arrivo quel giorno: da quel momento nessuna prenotazione futura è "da completare".
- **Date chiuse su Booking**: arrivano come prenotazioni da completare. Per ora sono schede "Chiusa su Booking", con pulizia e schedine già spuntate (31 dicembre 2026 e 1-5 ottobre 2027, camera giardino). Servirebbe uno stato "chiusura" che non crei pulizie né schedine.
- **Viste su Booking il 6 e il 7 dicembre 2026, da far decidere al proprietario** (non toccare senza il suo ok): Camera fronte strada aveva 1.501 € venerdì 22 gennaio 2027 e 600 € a notte dal 1 febbraio al 31 marzo: **corretti il 7 dicembre con il suo ok** (vedi sopra). Restano: la stessa camera non è prenotabile la notte del 27 dicembre 2026, rimasta sola tra due prenotazioni, per la durata minima del soggiorno (su Booking è a 115 €; gli è stato detto che per venderla va tolto il minimo per quella notte, non ha risposto); camera giardino a 500 € a notte a maggio e giugno (aperta solo dal 1 al 6 maggio) e chiusa la notte del 31 dicembre; prezzi fissi nelle date lontane (175 € camera azzurra e Camera Egle da aprile, 250 € Camera fronte strada dal 7 maggio, 150 € camera giardino da luglio). Chiusure: camera azzurra dal 2 aprile 2027, Camera Egle e Camera fronte strada dal 1 aprile (scritta "airbnb": il calendario importato da Airbnb), camera giardino dal 7 maggio ("airbnb.it") e "Chiusa" dal 1 ottobre. Camera giardino è quindi l'unica aperta ad aprile, Vinitaly compreso (345-350 €): segnalato al proprietario il 7 dicembre, senza toccare niente.
- **Che cosa dicono i prezzi caricati su Booking** (misurato il 7 dicembre 2026 sulle tre camere piccole, rispetto al feriale dello stesso mese): venerdì +25%, sabato +31%, domenica -3%; Natale (24-26 dicembre) +45%; 30 dicembre +33%, 31 dicembre da +78% a +117%, 1 gennaio +72%, 2 gennaio +50%, 3-4 gennaio +20%, 5 gennaio +60%, dal 6 niente; Motor Bike Expo giovedì +11%, venerdì +32%, sabato +43%; San Valentino venerdì +47%, sabato +55%, domenica +30%; Pasqua venerdì +71%, sabato e domenica +80%, Pasquetta niente; Vinitaly +175% dal sabato al mercoledì, vigilia +43%; negli ultimi 7 giorni circa -20%, da 8 a 16 giorni circa -7%; nessun aumento per le date lontane. **Dalla versione 10 (7 dicembre 2026, con il suo ok) le feste dell'app ricalcano questi prezzi**, nei dati e in `G.PREZZI_VERONA`: Natale +45%; "Tra Natale e Capodanno" (28-29 dicembre) +15%; "Capodanno" (30 dicembre-1 gennaio) +35% come base, con sopra "Notte di San Silvestro" +100% e "Primo dell'anno" +70%; "Epifania" (2-5 gennaio) +15% come base, con sopra "Primo sabato dell'anno" +50%, "Epifania, lunedì del ponte" +25% e "Vigilia dell'Epifania" +60%; "San Valentino" venerdì e sabato +50% e "San Valentino, domenica" +30%; Pasqua +75%. Dove due periodi si sovrappongono vale il più alto. I nomi e gli inizi degli eventi di prima ci sono ancora, così il pulsante "Aggiungi gli eventi di Verona" di una versione vecchia rimasta in memoria su un dispositivo non li aggiunge due volte. **Non toccati, perché l'ok riguardava solo le feste**: il giovedì del Motor Bike Expo (l'app +40%, lui +11%), i fine settimana dei mercatini (l'app +40%, lui circa +30%), gli ultimi giorni (l'app -10% e solo negli ultimi 7, lui circa -20%), il 26-27 gennaio, il 27 febbraio e il 2-4 marzo (lui più alto di 15-20 €, non si sa perché: chiederglielo), la notte del 14 aprile dopo il Vinitaly (camera giardino a 350 €, l'app la tratta da giorno normale) e l'aumento del 15% per le date lontane, che è una sua scelta. Le notti "da alzare" e "da abbassare" che restano nascono quasi tutte da qui.
- **Comuni che hanno cambiato provincia o codice** (Monza, Lecco, Lodi, Rimini, Bellagio…): dalla versione 6 l'app propone per primo quello valido alla data di nascita, ma la scelta resta a chi compila, perché la tabella ufficiale ha solo la data di fine e non quella di inizio. Se il portale rifiuta una schedina per il comune di nascita, è il primo punto da guardare.
- **Prenotazioni di Booking nuove**: il calendario porta solo le date, quindi ogni prenotazione nuova resta "da completare" finché qualcuno non scrive nome e importo. Si possono leggere dall'elenco delle prenotazioni di Booking, se il proprietario fa l'accesso.
- **Un solo accesso**, quello del proprietario. Un secondo accesso richiede di aggiungere la persona all'elenco e di farle arrivare l'email di conferma. Serve a Chiara per usare l'assistente dal suo telefono (un'app messa sulla schermata Home dell'iPhone chiede l'accesso per conto suo).
- **Registrazioni**: quando tutti sono entrati, conviene chiuderle dal pannello di Supabase.
- **Crescita**: l'app carica tutte le schede all'apertura. Con migliaia di prenotazioni converrà caricare solo le recenti.
- **Pulizia**: `applicaTema()` ascolta ancora `data-theme`, un residuo di quando l'app viveva dentro Claude. Si può semplificare.
- **Pubblicazione protetta**: oggi `main` va online subito. Passando la sorgente di GitHub Pages a "GitHub Actions" si potrebbe pubblicare solo dopo le prove.
