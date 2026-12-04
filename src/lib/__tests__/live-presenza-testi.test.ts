import { describe, it, expect } from "vitest";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { testiPresenza } from "../live-presenza-testi";

describe("testiPresenza — italiano", () => {
  const it_ = testiPresenza("it");

  it("titoli", () => {
    expect(it_.colonna).toBe("Uscite dalla scheda");
    expect(it_.perDomanda).toBe("Hanno lasciato la scheda");
  });

  it("volte: singolare e plurale", () => {
    expect(it_.volte(1)).toBe("1 volta");
    expect(it_.volte(7)).toBe("7 volte");
  });

  it("durata: minuti e secondi", () => {
    expect(it_.durata(72000)).toBe("1 min 12 s");
    expect(it_.durata(9000)).toBe("9 s");
    expect(it_.durata(60000)).toBe("1 min 0 s");
  });

  it("durata: sotto il secondo non diventa zero", () => {
    expect(it_.durata(400)).toBe("<1 s");
    expect(it_.durata(1)).toBe("<1 s");
    expect(it_.durata(0)).toBe("0 s");
    expect(it_.durata(500)).toBe("1 s");
  });
});

describe("testiPresenza — domande e risposte giuste", () => {
  const it_ = testiPresenza("it");

  it("inDomande: singolare e plurale", () => {
    expect(it_.inDomande(6, 10)).toBe("in 6 domande su 10");
    expect(it_.inDomande(1, 10)).toBe("in 1 domanda su 10");
  });

  it("giusteDopo", () => {
    expect(it_.giusteDopo(6, 6)).toBe("giuste dopo un'uscita: 6 su 6");
  });
});

describe("testiPresenza — ripiego", () => {
  it("lingua sconosciuta → italiano", () => {
    const x = testiPresenza("xx");
    expect(x.colonna).toBe("Uscite dalla scheda");
    expect(x.volte(7)).toBe("7 volte");
    expect(x.durata(72000)).toBe("1 min 12 s");
  });
});

describe("testiPresenza — ogni lingua di src/messages", () => {
  const lingue = readdirSync(join(__dirname, "../../messages"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""));

  it("ci sono lingue da controllare", () => {
    expect(lingue.length).toBeGreaterThan(0);
  });

  for (const lingua of lingue) {
    it(`${lingua}: tutti i testi non vuoti`, () => {
      const t = testiPresenza(lingua);
      expect(t.colonna.trim()).not.toBe("");
      expect(t.perDomanda.trim()).not.toBe("");
      expect(t.volte(1).trim()).not.toBe("");
      expect(t.volte(7).trim()).not.toBe("");
      expect(t.durata(72000).trim()).not.toBe("");
      expect(t.inDomande(1, 10).trim()).not.toBe("");
      expect(t.inDomande(6, 10).trim()).not.toBe("");
      expect(t.giusteDopo(6, 6).trim()).not.toBe("");
    });
  }

  it("en: testi in inglese", () => {
    const en = testiPresenza("en");
    expect(en.colonna).toBe("Times away from the page");
    expect(en.perDomanda).toBe("Left the page");
    expect(en.volte(1)).toBe("1 time");
    expect(en.volte(7)).toBe("7 times");
    expect(en.durata(72000)).toBe("1 min 12 s");
    expect(en.inDomande(6, 10)).toBe("on 6 questions out of 10");
    expect(en.inDomande(1, 10)).toBe("on 1 question out of 10");
    expect(en.giusteDopo(6, 6)).toBe("correct after leaving: 6 of 6");
  });
});
