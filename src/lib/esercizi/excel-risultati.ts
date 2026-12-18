import ExcelJS from "exceljs";
import type { Risultati } from "./risultati-verifica";
import { SCALA_VOTI_PREDEFINITA, votoInDecimi, type ScalaVoti } from "./sintesi-risultati";

/** I risultati di una verifica in un foglio Excel, per il registro del
 * docente: una riga per studente con i punti di ogni esercizio, il totale,
 * la percentuale, il voto sulla scala scelta e le uscite; in fondo la media
 * di chi ha consegnato. Gli assenti restano in elenco, senza numeri.
 *
 * I testi stanno qui e non nei messaggi di next-intl: il foglio lo scrive
 * una rotta, fuori dall'albero dei componenti. */
const TESTI = {
  it: {
    foglio: "Risultati",
    studente: "Studente",
    stato: "Stato",
    esercizio: (n: number) => `Esercizio ${n}`,
    totale: (pieno: number) => `Totale (su ${pieno})`,
    percentuale: "%",
    voto: (s: ScalaVoti) => `Voto (${s.min}–${s.max})`,
    uscite: "Uscite",
    secondiFuori: "Secondi fuori",
    media: "Media della classe",
    stati: { assente: "assente", in_corso: "recupero in corso", consegnato: "consegnato", consegnato_auto: "consegnato automaticamente" },
  },
  en: {
    foglio: "Results",
    studente: "Student",
    stato: "Status",
    esercizio: (n: number) => `Exercise ${n}`,
    totale: (pieno: number) => `Total (out of ${pieno})`,
    percentuale: "%",
    voto: (s: ScalaVoti) => `Grade (${s.min}–${s.max})`,
    uscite: "Exits",
    secondiFuori: "Seconds away",
    media: "Class average",
    stati: { assente: "absent", in_corso: "make-up in progress", consegnato: "handed in", consegnato_auto: "handed in automatically" },
  },
} as const;

const media = (v: number[]) => (v.length === 0 ? null : v.reduce((a, b) => a + b, 0) / v.length);
const due = (n: number) => Math.round(n * 100) / 100;

export async function excelRisultati(
  risultati: Risultati,
  scala: ScalaVoti = SCALA_VOTI_PREDEFINITA,
  locale: "it" | "en" = "it",
): Promise<Buffer> {
  const t = TESTI[locale];
  const libro = new ExcelJS.Workbook();
  const foglio = libro.addWorksheet(t.foglio, { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });

  // Il titolo di una colonna è quello del primo esercizio che la riempie.
  const intestazioni = risultati.colonne.map((c, i) => {
    const titolo = risultati.righe.find((r) => r.celle[i])?.celle[i]?.titolo;
    return `${t.esercizio(i + 1)}${titolo ? ` – ${titolo}` : ""} (${c.punti})`;
  });
  foglio.addRow([t.studente, t.stato, ...intestazioni, t.totale(risultati.totalePieno), t.percentuale, t.voto(scala), t.uscite, t.secondiFuori]);

  const consegnate = risultati.righe.filter((r) => r.stato === "consegnato" || r.stato === "consegnato_auto");
  for (const r of risultati.righe) {
    const consegnata = consegnate.includes(r);
    foglio.addRow([
      r.nome,
      t.stati[r.stato],
      ...r.celle.map((c) => (c ? c.punti : null)),
      consegnata ? due(r.finale) : null,
      consegnata ? due(r.percentuale) : null,
      consegnata ? votoInDecimi(r.percentuale, scala) : null,
      r.stato === "assente" ? null : r.uscite,
      r.stato === "assente" ? null : r.secondiFuori,
    ]);
  }

  if (consegnate.length > 0) {
    const mediaPercentuale = media(consegnate.map((r) => r.percentuale))!;
    const riga = foglio.addRow([
      t.media,
      null,
      ...risultati.colonne.map((_, i) => {
        const m = media(consegnate.flatMap((r) => (r.celle[i] ? [r.celle[i]!.punti] : [])));
        return m === null ? null : due(m);
      }),
      due(media(consegnate.map((r) => r.finale))!),
      due(mediaPercentuale),
      votoInDecimi(mediaPercentuale, scala),
    ]);
    riga.font = { bold: true };
  }

  foglio.getRow(1).font = { bold: true };
  foglio.getRow(1).alignment = { wrapText: true, vertical: "top" };
  foglio.columns.forEach((colonna, i) => {
    colonna.width = i === 0 ? 28 : i === 1 ? 18 : i < 2 + risultati.colonne.length ? 22 : 14;
  });

  return Buffer.from(await libro.xlsx.writeBuffer());
}
