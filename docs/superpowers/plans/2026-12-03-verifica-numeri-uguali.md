# Verifica: numeri uguali o diversi — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nella verifica il docente sceglie se gli esercizi con numeri variabili danno a tutti gli stessi numeri o numeri diversi per studente, con una UI che distingue chiaramente «quali esercizi» da «quali numeri».

**Architecture:** Una colonna booleana `Verifica.numeriUguali` (default `false` = comportamento di oggi). Con `true` il seme di ogni `Tentativo` della prova non è casuale ma derivato da `Compito.drawSeed` + id della versione, con una sola funzione pura usata da prova e anteprima.

**Tech Stack:** Next.js 16, Prisma/Postgres, next-intl (`src/messages/it.json`, `en.json`), vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-03-verifica-numeri-uguali-design.md`

## Global Constraints

- Predefinito `false`: ogni verifica esistente e ogni corpo senza il campo resta «diversi per ogni studente».
- Solo tipo VERIFICA. Per i compiti niente cambia, né a schermo né nei dati.
- Seme comune: esattamente `` `${drawSeed}:numeri:${esercizioVersioneId}` ``.
- Migrazione **nuova e additiva**, scritta a mano; mai toccare una migrazione già applicata. Applicare con `npx prisma migrate deploy`; **mai** `migrate dev` né il DB di sviluppo come shadow database.
- Dopo la modifica allo schema: `npx prisma generate` come comando a sé, **prima** dei test e non nello stesso comando.
- Mai due suite di test insieme (usano lo stesso DB di sviluppo).
- Fetch client verso `/api` sempre con `withBasePath`.
- Ogni testo nuovo in **entrambi** `src/messages/it.json` e `src/messages/en.json`.
- Commenti e nomi in italiano, come il resto di `src/lib/esercizi`.

## Review Focus

1. Studente in **recupero** o con **«meno esercizi»** su una verifica «uguali»: stessi numeri dei compagni sulla stessa versione. (Task 1)
2. Modo «esercizi diversi per studente» + «numeri uguali»: due studenti con la stessa versione hanno lo stesso seme, a prescindere dalla posizione. (Task 1)
3. Corpo della rotta con `numeriUguali: true` ma `tipo` COMPITO o assente: ignorato, nessun errore, nessuna `Verifica`. (Task 2)
4. Esercizio senza `variables` ma con opzioni mescolate: conta come variabile (falso negativo vietato). Contenuto malformato/`null`: conta come variabile, non lancia. (Task 3)
5. Il docente sceglie «Uguali», poi cambia i blocchi finché nessun esercizio è variabile: il gruppo si disattiva e il corpo inviato porta `numeriUguali: false`. (Task 4)

---

### Task 1: Colonna, seme comune, ingresso nella prova

**Files:**
- Create: `prisma/migrations/20261203100000_verifica_numeri_uguali/migration.sql`
- Modify: `prisma/schema.prisma` (model `Verifica`)
- Create: `src/lib/esercizi/seme-numeri.ts`
- Modify: `src/lib/esercizi/prova-verifica.ts` (`entraNellaProva`, riga `seed: randomUUID()`), e dove serve `src/lib/esercizi/verifiche.ts` (`sincronizzaVerifica` deve restituire `numeriUguali` e il `drawSeed` del compito)
- Test: `src/lib/esercizi/__tests__/seme-numeri.test.ts`; il file di test esistente che copre `entraNellaProva` (cercalo con `grep -rl entraNellaProva src --include=*.test.ts`)

**Interfaces:**
- Produces: `semeNumeriUguali(drawSeed: string, esercizioVersioneId: string): string` — modulo puro, nessun import dal server (lo importa anche il client). Colonna `Verifica.numeriUguali: boolean`.

- [ ] **Step 1: test che falliscono**

```ts
// seme-numeri.test.ts
expect(semeNumeriUguali("abc", "v1")).toBe("abc:numeri:v1");
```

Nel test di `entraNellaProva`, sullo schema dei test esistenti (stesse fabbriche):
- `numeriUguali: true`: due studenti entrano → per ogni `esercizioVersioneId` i due `Tentativo.seed` sono uguali e valgono `semeNumeriUguali(drawSeed, versioneId)`.
- stesso, con il secondo studente in recupero e con `menoEsercizi: true` → sui tentativi che ha, stesso seme del primo.
- compito in modo STUDENTE con `numeriUguali: true` → ogni tentativo ha `semeNumeriUguali(drawSeed, suaVersione)`.
- `numeriUguali: false` → i semi dei due studenti sulla stessa versione sono diversi.

- [ ] **Step 2:** eseguire i due file, devono fallire.
- [ ] **Step 3:** migrazione `ALTER TABLE "Verifica" ADD COLUMN "numeriUguali" BOOLEAN NOT NULL DEFAULT false;` con un commento in testa; campo nello schema con commento (cosa vuol dire, default = com'era). `npx prisma migrate deploy`, poi `npx prisma generate` (comandi separati).
- [ ] **Step 4:** `seme-numeri.ts`; in `entraNellaProva` il seme di ogni tentativo è `semeNumeriUguali(drawSeed, versioni[k])` se `numeriUguali`, altrimenti `randomUUID()`. Aggiornare il commento della funzione («con un seme nuovo»).
- [ ] **Step 5:** eseguire i due file: verdi. `npx tsc --noEmit` pulito.
- [ ] **Step 6:** commit `feat(verifica): numeri uguali per tutti, colonna e seme comune`.

### Task 2: Creazione della verifica

**Files:**
- Modify: `src/lib/esercizi/compiti.ts` (`DatiVerifica`, `tx.verifica.create` in `assegnaCompito`)
- Modify: `src/app/api/esercizi/compiti/route.ts` (`bodySchema.verifica`)
- Test: `src/app/api/esercizi/__tests__/compiti-route.test.ts` (+ il test di dominio di `assegnaCompito` se esiste)

**Interfaces:**
- Consumes: colonna `Verifica.numeriUguali`.
- Produces: `DatiVerifica.numeriUguali?: boolean`; corpo della rotta `verifica.numeriUguali?: boolean`.

- [ ] **Step 1: test che falliscono** — verifica creata con `numeriUguali: true` → riga `Verifica.numeriUguali === true`; senza il campo → `false`; `tipo` assente con `verifica` assente → compito creato, nessuna `Verifica`; `numeriUguali: "si"` → 400 `invalid_body`.
- [ ] **Step 2:** eseguire, devono fallire.
- [ ] **Step 3:** `numeriUguali: z.boolean().optional()` nello schema; `numeriUguali: v.numeriUguali ?? false` nella create.
- [ ] **Step 4:** eseguire: verdi.
- [ ] **Step 5:** commit `feat(verifica): la creazione accetta numeriUguali`.

### Task 3: Riconoscere un esercizio con numeri variabili

**Files:**
- Create: `src/lib/esercizi/numeri-variabili.ts`
- Test: `src/lib/esercizi/__tests__/numeri-variabili.test.ts`

**Interfaces:**
- Produces: `haNumeriVariabili(content: unknown): boolean` — modulo puro, importabile dal client. `content` è il contenuto di `EsercizioVersione` (vedi `src/lib/esercizi/format/schema.ts`; il JSON Numbas è quello prodotto da `src/lib/esercizi/editor/verso-numbas.ts`).

Regola: `true` se una definizione in `question.variables` usa una funzione di sorteggio del motore (`random`, `shuffle`, `deal`, `repeat` con sorteggio, … — elencare quelle che il motore `@savint/engine` espone davvero), oppure se una parte ha le opzioni mescolate (`shuffleChoices`/`shuffleAnswers`). Nel dubbio — contenuto non riconosciuto, `null`, forma inattesa — `true`. `false` solo quando il contenuto è leggibile e non ha nessuna delle due cose.

- [ ] **Step 1: test che falliscono** — variabile `random(1..9)` → `true`; solo variabili costanti (`a = 5`) e nessuna opzione mescolata → `false`; nessuna variabile ma `shuffleChoices: true` → `true`; `null`, `{}`, stringa → `true`; un file INVALSI con numeri variabili preso da `invalsi/` o dal seed (commit 44f40aa ne elenca) → `true`, e uno Vero/Falso senza variabili → secondo la regola.
- [ ] **Step 2:** eseguire, deve fallire.
- [ ] **Step 3:** implementare.
- [ ] **Step 4:** eseguire: verde.
- [ ] **Step 5:** commit `feat(esercizi): riconosce gli esercizi con numeri variabili`.

### Task 4: Pagina «Nuovo compito» e anteprima

**Files:**
- Modify: `src/app/(dashboard)/dashboard/esercizi/compiti/nuovo/nuovo-compito-client.tsx` (gruppo `modoLegenda` ~riga 1085, riepilogo, corpo inviato)
- Modify: `src/components/esercizi/compito/anteprima-compito.tsx`
- Modify: `src/messages/it.json`, `src/messages/en.json` (`esercizi.nuovoCompito`, `esercizi.verifica.creazione`)
- Modify se serve: la rotta/funzione che dà alla pagina gli esercizi dell'estrazione, perché portino l'id di versione
- Test: `.../compiti/nuovo/__tests__/nuovo-compito-client.test.tsx`, `src/components/esercizi/compito/__tests__/` (anteprima)

**Interfaces:**
- Consumes: `semeNumeriUguali`, `haNumeriVariabili`, corpo `verifica.numeriUguali`.
- Produces: `EsercizioInAnteprima` con `versioneId?: string`; `AnteprimaCompito` con prop `semeComune?: string` — quando c'è e l'esercizio ha `versioneId`, il seme del player è `semeNumeriUguali(semeComune, versioneId)`, altrimenti quello di oggi.

Testi italiani (esatti):

| chiave | testo |
|---|---|
| legenda gruppo 1 (solo Verifica) | Quali esercizi riceve ogni studente |
| opzione CLASSE (solo Verifica) | Gli stessi per tutta la classe |
| opzione STUDENTE (solo Verifica) | Diversi per ogni studente |
| aiuto STUDENTE | Ognuno riceve la propria estrazione dai blocchi «a caso». |
| legenda gruppo 2 | Numeri dentro gli esercizi |
| opzione diversi | Diversi per ogni studente |
| aiuto diversi | Stesso esercizio, valori diversi: più difficile copiare. |
| opzione uguali | Uguali per tutti |
| aiuto uguali | Tutti vedono gli stessi valori: una sola soluzione da correggere. |
| nota conteggio | {n, plural, one {# esercizio} other {# esercizi}} su {totale} di questa verifica {n, plural, one {ha} other {hanno}} numeri variabili. |
| nota conteggio, modo STUDENTE | come sopra + « (nell'estrazione di esempio)» |
| nota zero | Nessun esercizio di questa verifica ha numeri variabili. |
| avviso anteprima, diversi | I numeri che vedi sono un esempio: ogni studente avrà i suoi. |
| riepilogo | Numeri: uguali per tutti / Numeri: diversi per ogni studente |

Per i compiti il gruppo 1 conserva legenda e testi di oggi (`modoLegenda`, `modoClasse`, `modoStudente`) e il gruppo 2 non compare.

- [ ] **Step 1: test che falliscono**
  - tipo Compito: nessun gruppo «Numeri dentro gli esercizi»; legenda «Come estrarre le domande» invariata.
  - tipo Verifica: due `fieldset` con le legende sopra; «Diversi per ogni studente» (numeri) selezionato in partenza; ogni opzione ha il suo testo d'aiuto collegato con `aria-describedby`.
  - estrazione con 3 variabili su 6 → nota «3 esercizi su 6 di questa verifica hanno numeri variabili.»
  - estrazione senza variabili → i due radio dei numeri `disabled`, nota zero.
  - scelto «Uguali per tutti» → il corpo del POST ha `verifica.numeriUguali === true`; non toccato → `false`.
  - scelto «Uguali», poi blocchi cambiati fino a zero variabili → corpo con `numeriUguali: false`.
  - riepilogo mostra la riga «Numeri: …» coerente con la scelta.
  - `AnteprimaCompito` con `semeComune="s"` e `versioneId="v1"` → il player riceve `seed="s:numeri:v1"`; senza `semeComune` → seme di oggi.
- [ ] **Step 2:** eseguire, devono fallire.
- [ ] **Step 3:** implementare. Stato `numeriUguali` in pagina; valore effettivo = `numeriUguali && variabili > 0`. Con «uguali» l'anteprima riceve `semeComune={seme}` (lo stesso `seme` che la pagina manda alla rotta) e non mostra l'avviso; con «diversi» mostra l'avviso. Radio veri (`<input type="radio">` in `<fieldset>`/`<legend>`), stile coerente con il gruppo esistente, area di tocco ≥ 44 px, token `--brand-*`.
- [ ] **Step 4:** eseguire i test dei due file: verdi. `npx tsc --noEmit` e `npm run lint` puliti.
- [ ] **Step 5:** commit `feat(verifica): il docente sceglie numeri uguali o diversi`.

### Task 5: Dove si rilegge, dopo la creazione

**Files:**
- Modify: `src/app/(dashboard)/dashboard/esercizi/compiti/[id]/page.tsx` (accanto alla riga `tDett("modo", …)` ~90)
- Modify: `src/app/(dashboard)/dashboard/esercizi/compiti/[id]/anteprima/page.tsx`
- Modify: `src/messages/it.json`, `en.json`
- Test: i test esistenti delle due pagine

**Interfaces:**
- Consumes: `Verifica.numeriUguali`, `Compito.drawSeed`, `AnteprimaCompito.semeComune`, `EsercizioInAnteprima.versioneId`.

- [ ] **Step 1: test che falliscono** — pagina di una verifica «uguali» → testo «Numeri: uguali per tutti»; verifica «diversi» → «Numeri: diversi per ogni studente»; compito → nessuna riga «Numeri:». Anteprima di una verifica «uguali» → `AnteprimaCompito` riceve `semeComune === drawSeed` e gli esercizi portano `versioneId`; verifica «diversi» o compito → `semeComune` assente.
- [ ] **Step 2:** eseguire, devono fallire.
- [ ] **Step 3:** implementare.
- [ ] **Step 4:** verdi; poi **una sola volta** l'intera suite `npm run test:run`, `npx tsc --noEmit`, `npm run lint`.
- [ ] **Step 5:** commit `feat(verifica): la scelta dei numeri si rilegge nella pagina della verifica`.
