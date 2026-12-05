import { describe, expect, it } from "vitest";
import { sintesiRisultati, type RisultatiPerSintesi } from "../sintesi-risultati";

const cella = (posizione: number, punti: number, puntiMax: number) => ({ posizione, punti, puntiMax });
type Riga = RisultatiPerSintesi["righe"][number];
const riga = (o: Partial<Riga>): Riga => ({ stato: "consegnato", celle: [], finale: 0, percentuale: 0, ...o });

describe("sintesiRisultati", () => {
  it("consegnati su iscritti, media del voto finale e, per esercizio, come è andata la classe", () => {
    const s = sintesiRisultati({
      totalePieno: 10,
      colonne: [{ posizione: 0, punti: 4 }, { posizione: 1, punti: 6 }],
      righe: [
        riga({ celle: [cella(0, 4, 4), cella(1, 3, 6)], finale: 7, percentuale: 70 }),
        riga({ stato: "consegnato_auto", celle: [cella(0, 2, 4), cella(1, 6, 6)], finale: 8, percentuale: 80 }),
        // «Meno esercizi»: l'esercizio 2 non l'ha avuto, non conta nella sua media.
        riga({ celle: [cella(0, 0, 4), null], finale: 0, percentuale: 0 }),
        riga({ stato: "assente" }),
        riga({ stato: "in_corso" }),
      ],
    });
    expect(s).toEqual({
      iscritti: 5,
      consegnati: 3,
      totalePieno: 10,
      mediaFinale: 5,
      mediaPercentuale: 50,
      perEsercizio: [
        { numero: 1, puntiMax: 4, svolti: 3, media: 2, percentuale: 50 },
        { numero: 2, puntiMax: 6, svolti: 2, media: 4.5, percentuale: 75 },
      ],
    });
  });

  it("nessuna consegna: niente medie", () => {
    const s = sintesiRisultati({ totalePieno: 4, colonne: [{ posizione: 0, punti: 4 }], righe: [riga({ stato: "assente" })] });
    expect(s).toMatchObject({ consegnati: 0, mediaFinale: null, mediaPercentuale: null });
    expect(s.perEsercizio).toEqual([{ numero: 1, puntiMax: 4, svolti: 0, media: null, percentuale: null }]);
  });

  it("le medie si arrotondano a due decimali", () => {
    const s = sintesiRisultati({
      totalePieno: 3,
      colonne: [{ posizione: 0, punti: 3 }],
      righe: [riga({ celle: [cella(0, 1, 3)], finale: 1, percentuale: 33.33 }), riga({ celle: [cella(0, 1, 3)], finale: 1, percentuale: 33.33 }), riga({ celle: [cella(0, 0, 3)], finale: 0, percentuale: 0 })],
    });
    expect(s.mediaFinale).toBe(0.67);
    expect(s.perEsercizio[0]).toMatchObject({ media: 0.67, percentuale: 22.22 });
  });
});
