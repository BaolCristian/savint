import { describe, it, expect, vi, beforeEach } from "vitest";

// Solo letture: una scrittura qui fallirebbe (il metodo non c'è).
vi.mock("@/lib/db/client", () => ({
  prisma: {
    compito: { findUnique: vi.fn() },
    esercizioVersione: { findMany: vi.fn() },
    provaVerifica: { findMany: vi.fn() },
    estrazioneStudente: { findMany: vi.fn() },
  },
}));
vi.mock("../compiti", () => ({ haTitoloSulCompito: vi.fn() }));
vi.mock("../versioni-compito", () => ({ versioniDiTuttiGliStudenti: vi.fn() }));

import { prisma } from "@/lib/db/client";
import { haTitoloSulCompito } from "../compiti";
import { versioniDiTuttiGliStudenti } from "../versioni-compito";
import { datiStampaCompito, fogliDiStampa, leggiSceltaVersioni } from "../stampa";

const compito = {
  id: "c1",
  classeId: "k1",
  assignedById: "d1",
  ritiratoAt: null,
  drawnVersionIds: ["v2", "v1"],
  batteria: { name: "Verifica" },
  classe: {
    name: "1A",
    studenti: [
      { studente: { id: "s2", name: "Marco Rossi", email: "m@x.it" } },
      { studente: { id: "s1", name: null, email: "anna@x.it" } },
    ],
  },
};

beforeEach(() => {
  vi.mocked(prisma.compito.findUnique).mockReset().mockResolvedValue(compito as never);
  vi.mocked(prisma.esercizioVersione.findMany).mockReset().mockResolvedValue([
    { id: "v1", content: { n: 1 }, esercizio: { title: "Primo" } },
    { id: "v2", content: { n: 2 }, esercizio: { title: "Secondo" } },
  ] as never);
  vi.mocked(haTitoloSulCompito).mockReset().mockResolvedValue(true);
  vi.mocked(prisma.provaVerifica.findMany).mockReset().mockResolvedValue([]);
  vi.mocked(prisma.estrazioneStudente.findMany).mockReset().mockResolvedValue([]);
  vi.mocked(versioniDiTuttiGliStudenti).mockReset();
});

describe("leggiSceltaVersioni", () => {
  it("legge un numero di versioni valido o la stampa per studente", () => {
    expect(leggiSceltaVersioni("3")).toEqual({ tipo: "file", quante: 3 });
    expect(leggiSceltaVersioni("studenti")).toEqual({ tipo: "studenti" });
  });

  it("torna a due versioni per un valore mancante o fuori misura", () => {
    for (const v of [undefined, "", "0", "7", "2.5", "abc"]) expect(leggiSceltaVersioni(v)).toEqual({ tipo: "file", quante: 2 });
  });
});

describe("fogliDiStampa", () => {
  const dati = { compitoId: "c1", studenti: [{ id: "s1", nome: "Anna" }, { id: "s2", nome: "Marco" }] };

  it("dà le versioni A, B, C con un seme per versione", () => {
    expect(fogliDiStampa(dati, { tipo: "file", quante: 3 })).toEqual([
      { etichetta: "A", nominativo: false, seme: "c1:A" },
      { etichetta: "B", nominativo: false, seme: "c1:B" },
      { etichetta: "C", nominativo: false, seme: "c1:C" },
    ]);
  });

  it("dà un foglio per studente, col seme legato allo studente e non alla posizione", () => {
    const fogli = fogliDiStampa(dati, { tipo: "studenti" });
    expect(fogli.map((f) => [f.etichetta, f.nominativo, f.seme])).toEqual([
      ["Anna", true, "c1:s1"],
      ["Marco", true, "c1:s2"],
    ]);
    const senzaAnna = fogliDiStampa({ ...dati, studenti: [dati.studenti[1]] }, { tipo: "studenti" });
    expect(senzaAnna[0].seme).toBe("c1:s2");
  });
});

