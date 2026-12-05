import { beforeEach, describe, expect, it, vi } from "vitest";

// Solo letture: il prisma finto non ha metodi che scrivono, quindi una
// scrittura qualsiasi farebbe fallire il test.
vi.mock("@/lib/db/client", () => ({ prisma: { compito: { findUnique: vi.fn() } } }));
vi.mock("@/lib/esercizi/compiti", () => ({ haTitoloSulCompito: vi.fn() }));
vi.mock("@/lib/esercizi/estrazione", async (originale) => ({
  ...(await originale<typeof import("@/lib/esercizi/estrazione")>()),
  versioniConContenuto: vi.fn(),
}));

import { prisma } from "@/lib/db/client";
import { haTitoloSulCompito } from "@/lib/esercizi/compiti";
import { versioniConContenuto } from "@/lib/esercizi/estrazione";
import { semeNumeriUguali } from "@/lib/esercizi/seme-numeri";
import { contenutiOriginaliEsempio, formularioDiEsempio, provaDiEsempio } from "../prova-esempio";

// Un contenuto con svolgimento e spiegazioni: la prova deve riceverlo
// ripulito, come lo studente.
const contenuto = (n: number) => ({
  name: `E${n}`,
  advice: "<p>Svolgimento</p>",
  parts: [{ type: "1_n_2", marks: 1, choices: ["a", "b"], distractors: ["perché a", "perché b"] }],
});

const VERIFICA = {
  createdAt: new Date("2026-12-01T08:00:00Z"),
  avvioProgrammatoAt: new Date("2026-12-10T08:00:00Z"),
  avviataAt: null,
  durataMinuti: 50,
  numeriUguali: false,
  calcolatrice: "TUTTI",
  formulario: "SOLO_PDP",
  formularioFile: "f.pdf",
  layout: [
    { quanti: 2, punti: 3, quantiPdp: 1, scelti: false, nonPerPdp: [] },
    { quanti: 1, punti: 4, quantiPdp: 1, scelti: true, nonPerPdp: ["e3"] },
  ],
};

const COMPITO = {
  id: "c1",
  classeId: "cl1",
  assignedById: "doc1",
  ritiratoAt: null,
  tipo: "VERIFICA",
  modo: "CLASSE",
  drawnVersionIds: ["v1", "v2", "v3"],
  drawSeed: "seme",
  bacini: null,
  batteria: { name: "Frazioni" },
  classe: { name: "2B" },
  verifica: VERIFICA,
};

beforeEach(() => {
  vi.mocked(prisma.compito.findUnique).mockReset().mockResolvedValue(COMPITO as never);
  vi.mocked(haTitoloSulCompito).mockReset().mockResolvedValue(true);
  vi.mocked(versioniConContenuto).mockReset().mockImplementation(async (ids) =>
    new Map(ids.map((v) => {
      const n = Number(v.slice(1));
      return [v, { versioneId: v, esercizioId: `e${n}`, titolo: `T${n}`, content: contenuto(n) }];
    })));
});

