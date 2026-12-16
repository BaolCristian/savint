# Uscite dalla scheda, dal vivo — progetto

## Perché

Il docente proietta il quiz da un computer e ne usa un secondo, privato, per
tenere d'occhio la classe. Oggi le uscite dalla scheda si vedono solo a partita
finita (salvate a fine domanda, mostrate come testo piccolo nel dettaglio della
sessione). Vuole vederle nel momento in cui accadono, e leggerle meglio.

## Obiettivi

- Sul secondo computer, nella pagina `Sessioni → dettaglio`, un pannello che
  mostra entro un secondo chi è fuori dalla scheda in questo momento.
- Il riepilogo a partita finita più leggibile, con lo stesso linguaggio visivo.

## Fuori dal progetto

- Con l'opzione «schermo intero» spenta nulla cambia per lo studente. Le
  regole su nome e ingresso non cambiano in nessun caso.
- Nessun avviso sullo schermo proiettato (`host-view.tsx`).
- `PlayerPresence` resta com'è. L'unica modifica al database è la colonna
  `Session.schermoIntero` (vedi sotto), con una migrazione NUOVA.
- Le soglie di segnalazione (`SOGLIA_DOMANDE`, `SOGLIA_MS`) restano quelle.

## Da evitare a ogni costo

- Che il secondo computer tolga il controllo al proiettore o possa comandare
  la partita.
- Che i dati delle uscite arrivino a un giocatore (né eventi nella stanza
  comune, né testi in `src/messages`).

## Strade considerate

- **A. Pannello dal vivo con osservatore via socket — scelta.** Avviso
  immediato; coglie anche le uscite di un secondo.
- **B. Pagina che si ricarica ogni 2-3 s.** Più semplice, ma in ritardo e
  cieca alle uscite brevi, che sono il caso che interessa.
- **C. Modalità monitor dentro lo schermo del quiz.** Il server accetta un
  solo schermo docente (`hostSocketId`): andrebbe riscritto il controllo
  della partita.

## Come funziona

### Osservatore

- Nuovo gettone `createObserverToken(sessionId)` accanto a quello del docente
  (`src/lib/socket/host-token.ts`), HMAC con prefisso diverso. Lo calcola la
  pagina del dettaglio sessione, già protetta da login e proprietà.
- Nuovo evento client→server `osserva { sessionId, token }`. Se il gettone è
  valido e la partita è in memoria, il socket entra in una stanza separata
  `osservatori:<sessionId>`. Non entra nella stanza dei giocatori, non diventa
  `__host__`, non tocca `hostSocketId`, non ha comandi.
- Alla connessione riceve una fotografia `statoOsservatore`: fase, numero di
  domanda e totale, e per ogni giocatore: nome, connesso sì/no, ha risposto,
  fuori da (istante o null), uscite e durata nella domanda in corso, e il
  riepilogo delle domande precedenti (uscite, durata, numero di domande).
- Poi riceve eventi piccoli: `uscita`/`rientro` (nome, istante), `risposta`,
  ingresso/uscita/rinomina di un giocatore, inizio e fine domanda, fine partita.
  Gli istanti sono quelli del server; il cronometro "fuori da" lo fa scorrere
  il browser.
- Il riepilogo delle domande precedenti il server lo tiene in memoria nel
  `GameState`, sommando il registro a ogni `chiudiPresenze`.

### Chi ha già risposto

Oggi `puoRegistrare` scarta il segnale. Scelta mia: il segnale continua a non
essere contato né salvato, ma l'osservatore lo riceve marcato "ha già
risposto" e lo mostra in grigio. Lo stesso per le uscite tra una domanda e
l'altra: grigie, non contate. (Lo studente già invia `ps` solo durante la
domanda: se serve coprire anche le pause si allarga `attiva` in
`player-view.tsx`; lasciato al costruttore, da fare solo se non cambia nulla
di visibile per lo studente.)

### Pannello (pagina dettaglio, solo con sessione LOBBY/IN_PROGRESS)

Componente client in cima alla pagina:

```
● IN DIRETTA · Domanda 4 di 12 · hanno risposto 14/22

FUORI ADESSO (2)
┌──────────────────┐ ┌──────────────────┐
│ 🔴 Rossi Marco   │ │ 🔴 Bianchi Sara  │
│ fuori da 0:07    │ │ fuori da 0:02    │
│ 3ª volta · 4 dom.│ │ 1ª volta         │
└──────────────────┘ └──────────────────┘

IN CLASSE (20)
🟢 Verdi L. ✓   🟡 Neri A. (2 uscite · 9 s)   🟢 Gallo P.   ⚫ Costa M. (scollegato)

ULTIMI EVENTI
10:42:15  Rossi Marco è uscito
10:42:09  Neri Anna è rientrata dopo 6 s
```