describe("fogliDiStampa — modo STUDENTE", () => {
  it("un foglio per studente con i suoi esercizi, qualunque sia la scelta", () => {
    const dati = {
      compitoId: "c1",
      modo: "STUDENTE" as const,
      studenti: [{ id: "s1", nome: "Anna" }, { id: "s2", nome: "Marco" }],
      eserciziPerStudente: { s1: [{ titolo: "Primo", content: 1 }], s2: [{ titolo: "Secondo", content: 2 }] },
    };
    for (const scelta of [{ tipo: "file", quante: 3 } as const, { tipo: "studenti" } as const]) {
      expect(fogliDiStampa(dati, scelta)).toEqual([
        { etichetta: "Anna", nominativo: true, seme: "c1:s1", esercizi: [{ titolo: "Primo", content: 1 }] },
        { etichetta: "Marco", nominativo: true, seme: "c1:s2", esercizi: [{ titolo: "Secondo", content: 2 }] },
      ]);
    }
  });
});

describe("datiStampaCompito", () => {
  it("rende gli esercizi nell'ordine dell'estrazione e gli studenti in ordine alfabetico", async () => {
    const dati = await datiStampaCompito("c1", "d1");
    expect(dati).toEqual({
      compitoId: "c1",
      titolo: "Verifica",
      classe: "1A",
      modo: "CLASSE",
      esercizi: [{ titolo: "Secondo", content: { n: 2 } }, { titolo: "Primo", content: { n: 1 } }],
      eserciziPerStudente: null,
      studenti: [{ id: "s1", nome: "anna@x.it" }, { id: "s2", nome: "Marco Rossi" }],
    });
  });

  it("non rende niente per un compito ritirato, inesistente o di un altro docente", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce({ ...compito, ritiratoAt: new Date() } as never);
    expect(await datiStampaCompito("c1", "d1")).toBeNull();
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce(null);
    expect(await datiStampaCompito("c1", "d1")).toBeNull();
    vi.mocked(haTitoloSulCompito).mockResolvedValueOnce(false);
    expect(await datiStampaCompito("c1", "altro")).toBeNull();
    expect(prisma.esercizioVersione.findMany).not.toHaveBeenCalled();
  });
});