describe("provaDiEsempio", () => {
  it("null per chi non ha titolo sulla verifica", async () => {
    vi.mocked(haTitoloSulCompito).mockResolvedValue(false);
    expect(await provaDiEsempio("c1", "altro")).toBeNull();
    expect(haTitoloSulCompito).toHaveBeenCalledWith(expect.objectContaining({ classeId: "cl1", assignedById: "doc1" }), "altro");
    expect(versioniConContenuto).not.toHaveBeenCalled();
  });

  it("null per un compito inesistente, ritirato o che non è una verifica", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce(null);
    expect(await provaDiEsempio("c1", "doc1")).toBeNull();
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce({ ...COMPITO, ritiratoAt: new Date() } as never);
    expect(await provaDiEsempio("c1", "doc1")).toBeNull();
    vi.mocked(prisma.compito.findUnique).mockResolvedValueOnce({ ...COMPITO, tipo: "COMPITO", verifica: null } as never);
    expect(await provaDiEsempio("c1", "doc1")).toBeNull();
  });

  it("tutti gli esercizi (nessuna misura), con i punti del blocco e il contenuto ripulito", async () => {
    const prova = (await provaDiEsempio("c1", "doc1"))!;
    expect(prova.esercizi.map((e) => [e.numero, e.versioneId, e.punti])).toEqual([[1, "v1", 3], [2, "v2", 3], [3, "v3", 4]]);
    expect(prova.esercizi.map((e) => e.tentativoId)).toEqual(["esempio-1", "esempio-2", "esempio-3"]);
    for (const e of prova.esercizi) {
      const c = e.content as { advice: string; parts: Record<string, unknown>[] };
      expect(c.advice).toBe("");
      expect(c.parts[0]).not.toHaveProperty("distractors");
    }
    expect(prova).toMatchObject({
      titolo: "Frazioni",
      classe: "2B",
      quando: VERIFICA.avvioProgrammatoAt,
      durataMinuti: 50,
      totalePieno: 10,
      // Uno studente senza misure: la calcolatrice «a tutti» sì, il formulario «solo PDP» no.
      calcolatrice: true,
      formulario: false,
      formularioTipo: null,
    });
  });

  it("il formulario «a tutti» c'è, col suo tipo", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, verifica: { ...VERIFICA, formulario: "TUTTI" } } as never);
    expect(await provaDiEsempio("c1", "doc1")).toMatchObject({ formulario: true, formularioTipo: "pdf" });
  });

  it("numeri diversi: un seme casuale per ogni prova", async () => {
    const a = (await provaDiEsempio("c1", "doc1"))!;
    const b = (await provaDiEsempio("c1", "doc1"))!;
    expect(new Set(a.esercizi.map((e) => e.seed)).size).toBe(3);
    expect(a.esercizi[0]!.seed).not.toBe(b.esercizi[0]!.seed);
    expect(a.esercizi[0]!.seed).not.toBe(semeNumeriUguali("seme", "v1"));
  });

  it("numeri uguali: il seme comune vero di ogni esercizio", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, verifica: { ...VERIFICA, numeriUguali: true } } as never);
    const prova = (await provaDiEsempio("c1", "doc1"))!;
    expect(prova.esercizi.map((e) => e.seed)).toEqual(["v1", "v2", "v3"].map((v) => semeNumeriUguali("seme", v)));
  });

  it("modo diverse per studente: un'estrazione dal bacino congelato, senza memorizzarla", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      ...COMPITO,
      modo: "STUDENTE",
      drawnVersionIds: [],
      bacini: [{ count: 2, versionIds: ["v1", "v2", "v4"] }, { count: 1, versionIds: ["v3"], scelti: true }],
    } as never);
    const prova = (await provaDiEsempio("c1", "doc1"))!;
    expect(prova.esercizi).toHaveLength(3);
    expect(["v1", "v2", "v4"]).toEqual(expect.arrayContaining(prova.esercizi.slice(0, 2).map((e) => e.versioneId)));
    expect(prova.esercizi[2]!.versioneId).toBe("v3");
  });
});

describe("contenutiOriginaliEsempio", () => {
  it("i contenuti originali, con lo svolgimento, delle versioni della verifica", async () => {
    const contenuti = await contenutiOriginaliEsempio("c1", "doc1", ["v2", "v1"]);
    expect(contenuti).toEqual({ v2: contenuto(2), v1: contenuto(1) });
  });

  it("null per chi non ha titolo", async () => {
    vi.mocked(haTitoloSulCompito).mockResolvedValue(false);
    expect(await contenutiOriginaliEsempio("c1", "altro", ["v1"])).toBeNull();
    expect(versioniConContenuto).not.toHaveBeenCalled();
  });

  it("null se si chiede una versione che non è della verifica", async () => {
    expect(await contenutiOriginaliEsempio("c1", "doc1", ["v1", "v9"])).toBeNull();
    expect(versioniConContenuto).not.toHaveBeenCalled();
  });

  it("modo diverse per studente: valgono le versioni del bacino congelato", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      ...COMPITO,
      modo: "STUDENTE",
      drawnVersionIds: [],
      bacini: [{ count: 1, versionIds: ["v1", "v4"] }],
    } as never);
    expect(await contenutiOriginaliEsempio("c1", "doc1", ["v4"])).toEqual({ v4: contenuto(4) });
    expect(await contenutiOriginaliEsempio("c1", "doc1", ["v2"])).toBeNull();
  });
});

describe("formularioDiEsempio", () => {
  it("il file del formulario per il docente con titolo, solo leggendo", async () => {
    expect(await formularioDiEsempio("c1", "doc1")).toBe("f.pdf");
    // Una sola lettura del compito: nessuna sincronizzazione della verifica.
    expect(prisma.compito.findUnique).toHaveBeenCalledTimes(1);
  });

  it("null per chi non ha titolo, per un compito ritirato o senza formulario", async () => {
    vi.mocked(haTitoloSulCompito).mockResolvedValue(false);
    expect(await formularioDiEsempio("c1", "altro")).toBeNull();
    vi.mocked(haTitoloSulCompito).mockResolvedValue(true);
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, ritiratoAt: new Date() } as never);
    expect(await formularioDiEsempio("c1", "doc1")).toBeNull();
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, verifica: { ...VERIFICA, formularioFile: null } } as never);
    expect(await formularioDiEsempio("c1", "doc1")).toBeNull();
  });
});
