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

describe("testiPresenza — pannello dal vivo", () => {
  it("fuoriDa: minuti e secondi a due cifre", () => {
    expect(testiPresenza("it").fuoriDa(67000)).toBe("fuori da 1:07");
    expect(testiPresenza("it").fuoriDa(7000)).toBe("fuori da 0:07");
  });

  it("motivo nelle due lingue", () => {
    const it_ = testiPresenza("it");
    expect(it_.motivo("scheda")).toBe("ha cambiato scheda");
    expect(it_.motivo("focus")).toBe("finestra senza focus");
    expect(it_.motivo("schermo")).toBe("uscito dallo schermo intero");
    const en = testiPresenza("en");
    expect(en.motivo("scheda")).toBe("switched tab");
    expect(en.motivo("focus")).toBe("window lost focus");
    expect(en.motivo("schermo")).toBe("left full screen");
  });

  it("altri testi in italiano", () => {
    const it_ = testiPresenza("it");
    expect(it_.inDiretta).toBe("In diretta");
    expect(it_.inAttesa).toBe("In attesa che il quiz venga aperto");
    expect(it_.collegamentoPerso).toBe("Collegamento perso, riprovo…");
    expect(it_.domandaDi(4, 12)).toBe("Domanda 4 di 12");
    expect(it_.hannoRisposto(14, 22)).toBe("hanno risposto 14/22");
    expect(it_.fuoriAdesso(2)).toBe("Fuori adesso (2)");
    expect(it_.inClasse(20)).toBe("In classe (20)");
    expect(it_.ennesimaVolta(3)).toBe("3ª volta");
    expect(it_.domandeBreve(4)).toBe("4 dom.");
    expect(it_.eRientrato("Neri", 6000)).toBe("Neri è rientrato dopo 6 s");
    expect(it_.nessunoFuori).toBe("Nessuno è fuori");
    expect(it_.schermoInteroSi).toBe("Schermo intero: sì");
  });

  it("en: altri testi", () => {
    const en = testiPresenza("en");
    expect(en.inDiretta).toBe("Live");
    expect(en.inAttesa).toBe("Waiting for the quiz to be opened");
    expect(en.collegamentoPerso).toBe("Connection lost, retrying…");
    expect(en.fuoriDa(67000)).toBe("away for 1:07");
    expect(en.domandeBreve(4)).toBe("4 q.");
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
