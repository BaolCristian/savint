import { describe, expect, it } from "vitest";
import { statoDelCompito, statoDellaVerifica } from "../stato-compiti";

const ORA = new Date("2030-01-10T10:00:00Z");
const giorni = (n: number) => new Date(ORA.getTime() + n * 86_400_000);

describe("statoDellaVerifica", () => {
  const base = { stato: "PREPARATA" as const, avvioProgrammatoAt: null, consegnate: 0, iscritti: 20, daPubblicare: 0 };

  it("preparata senza avvio programmato: da avviare ⇒ Prepara", () => {
    expect(statoDellaVerifica(base)).toEqual({ fase: "da_avviare", azione: "avvia", scheda: "prepara" });
  });

  it("preparata con avvio programmato: programmata ⇒ Prepara", () => {
    expect(statoDellaVerifica({ ...base, avvioProgrammatoAt: giorni(1) })).toEqual({ fase: "programmata", azione: "apri", scheda: "prepara" });
  });

  it("in corso ⇒ Segui lo svolgimento", () => {
    expect(statoDellaVerifica({ ...base, stato: "IN_CORSO", consegnate: 3 })).toEqual({ fase: "in_corso", azione: "segui", scheda: "svolgimento" });
  });

  it("chiusa: risultati da pubblicare ⇒ Risultati", () => {
    expect(statoDellaVerifica({ ...base, stato: "CHIUSA", consegnate: 18, daPubblicare: 18 })).toEqual({
      fase: "da_pubblicare", azione: "risultati", scheda: "risultati",
    });
  });

  it("pubblicata, e con prove consegnate dopo ancora da pubblicare", () => {
    expect(statoDellaVerifica({ ...base, stato: "PUBBLICATA", consegnate: 18 })).toEqual({ fase: "pubblicata", azione: "risultati", scheda: "risultati" });
    expect(statoDellaVerifica({ ...base, stato: "PUBBLICATA", consegnate: 19, daPubblicare: 1 })).toEqual({
      fase: "nuovi_da_pubblicare", azione: "risultati", scheda: "risultati",
    });
  });
});

describe("statoDelCompito", () => {
  const base = { opensAt: null, dueAt: null, consegnati: 2, iscritti: 20 };

  it("assegnato, senza scadenza o con la scadenza davanti ⇒ Risultati", () => {
    expect(statoDelCompito(base, ORA)).toEqual({ fase: "assegnato", azione: "risultati", scheda: "risultati" });
    expect(statoDelCompito({ ...base, dueAt: giorni(2) }, ORA).fase).toBe("assegnato");
  });

  it("non ancora aperto ⇒ Contenuto", () => {
    expect(statoDelCompito({ ...base, opensAt: giorni(1) }, ORA)).toEqual({ fase: "non_aperto", azione: "apri", scheda: "contenuto" });
  });

  it("scaduto ⇒ Risultati", () => {
    expect(statoDelCompito({ ...base, dueAt: giorni(-1) }, ORA)).toEqual({ fase: "scaduto", azione: "risultati", scheda: "risultati" });
  });

  it("tutti hanno consegnato vince sulla scadenza; una classe vuota non è «tutti»", () => {
    expect(statoDelCompito({ ...base, consegnati: 20, dueAt: giorni(-1) }, ORA).fase).toBe("completato");
    expect(statoDelCompito({ ...base, consegnati: 0, iscritti: 0 }, ORA).fase).toBe("assegnato");
  });
});
