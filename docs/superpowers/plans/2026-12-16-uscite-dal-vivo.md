# Uscite dalla scheda dal vivo — piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** il docente vede su un secondo computer, entro un secondo, chi esce dalla scheda durante un quiz live; può chiedere le risposte a schermo intero; il riepilogo finale è più leggibile.

**Architecture:** un socket «osservatore» (gettone HMAC proprio, stanza separata, nessun comando) riceve dal server una fotografia a ogni cambiamento di struttura e piccoli eventi per uscite, rientri e risposte. La logica sta in un modulo puro (`live-osservatore.ts`) provato da test; `server.ts` fa solo da filo. Lo schermo intero riusa `useSorveglianza` della verifica senza modificarlo.

**Tech Stack:** Next.js (App Router), socket.io, Prisma, vitest + Testing Library, Tailwind con token `--brand-*`.

**Spec:** `docs/superpowers/specs/2026-12-16-uscite-dal-vivo-design.md`

## Global Constraints

- Ramo `feat/uscite-dal-vivo`, in un worktree.
- I dati delle uscite vanno SOLO alla stanza `osservatori:<sessionId>`: mai `io.to(room(id))`, mai un `socket.emit` verso un giocatore.
- L'osservatore non entra nella stanza dei giocatori, non imposta `currentPlayerName`, `isHost`, `hostSocketId`.
- Testi del docente in `src/lib/live-presenza-testi.ts` (it + en), non in `src/messages`. Testi dello studente (schermo intero) in `src/messages/it.json` e `en.json`.
- `PlayerPresence`, `SOGLIA_DOMANDE` (3), `SOGLIA_MS` (20 000), `SOGLIA_FOCUS_MS` (2000) non cambiano. `usa-sorveglianza.ts` non si modifica.
- Con `schermoIntero` spento lo studente non vede e non invia nulla di diverso da oggi, salvo che `ps` continua anche dopo la risposta (il server già lo scarta dal conteggio).
- Database: una sola migrazione NUOVA; mai toccare migrazioni esistenti; mai `--shadow-database-url` sul DB di sviluppo; `npx prisma generate` come comando a sé prima dei test.
- Test: `npx vitest run <file>` per il singolo file; la suite intera (`npm run test:run`) una volta sola alla fine, mai due insieme.
- Colori dai token `--brand-*` / classi già usate nella pagina sessione (amber per l'avviso).

## Review Focus

1. L'osservatore apre la pagina prima che il docente apra il quiz (partita non ancora in memoria): il pannello mostra «In attesa che il quiz venga aperto» e si aggancia da solo quando parte. → Task 4.
2. Uno studente si scollega (chiude il browser) mentre è fuori: non resta rosso col cronometro all'infinito; diventa «scollegato». → Task 2.
3. L'osservatore perde e ritrova la rete: riceve una fotografia nuova, i conteggi non raddoppiano, il cronometro non va mai sotto 0:00 anche con orologi dei due computer diversi. → Task 4.
4. Dispositivo senza schermo intero o richiesta rifiutata dal browser: nessuna sovrapposizione che non si può chiudere; il docente vede «senza schermo intero». → Task 7.
5. Gettone osservatore di un'altra sessione, vuoto o non stringa: nessun dato, nessun errore che riveli qualcosa. → Task 1, Task 3.

---

### Task 1: gettone dell'osservatore

**Files:**
- Modify: `src/lib/socket/host-token.ts`
- Test: `src/lib/socket/__tests__/host-token.test.ts` (creare se manca)

**Interfaces:**
- Produces: `createObserverToken(sessionId: string): string`, `verifyObserverToken(sessionId: string, token: unknown): boolean`

- [ ] **Step 1: test che falliscono**

```ts
it("il gettone osservatore vale solo per la sua sessione", () => {
  const t = createObserverToken("s1");
  expect(verifyObserverToken("s1", t)).toBe(true);
  expect(verifyObserverToken("s2", t)).toBe(false);
});
it("non è intercambiabile con quello del docente", () => {
  expect(verifyObserverToken("s1", createHostToken("s1"))).toBe(false);
  expect(verifyHostToken("s1", createObserverToken("s1"))).toBe(false);
});
it.each([undefined, null, "", 42, {}])("rifiuta %p", (v) => {
  expect(verifyObserverToken("s1", v)).toBe(false);
});
```
(impostare `process.env.AUTH_SECRET = "x"` nel `beforeAll`)

- [ ] **Step 2:** `npx vitest run src/lib/socket/__tests__/host-token.test.ts` → FAIL (funzioni assenti)
- [ ] **Step 3:** implementare con HMAC di `live-observer:${sessionId}`, riusando `secret()` e il confronto a tempo costante già presenti (estrarre una funzione interna comune).
- [ ] **Step 4:** stesso comando → PASS
- [ ] **Step 5:** commit `feat(live): gettone dell'osservatore`

---

### Task 2: modulo puro dell'osservatore

**Files:**
- Create: `src/lib/live-osservatore.ts`
- Test: `src/lib/__tests__/live-osservatore.test.ts`

**Interfaces:**
- Consumes: `RegistroPresenze`, `RigaPresenza`, `daSegnalare` da `src/lib/live-presenza.ts`
- Produces:

```ts
export type MotivoUscita = "scheda" | "focus" | "schermo";
export type Cumulato = { count: number; totalMs: number; domande: number };
/** Chi è fuori in questo istante; `contata` falso = ha già risposto (grigio). */
export type FuoriOra = { da: number; motivo: MotivoUscita; contata: boolean };
export type GiocatoreOsservato = {
  nome: string;
  connesso: boolean;
  haRisposto: boolean;
  fuori: FuoriOra | null;
  /** Uscite già chiuse o aperte della domanda in corso (count comprende quella aperta). */
  domanda: { count: number; totalMs: number };
  precedenti: Cumulato;
  senzaSchermoIntero: boolean;
};
export type StatoOsservatore = {
  fase: "lobby" | "in-question" | "between-questions" | "ended";
  /** 1-based; 0 in sala d'attesa. */
  domanda: number;
  totaleDomande: number;
  schermoIntero: boolean;
  /** Date.now() del server quando la fotografia è stata scattata. */
  oraServer: number;
  giocatori: GiocatoreOsservato[];
};
export type EventoOsservatore =
  | { tipo: "uscita"; nome: string; at: number; motivo: MotivoUscita; contata: boolean }
  | { tipo: "rientro"; nome: string; at: number }
  | { tipo: "risposta"; nome: string };

/** Somma le righe di una domanda chiusa nel cumulato della partita. */
export function accumula(prec: Map<string, Cumulato>, righe: RigaPresenza[]): void;
export function fotografia(i: {
  fase: StatoOsservatore["fase"]; indiceDomanda: number; totaleDomande: number; schermoIntero: boolean; ora: number;
  giocatori: { nome: string; connesso: boolean; senzaSchermoIntero: boolean }[];
  risposte: ReadonlySet<string>; registro: RegistroPresenze;
  fuori: ReadonlyMap<string, FuoriOra>; precedenti: ReadonlyMap<string, Cumulato>;
}): StatoOsservatore;
/** Applica un evento alla fotografia (usata dal browser). Non muta l'ingresso. */
export function applica(stato: StatoOsservatore, e: EventoOsservatore): StatoOsservatore;
/** Totale della partita per il colore: precedenti + domanda in corso. */
export function totale(g: GiocatoreOsservato): Cumulato;
/** Normalizza il motivo arrivato dal client; qualunque altro valore → "scheda". */
export function motivoDa(v: unknown): MotivoUscita;
```

- [ ] **Step 1: test che falliscono** — uno per riga:
  - `accumula` due volte per lo stesso nome: `count` e `totalMs` sommati, `domande` 2; righe con `count 0` ignorate.
  - `fotografia`: esclude `__host__`; `domanda` = `indiceDomanda + 1`, 0 se `fase` è `lobby`; un giocatore assente da registro/fuori/precedenti ha zeri e `fuori: null`; ordine alfabetico per `nome`.
  - `fotografia`: giocatore con `connesso: false` ha sempre `fuori: null` anche se presente nella mappa `fuori` (Review Focus 2).
  - `applica` uscita contata: `fuori` valorizzato, `domanda.count` +1. Uscita con `contata: false`: `fuori` valorizzato, `domanda.count` invariato.
  - `applica` rientro dopo uscita contata a `at: 1000` con rientro `at: 7000`: `fuori: null`, `domanda.totalMs` +6000. Dopo uscita non contata: `totalMs` invariato. Rientro senza uscita, o `at` precedente a `da`: stato invariato salvo `fuori: null`, mai `totalMs` negativo.
  - `applica` risposta: `haRisposto: true`; se era fuori con `contata: true` l'uscita resta rossa (è cominciata prima della risposta).
  - `applica` su nome sconosciuto: restituisce lo stesso stato.
  - `applica` non muta l'oggetto ricevuto (`Object.freeze` profondo sull'ingresso).
  - `totale`: `precedenti {2, 9000, 2}` + `domanda {1, 500}` → `{3, 9500, 3}`; con `domanda.count 0` → `domande` resta 2.
  - `motivoDa("schermo")` → `"schermo"`; `motivoDa(undefined)`, `motivoDa("x")`, `motivoDa(3)` → `"scheda"`.
