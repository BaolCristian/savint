import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { excelRisultati } from "../excel-risultati";
import type { CellaRisultato, RigaRisultato, Risultati } from "../risultati-verifica";

const cella = (punti: number, titolo: string) => ({ punti, puntiMax: 2, titolo, manuale: false }) as unknown as CellaRisultato;
const riga = (o: Partial<RigaRisultato>): RigaRisultato => ({
  studentId: "s", nome: "", stato: "consegnato", recupero: false, menoEsercizi: false, celle: [],
  ottenuto: 0, totaleStudente: 4, finale: 0, percentuale: 0, uscite: 0, secondiFuori: 0, esercizioUscite: [], eventi: [], pubblicata: false, ...o,
});

const risultati: Risultati = {
  stato: "CHIUSA",
  totalePieno: 4,
  colonne: [{ posizione: 0, punti: 2 }, { posizione: 1, punti: 2 }],
  righe: [
    riga({ nome: "Anna Bianchi", celle: [cella(2, "Livelli di rischio"), cella(2, "Le tappe")], finale: 4, percentuale: 100 }),
    riga({ nome: "Carlo Rossi", celle: [cella(2, "Livelli di rischio"), cella(1.25, "Le tappe")], finale: 3.25, percentuale: 81.25, uscite: 2, secondiFuori: 75 }),
    riga({ nome: "Dario Verdi", stato: "assente", celle: [null, null] }),
  ],
};

async function leggi(buffer: Buffer): Promise<unknown[][]> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(buffer as unknown as ArrayBuffer);
  const righe: unknown[][] = [];
  libro.worksheets[0]!.eachRow((r) => righe.push((r.values as unknown[]).slice(1)));
  return righe;
}

describe("excelRisultati", () => {
  it("una riga per studente con punti, totale, percentuale, voto e uscite; l'assente senza numeri; in fondo la media", async () => {
    const righe = await leggi(await excelRisultati(risultati));
    expect(righe[0]).toEqual(["Studente", "Stato", "Esercizio 1 – Livelli di rischio (2)", "Esercizio 2 – Le tappe (2)", "Totale (su 4)", "%", "Voto (0–10)", "Uscite", "Secondi fuori"]);
    expect(righe[1]).toEqual(["Anna Bianchi", "consegnato", 2, 2, 4, 100, 10, 0, 0]);
    expect(righe[2]).toEqual(["Carlo Rossi", "consegnato", 2, 1.25, 3.25, 81.25, 8.1, 2, 75]);
    expect(righe[3]!.filter((v) => v != null)).toEqual(["Dario Verdi", "assente"]);
    expect(righe[4]!.filter((v) => v != null)).toEqual(["Media della classe", 2, 1.63, 3.63, 90.63, 9.1]);
  });

  it("il voto segue la scala scelta, e l'inglese ha le sue intestazioni", async () => {
    const righe = await leggi(await excelRisultati(risultati, { min: 2, max: 8 }, "en"));
    expect(righe[0]![6]).toBe("Grade (2–8)");
    expect(righe[1]![6]).toBe(8);
    expect(righe[2]![6]).toBe(6.9);
  });
});
