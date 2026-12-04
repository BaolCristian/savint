# Verifica: numeri uguali o diversi per studente — design breve

Data: 2026-12-03. Stato: approvato dal docente in conversazione.

## Perché

Negli esercizi con numeri variabili (molte INVALSI) ogni studente riceve
valori propri: `entraNellaProva` (`src/lib/esercizi/prova-verifica.ts`) crea
ogni `Tentativo` con `seed: randomUUID()`. La scelta «Come estrarre le
domande» decide solo *quali* esercizi, non i numeri dentro. Il docente vuole
poter decidere anche questo, verifica per verifica, e capirlo a colpo
d'occhio.

## Obiettivi

1. Nella pagina «Nuovo compito», con tipo Verifica, il docente sceglie fra
   **numeri diversi per ogni studente** (com'è oggi, predefinito) e **numeri
   uguali per tutti**.
2. La pagina rende evidenti e distinte le due scelte: *quali esercizi* e
   *quali numeri*.
3. Con «uguali», l'anteprima mostra proprio i numeri che avranno gli studenti.
4. La scelta attiva si legge nel riepilogo e nella pagina della verifica.

## Non obiettivi

- I compiti: lì lo studente può ricominciare con numeri nuovi, la scelta non
  avrebbe senso. Resta tutto com'è.
- Cambiare la scelta dopo aver creato la verifica.
- Salvare la scelta nei modelli: oggi un modello salva i blocchi e il tipo,
  non le altre impostazioni della verifica (durata, calcolatrice,
  formulario). Questa segue la stessa regola. *(decisione mia)*

## Anti-obiettivi

- Una verifica già creata cambia comportamento.
- Con «uguali», due studenti vedono numeri diversi sullo stesso esercizio
  (anche in recupero, anche con misura PDP «meno esercizi»).
- L'anteprima mostra numeri che poi non sono quelli della prova.

## Approcci considerati

- **A. Colonna sulla verifica + seme derivato (scelto).** `Verifica.numeriUguali`
  booleano; con `true` il seme del tentativo non è casuale ma calcolato da
  `Compito.drawSeed` e dalla versione dell'esercizio. Nessuno stato in più,
  anteprima e prova coincidono per costruzione, recuperi inclusi.
- **B. Tabella dei semi per verifica.** Un seme salvato per ogni esercizio.
  Stesso risultato con più dati da tenere allineati.
- **C. Scelta per singolo esercizio/blocco.** Più flessibile, ma è una
  seconda decisione da prendere per ogni blocco: va contro «UI molto chiara».

## Come

### Dati

- Migrazione additiva: `Verifica.numeriUguali Boolean @default(false)`.
  Ogni verifica esistente resta «diversi».
- Una sola funzione, usata da prova e anteprima, in un modulo senza
  dipendenze dal server (va importata anche dal client):
  `semeNumeriUguali(drawSeed, esercizioVersioneId)` →
  `` `${drawSeed}:numeri:${esercizioVersioneId}` ``.
- `entraNellaProva`: se `numeriUguali`, il seme di ogni tentativo è
  `semeNumeriUguali(...)`; altrimenti `randomUUID()` come oggi.
- Il seme governa tutto ciò che il motore sorteggia: con «uguali» è uguale
  anche l'ordine delle opzioni mescolate.

### Creazione

- `POST /api/esercizi/compiti`: `verifica.numeriUguali` booleano facoltativo
  (assente = `false`). `assegnaCompito` lo scrive sulla `Verifica`.

### Pagina «Nuovo compito» (solo tipo Verifica)

Il gruppo «Come estrarre le domande» diventa due gruppi di scelte, ognuno con
una riga di spiegazione sotto ogni opzione. Per i compiti il primo gruppo
resta com'è oggi e il secondo non compare.

```
Quali esercizi riceve ogni studente
 (•) Gli stessi per tutta la classe
 ( ) Diversi per ogni studente
     Ognuno riceve la propria estrazione dai blocchi «a caso».

Numeri dentro gli esercizi
 (•) Diversi per ogni studente
     Stesso esercizio, valori diversi: più difficile copiare.
 ( ) Uguali per tutti
     Tutti vedono gli stessi valori: una sola soluzione da correggere.

 ⓘ 3 esercizi su 6 di questa verifica hanno numeri variabili.
```

- La nota conta gli esercizi con numeri variabili fra quelli dell'estrazione
  mostrata nel riepilogo. Nel modo «diversi per ogni studente» il conteggio
  riguarda l'esempio di estrazione, e la nota lo dice.
- Se il conteggio è zero il secondo gruppo è disattivato, con la nota
  «Nessun esercizio di questa verifica ha numeri variabili».
- «Uguali per tutti» resta disponibile anche con esercizi diversi per
  studente: chi riceve lo stesso esercizio vede gli stessi numeri.
  *(decisione mia)*
- Anteprima: con «uguali» ogni esercizio usa `semeNumeriUguali(seme,
  versioneId)`; con «diversi» il seme di oggi, e il testo dell'anteprima
  avvisa che i numeri mostrati sono un esempio.

### Dove si rilegge

- Riepilogo della pagina di creazione e pagina della verifica
  (`/dashboard/esercizi/compiti/[id]`): una riga «Numeri: uguali per tutti» /
  «Numeri: diversi per ogni studente».

## Lasciato a chi costruisce

- Come riconoscere un esercizio «con numeri variabili» dal contenuto Numbas
  (`question.variables` con funzioni di sorteggio: `random`, `shuffle`,
  `deal`, …, e opzioni mescolate). Un falso positivo è accettabile, un falso
  negativo no: nel dubbio conta come variabile.
- Dove far arrivare all'anteprima gli id di versione, se oggi non li ha.
- Testi esatti in `src/messages/*.json` (tutte le lingue presenti).

## Verifiche attese

- Test di dominio: con `numeriUguali` due studenti (uno in recupero, uno con
  «meno esercizi») hanno lo stesso seme sulla stessa versione; senza, semi
  diversi.
- Test della rotta: il campo passa, assente vale `false`, ignorato per i
  compiti.
- Test della pagina: i due gruppi compaiono solo in Verifica; gruppo
  disattivato a conteggio zero; il corpo inviato porta la scelta.

## Decisioni prese durante la costruzione (2026-12-03)

Prevalgono sul testo sopra dove i due divergono.

- **Numeri e ordine delle risposte sono contati separatamente.** Contando le
  risposte mescolate come «numeri variabili», 189 esercizi su 200 del
  catalogo sarebbero risultati variabili. `cosaVaria(content)` restituisce
  `{ numeri, ordineOpzioni }`; la pagina dice «Su N esercizi di questa
  verifica: X con numeri variabili, Y con le sole risposte in ordine
  mescolato.» Il gruppo si chiama «Numeri e ordine delle risposte» e la
  scelta governa entrambe le cose.
- **Con «esercizi diversi per ogni studente» la scelta non si disattiva mai**
  e si salva com'è: il conteggio lì è fatto su un'estrazione di esempio, e
  altri studenti possono ricevere esercizi variabili. La disattivazione (con
  `numeriUguali: false` inviato e «Diversi» mostrato come selezionato) resta
  solo con «gli stessi per tutta la classe» quando nulla varia.
- **«Gli stessi per tutta la classe»** ha la riga d'aiuto «Tutti svolgono gli
  stessi esercizi.»
- **La riga di rilettura** sta nella pagina delle verifiche
  (`/dashboard/esercizi/verifiche/[id]`): la pagina del compito reindirizza
  lì ogni verifica.