- [ ] **Step 2:** `npx vitest run src/lib/__tests__/live-osservatore.test.ts` → FAIL
- [ ] **Step 3:** implementare.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** commit `feat(live): fotografia ed eventi per l'osservatore`

---

### Task 3: il server parla all'osservatore

**Files:**
- Modify: `src/types/index.ts` (eventi socket)
- Modify: `src/lib/socket/server.ts`
- Modify: `src/components/live/player-view.tsx` (chiamata a `usePresenza`, riga ~636)
- Test: `src/lib/__tests__/live-osservatore.test.ts` (aggiunte), `src/components/live/__tests__/usa-presenza.test.ts` (se cambia la firma)

**Interfaces:**
- Consumes: tutto il Task 2; `verifyObserverToken` (Task 1)
- Produces (in `src/types/index.ts`):

```ts
// ServerToClientEvents
statoOsservatore: (data: StatoOsservatore) => void;
eventoOsservatore: (data: EventoOsservatore) => void;
/** Partita finita o annullata. */
fineOsservazione: () => void;
// ClientToServerEvents
osserva: (data: { sessionId: string; token: string }) => void;
ps: (data: { on: boolean; m?: MotivoUscita }) => void;   // m aggiunto
```

- [ ] **Step 1:** in `GameState` aggiungere `fuori: Map<string, FuoriOra>` e `presenzePrecedenti: Map<string, Cumulato>` (vuote alla creazione, riga ~417).
- [ ] **Step 2:** funzioni locali in `server.ts`:
  - `stanzaOsservatori(sessionId: string): string` → `` `osservatori:${sessionId}` ``
  - `scattaFotografia(io, game): StatoOsservatore` — raccoglie da `game` e chiama `fotografia`; `connesso` = il socket del giocatore esiste ed è `connected`.
  - `aggiornaOsservatori(io, game): void` — emette `statoOsservatore` alla stanza osservatori.
