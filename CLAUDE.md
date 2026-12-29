# App Preventivi La Magiostra – note per le modifiche

PWA (HTML/CSS/JS vanilla) per i preventivi di cene, eventi e catering. Utente: solo Giovanni. Interfaccia in italiano. GitHub Pages da `main`, root: https://manfredinigio01-bit.github.io/preventivi-magiostra/ — separata da Cucina ed Etichette: niente codice in comune a runtime (scelta di Giovanni).
Storico completo di versioni e dettagli: `STORIA.md` (aprirlo solo se serve capire perché una cosa è fatta così; cercarci dentro con `grep -n`).

## File da NON aprire
- `lib/jspdf.umd.min.js` (366 KB), `lib/html2canvas.min.js` (199 KB) e le loro copie in `prova/lib/`: mai leggerli né farci passare una ricerca.
- `icons/`, `prova/icons/` (immagini), `package-lock.json`.
- `prova/` è una copia dell'app: si modifica e si cerca SOLO lì. Ricerche sempre così: `grep -rn --exclude-dir={lib,icons,node_modules,.git} PAROLA prova/`
- Di un file grande leggere solo il tratto che serve (prima `grep -n`, poi quelle righe).

## Struttura
- Script classici, variabili globali: l'ORDINE in `index.html` conta. `base` → `foodcost` (COPIA) → `github` → `dati` → `calcolo` → `allergeni` → `blocco` → `schermate` → `stampa` → `avvio` (eventi `data-act`/`data-tab`). File nuovi: anche nella lista `FILES` di `sw.js`.
- CSP `script-src 'self'`, niente script inline né onclick, `connect-src` solo api.github.com. Tutto il testo nell'HTML passa da `esc()`.
- `js/foodcost.js` è una COPIA identica di `orarioFissi`, `baseCost`, `calc` della Cucina: se la Cucina cambia il calcolo, ricopiarle e rilanciare i test.

## Pubblicare
- Passando dalla PROVA come Cucina ed Etichette: `node strumenti/versioni.mjs nuova-prova`, modifiche in `prova/`, `alza X.Y.Z "nota"`, `APP_DIR=prova npm test`, Giovanni prova, copia in Drive, `promuovi`.
- `npm test` (Node 22 + Playwright; in locale `CHROME_PATH=/percorso/chrome npm test`). Gira su GitHub a ogni push: X rossa = non pubblicare.
- Solo dati INVENTATI in `tests/fixtures/`. Prove con dati veri: script in `tests/locale/` (fuori da git).
- Copie in Drive "La Magiostra/software /05-App-Preventivi": prima di ogni `promuovi` zip della nuova versione in `1-IN-USO`, quello di prima in `2-PRECEDENTE`, il più vecchio in `storico` (`preventivi-X.Y.Z.zip`). Gli zip li può spostare il collegamento a Drive (`update_file` con `parentId`), le cartelle delle altre app no.
- La prova sta dentro l'ambito dell'app installata: farla provare in una scheda normale di Edge (fascia gialla con "Torna ai Preventivi veri").

