// Riconosce un esercizio i cui numeri cambiano col seme: serve alla verifica
// per dire al docente quanti esercizi hanno davvero numeri variabili (e per
// spegnere la scelta «uguali o diversi» quando non ce n'è nessuno).
// Modulo puro, senza import dal server né dal motore: lo usa anche il client.
//
// Un falso positivo costa poco (la scelta resta attiva senza effetto); un
// falso negativo no (il docente crederebbe che i numeri siano uguali per
// tutti). Per questo, nel dubbio, la risposta è sempre «variabile».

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
 * domanda quando il valore è vero, nel senso di JavaScript. */
const CHIAVI_MESCOLA = ["shuffleChoices", "shuffleAnswers"];

function oggetto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Cerca, in tutto l'albero, un testo che chiama una funzione di sorteggio
 * o una parte che mescola le opzioni. Tutto l'albero e non solo le
 * variabili: il seme lo consumano anche le `{...}` nel testo e nelle
 * consegne, le funzioni della domanda e le parti annidate (gap, passaggi). */
function cercaSorteggio(v: unknown): boolean {
  if (typeof v === "string") return CHIAMATA_SORTEGGIO.test(v);
  if (Array.isArray(v)) return v.some(cercaSorteggio);
  if (oggetto(v)) {
    for (const [chiave, valore] of Object.entries(v)) {
      if (CHIAVI_MESCOLA.includes(chiave) && valore) return true;
      if (cercaSorteggio(valore)) return true;
    }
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

/**
 * I numeri di questo esercizio cambiano col seme? `content` è il contenuto
 * di una `EsercizioVersione`, cioè il blocco `question` Numbas (seed.ts);
 * si accetta anche il file intero `{ savint, question }`. `false` solo se il
 * contenuto è leggibile e non sorteggia né mescola nulla. Non lancia mai.
 */
export function haNumeriVariabili(content: unknown): boolean {
  try {
    if (!oggetto(content)) return true;
    const q = "savint" in content && "question" in content ? content.question : content;
    if (!oggetto(q) || !domandaLeggibile(q)) return true;
    return cercaSorteggio(q);
  } catch {
    return true;
  }
}