- [ ] **Step 3:** gestore `osserva`: se `verifyObserverToken` fallisce o `sessionId` non è una stringa → `return` in silenzio (Review Focus 5). Altrimenti `socket.join(stanzaOsservatori(sessionId))` SEMPRE (anche se la partita non è ancora in memoria: così la prima `aggiornaOsservatori` lo raggiunge, Review Focus 1), e se la partita c'è `socket.emit("statoOsservatore", …)`. Non toccare `currentSessionId`, `currentPlayerName`, `isHost`.
- [ ] **Step 4:** gestore `ps` (riga ~799). Nuova regola, mantenendo il controllo sul socket corrente:
  - `on === false`, fase `in-question`, giocatore vero, non già in `game.fuori`: `contata = puoRegistrare(…)`; se `contata` → `segnaVia` come oggi; in ogni caso `game.fuori.set(nome, { da: now, motivo: motivoDa(data.m), contata })` ed `eventoOsservatore` `uscita`.
  - `on === true`: `segnaTornato` come oggi; se era in `game.fuori` → toglierlo ed emettere `rientro`.
- [ ] **Step 5:** `submitAnswer`, dove oggi emette `answerCount` (riga ~700): emettere anche `eventoOsservatore { tipo: "risposta", nome }` agli osservatori.
- [ ] **Step 6:** `chiudiPresenze` (riga ~1309): dopo `chiudiTutti`, `accumula(game.presenzePrecedenti, righe(game.presenze))` e `game.fuori.clear()`. Verificare che il `game.presenze.clear()` dell'avvio domanda (riga ~1449) resti dopo.
- [ ] **Step 7:** chiamare `aggiornaOsservatori(io, game)` dopo: ingresso e rientro di un giocatore (`joinSession`, `rejoinSession`), `leaveSession`, disconnessione, `kickPlayer`, `renamePlayer`, avvio domanda (dove emette `questionStart`), fine di `runShowResults`. In ognuno dei punti dove oggi si chiama `segnaTornato` per un giocatore che se ne va, togliere anche il nome da `game.fuori`. Emettere `fineOsservazione` agli osservatori in `endGame`, `cancelGame` e nella pulizia automatica (riga ~305).
- [ ] **Step 8:** `player-view.tsx`: `usePresenza` attiva per tutta la domanda, anche dopo la risposta: condizione `phase === "question" && !testMode`. (Lo schermo intero arriva al Task 7.)
- [ ] **Step 9:** `npx tsc --noEmit` → nessun errore; `npx vitest run src/lib/__tests__ src/components/live/__tests__` → PASS.
- [ ] **Step 10:** rileggere il diff di `server.ts` cercando `eventoOsservatore|statoOsservatore`: ogni emissione deve avere come destinatario `stanzaOsservatori(...)` o il socket che ha appena fatto `osserva`. Nessun'altra.
- [ ] **Step 11:** commit `feat(live): il server avvisa l'osservatore di uscite, rientri e risposte`

