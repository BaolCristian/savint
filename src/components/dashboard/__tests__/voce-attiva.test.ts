import { describe, expect, it } from "vitest";
import { voceAttiva } from "../voce-attiva";

const VOCI = [
  { href: "/dashboard", esatta: true },
  { href: "/dashboard/quiz" },
  { href: "/dashboard/esercizi", esatta: true },
  { href: "/dashboard/esercizi/redazione", anche: ["/dashboard/esercizi/prompt-ia", "/dashboard/esercizi/anteprima"] },
  { href: "/dashboard/esercizi/contenitori" },
  { href: "/dashboard/esercizi/modelli", anche: ["/dashboard/esercizi/batterie"] },
  { href: "/dashboard/esercizi/compiti", anche: ["/dashboard/esercizi/verifiche"] },
  { href: "/dashboard/esercizi/classi" },
];

describe("voceAttiva", () => {
  it("la pagina stessa", () => {
    expect(voceAttiva("/dashboard/esercizi/classi", VOCI)).toBe("/dashboard/esercizi/classi");
    expect(voceAttiva("/dashboard", VOCI)).toBe("/dashboard");
  });

  it("una pagina interna accende il suo luogo", () => {
    expect(voceAttiva("/dashboard/esercizi/compiti/nuovo", VOCI)).toBe("/dashboard/esercizi/compiti");
    expect(voceAttiva("/dashboard/esercizi/compiti/c1/anteprima", VOCI)).toBe("/dashboard/esercizi/compiti");
    expect(voceAttiva("/dashboard/esercizi/redazione/importa", VOCI)).toBe("/dashboard/esercizi/redazione");
    expect(voceAttiva("/dashboard/esercizi/classi/c1/andamento", VOCI)).toBe("/dashboard/esercizi/classi");
    expect(voceAttiva("/dashboard/quiz/q1/edit", VOCI)).toBe("/dashboard/quiz");
  });

  it("le pagine che vivono altrove accendono il luogo a cui appartengono", () => {
    expect(voceAttiva("/dashboard/esercizi/verifiche/v1", VOCI)).toBe("/dashboard/esercizi/compiti");
    expect(voceAttiva("/dashboard/esercizi/verifiche/v1/prova", VOCI)).toBe("/dashboard/esercizi/compiti");
    expect(voceAttiva("/dashboard/esercizi/prompt-ia", VOCI)).toBe("/dashboard/esercizi/redazione");
    expect(voceAttiva("/dashboard/esercizi/anteprima/e1", VOCI)).toBe("/dashboard/esercizi/redazione");
  });

  it("le voci esatte non si accendono per le pagine sotto di loro; nessuna voce ⇒ null", () => {
    expect(voceAttiva("/dashboard/hub", VOCI)).toBeNull();
    expect(voceAttiva("/dashboard/esercizi-altro", VOCI)).toBeNull();
  });
});
