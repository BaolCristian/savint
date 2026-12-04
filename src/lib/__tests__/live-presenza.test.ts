import { describe, it, expect } from "vitest";
import {
  puoRegistrare,
  segnaVia,
  segnaTornato,
  chiudiTutti,
  righe,
  riepilogoPerGiocatore,
  daSegnalare,
  soloPresenze,
  type RegistroPresenze,
} from "../live-presenza";

const ok = { phase: "in-question", playerName: "Ada", haRisposto: false };

describe("puoRegistrare", () => {
  it("vero solo durante la domanda, per un giocatore che non ha risposto", () => {
    expect(puoRegistrare(ok)).toBe(true);
    for (const phase of ["lobby", "between-questions", "ended"]) {
      expect(puoRegistrare({ ...ok, phase })).toBe(false);
    }
    expect(puoRegistrare({ ...ok, playerName: "__host__" })).toBe(false);
    expect(puoRegistrare({ ...ok, haRisposto: true })).toBe(false);
  });
});

describe("registro delle presenze", () => {
  it("un doppio segnale di uscita conta una volta sola", () => {
    const reg: RegistroPresenze = new Map();
    segnaVia(reg, "Ada", 1000);
    segnaVia(reg, "Ada", 1500);
    segnaTornato(reg, "Ada", 4000);
    expect(reg.get("Ada")).toEqual({ count: 1, totalMs: 3000, awaySince: null });
  });

  it("il rientro senza uscita non crea nulla", () => {
    const reg: RegistroPresenze = new Map();
    segnaTornato(reg, "Ada", 4000);
    expect(reg.size).toBe(0);
  });

  it("due uscite si sommano", () => {
    const reg: RegistroPresenze = new Map();
    segnaVia(reg, "Ada", 1000);
    segnaTornato(reg, "Ada", 2000);
    segnaVia(reg, "Ada", 5000);
    segnaTornato(reg, "Ada", 5500);
    expect(reg.get("Ada")).toMatchObject({ count: 2, totalMs: 1500 });
  });

  it("chiudiTutti chiude gli intervalli aperti", () => {
    const reg: RegistroPresenze = new Map();
    segnaVia(reg, "Ada", 1000);
    chiudiTutti(reg, 9000);
    expect(reg.get("Ada")).toEqual({ count: 1, totalMs: 8000, awaySince: null });
    expect(righe(reg)).toEqual([{ playerName: "Ada", count: 1, totalMs: 8000 }]);
  });

  it("righe esclude chi ha count 0", () => {
    const reg: RegistroPresenze = new Map([["Ada", { count: 0, totalMs: 0, awaySince: null }]]);
    expect(righe(reg)).toEqual([]);
  });
});

describe("riepilogoPerGiocatore", () => {
  it("uscite, durata, domande diverse e giuste dopo un'uscita", () => {
    const r = riepilogoPerGiocatore(
      [
        { playerName: "Ada", questionId: "q1", count: 2, totalMs: 3000 },
        { playerName: "Ada", questionId: "q2", count: 1, totalMs: 500 },
        { playerName: "Ada", questionId: "q3", count: 1, totalMs: 1000 },
        { playerName: "Bo", questionId: "q1", count: 1, totalMs: 200 },
      ],
      [
        { playerName: "Ada", questionId: "q1", isCorrect: true },
        { playerName: "Ada", questionId: "q2", isCorrect: false },
        { playerName: "Bo", questionId: "q1", isCorrect: true },
        { playerName: "Bo", questionId: "q2", isCorrect: true },
        { playerName: "Cy", questionId: "q1", isCorrect: true },
      ],
    );
    expect(r.get("Ada")).toEqual({ count: 4, totalMs: 4500, domande: 3, giusteDopo: 1 });
    expect(r.get("Bo")).toEqual({ count: 1, totalMs: 200, domande: 1, giusteDopo: 1 });
    expect(r.has("Cy")).toBe(false);
    expect(r.size).toBe(2);
  });

  it("due righe per lo stesso giocatore e domanda contano una domanda sola", () => {
    const r = riepilogoPerGiocatore(
      [
        { playerName: "Ada", questionId: "q1", count: 1, totalMs: 300 },
        { playerName: "Ada", questionId: "q1", count: 2, totalMs: 700 },
      ],
      [{ playerName: "Ada", questionId: "q1", isCorrect: true }],
    );
    expect(r.get("Ada")).toEqual({ count: 3, totalMs: 1000, domande: 1, giusteDopo: 1 });
  });

  it("le righe con count 0 non contano", () => {
    const r = riepilogoPerGiocatore(
      [
        { playerName: "Ada", questionId: "q1", count: 0, totalMs: 0 },
        { playerName: "Bo", questionId: "q1", count: 0, totalMs: 0 },
        { playerName: "Bo", questionId: "q2", count: 1, totalMs: 100 },
      ],
      [{ playerName: "Bo", questionId: "q1", isCorrect: true }],
    );
    expect(r.has("Ada")).toBe(false);
    expect(r.get("Bo")).toEqual({ count: 1, totalMs: 100, domande: 1, giusteDopo: 0 });
  });

  it("nessun dato → mappa vuota", () => {
    expect(riepilogoPerGiocatore([], []).size).toBe(0);
  });
});

describe("daSegnalare", () => {
  it("scatta con uscite in 3 domande diverse oppure a 20 secondi", () => {
    expect(daSegnalare({ domande: 3, totalMs: 0 })).toBe(true);
    expect(daSegnalare({ domande: 1, totalMs: 20000 })).toBe(true);
    expect(daSegnalare({ domande: 2, totalMs: 19999 })).toBe(false);
  });
});

describe("soloPresenze", () => {
  it("nomi presenti solo nelle presenze, una volta sola, in ordine alfabetico", () => {
    const nomi = soloPresenze(new Set(["Ada"]), [
      { playerName: "Ada", count: 1, totalMs: 100 },
      { playerName: "Zoe", count: 1, totalMs: 100 },
      { playerName: "Bo", count: 2, totalMs: 300 },
      { playerName: "Zoe", count: 1, totalMs: 200 },
    ]);
    expect(nomi).toEqual(["Bo", "Zoe"]);
  });

  it("nessuna presenza → lista vuota", () => {
    expect(soloPresenze(["Ada"], [])).toEqual([]);
  });
});