## Dati
- Repo PRIVATO `manfredinigio01-bit/magiostra-cucina-dati` (stesso della Cucina, stessa chiave).
  - `ricettario.json`: della Cucina, **solo lettura** (mai scriverlo da qui: c'è un test). Riletto all'avvio, ogni 10 minuti e al ritorno sulla finestra.
  - `preventivi.json`: unione per `updatedAt` (`touch()`), eliminazioni `deleted:true`. `sanitizeP()` su tutto (impostazioni: `sanitizeImp()`): ogni campo nuovo va aggiunto lì. Campi numerici come stringhe con virgola, calcolo con `num()`/`n0()`.
- Nome del piatto: `src` = provenienza (`r:<id ricetta>` o `a:<id archivio>`), il nome segue la Cucina. `rid` serve SOLO per il costo.
- Catalogo (`buildCat`): ricette della Cucina tranne "Basi…" e "Composte" + piatti dell'archivio non abbinati. Prezzo = `prezzoBanco`, altrimenti `ultimoPrezzo`; €/kg diventa €/etto.
- Costo (`costoRicetta`): costo pieno della Cucina; ricetta con stato ≠ OK = costo "incompleto". Senza costo: stima = prezzo senza IVA × `fc`% (30).

## Prezzi (decisioni di Giovanni)
- Cibo ai prezzi classici al banco (IVA 10% inclusa, scorporata nel calcolo).
- Personale: la preparazione dei piatti NON si conta (è nel food cost). Solo "ore extra in negozio" (`hp`, default 0) e ore all'evento (`he`, solo con servizio). Costo orario = `parametri.costoOrario` della Cucina.
- Modalità `presenti`: `si` (servizio), `consegna`, `ritiro` (niente trasporto); il vecchio valore `no` diventa `consegna`. `oraConsegna` = ora di arrivo, consegna o ritiro. Impostazioni di base (`PV.impostazioni`) valgono per i preventivi NUOVI. Trasporto = km × 2 × viaggi × €/km. Imprevisti % e sconto % sul totale; margine = imponibile − costi.
- Menù al cliente: niente gruppi automatici; campo `g` "Gruppo" scritto a mano, ordine con le frecce. Le portate automatiche (`portataDi`) valgono SOLO per il menù da tavola; il Gruppo scritto a mano vince sempre.
- Piatti: `u` (pz / porz. / g), `m` '' = a ospite oppure 'tot' = in tutto, `pers` = per quante persone.
- Preventivi nuovi senza passaggi nelle tempistiche (`tempi:[]`).

## Allergeni
- Per ogni piatto (`alDi`): 1) ricetta della Cucina da cui viene (`src`, MAI la `rid` del costo) con allergeni confermati → valgono quelli (dalla 0.6.4: "da verificare" se `alNuovi` trova un allergene entrato dopo la conferma); 2) segnati a mano nel preventivo (`l.al`, `l.alOk`, `l.ingr`); 3) "da verificare".
- Scheda ingredienti e allergeni nel formato SICIM; cartellini per i vassoi solo nome + allergeni; nota tracce da `parametri.allergeniLab`. Niente prezzi (test).

## Stampa e PDF
- Fogli: cliente (`stampaCliente`), cucina (`stampaCucina`: solo preparazioni, MAI prezzi, test su "€"), gestione per Giovanni e Chiara (`stampaGestione`), allergeni, cartellini, menù da tavola A5 (`stampaTavola`: MAI prezzi né nome del cliente, test). Al cliente mai costi o margine (test).
- Ogni foglio apre l'anteprima modificabile (`#anteprima`): le correzioni valgono solo per quella stampa, i dati non cambiano (test). PDF con `creaPDF()`: html2canvas + jsPDF, pagine A4 tagliate ai bordi delle righe, mai dentro `.nobr`, `.chiusura`, `.ess`, `.tot3`, `.all`, `.firma`. Librerie in `lib/` (licenze in `lib/LEGGIMI.txt`), caricate solo al primo PDF. Stili dei fogli fuori da `@media print` (classe `.foglio`).
- Menù da tavola: fondo beige #F4F0E9, verde #26411B, `icons/logo-verde.png`. La riga "Per allergie e intolleranze chiedete al nostro personale" è stata tolta: non rimetterla.

## Sicurezza e identità
- Password solo dei Preventivi (separata dalla Cucina, decisione di Giovanni): mai leggere la banca dati `cucina-magiostra` del browser (test). AES-GCM 256, PBKDF2 600.000, blocco dopo 30 minuti, "Ricorda questo computer". Rifiuta archivi pubblici.
- Manifest `"id": "/preventivi-magiostra/"`: NON cambiarlo mai (con `"./"` Edge ha sovrascritto l'app Cucina, 28/11/2026). C'è un test.
- Ogni azione che aggiunge o toglie righe fa `commit(); render();`. Mai `outs()` prima di `render()`.
- Grafica (16/12): solo CSS in fondo a `stile.css` dentro `@media screen`; colore ardesia #3b5566. Tra 1000 e 1399 px lo scontrino a destra è nascosto (barra `.mini` in basso).