---

### Task 4: pannello dal vivo

**Files:**
- Create: `src/components/live/pannello-dal-vivo.tsx` (client)
- Create: `src/components/live/usa-osservatore.ts` (client hook)
- Modify: `src/lib/live-presenza-testi.ts` (+ commento in testa: ora importabile anche dai componenti client della dashboard del docente)
- Test: `src/components/live/__tests__/pannello-dal-vivo.test.tsx`, `src/components/live/__tests__/usa-osservatore.test.ts`, `src/lib/__tests__/live-presenza-testi.test.ts`

**Interfaces:**
- Consumes: tipi e `applica`, `totale` (Task 2); eventi socket (Task 3); `daSegnalare`; la fabbrica del socket in `src/lib/socket/client.ts`
- Produces:

```ts
export type VoceRegistro = { at: number; nome: string; tipo: "uscita" | "rientro"; motivo?: MotivoUscita; durataMs?: number };
export function useOsservatore(sessionId: string, token: string): {
  stato: StatoOsservatore | null;   // null = partita non ancora aperta
  collegato: boolean;
  finita: boolean;
  /** oraServer − Date.now() del browser, misurato all'ultima fotografia. */
  scartoMs: number;
  registro: VoceRegistro[];         // più recente per primo, al massimo 30
};
export function PannelloDalVivo(p: { sessionId: string; token: string; locale: string }): JSX.Element;
```

Testi nuovi in `TestiPresenza` (it / en): `inDiretta` «In diretta» / «Live»; `inAttesa` «In attesa che il quiz venga aperto» / «Waiting for the quiz to be opened»; `collegamentoPerso` «Collegamento perso, riprovo…» / «Connection lost, retrying…»; `domandaDi(n, tot)` «Domanda n di tot»; `hannoRisposto(n, tot)` «hanno risposto n/tot»; `fuoriAdesso(n)` «Fuori adesso (n)»; `inClasse(n)` «In classe (n)»; `fuoriDa(ms)` «fuori da m:ss»; `ennesimaVolta(n)` «nª volta»; `motivo(m)` → «ha cambiato scheda» / «finestra senza focus» / «uscito dallo schermo intero»; `giaRisposto` «ha già risposto»; `scollegato`; `senzaSchermoIntero` «senza schermo intero»; `ultimiEventi`; `eUscito(nome)`; `eRientrato(nome, ms)` «… è rientrato dopo 6 s»; `nessunoFuori` «Nessuno è fuori»; `schermoInteroSi` «Schermo intero: sì».

- [ ] **Step 1: test dell'hook** (socket finto con `on/off/emit`):
  - alla connessione emette `osserva { sessionId, token }`; lo riemette a ogni riconnessione e, finché `stato` è `null`, ogni 5 s (timer finti) — Review Focus 1.
  - `statoOsservatore` sostituisce lo stato per intero e ricalcola `scartoMs` — dopo una riconnessione i conteggi sono quelli della fotografia, non sommati (Review Focus 3).
  - `eventoOsservatore` passa da `applica`; uscita e rientro aggiungono una voce al registro; il rientro ha `durataMs = at − da`; 31 eventi → 30 voci.
  - `fineOsservazione` → `finita: true`.
  - allo smontaggio toglie gli ascoltatori e chiude il socket.
