import { describe, expect, it } from "vitest";
import { raggruppaUscite } from "../uscite-esercizi";

describe("raggruppaUscite", () => {
  it("un elemento per esercizio, in ordine di esercizio, con quante volte", () => {
    expect(raggruppaUscite([5, 3, 5])).toEqual({ perEsercizio: [{ esercizio: 3, volte: 1 }, { esercizio: 5, volte: 2 }], senzaEsercizio: 0 });
  });

  it("le uscite senza esercizio (eventi vecchi) si contano a parte", () => {
    expect(raggruppaUscite([null, 2, null])).toEqual({ perEsercizio: [{ esercizio: 2, volte: 1 }], senzaEsercizio: 2 });
  });

  it("nessuna uscita: niente", () => {
    expect(raggruppaUscite([])).toEqual({ perEsercizio: [], senzaEsercizio: 0 });
  });
});
