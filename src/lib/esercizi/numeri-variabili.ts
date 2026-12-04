// Riconosce che cosa cambia col seme in un esercizio: serve alla verifica per
// dire al docente quanti esercizi hanno davvero numeri variabili e quanti
// solo le opzioni in ordine diverso (e per spegnere la scelta «uguali o
// diversi» quando non cambia nulla).
// Modulo puro, senza import dal server né dal motore: lo usa anche il client.
//
// Un falso positivo costa poco (la scelta resta attiva senza effetto); un
// falso negativo no (il docente crederebbe che i numeri siano uguali per
// tutti). Per questo, nel dubbio, i numeri sono sempre «variabili».

/**
 * Le funzioni JME che consumano il generatore seminato. Copiate dal motore:
 * packages/engine/src/jme/builtins/randomisation.ts (`random: true`) più
 * `eval` (jme/builtins/jme-introspection-2.ts) e `make_variables`
 * (variables/builtins.ts), che il motore dichiara di casualità ignota
 * (`random: undefined`): valutano espressioni che potrebbero sorteggiare.
 * Non si importa il motore per non portarlo nel pacchetto del client; la
 * prova numeri-variabili.test.ts confronta questa lista con quella del motore.
 */
export const FUNZIONI_SORTEGGIO = [
  "random",
  "weighted_random",
  "deal",
  "shuffle",
  "shuffle_together",
  "random_integer_partition",
  "eval",
  "make_variables",
] as const;

// Una chiamata: il nome intero (non dentro un nome più lungo) seguito da una
// parentesi. Senza distinguere maiuscole, come il motore (`normaliseName`).
// Un nome nudo non è una chiamata: il motore lo valuta come variabile.
// Prende anche `Math.random(` di una funzione JavaScript, e va bene così.
const CHIAMATA_SORTEGGIO = new RegExp(`\\b(?:${FUNZIONI_SORTEGGIO.join("|")})\\s*\\(`, "i");

/** Le chiavi con cui una parte a scelta mescola le opzioni: il motore
 * (parts/multiple-response-part.ts) chiama `deal` col generatore della
 * domanda quando il valore è vero, nel senso di JavaScript. Scritte in
 * minuscolo e confrontate con la chiave in minuscolo: il motore legge le
 * impostazioni con `tryGet` (parts/part-base.ts), che accetta anche
 * `shufflechoices` / `shuffleanswers`. Mancarle sarebbe il falso negativo
 * caro: nel modo CLASSE la scelta si spegnerebbe («non cambia nulla») con
 * gli studenti che vedono le risposte in ordine diverso. Altre grafie
 * (`ShuffleChoices`) il motore non le legge: contarle è un falso positivo,
 * che costa poco. */
const CHIAVI_MESCOLA = ["shufflechoices", "shuffleanswers"];

function oggetto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Un testo, in tutto l'albero, chiama una funzione di sorteggio? Tutto
 * l'albero e non solo le variabili: il seme lo consumano anche le `{...}`
 * nel testo e nelle consegne, le funzioni della domanda e le parti annidate. */
function sorteggia(v: unknown): boolean {
  if (typeof v === "string") return CHIAMATA_SORTEGGIO.test(v);
  if (Array.isArray(v)) return v.some(sorteggia);
  if (oggetto(v)) return Object.values(v).some(sorteggia);
  return false;
}

/** Una parte, a qualunque profondità (gap, passaggi), mescola le opzioni? */
function mescola(v: unknown): boolean {
  if (Array.isArray(v)) return v.some(mescola);
  if (oggetto(v)) {
    return Object.entries(v).some(([chiave, valore]) => (CHIAVI_MESCOLA.includes(chiave.toLowerCase()) && !!valore) || mescola(valore));
  }
  return false;
}

/** Il blocco `question` è leggibile? Solo allora un «no» è credibile. */
function domandaLeggibile(q: Record<string, unknown>): boolean {
  if (!Array.isArray(q.parts)) return false;
  if (q.variables !== undefined) {
    if (!oggetto(q.variables)) return false;
    for (const def of Object.values(q.variables)) {
      if (!oggetto(def) || typeof def.definition !== "string") return false;
    }
  }
  if (q.functions !== undefined) {
    if (!oggetto(q.functions)) return false;
    for (const fn of Object.values(q.functions)) {
      // Una funzione JavaScript può sorteggiare in modi che un testo non
      // rivela (e `Math.random` non segue nemmeno il seme).
      if (!oggetto(fn) || fn.language === "javascript") return false;
    }
  }
  return true;
}

/** Che cosa cambia col seme, tenuto distinto perché al docente si dice
 * separatamente: i numeri sorteggiati e l'ordine delle opzioni mescolate.
 * Un Vero/Falso con le righe mescolate non ha «numeri variabili». */
export type CosaVaria = { numeri: boolean; ordineOpzioni: boolean };

// Nel dubbio il dubbio lo porta `numeri`: dire anche «opzioni mescolate» di
// un contenuto che non si sa leggere sarebbe inventare.
const NEL_DUBBIO: CosaVaria = { numeri: true, ordineOpzioni: false };

/**
 * Che cosa cambia col seme in questo esercizio? `content` è il contenuto di
 * una `EsercizioVersione`, cioè il blocco `question` Numbas (seed.ts); si
 * accetta anche il file intero `{ savint, question }`. `numeri: false` solo
 * se il contenuto è leggibile e non sorteggia nulla. Non lancia mai.
 */
export function cosaVaria(content: unknown): CosaVaria {
  try {
    if (!oggetto(content)) return { ...NEL_DUBBIO };
    const q = "savint" in content && "question" in content ? content.question : content;
    if (!oggetto(q) || !domandaLeggibile(q)) return { ...NEL_DUBBIO };
    return { numeri: sorteggia(q), ordineOpzioni: mescola(q) };
  } catch {
    return { ...NEL_DUBBIO };
  }
}