- [ ] **Step 2: test del pannello** (hook simulato):
  - `stato: null` → testo `inAttesa`.
  - un giocatore con `fuori {contata: true}` sta sotto «Fuori adesso (1)» col cronometro; con `oraServer` e `da` che danno 7 s mostra `0:07`; con `da` nel futuro (orologi sfasati) mostra `0:00`, mai negativo (Review Focus 3).
  - due fuori: prima quello fuori da più tempo.
  - `fuori {contata: false}` → in «In classe» con l'etichetta `giaRisposto`, non in «Fuori adesso».
  - `totale` oltre soglia (`daSegnalare`) → «⚠» accanto al nome.
  - `connesso: false` → etichetta `scollegato`; `senzaSchermoIntero: true` con `stato.schermoIntero` → etichetta `senzaSchermoIntero` (non mostrata se `schermoIntero` è falso).
  - `collegato: false` → striscia `collegamentoPerso`.
  - `finita: true` → chiama `router.refresh()` una volta.
  - un nome come `<b>x</b>` compare come testo.
- [ ] **Step 3:** eseguire i due file → FAIL
- [ ] **Step 4:** implementare. Il cronometro: un solo `setInterval` da 1 s nel pannello, attivo solo se qualcuno è fuori. Disposizione come nello schizzo della spec: intestazione, griglia «Fuori adesso» (schede rosse), elenco compatto «In classe» (verde / giallo se `totale.count > 0` / grigio), «Ultimi eventi» con ora locale `HH:MM:SS`. `aria-live="polite"` sulla sezione «Fuori adesso».
- [ ] **Step 5:** PASS, più `npx vitest run src/lib/__tests__/live-presenza-testi.test.ts` (aggiungere un caso per `fuoriDa(67000)` → «fuori da 1:07» e per `motivo` nelle due lingue).
- [ ] **Step 6:** commit `feat(sessioni): pannello dal vivo delle uscite`

---

### Task 5: la pagina della sessione

**Files:**
- Modify: `src/app/(dashboard)/dashboard/sessions/[id]/page.tsx`
- Create: `src/app/(dashboard)/dashboard/sessions/[id]/rientra-button.tsx` (client)
- Test: `src/app/(dashboard)/dashboard/sessions/[id]/__tests__/classifica-presenza.test.tsx` (aggiunte), `.../__tests__/rientra-button.test.tsx`

**Interfaces:**
- Consumes: `PannelloDalVivo` (Task 4), `createObserverToken` (Task 1), `daSegnalare`

- [ ] **Step 1: test che falliscono**
  - pagina con `status: "IN_PROGRESS"`: rende `PannelloDalVivo` con `sessionId` e un gettone non vuoto; con `status: "FINISHED"` non lo rende.
  - `RientraButton`: il clic NON apre subito `/live/host/<id>`; mostra la conferma «Prenderai il controllo del quiz su questo computer»; «Annulla» chiude, «Conferma» apre il collegamento in una nuova scheda. Seguire il modo di chiedere conferma già usato da `TerminateButton`.
  - classifica: giocatore senza uscite → etichetta verde «—»/nessuna; con uscite sotto soglia → etichetta gialla con `volte · durata`; oltre soglia → etichetta rossa con «⚠»; la riga di dettaglio (`inDomande · giusteDopo`) resta.
  - dettaglio domanda: ogni nome uscito è un'etichetta a sé con `volte · durata`.
- [ ] **Step 2:** eseguire → FAIL
- [ ] **Step 3:** implementare: pannello sopra la griglia quando `LOBBY`/`IN_PROGRESS`; «Rientra» sostituito da `RientraButton` in stile secondario (bordo, non pieno); etichette colorate al posto delle righe 419-431 e 484-497. Testi di conferma in `live-presenza-testi.ts`? No: sono generici della pagina → nel namespace già usato dalla pagina in `src/messages` (`rejoinConfirmTitle`, `rejoinConfirmBody`, it + en).
- [ ] **Step 4:** PASS
- [ ] **Step 5:** commit `feat(sessioni): pannello dal vivo nella pagina, conferma su Rientra, riepilogo a etichette`

---

### Task 6: opzione «schermo intero» — database, server, docente

