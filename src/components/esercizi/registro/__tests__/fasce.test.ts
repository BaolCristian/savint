import { describe, expect, it } from "vitest";
import { SOGLIA_ALTO, SOGLIA_MEDIO, fasciaPercentuale, fasciaPunteggio } from "../fasce";

describe("fasce del registro a colori", () => {
  it("le soglie: alto da 75%, medio da 50%, basso sotto", () => {
    expect([SOGLIA_ALTO, SOGLIA_MEDIO]).toEqual([75, 50]);
    expect(fasciaPercentuale(100)).toBe("alto");
    expect(fasciaPercentuale(75)).toBe("alto");
    expect(fasciaPercentuale(74.99)).toBe("medio");
    expect(fasciaPercentuale(50)).toBe("medio");
    expect(fasciaPercentuale(49.99)).toBe("basso");
    expect(fasciaPercentuale(0)).toBe("basso");
  });

  it("i punteggi della bozza: 2/2 e 3/3 alto, 1/2 e 2/3 medio, 1/3 e 0 basso", () => {
    expect(fasciaPunteggio(2, 2)).toBe("alto");
    expect(fasciaPunteggio(3, 3)).toBe("alto");
    expect(fasciaPunteggio(1, 2)).toBe("medio");
    expect(fasciaPunteggio(2, 3)).toBe("medio");
    expect(fasciaPunteggio(1, 3)).toBe("basso");
    expect(fasciaPunteggio(0, 3)).toBe("basso");
    // Le medie: 1,8/2 alto, 1,4/2 medio, 0,4/3 basso; i totali 8/10 alto, 7/10 medio, 4/10 basso.
    expect([fasciaPunteggio(1.8, 2), fasciaPunteggio(1.4, 2), fasciaPunteggio(0.4, 3)]).toEqual(["alto", "medio", "basso"]);
    expect([fasciaPunteggio(8, 10), fasciaPunteggio(7, 10), fasciaPunteggio(4, 10)]).toEqual(["alto", "medio", "basso"]);
  });

  it("un errore di virgola mobile non sposta la fascia; senza massimo o senza numero nessuna fascia", () => {
    expect(fasciaPunteggio(0.15, 0.2)).toBe("alto");
    expect(fasciaPunteggio(1, 0)).toBeNull();
    expect(fasciaPunteggio(null, 3)).toBeNull();
    expect(fasciaPercentuale(null)).toBeNull();
    expect(fasciaPercentuale(Number.NaN)).toBeNull();
  });
});