- Rosso con cronometro: fuori ora. Giallo: è uscito in questa partita. ⚠ se
  supera le soglie esistenti (`daSegnalare`). Grigio: fuori ma ha già risposto.
  ✓: ha risposto. Scollegato: socket caduto.
- "Fuori adesso" ordinato per durata, il più lungo per primo.
- "Ultimi eventi": ultimi 30, solo in memoria del browser.
- Se il collegamento cade: striscia "Collegamento perso, riprovo…"; al
  ricollegamento nuova fotografia. A fine partita il pannello si chiude e la
  pagina si ricarica per mostrare il riepilogo.
- Colori dai token `--brand-*`; testi in `live-presenza-testi.ts` (it/en),
  non in `src/messages`.

### Opzione «Risposte a schermo intero»

Come nella verifica degli esercizi (`usa-sorveglianza.ts`), ma per il quiz live.

- **Dove si sceglie:** un interruttore nella sala d'attesa dello schermo del
  docente, modificabile finché la partita non parte; spento di default.
  Salvato in `Session.schermoIntero Boolean @default(false)` così sopravvive
  a un ricaricamento e si legge nel riepilogo. Il server lo comunica ai
  giocatori all'ingresso e a ogni cambio.
- **Studente, sala d'attesa:** avviso «Questo quiz si gioca a schermo intero»
  con il pulsante «Entra a schermo intero» (il browser lo concede solo dopo
  un tocco dello studente).
- **Studente, durante la partita:** identico alla verifica degli esercizi
  (deciso dal committente: un'uscita può essere involontaria). Compare la
  stessa sovrapposizione della verifica, con gli stessi testi e il solo
  pulsante «Rientra»: un tocco riporta a schermo intero e alla domanda.
  Nessuna punizione oltre alla registrazione dell'uscita; il tempo della
  domanda scorre come sempre.
- **Regole di rilevazione:** con l'opzione accesa valgono quelle della
  verifica, compresa la tolleranza di 2 s sulla perdita di focus
  (`SOGLIA_FOCUS_MS`). Con l'opzione spenta resta il comportamento di oggi.
- **Cosa conta come uscita:** con l'opzione accesa, l'uscita dallo schermo
  intero si aggiunge a scheda nascosta e finestra senza focus; un episodio
  solo finché non sono di nuovo tutte a posto (stessa regola della verifica).
  Viaggia sullo stesso segnale `ps`, con il motivo (`schermo`, `scheda`,
  `focus`); conteggio, soglie e salvataggio sono quelli già esistenti. Il
  motivo non si salva: si vede solo nel pannello dal vivo («uscito dallo
  schermo intero»).
- **Dispositivi senza schermo intero** (Safari su iPhone): lo schermo intero
  non si può chiedere; per loro restano scheda e focus, niente
  sovrapposizione, e nel pannello dal vivo un'etichetta «senza schermo
  intero» accanto al nome.
- La logica condivisibile si estrae da `usa-sorveglianza.ts` senza cambiare
  il comportamento della verifica; se l'estrazione è rischiosa, il quiz
  estende `usePresenza` per conto suo (scelta del costruttore).
- Nel riepilogo a partita finita, accanto allo stato: «Schermo intero: sì».

### Pulsante «Rientra»

Con sessione in corso diventa secondario e chiede conferma: "Prenderai il
controllo del quiz su questo computer". «Termina» ed «Elimina» invariati.

### Riepilogo a partita finita

- Nella classifica, la colonna "Uscite dalla scheda" diventa un'etichetta
  colorata (verde nessuna, gialla alcune, rossa ⚠ oltre soglia) con sotto la
  riga di dettaglio già presente.
- Sotto ogni domanda, i nomi di chi è uscito diventano etichette con
  "volte · durata" invece di una riga di testo grigio.

## Verifiche

- Unità: gettone osservatore; fotografia e riepilogo cumulato; un osservatore
  non può emettere comandi né riceve/produce eventi nella stanza giocatori;
  un giocatore non riceve eventi osservatore.
- Componente: pannello con fotografia + sequenza di eventi (uscita, rientro,
  risposta, scollegamento, cambio domanda).
- A mano: due browser (proiettore + osservatore) e uno studente.

## Lasciato al costruttore

Nomi degli eventi, forma esatta dei tipi, suddivisione in file, dettagli di
stile dentro i vincoli sopra.