**Files:**
- Modify: `prisma/schema.prisma` (`Session.schermoIntero Boolean @default(false)`)
- Create: `prisma/migrations/<timestamp>_sessione_schermo_intero/migration.sql`
- Modify: `src/types/index.ts`, `src/lib/socket/server.ts`, `src/components/live/host-view.tsx`, `src/app/(live)/live/host/[sessionId]/page.tsx`, `src/app/(dashboard)/dashboard/sessions/[id]/page.tsx`, `src/messages/it.json`, `src/messages/en.json`
- Test: `src/components/live/__tests__/host-view-schermo-intero.test.tsx`

**Interfaces:**
- Produces (in `src/types/index.ts`):

```ts
// ClientToServerEvents
/** Solo docente, solo in sala d'attesa. */
impostaSchermoIntero: (data: { on: boolean }) => void;
/** Il giocatore dice se il suo browser può andare a schermo intero. */
sf: (data: { ok: boolean }) => void;
// ServerToClientEvents
schermoIntero: (data: { on: boolean }) => void;
// gameState e rejoinSuccess: campo in più  schermoIntero?: boolean
```
- `GameState.schermoIntero: boolean`; ogni giocatore in `game.players` porta `senzaSchermoIntero: boolean` (default `false`).

- [ ] **Step 1:** schema + `npx prisma migrate dev --name sessione_schermo_intero` (senza `--shadow-database-url`), poi a parte `npx prisma generate`.
- [ ] **Step 2: test** `host-view`: in sala d'attesa c'è un interruttore «Risposte a schermo intero» (`role="switch"`), spento se `session.schermoIntero` è falso; il clic emette `impostaSchermoIntero { on: true }`; fuori dalla sala d'attesa l'interruttore non c'è. → FAIL
- [ ] **Step 3:** server: `GameState.schermoIntero` letto dalla sessione alla creazione del gioco; gestore `impostaSchermoIntero` (via `hostGame()`, ignorato se `game.phase !== "lobby"` o `on` non booleano): aggiorna `prisma.session`, `game.schermoIntero`, emette `schermoIntero { on }` alla stanza dei giocatori (non è un dato riservato) e `aggiornaOsservatori`. Aggiungere `schermoIntero` a `gameState` (riga ~523) e a `rejoinSuccess`. Gestore `sf`: giocatore vero sul suo socket corrente → `senzaSchermoIntero = data.ok !== true`, poi `aggiornaOsservatori`. Passare `game.schermoIntero` e `senzaSchermoIntero` a `fotografia`.
- [ ] **Step 4:** `host-view.tsx` e pagina host: prop `session.schermoIntero`, interruttore in sala d'attesa con testo d'aiuto «Chi esce dallo schermo intero viene segnalato» (chiavi `fullscreenOption`, `fullscreenOptionHelp`, it + en).
- [ ] **Step 5:** pagina sessione: accanto allo stato, se `session.schermoIntero`, il testo `schermoInteroSi`.
- [ ] **Step 6:** PASS; `npx tsc --noEmit` pulito.
- [ ] **Step 7:** commit `feat(live): opzione «risposte a schermo intero» per il docente`

---

### Task 7: schermo intero — lo studente

**Files:**
- Create: `src/components/live/usa-schermo-intero.ts`
- Modify: `src/components/live/player-view.tsx`, `src/messages/it.json`, `src/messages/en.json`
- Test: `src/components/live/__tests__/usa-schermo-intero.test.ts`, `src/components/live/__tests__/player-view-schermo-intero.test.tsx`

**Interfaces:**
- Consumes: `useSorveglianza` da `src/components/esercizi/verifica/usa-sorveglianza.ts` (invariato); eventi `schermoIntero`, `sf`, `ps` con `m` (Task 3, 6)
- Produces:

```ts
export function useSchermoIntero(): {
  /** Il browser offre l'API (falso su Safari per iPhone). */
  supportato: boolean;
  attivo: boolean;
  /** Da chiamare dentro un clic. Non lancia mai. */
  entra: () => Promise<void>;
};
```

Testi dello studente (namespace di `player-view`): `fullscreenNotice` «Questo quiz si gioca a schermo intero»; `fullscreenEnter` «Entra a schermo intero»; `fullscreenOutTitle` «Sei uscito dallo schermo intero — rientra»; `fullscreenOutBody` «L'uscita è stata registrata. Il quiz continua e il tempo scorre.»; `fullscreenBack` «Rientra» (+ en).

