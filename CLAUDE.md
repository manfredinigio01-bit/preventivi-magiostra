# App Preventivi La Magiostra – note per le modifiche

PWA (HTML/CSS/JS vanilla, nessuna dipendenza) per i preventivi di cene, eventi e catering. Utente: Giovanni (solo lui). Interfaccia in italiano.
Pubblicata con GitHub Pages da `main`, root: https://manfredinigio01-bit.github.io/preventivi-magiostra/ — app separata da Cucina (`cucina-magiostra`) ed Etichette (`etichette-magiostra`): niente codice in comune a runtime (scelta di Giovanni).

## Struttura (script classici, variabili globali: l'ORDINE in index.html conta)
`base` (PROVA, costanti, utilità, cifratura, IndexedDB, lettura cassaforte Cucina) → `foodcost` (COPIA) → `github` → `dati` (stato, pulizia, unione, sincronizzazione, catalogo piatti) → `calcolo` (preventivo) → `blocco` (password, primo avvio) → `schermate` → `stampa` → `avvio` (eventi `data-act`/`data-tab`, aggiornamenti). File nuovi: anche nella lista `FILES` di `sw.js`.
CSP: `script-src 'self'`, niente script inline né onclick, `connect-src` solo api.github.com. Tutto il testo nell'HTML passa da `esc()`.

## Dati
- Repo PRIVATO `manfredinigio01-bit/magiostra-cucina-dati` (lo stesso della Cucina, stessa chiave).
  - `ricettario.json`: della Cucina, **solo lettura** (letto all'avvio e ogni 10 minuti, copia cifrata in locale per lavorare offline). Mai scriverlo da qui: il test lo verifica.
  - `preventivi.json`: {version, updatedAt, preventivi:[…]}. Unione per `updatedAt` (`touch()`), eliminazioni `deleted:true`. `sanitizeP()` su tutto: ogni campo nuovo va aggiunto lì. I campi numerici restano stringhe (virgola), il calcolo usa `num()`/`n0()`.
- **Nomi dei piatti** (dalla 0.2.3, segnalazione di Giovanni): ogni riga ha `src` = da dove è stato preso il piatto (`r:<id ricetta>` o `a:<id archivio>`; vuoto = scritto a mano). A ogni lettura del ricettario (`reindex` → `aggiornaNomi`) il nome segue quello della Cucina, nei preventivi non "fatto"/"perso". `rid` resta solo per il COSTO (si può scegliere un'altra ricetta per il costo senza cambiare il nome). Righe vecchie senza `src`: `fonteDi()` lo ricava (aid del catalogo, oppure nome uguale alla ricetta senza parentesi). Il ricettario si rilegge anche quando si torna sulla finestra (focus, al massimo una volta al minuto).
- Catalogo piatti (`buildCat`): ricette della Cucina tranne categorie "Basi…" e "Composte" + piatti dell'archivio (post social) non abbinati. Abbinamento ricetta↔archivio: `archivio.ricetta`, altrimenti nome uguale (parentesi tolte). Prezzo = `prezzoBanco` della ricetta, altrimenti `ultimoPrezzo` dell'archivio; €/kg diventa €/etto.
- Costo di un piatto (`costoRicetta`): costo pieno della Cucina (`calc(r).ckg`) — all'etto ckg/10, al pezzo/porzione ckg×confezione/1000 + packaging. Se la ricetta ha stato ≠ OK (es. tempi mancanti) il costo è "incompleto" (più basso del vero). Senza ricetta o costo: stima = prezzo senza IVA × `fc`% (default 30). Nel preventivo si può scegliere a mano la ricetta da cui prendere il costo (`rid`).
- `js/foodcost.js` è una COPIA identica di `orarioFissi`, `baseCost`, `calc` di `cucina-magiostra/js/foodcost.js` 1.5.6. Se la Cucina cambia il calcolo, ricopiarle e rilanciare i test (i valori attesi sono gli stessi dei test della Cucina).

## Prezzi (decisioni di Giovanni, 28/11/2026)
- Il cibo si fa pagare con i **prezzi classici al banco** (IVA inclusa, scorporata nel calcolo). IVA 10%.
- Personale: **la preparazione dei piatti NON va contata** (dalla 0.1.3, decisione di Giovanni): è già nel food cost delle ricette e in negozio si producono solo quantità maggiori nelle ore normali. Il personale conta solo le "ore extra in negozio" (campo `hp`: carico, vassoi, allestimento; predefinito 0) e le ore all'evento (`he`, solo se "ci siamo noi"). Costo orario predefinito = `parametri.costoOrario` della Cucina. I piatti con costo stimato o incompleto non contengono il lavoro: lo dicono gli avvisi.
- Modalità (`presenti`): `si` servizio con nostro personale, `consegna` (consegniamo noi, senza servizio), `ritiro` (il cliente ritira in bottega: niente trasporto). Il vecchio valore `no` diventa `consegna`. `oraConsegna` = ora di arrivo / consegna / ritiro; i tempi si contano da lì quando non c'è servizio. Cambiando modalità, le tempistiche non toccate passano a quelle della nuova modalità (`TEMPI`).
- Impostazioni di base (`PV.impostazioni`, salvate in `preventivi.json`, unione per `updatedAt`): costo personale €/h, prezzi €/h cuoco e servizio, €/km, IVA, imprevisti, food cost stimato, margine obiettivo, condizioni, elenco attrezzatura (costo/prezzo) e bevande (quante a persona, costo/prezzo). Valgono per i preventivi NUOVI e per i pulsanti "+" di bevande e attrezzatura. `sanitizeImp()`.
- Trasporto = km × 2 × viaggi × €/km (0 con il ritiro). Imprevisti % e sconto % sul totale; margine = imponibile − costi.
- Menù sul preventivo (decisione di Giovanni, 3/12/2026): **niente gruppi automatici** (le categorie della Cucina servono solo a filtrare la ricerca). Ogni piatto ha un campo `g` "Gruppo" scritto a mano; i piatti escono nell'ordine della lista (frecce ↑ ↓), i gruppi nell'ordine in cui compaiono, quelli senza gruppo in un unico elenco senza titolo. "Togli tutti i gruppi".
- Al cliente: solo menù e totale, oppure anche le voci (imprevisti e sconto distribuiti sulle voci). Mai costi o margine nella stampa per il cliente (c'è un test).

## Allergeni e cartellini (0.3.0, 15/12/2026, pubblicata subito su richiesta di Giovanni)
- `js/allergeni.js` (dopo `calcolo`). Per ogni piatto `alDi(l)`: 1) ricetta della Cucina da cui viene il piatto (`src`, oppure archivio→`ricetta`; MAI la `rid` scelta solo per il costo) con allergeni confermati (`allergeniK`+`allergeniOk`, Cucina 1.6.0) → valgono quelli, anche se nel preventivo ne sono stati segnati altri; 2) segnati a mano nel preventivo (`l.al`, `l.alOk`, `l.ingr`) per i piatti senza ricetta; 3) "da verificare".
- Menù: sotto ogni piatto la riga allergeni ("Segna allergeni…" / "Cambia"). Avviso nel riepilogo se ci sono piatti da verificare. Foglio cucina: allergeni sotto il nome del piatto.
- Quarto foglio "Scheda ingredienti e allergeni" (`stampaAllergeni`, formato SICIM dalla 0.3.1; prima tabella piatti × 14 allergeni), ingredienti di ogni piatto (`ingTesto`: ordine di peso, basi e composti tra parentesi), allergie del cliente, nota tracce da `parametri.allergeniLab` della Cucina; righe da verificare in giallo. Niente prezzi (test).

