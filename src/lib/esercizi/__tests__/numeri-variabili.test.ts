import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { jme } from "@savint/engine";
import { FUNZIONI_SORTEGGIO, haNumeriVariabili } from "../numeri-variabili";

/** Una domanda minima come la scrive l'editor (verso-numbas.ts): le
 * variabili date, una parte numerica senza opzioni da mescolare. */
function domanda(variabili: Record<string, string>, parti?: unknown[]) {
  return {
    name: "Prova",
    statement: "<p>Quanto fa {a} + 1?</p>",
    advice: "",
    variables: Object.fromEntries(
      Object.entries(variabili).map(([nome, definizione]) => [nome, { name: nome, definition: definizione, description: "" }]),
    ),
    variablesTest: { condition: "", maxRuns: 10 },
    ungrouped_variables: Object.keys(variabili),
    variable_groups: [],
    functions: {},
    rulesets: {},
    parts: parti ?? [{ type: "numberentry", marks: 1, prompt: "", minValue: "a+1", maxValue: "a+1" }],
  };
}

function sceltaMultipla(mescola: Record<string, unknown>) {
  return { type: "1_n_2", marks: 1, prompt: "", choices: ["1", "2"], matrix: [1, 0], ...mescola };
}

function fileEsercizio(nome: string): { question: unknown } {
  return JSON.parse(readFileSync(path.join(process.cwd(), "content/esercizi", nome), "utf8"));
}

