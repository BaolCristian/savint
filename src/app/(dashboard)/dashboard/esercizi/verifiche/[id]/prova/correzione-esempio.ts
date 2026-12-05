import type { QuestionState } from "@savint/engine";
import { ricalcola } from "@/lib/esercizi/marking";
import { punteggioProva, puntiCella } from "@/lib/esercizi/verifica-regole";
// Solo i tipi: prova-esempio.ts e risultati-verifica.ts leggono il database
// e non entrano nel bundle.
import type { EsercizioEsempio } from "@/lib/esercizi/prova-esempio";
import type { EsercizioRisultato, RisultatiStudente } from "@/lib/esercizi/risultati-verifica";

/** I risultati dello studente pubblicati, senza id e titolo
 * dell'esercizio: allo studente servono per «Esercitati di nuovo», che
 * nella prova di esempio non c'è. */
export type RisultatiEsempio = Omit<RisultatiStudente, "esercizi"> & {
  esercizi: Omit<EsercizioRisultato, "esercizioId" | "titolo">[];
};

const arrotonda2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

/**
 * La correzione della prova di esempio, come quella dello studente sul
 * server: il motore ricalcola ogni stato sul contenuto ORIGINALE con il
 * seme dell'esercizio (`ricalcola`, come `salvaRisposta`), i punti sono
 * quelli della posizione (`puntiCella`) e il totale quello della verifica
 * completa (`punteggioProva`). Un esercizio mai toccato vale 0, come un
 * tentativo senza stato. Il risultato ha la forma dei risultati dello
 * studente pubblicati.
 */
export function correggiProvaEsempio(
  esercizi: Omit<EsercizioEsempio, "content">[],
  stati: Map<string, QuestionState>,
  contenuti: Record<string, unknown>,
  pieno: number,
  locale: "it" | "en",
): RisultatiEsempio {
  const celle = esercizi.flatMap((e) => {
    const content = contenuti[e.versioneId];
    if (content === undefined) return [];
    const salvato = stati.get(e.tentativoId) ?? null;
    let score = 0;
    let maxScore = 0;
    let state: QuestionState | null = salvato;
    if (salvato) {
      try {
        ({ score, maxScore, state } = ricalcola(content, e.seed, salvato, locale));
      } catch {
        // Uno stato che il motore non accetta: il server non l'avrebbe
        // salvato (`invalid_state`), quindi non vale punti.
      }
    }
    const punti = puntiCella({ punti: e.punti, score, maxScore, puntiManuali: null });
    return [{ e, content, state, punti }];
  });
  const { finale, percentuale } = punteggioProva(
    celle.map((c) => ({ punti: c.e.punti, score: 0, maxScore: 0, puntiManuali: c.punti })),
    pieno,
  );
  return {
    finale,
    totalePieno: pieno,
    percentuale,
    esercizi: celle.map((c, i) => ({
      numero: i + 1,
      punti: arrotonda2(c.punti),
      puntiMax: c.e.punti,
      seed: c.e.seed,
      content: c.content,
      state: c.state,
    })),
  };
}