- [ ] **Step 1: test dell'hook:** `supportato` segue `document.fullscreenEnabled`; `attivo` segue `fullscreenchange`; `entra()` chiama `requestFullscreen` e, se questo rifiuta, non lancia.
- [ ] **Step 2: test di `player-view`** (socket finto):
  - `gameState { schermoIntero: true }` in sala d'attesa → avviso e pulsante `fullscreenEnter`; emette `sf { ok: true }` (o `false` se non supportato). Con `schermoIntero` falso: nessuno dei due, nessun `sf`.
  - l'evento `schermoIntero { on }` in sala d'attesa fa comparire/sparire l'avviso.
  - domanda in corso, opzione accesa, non a schermo intero → sovrapposizione `role="dialog"` con `fullscreenOutTitle`; emesso `ps { on: false, m: "schermo" }`; clic su `fullscreenBack` chiama `entra`; al ritorno a schermo intero la sovrapposizione sparisce ed è emesso `ps { on: true }`.
  - opzione accesa ma `supportato` falso → MAI sovrapposizione; scheda nascosta → `ps { on: false, m: "scheda" }` (Review Focus 4).
  - opzione accesa, `requestFullscreen` che rifiuta sempre → la sovrapposizione resta con il pulsante attivo, nessun ciclo di richieste automatiche (una chiamata per clic) (Review Focus 4).
  - opzione spenta → `ps` come oggi, senza `m`; nessuna sovrapposizione.
  - modalità di prova (`testMode`) → nulla di tutto questo.
- [ ] **Step 3:** eseguire → FAIL
- [ ] **Step 4:** implementare in `player-view.tsx`:
  - stato `schermoIntero` da `gameState`, `rejoinSuccess`, evento `schermoIntero`.
  - opzione spenta: `usePresenza` come dopo il Task 3.
  - opzione accesa: `usePresenza` disattivata; `useSorveglianza({ attiva: phase === "question" && !testMode, scartoMs: 0, onEvento })` dove `USCITA` → `ps { on: false, m }` con `SCHERMO_INTERO→"schermo"`, `SCHEDA→"scheda"`, `FOCUS→"focus"`, e `RIENTRO` → `ps { on: true }`.
  - sovrapposizione: stessa struttura e classi di `prova-verifica-client.tsx:602-613`, mostrata quando opzione accesa, partita avviata, `supportato` e non `attivo`; anche tra una domanda e l'altra (lì non parte alcun `ps`).
  - all'uscita dalla partita e al podio: `document.exitFullscreen()` se attivo, ignorando l'errore.
- [ ] **Step 5:** PASS; rieseguire `src/components/live/__tests__` per intero → PASS.
- [ ] **Step 6:** commit `feat(live): lo studente a schermo intero, con rientro a un tocco`

---

### Task 8: prova d'insieme

- [ ] **Step 1:** `npx prisma generate`, poi (comando a sé) `npm run test:run` → tutto verde. `npm run lint` e `npx tsc --noEmit` puliti.
- [ ] **Step 2: a mano**, tre finestre (proiettore, osservatore in `Sessioni → dettaglio`, studente in finestra anonima):
  1. osservatore aperto prima del quiz → «In attesa…», poi si aggancia da solo all'apertura.
  2. studente cambia scheda durante la domanda → rosso entro 1 s, cronometro che scorre; rientra → giallo, voce in «Ultimi eventi».
  3. studente risponde e poi esce → grigio «ha già risposto», conteggio invariato.
  4. studente chiude la finestra mentre è fuori → «scollegato», niente cronometro.
  5. opzione schermo intero accesa: avviso in sala d'attesa; Esc durante la domanda → sovrapposizione, rosso «uscito dallo schermo intero» dall'osservatore; «Rientra» ripristina.
  6. osservatore preme «Rientra» → conferma; annotare cosa succede al proiettore se si conferma e riferirlo al committente.
  7. nella finestra dello studente, pannello Rete → WS: nessun messaggio `statoOsservatore`/`eventoOsservatore`.
  8. fine partita → il pannello sparisce, riepilogo con etichette e «Schermo intero: sì».
- [ ] **Step 3:** aggiornare `src/app/(legal)/help/page.tsx` se descrive le uscite dalla scheda (una frase sul pannello dal vivo e sull'opzione schermo intero); commit `docs(help): uscite dal vivo e schermo intero`.