describe("datiStampaCompito — verifica", () => {
  const verifica = (o: { modo?: "CLASSE" | "STUDENTE"; numeriUguali?: boolean } = {}) => ({
    ...compito,
    tipo: "VERIFICA",
    modo: o.modo ?? "CLASSE",
    drawSeed: "semeC",
    // Due blocchi da un esercizio: 2 punti il primo, 3,5 il secondo.
    verifica: {
      numeriUguali: o.numeriUguali ?? false,
      layout: [
        { quanti: 1, punti: 2, quantiPdp: 1, scelti: false, nonPerPdp: [] },
        { quanti: 1, punti: 3.5, quantiPdp: 1, scelti: false, nonPerPdp: [] },
      ],
    },
    classe: {
      ...compito.classe,
      studenti: [...compito.classe.studenti, { studente: { id: "s3", name: "Carla Verdi", email: "c@x.it" } }],
    },
  });
  const tentativo = (versioneId: string, seed: string) => ({
    esercizioVersioneId: versioneId,
    seed,
    versione: { content: { n: Number(versioneId.slice(1)) }, esercizio: { title: versioneId === "v1" ? "Primo" : "Secondo" } },
  });
  // Marco ha la prova completa; Anna ha «meno esercizi» (solo la posizione
  // 1); Carla ha la riga delle misure ma non è ancora entrata.
  const prove = [
    { studentId: "s2", posizioni: [0, 1], student: { name: "Marco Rossi", email: "m@x.it" }, tentativi: [tentativo("v1", "t-m1"), tentativo("v2", "t-m2")] },
    { studentId: "s1", posizioni: [1], student: { name: null, email: "anna@x.it" }, tentativi: [tentativo("v1", "t-a1")] },
    { studentId: "s3", posizioni: [], student: { name: "Carla Verdi", email: "c@x.it" }, tentativi: [] },
  ];

  it("numeri uguali, modo CLASSE: un solo foglio comune col seme dei numeri uguali di ogni esercizio", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue(verifica({ numeriUguali: true }) as never);
    const dati = await datiStampaCompito("c1", "d1");
    const esercizi = [
      { titolo: "Secondo", content: { n: 2 }, seme: "semeC:numeri:v2", punti: 2 },
      { titolo: "Primo", content: { n: 1 }, seme: "semeC:numeri:v1", punti: 3.5 },
    ];
    expect(dati?.esercizi).toEqual(esercizi);
    expect(dati?.verifica).toEqual({
      perStudente: false,
      nonEntrati: 0,
      fogli: [{ etichetta: "", nominativo: false, seme: "c1:verifica", esercizi }],
    });
    expect(fogliDiStampa(dati!, { tipo: "file", quante: 3 })).toEqual(dati!.verifica!.fogli);
    expect(fogliDiStampa(dati!, { tipo: "studenti" })).toEqual(dati!.verifica!.fogli);
  });

  it("numeri diversi: un foglio per studente entrato, coi suoi tentativi nel suo ordine e i loro semi", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue(verifica() as never);
    vi.mocked(prisma.provaVerifica.findMany).mockResolvedValue(prove as never);
    const dati = await datiStampaCompito("c1", "d1");
    expect(prisma.provaVerifica.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { compitoId: "c1" } }));
    expect(dati?.esercizi).toEqual([]);
    expect(dati?.verifica).toEqual({
      perStudente: true,
      nonEntrati: 1,
      fogli: [
        { etichetta: "anna@x.it", nominativo: true, seme: "c1:s1", esercizi: [{ titolo: "Primo", content: { n: 1 }, seme: "t-a1", punti: 3.5 }] },
        {
          etichetta: "Marco Rossi",
          nominativo: true,
          seme: "c1:s2",
          esercizi: [
            { titolo: "Secondo", content: { n: 2 }, seme: "t-m2", punti: 2 },
            { titolo: "Primo", content: { n: 1 }, seme: "t-m1", punti: 3.5 },
          ],
        },
      ],
    });
    expect(fogliDiStampa(dati!, { tipo: "file", quante: 2 })).toEqual(dati!.verifica!.fogli);
  });

  it("modo STUDENTE: l'ordine viene dall'estrazione già salvata, senza crearne di nuove", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue(verifica({ modo: "STUDENTE", numeriUguali: true }) as never);
    vi.mocked(prisma.provaVerifica.findMany).mockResolvedValue([
      { studentId: "s2", posizioni: [0, 1], student: { name: "Marco Rossi", email: "m@x.it" }, tentativi: [tentativo("v2", "t-m2"), tentativo("v1", "t-m1")] },
    ] as never);
    vi.mocked(prisma.estrazioneStudente.findMany).mockResolvedValue([{ studentId: "s2", versionIds: ["v1", "v2"] }] as never);
    const dati = await datiStampaCompito("c1", "d1");
    expect(versioniDiTuttiGliStudenti).not.toHaveBeenCalled();
    expect(dati?.verifica?.perStudente).toBe(true);
    expect(dati?.verifica?.nonEntrati).toBe(2);
    expect(dati?.verifica?.fogli.map((f) => [f.etichetta, f.esercizi?.map((e) => [e.seme, e.punti])])).toEqual([
      ["Marco Rossi", [["t-m1", 2], ["t-m2", 3.5]]],
    ]);
  });

  it("nessuno entrato: nessun foglio, e tutti gli iscritti contati fra chi manca", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue(verifica() as never);
    const dati = await datiStampaCompito("c1", "d1");
    expect(dati?.verifica).toEqual({ perStudente: true, nonEntrati: 3, fogli: [] });
    expect(fogliDiStampa(dati!, { tipo: "studenti" })).toEqual([]);
  });

  it("non rende niente per una verifica ritirata o di un altro docente", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce({ ...verifica(), ritiratoAt: new Date() } as never);
    expect(await datiStampaCompito("c1", "d1")).toBeNull();
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce(verifica() as never);
    vi.mocked(haTitoloSulCompito).mockResolvedValueOnce(false);
    expect(await datiStampaCompito("c1", "altro")).toBeNull();
    expect(prisma.provaVerifica.findMany).not.toHaveBeenCalled();
  });
});