## Sicurezza
- Password all'apertura; token + copie locali cifrati AES-GCM 256, chiave PBKDF2-SHA256 600.000 iterazioni (IndexedDB `preventivi-magiostra`). Blocco dopo 30 minuti, "Ricorda questo computer per 30 giorni" come nella Cucina.
- **App separata dalla Cucina anche nell'accesso** (decisione di Giovanni, 28/11/2026): password solo dei Preventivi, chiave incollata al primo avvio. Mai leggere o aprire la banca dati `cucina-magiostra` del browser (stesso sito): la 0.1.0 riusava la cassaforte della Cucina, tolto nella 0.1.1. C'è un test.
- "Cambia password" e "Blocca ora" in fondo all'elenco dei preventivi.
- Rifiuta archivi pubblici.

## Identità dell'app in Edge (IMPORTANTE)
- Cucina, Etichette e Preventivi stanno sullo stesso sito (manfredinigio01-bit.github.io): Edge le distingue solo dall'`id` del manifest.
- `"id": "./"` viene letto rispetto alla RADICE del sito, non alla cartella: è l'identità della Cucina (che ha `"id": "./"`). Nella 0.1.0/0.1.1 Preventivi aveva lo stesso id → installandola Edge ha sovrascritto l'app Cucina (icone e indirizzi scambiati sul Mac di Giovanni, 28/11/2026).
- Preventivi usa `"id": "/preventivi-magiostra/"`: non cambiarlo mai (cambiarlo = un'altra app per Edge). C'è un test. Etichette non ha id (vale lo start_url `/etichette-magiostra/`).
- Rimedio sul computer: edge://apps → disinstallare le app mescolate SENZA cancellare i dati di Edge, poi reinstallare Cucina e Preventivi ciascuna dal suo indirizzo.

## Stampa e PDF
Tre fogli (decisione di Giovanni, 3/12/2026): `stampaCliente()` (logo `icons/logo-scritta.png`, preso dall'app Etichette); `stampaCucina()` SOLO preparazioni con quantità, caselle da spuntare, colonna note, dati essenziali (data, ora inizio, ora consegna/ritiro, modalità, luogo, ospiti), riquadro allergie, righe per appunti — mai prezzi, costi o margine (test: nessun "€"); `stampaGestione()` "per noi" (Giovanni e Chiara): piatti, dati principali, tutti i costi, prezzo al cliente, margine, avvisi, righe per appunti. Ogni pulsante apre l'**anteprima modificabile** (`#anteprima`, foglio `contenteditable`, incolla solo testo semplice): Giovanni corregge a mano e da lì sceglie **Stampa** / **Scarica PDF**; "Annulla correzioni" rifà il foglio dai dati. Le correzioni valgono solo per quella stampa, i dati del preventivo non cambiano (c'è un test). (dalla 0.2.2, richiesta di Giovanni dopo che «Salva come PDF» di Edge gli usciva rimpicciolito per le impostazioni ricordate da Edge). Stampa: finestra di stampa, il titolo della pagina diventa il nome proposto. Scarica PDF: `creaPDF()` disegna il foglio (stesso HTML e stessi stili `.foglio`) con html2canvas a scala 2 in `#pdfbox` (fuori schermo, 180 mm), lo taglia in pagine A4 (margini 15/13/12 mm) ai bordi di righe/paragrafi e mai dentro `.nobr`, `.chiusura`, `.ess`, `.tot3`, `.all`, `.firma`, e lo salva con jsPDF come immagini JPEG: testo non selezionabile, ma identico alla stampa. Librerie in `lib/` (MIT, vedi `lib/LEGGIMI.txt`), caricate solo al primo PDF, in cache offline nel service worker. Gli stili dei fogli sono fuori da `@media print` (classe `.foglio`) per valere anche nel PDF.

## Pubblicare
- Dalla prima versione approvata: stesso metodo di Cucina ed Etichette, passando dalla PROVA (`node strumenti/versioni.mjs nuova-prova`, modifiche in `prova/`, `alza X.Y.Z "nota"`, `APP_DIR=prova npm test`, Giovanni prova, copia in Drive `software`, `promuovi`).
- `npm test` (Node 22 + Playwright; in locale `CHROME_PATH=/percorso/chrome npm test`). Gira anche su GitHub a ogni push: X rossa = non pubblicare.
- Solo dati INVENTATI in `tests/fixtures/` (ricettario di prova copiato dalla Cucina). Prove con i dati veri: script in `tests/locale/` (fuori da git).

## Copie di sicurezza (regola di Giovanni)
- Drive "La Magiostra/software /05-App-Preventivi": `1-IN-USO` (versione online), `2-PRECEDENTE` (quella prima), `storico` (le più vecchie), ognuna come zip con la cartella dell'app (`preventivi-X.Y.Z.zip`).
- Prima di ogni `promuovi`: zip della nuova versione in `1-IN-USO`, lo zip che c'era passa in `2-PRECEDENTE`, quello di `2-PRECEDENTE` in `storico`. Gli zip li ha creati il collegamento a Drive, quindi può spostarli (`update_file` con `parentId`); le cartelle delle altre app invece no.

## Note per le modifiche
- La prova (`/prova/`) sta dentro l'ambito dell'app installata: Edge può aprirla nella finestra dell'app e Giovanni crede di aver perso l'app vera (3/12/2026). Nella fascia gialla c'è il pulsante "Torna ai Preventivi veri" (`../`). Far provare la prova in una scheda normale di Edge.
- Ogni azione che aggiunge o toglie righe fa `commit(); render();`. Mai `outs()` prima di `render()`: aggiornava i totali di righe appena tolte, andava in errore e la ✕ sembrava non funzionare (bug della 0.1.x). `outs()` ora salta le righe che non esistono più.

## Versioni
- 0.5.0 (17/12/2026, provata e promossa il 17/12 su richiesta di Giovanni): ogni piatto del menù ha `u` modificabile (pz / porz. / g), `m` = '' "a ospite" (quantità × persone) oppure 'tot' "in tutto" (quantità totale, es. 2 panettoni × 30 €), e `pers` = per quante persone vale il piatto a ospite (vuoto = tutti gli ospiti, bambini a mezza porzione). Calcolo in `unitaDi()`/`persDi()`; passando da a ospite a in tutto (`cambiaModo`) il totale resta uguale; "Riapplica porzioni standard" non tocca i piatti in tutto; la media a ospite negli avvisi conta tutto il cibo diviso per gli ospiti.
- 0.3.1 (16/12/2026, pubblicata subito su richiesta di Giovanni): cartellini per i vassoi SOLO nome + allergeni (gli ingredienti stanno nella scheda); scheda ingredienti e allergeni nel formato della scheda SICIM (un riquadro per piatto, allergeni in MAIUSCOLO GRASSETTO dentro gli ingredienti con `alEvid`, riga "Allergeni: GLUTINE · SOIA", possibili tracce) al posto della tabella piatti × 14. Le parole di `alEvid` sono copiate dalla Cucina e servono solo a evidenziare: gli allergeni del piatto restano quelli confermati.
- 0.3.0 (15/12/2026): allergeni dei piatti (dalla Cucina o segnati a mano), scheda ingredienti e allergeni, cartellini per i vassoi (`stampaCartellini`: un rettangolo tratteggiato per piatto, 2 per riga, nome + ingredienti + allergeni). Le prove si aprono con l'accesso della versione vera.
- 0.2.3 (3/12/2026, pubblicata direttamente): i nomi dei piatti nei preventivi seguono la Cucina; ricettario riletto quando si torna sull'app.
- 0.2.2 (3/12/2026, pubblicata direttamente su richiesta di Giovanni): anteprima modificabile di ogni foglio, poi Stampa o Scarica PDF; PDF creato dall'app.
- 0.2.1 (3/12/2026, pubblicata direttamente su richiesta di Giovanni senza passare dalla prova): menù senza gruppi automatici; gruppo scritto a mano per ogni piatto, frecce per l'ordine, "Togli tutti i gruppi"; preventivo cliente più compatto (logo 18 mm, spazi ridotti, menù su due colonne da 6 piatti, firme sempre insieme al piè di pagina): l'aperitivo da 6 piatti passa da 2 pagine a 1. Il corpo del testo resta 10,5 pt.
- 0.2.0 (3/12/2026, approvata da Giovanni dopo la prova): ritiro in bottega e ora di consegna/ritiro; la ✕ toglie davvero le righe (piatti, bevande, tempi…); scheda Impostazioni; foglio cucina senza prezzi e foglio conti per Giovanni e Chiara al posto della scheda interna.
- 0.1.3 (28/11/2026, approvata da Giovanni dopo la prova): niente ore di preparazione predefinite (Cuoco sul posto e Servizio con 0 h extra + 4 h all'evento), colonne "Ore extra in negozio" / "Ore all'evento", avvisi sul lavoro non contato nei piatti stimati o incompleti.
- 0.1.2 (28/11/2026): id del manifest univoco (prima coincideva con la Cucina), service worker con `cache:'no-cache'` e "Aggiorna ora" che svuota la cache (la barra degli aggiornamenti non spariva).
- 0.1.1 (28/11/2026): accesso separato dalla Cucina (niente più password della Cucina al primo avvio), Cambia password, Blocca ora.
- 0.1.0 (28/11/2026): prima versione. Elenco preventivi, evento e tempi, menù dal ricettario della Cucina, bevande, personale, trasporto, attrezzatura, riepilogo con margine e avvisi, stampa per il cliente e scheda interna, testo da copiare.


## Nuova grafica (16/12/2026, promossa il 16/12 su richiesta di Giovanni)
- Richiesta di Giovanni: app più moderne nello stile di lamagiostra.it, senza perdere funzioni. Solo CSS, in fondo a `stile.css` (blocco "NUOVA GRAFICA"), tutto dentro `@media screen`: stampa, PDF ed etichette (`.lbl`) non cambiano. Nessuna riga di JavaScript toccata (a parte la versione).
- Fondo crema #faf7f1, titoli Georgia, schede arrotondate 18 px, pulsanti 12 px, menu a pillole. Da 1000 px il menu diventa una colonna fissa a sinistra (240 px, `body:has(>header.app:not(.hidden)){padding-left:240px}`); sotto resta in alto.
- Colori: Cucina terracotta #9a4a2a, Etichette verde #25553a (era #5f7a50), Preventivi ardesia #3b5566 (era #2d4b6e). theme-color #f6f2ea.
- Preventivi: tra 1000 e 1399 px lo scontrino a destra è nascosto e si usa la barra `.mini` in basso (prima i pulsanti finivano sotto lo scontrino: 2 test rossi). Corretto anche il pulsante "Margine" della barra in basso, bianco su bianco.
