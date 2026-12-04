import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { jme } from "@savint/engine";
import { FUNZIONI_SORTEGGIO, cosaVaria } from "../numeri-variabili";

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

const NIENTE = { numeri: false, ordineOpzioni: false };
const SOLO_NUMERI = { numeri: true, ordineOpzioni: false };
const SOLO_ORDINE = { numeri: false, ordineOpzioni: true };
const NEL_DUBBIO = SOLO_NUMERI;

describe("cosaVaria", () => {
  it("una variabile sorteggiata con random(1..9), senza opzioni mescolate: variano i numeri", () => {
    expect(cosaVaria(domanda({ a: "random(1..9)" }))).toEqual(SOLO_NUMERI);
  });

  it("solo variabili costanti e nessuna opzione mescolata: non varia nulla", () => {
    expect(cosaVaria(domanda({ a: "5", b: "a * 2 + 1" }))).toEqual(NIENTE);
  });

  it("ogni funzione di sorteggio del motore, anche scritta in maiuscolo o con spazi, fa variare i numeri", () => {
    for (const nome of FUNZIONI_SORTEGGIO) {
      expect(cosaVaria(domanda({ a: `${nome}([1, 2, 3])` })).numeri, nome).toBe(true);
    }
    expect(cosaVaria(domanda({ a: "RANDOM (1..9)" })).numeri).toBe(true);
  });

  it("il nome di una funzione dentro un nome più lungo non conta", () => {
    expect(cosaVaria(domanda({ randomizzato: "3", a: "myshuffle(4)" }))).toEqual(NIENTE);
  });

  it("il sorteggio fuori dalle variabili (testo, funzioni della domanda) fa variare i numeri", () => {
    const nelTesto = { ...domanda({}), statement: "<p>Quanto fa {random(1..5)} + 1?</p>" };
    expect(cosaVaria(nelTesto).numeri).toBe(true);
    const nellaFunzione = {
      ...domanda({ a: "f(2)" }),
      functions: { f: { parameters: [["x", "number"]], type: "number", language: "jme", definition: "x + deal(3)[0]" } },
    };
    expect(cosaVaria(nellaFunzione).numeri).toBe(true);
  });

  it("una funzione JavaScript non si legge: nel dubbio variano i numeri", () => {
    const js = {
      ...domanda({ a: "f()" }),
      functions: { f: { parameters: [], type: "number", language: "javascript", definition: "return 4;" } },
    };
    expect(cosaVaria(js).numeri).toBe(true);
  });

  it("nessuna variabile ma shuffleChoices: true: varia solo l'ordine delle opzioni", () => {
    expect(cosaVaria(domanda({}, [sceltaMultipla({ shuffleChoices: true })]))).toEqual(SOLO_ORDINE);
  });

  it("anche shuffleAnswers, e anche in una parte annidata (gap)", () => {
    expect(cosaVaria(domanda({}, [sceltaMultipla({ shuffleAnswers: true })]))).toEqual(SOLO_ORDINE);
    const gapfill = { type: "gapfill", marks: 0, prompt: "[[0]]", gaps: [sceltaMultipla({ shuffleChoices: true })] };
    expect(cosaVaria(domanda({}, [gapfill]))).toEqual(SOLO_ORDINE);
  });

  it("anche le chiavi minuscole shufflechoices / shuffleanswers, che il motore accetta (tryGet)", () => {
    expect(cosaVaria(domanda({}, [sceltaMultipla({ shufflechoices: true })]))).toEqual(SOLO_ORDINE);
    expect(cosaVaria(domanda({}, [sceltaMultipla({ shuffleanswers: true })]))).toEqual(SOLO_ORDINE);
  });

  it("variabile sorteggiata e opzioni mescolate: variano entrambi", () => {
    expect(cosaVaria(domanda({ a: "random(1..9)" }, [sceltaMultipla({ shuffleChoices: true })]))).toEqual({
      numeri: true,
      ordineOpzioni: true,
    });
  });

  it("opzioni non mescolate e niente sorteggi: non varia nulla", () => {
    expect(cosaVaria(domanda({}, [sceltaMultipla({ shuffleChoices: false, shuffleAnswers: false })]))).toEqual(NIENTE);
  });

  it("nel dubbio variano i numeri (e non l'ordine): null, {}, stringa, numero, array, forme inattese", () => {
    for (const c of [
      null,
      undefined,
      {},
      "random(1..9)",
      "a = 5",
      42,
      [],
      { ...domanda({}), parts: "niente" },
      { ...domanda({}), variables: [] },
      { ...domanda({}), variables: { a: { name: "a", definition: 5 } } },
      { ...domanda({}), variables: { a: "5" } },
    ]) {
      expect(cosaVaria(c), JSON.stringify(c)).toEqual(NEL_DUBBIO);
    }
  });

  it("il contenuto illeggibile non dice nulla sull'ordine, anche se ha chiavi di mescola", () => {
    expect(cosaVaria({ parts: "niente", shuffleChoices: true })).toEqual(NEL_DUBBIO);
  });

  it("accetta anche il file intero (savint + question), non solo il blocco question", () => {
    expect(cosaVaria({ savint: { version: 1 }, question: domanda({ a: "5" }) })).toEqual(NIENTE);
    expect(cosaVaria({ savint: { version: 1 }, question: domanda({ a: "random(1..9)" }) })).toEqual(SOLO_NUMERI);
    expect(cosaVaria({ savint: { version: 1 }, question: null })).toEqual(NEL_DUBBIO);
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
    it("INVALSI 2015 D22 (palline blu, numeri sorteggiati, parte jme): variano solo i numeri", () => {
      expect(cosaVaria(fileEsercizio("invalsi-2015-d22-palline-blu.json").question)).toEqual(SOLO_NUMERI);
    });

    it("INVALSI 2011 D18 (area del quadrilatero, risposta numerica fissa): non varia nulla", () => {
      expect(cosaVaria(fileEsercizio("invalsi-2011-d18-area-del-quadrilatero.json").question)).toEqual(NIENTE);
    });

    it("INVALSI 2011 D01 (Vero/Falso senza variabili, righe mescolate): varia solo l'ordine", () => {
      const q = fileEsercizio("invalsi-2011-d01-alunni-e-insegnanti.json").question as {
        variables: object;
        parts: Array<{ type: string; shuffleChoices: boolean }>;
      };
      expect(Object.keys(q.variables)).toHaveLength(0);
      expect(q.parts[0]).toMatchObject({ type: "m_n_x", shuffleChoices: true });
      expect(cosaVaria(q)).toEqual(SOLO_ORDINE);
    });

    it("lo stesso Vero/Falso con le righe non mescolate: non varia nulla", () => {
      const q = fileEsercizio("invalsi-2011-d01-alunni-e-insegnanti.json").question as { parts: object[] };
      const fisso = { ...q, parts: q.parts.map((p) => ({ ...p, shuffleChoices: false, shuffleAnswers: false })) };
      expect(cosaVaria(fisso)).toEqual(NIENTE);
    });
  });
});
