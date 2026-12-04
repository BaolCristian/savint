import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messaggiIt from "@/messages/it.json";

vi.mock("@/lib/auth/require-role", () => ({ redirectUnlessTeacher: vi.fn() }));
vi.mock("@/lib/esercizi/compiti", () => ({ haTitoloSulCompito: vi.fn() }));
vi.mock("@/lib/esercizi/versioni-compito", () => ({ versioniDelloStudente: vi.fn() }));
vi.mock("@/lib/esercizi/estrazione", () => ({ versioniConContenuto: vi.fn() }));
vi.mock("@/lib/db/client", () => ({
  prisma: { compito: { findUnique: vi.fn() }, classeStudente: { findMany: vi.fn() } },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/esercizi/compiti/comp1/anteprima",
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => (chiave: string, valori?: Record<string, unknown>) =>
    valori ? `${chiave}:${JSON.stringify(valori)}` : chiave),
  getLocale: vi.fn(async () => "it"),
}));
const anteprimaProps = vi.hoisted(() => ({ ultime: null as null | { verifica?: boolean; semeComune?: string; avviso?: string | string[]; esercizi: { versioneId?: string }[] } }));
// Il componente vero resta com'è (gli altri test leggono il suo player): qui
// si registra soltanto che cosa la pagina gli passa.
vi.mock("@/components/esercizi/compito/anteprima-compito", async (importaOriginale) => {
  const originale = await importaOriginale<typeof import("@/components/esercizi/compito/anteprima-compito")>();
  return {
    AnteprimaCompito: (props: Parameters<typeof originale.AnteprimaCompito>[0]) => {
      anteprimaProps.ultime = props;
      return originale.AnteprimaCompito(props);
    },
  };
});
vi.mock("@/components/esercizi/player/player-esercizio-lazy", () => ({
  PlayerEsercizioLazy: (props: { esercizioId: string }) => <div data-testid="player" data-esercizio-id={props.esercizioId} />,
}));

vi.mock("@/components/esercizi/verifica/esercizio-verifica", () => ({
  EsercizioVerifica: () => <div data-testid="esercizio-verifica" />,
}));

import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { haTitoloSulCompito } from "@/lib/esercizi/compiti";
import { versioniDelloStudente } from "@/lib/esercizi/versioni-compito";
import { versioniConContenuto } from "@/lib/esercizi/estrazione";
import { prisma } from "@/lib/db/client";
import Page from "../page";

const COMPITO = {
  id: "comp1",
  classeId: "cl1",
  assignedById: "doc1",
  ritiratoAt: null,
  modo: "CLASSE",
  drawnVersionIds: ["v2", "v1"],
  tipo: "COMPITO",
  drawSeed: "seme-comp1",
  verifica: null,
  batteria: { name: "Equazioni (2)" },
  classe: { name: "2ª B" },
};
const riga = (n: number) => [`v${n}`, { versioneId: `v${n}`, esercizioId: `e${n}`, titolo: `Esercizio ${n}`, content: { n } }] as const;

beforeEach(() => {
  anteprimaProps.ultime = null;
  vi.mocked(redirectUnlessTeacher).mockReset().mockResolvedValue({ user: { id: "doc1" } } as never);
  vi.mocked(haTitoloSulCompito).mockReset().mockResolvedValue(true);
  vi.mocked(prisma.compito.findUnique).mockReset().mockResolvedValue(COMPITO as never);
  vi.mocked(prisma.classeStudente.findMany).mockReset().mockResolvedValue([
    { studentId: "s1", studente: { name: "Anna", email: "a@x.it" } },
    { studentId: "s2", studente: { name: "Bruno", email: "b@x.it" } },
  ] as never);
  vi.mocked(versioniDelloStudente).mockReset().mockResolvedValue(["v3"]);
  vi.mocked(versioniConContenuto).mockReset().mockImplementation(async (ids) => new Map(ids.map((v) => riga(Number(v.slice(1))))));
});