describe("haNumeriVariabili", () => {
  it("una variabile sorteggiata con random(1..9) rende l'esercizio variabile", () => {
    expect(haNumeriVariabili(domanda({ a: "random(1..9)" }))).toBe(true);
  });

  it("solo variabili costanti e nessuna opzione mescolata: non variabile", () => {
    expect(haNumeriVariabili(domanda({ a: "5", b: "a * 2 + 1" }))).toBe(false);
  });

  it("ogni funzione di sorteggio del motore, anche scritta in maiuscolo o con spazi, rende variabile", () => {
    for (const nome of FUNZIONI_SORTEGGIO) {
      expect(haNumeriVariabili(domanda({ a: `${nome}([1, 2, 3])` })), nome).toBe(true);
    }
    expect(haNumeriVariabili(domanda({ a: "RANDOM (1..9)" }))).toBe(true);
  });

  it("il nome di una funzione dentro un nome più lungo non conta", () => {
    expect(haNumeriVariabili(domanda({ randomizzato: "3", a: "myshuffle(4)" }))).toBe(false);
  });

  it("il sorteggio fuori dalle variabili (testo, parti, funzioni) rende variabile", () => {
    const nelTesto = { ...domanda({}), statement: "<p>Quanto fa {random(1..5)} + 1?</p>" };
    expect(haNumeriVariabili(nelTesto)).toBe(true);
    const nellaFunzione = {
      ...domanda({ a: "f(2)" }),
      functions: { f: { parameters: [["x", "number"]], type: "number", language: "jme", definition: "x + deal(3)[0]" } },
    };
    expect(haNumeriVariabili(nellaFunzione)).toBe(true);
  });

  it("una funzione JavaScript non si legge: nel dubbio variabile", () => {
    const js = {
      ...domanda({ a: "f()" }),
      functions: { f: { parameters: [], type: "number", language: "javascript", definition: "return 4;" } },
    };
    expect(haNumeriVariabili(js)).toBe(true);
  });

  it("nessuna variabile ma shuffleChoices: true rende variabile", () => {
    expect(haNumeriVariabili(domanda({}, [sceltaMultipla({ shuffleChoices: true })]))).toBe(true);
  });

  it("anche shuffleAnswers, e anche in una parte annidata (gap)", () => {
    expect(haNumeriVariabili(domanda({}, [sceltaMultipla({ shuffleAnswers: true })]))).toBe(true);
    const gapfill = { type: "gapfill", marks: 0, prompt: "[[0]]", gaps: [sceltaMultipla({ shuffleChoices: true })] };
    expect(haNumeriVariabili(domanda({}, [gapfill]))).toBe(true);
  });

  it("opzioni non mescolate e niente sorteggi: non variabile", () => {
    expect(haNumeriVariabili(domanda({}, [sceltaMultipla({ shuffleChoices: false, shuffleAnswers: false })]))).toBe(false);
  });

  it("nel dubbio variabile: null, {}, stringa, numero, array, forme inattese", () => {
    expect(haNumeriVariabili(null)).toBe(true);
    expect(haNumeriVariabili(undefined)).toBe(true);
    expect(haNumeriVariabili({})).toBe(true);
    expect(haNumeriVariabili("random(1..9)")).toBe(true);
    expect(haNumeriVariabili("a = 5")).toBe(true);
    expect(haNumeriVariabili(42)).toBe(true);
    expect(haNumeriVariabili([])).toBe(true);
    expect(haNumeriVariabili({ ...domanda({}), parts: "niente" })).toBe(true);
    expect(haNumeriVariabili({ ...domanda({}), variables: [] })).toBe(true);
    expect(haNumeriVariabili({ ...domanda({}), variables: { a: { name: "a", definition: 5 } } })).toBe(true);
    expect(haNumeriVariabili({ ...domanda({}), variables: { a: "5" } })).toBe(true);
  });

  it("accetta anche il file intero (savint + question), non solo il blocco question", () => {
    expect(haNumeriVariabili({ savint: { version: 1 }, question: domanda({ a: "5" }) })).toBe(false);
    expect(haNumeriVariabili({ savint: { version: 1 }, question: domanda({ a: "random(1..9)" }) })).toBe(true);
    expect(haNumeriVariabili({ savint: { version: 1 }, question: null })).toBe(true);
  });

  it("la lista coincide con le funzioni che il motore dichiara casuali o di casualità ignota", () => {
    // Se il motore aggiunge una funzione di sorteggio, questa prova lo dice:
    // la lista nel modulo va aggiornata a mano (il modulo non importa il motore).
    const dalMotore = Object.entries(jme.builtinScope.allFunctions())
      .filter(([, fns]) => fns.some((f) => f.random !== false))
      .map(([nome]) => nome)
      .sort();
    expect([...FUNZIONI_SORTEGGIO].sort()).toEqual(dalMotore);
  });

  describe("esercizi veri", () => {
    it("INVALSI 2015 D22 (palline blu, numeri sorteggiati): variabile", () => {
      expect(haNumeriVariabili(fileEsercizio("invalsi-2015-d22-palline-blu.json").question)).toBe(true);
    });

    it("INVALSI 2011 D18 (area del quadrilatero, risposta numerica fissa): non variabile", () => {
      expect(haNumeriVariabili(fileEsercizio("invalsi-2011-d18-area-del-quadrilatero.json").question)).toBe(false);
    });

    it("INVALSI 2011 D01 (Vero/Falso senza variabili, righe mescolate): variabile per la regola delle opzioni", () => {
      const q = fileEsercizio("invalsi-2011-d01-alunni-e-insegnanti.json").question as {
        variables: object;
        parts: Array<{ type: string; shuffleChoices: boolean }>;
      };
      expect(Object.keys(q.variables)).toHaveLength(0);
      expect(q.parts[0]).toMatchObject({ type: "m_n_x", shuffleChoices: true });
      expect(haNumeriVariabili(q)).toBe(true);
    });

    it("lo stesso Vero/Falso con le righe non mescolate: non variabile", () => {
      const q = fileEsercizio("invalsi-2011-d01-alunni-e-insegnanti.json").question as { parts: object[] };
      const fisso = { ...q, parts: q.parts.map((p) => ({ ...p, shuffleChoices: false, shuffleAnswers: false })) };
      expect(haNumeriVariabili(fisso)).toBe(false);
    });
  });
});