async function rendi(searchParams: Record<string, string> = {}) {
  const pagina = await Page({ params: Promise.resolve({ id: "comp1" }), searchParams: Promise.resolve(searchParams) });
  render(
    <NextIntlClientProvider locale="it" messages={messaggiIt}>
      {pagina}
    </NextIntlClientProvider>,
  );
}

describe("anteprima di un compito assegnato", () => {
  it("modo stesse domande: gli esercizi del compito, nell'ordine del compito", async () => {
    await rendi();
    expect(redirectUnlessTeacher).toHaveBeenCalled();
    expect(haTitoloSulCompito).toHaveBeenCalledWith(expect.objectContaining({ classeId: "cl1" }), "doc1");
    expect(versioniConContenuto).toHaveBeenCalledWith(["v2", "v1"]);
    expect(screen.getByText("Esercizio 1 di 2")).toBeInTheDocument();
    expect(screen.getByTestId("player")).toHaveAttribute("data-esercizio-id", "e2");
    expect(screen.queryByLabelText(/anteprimaDi/)).not.toBeInTheDocument();
  });

  it("404 se chi guarda non ha titolo sul compito", async () => {
    vi.mocked(haTitoloSulCompito).mockResolvedValue(false);
    await expect(rendi()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(versioniConContenuto).not.toHaveBeenCalled();
  });

  it("404 per un compito ritirato o inesistente", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, ritiratoAt: new Date() } as never);
    await expect(rendi()).rejects.toThrow("NEXT_NOT_FOUND");
    vi.mocked(prisma.compito.findUnique).mockResolvedValue(null);
    await expect(rendi()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("modo diverse per studente: menu degli iscritti, di default il primo", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, modo: "STUDENTE", drawnVersionIds: [] } as never);
    await rendi();
    const menu = screen.getByLabelText("anteprimaDi") as HTMLSelectElement;
    expect([...menu.options].map((o) => o.textContent)).toEqual(["Anna", "Bruno"]);
    expect(menu.value).toBe("s1");
    expect(versioniDelloStudente).toHaveBeenCalledWith("comp1", "s1");
    expect(screen.getByTestId("player")).toHaveAttribute("data-esercizio-id", "e3");
  });

  it("?studente= sceglie lo studente, solo fra gli iscritti", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, modo: "STUDENTE", drawnVersionIds: [] } as never);
    await rendi({ studente: "s2" });
    expect(versioniDelloStudente).toHaveBeenCalledWith("comp1", "s2");
    vi.mocked(versioniDelloStudente).mockClear();
    await rendi({ studente: "estraneo" });
    expect(versioniDelloStudente).toHaveBeenCalledWith("comp1", "s1");
    expect(versioniDelloStudente).not.toHaveBeenCalledWith("comp1", "estraneo");
  });

  it("modo diverse per studente senza iscritti: lo dice, senza estrarre per nessuno", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, modo: "STUDENTE", drawnVersionIds: [] } as never);
    vi.mocked(prisma.classeStudente.findMany).mockResolvedValue([]);
    await rendi();
    expect(screen.getByText("nessunIscritto")).toBeInTheDocument();
    expect(versioniDelloStudente).not.toHaveBeenCalled();
    expect(screen.queryByTestId("player")).not.toBeInTheDocument();
  });

  it("verifica con numeri uguali: il seme comune è il drawSeed e ogni esercizio porta la sua versione", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: true } } as never);
    await rendi();
    expect(anteprimaProps.ultime?.semeComune).toBe("seme-comp1");
    expect(anteprimaProps.ultime?.esercizi.map((e) => e.versioneId)).toEqual(["v2", "v1"]);
  });

  it("verifica con numeri diversi: nessun seme comune", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: false } } as never);
    await rendi();
    expect(anteprimaProps.ultime?.semeComune).toBeUndefined();
  });

  it("verifica con numeri diversi: avvisa che i numeri visti sono un esempio", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: false } } as never);
    await rendi();
    expect([anteprimaProps.ultime?.avviso].flat()).toContain("numeriAnteprima");
    expect(screen.getByText("numeriAnteprima")).toBeInTheDocument();
  });

  it("verifica con numeri uguali: nessun avviso, i numeri sono quelli veri", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: true } } as never);
    await rendi();
    expect([anteprimaProps.ultime?.avviso].flat().filter(Boolean)).toEqual([]);
  });

  it("verifica con numeri uguali, modo diverse per studente: le versioni dello studente col seme comune", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      ...COMPITO, tipo: "VERIFICA", modo: "STUDENTE", drawnVersionIds: [], verifica: { numeriUguali: true },
    } as never);
    vi.mocked(versioniDelloStudente).mockResolvedValue(["v4", "v3"]);
    await rendi();
    expect(versioniDelloStudente).toHaveBeenCalledWith("comp1", "s1");
    expect(anteprimaProps.ultime?.esercizi.map((e) => e.versioneId)).toEqual(["v4", "v3"]);
    expect(anteprimaProps.ultime?.semeComune).toBe("seme-comp1");
  });

  it("verifica: l'anteprima è quella della prova, compito: quella di sempre", async () => {
    await rendi();
    expect(anteprimaProps.ultime?.verifica).toBeFalsy();
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: true } } as never);
    await rendi();
    expect(anteprimaProps.ultime?.verifica).toBe(true);
  });

  it("compito: nessun seme comune", async () => {
    await rendi();
    expect(anteprimaProps.ultime?.semeComune).toBeUndefined();
    expect(anteprimaProps.ultime?.esercizi.map((e) => e.versioneId)).toEqual(["v2", "v1"]);
  });

  it("compito: nessun avviso", async () => {
    await rendi();
    expect([anteprimaProps.ultime?.avviso].flat().filter(Boolean)).toEqual([]);
  });

  // La frase sotto il titolo. `getTranslations` qui restituisce la chiave:
  // la pagina si prova sulle chiavi, i testi veri sui messaggi.
  const dettaglio = messaggiIt.esercizi.nuovoCompito.dettaglio as Record<string, string>;

  it("compito: la spiegazione di sempre", async () => {
    await rendi();
    expect(screen.getByText("anteprimaSpiegazione")).toBeInTheDocument();
    expect(dettaglio.anteprimaSpiegazione).toBe(
      "Gli esercizi uno dopo l'altro, come li vede lo studente. Le risposte di prova non si salvano; i numeri dello studente sono diversi.",
    );
  });

  it("verifica con numeri uguali: la spiegazione dice che i numeri sono quelli degli studenti", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: true } } as never);
    await rendi();
    expect(screen.getByText("anteprimaSpiegazioneUguali")).toBeInTheDocument();
    expect(screen.queryByText("anteprimaSpiegazione")).not.toBeInTheDocument();
    expect(dettaglio.anteprimaSpiegazioneUguali).toBe(
      "Gli esercizi uno dopo l'altro, come li vede lo studente. Le risposte di prova non si salvano; numeri e ordine delle risposte sono quelli che vedranno gli studenti.",
    );
    expect(dettaglio.anteprimaSpiegazioneUguali).not.toContain("i numeri dello studente sono diversi");
  });

  it("verifica con numeri diversi: la spiegazione corta, l'avviso dell'esempio dice il resto", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...COMPITO, tipo: "VERIFICA", verifica: { numeriUguali: false } } as never);
    await rendi();
    expect(screen.getByText("anteprimaSpiegazioneVerifica")).toBeInTheDocument();
    expect(screen.queryByText("anteprimaSpiegazione")).not.toBeInTheDocument();
    expect(screen.getByText("numeriAnteprima")).toBeInTheDocument();
    expect(dettaglio.anteprimaSpiegazioneVerifica).toBe(
      "Gli esercizi uno dopo l'altro, come li vede lo studente. Le risposte di prova non si salvano.",
    );
    expect(dettaglio.anteprimaSpiegazioneVerifica).not.toContain("i numeri dello studente sono diversi");
  });
});
