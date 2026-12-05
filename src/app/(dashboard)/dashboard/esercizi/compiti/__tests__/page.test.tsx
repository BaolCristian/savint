import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { RigaElenco } from "@/lib/esercizi/elenco-compiti";

vi.mock("@/lib/auth/require-role", () => ({ redirectUnlessTeacher: vi.fn() }));
vi.mock("@/lib/esercizi/classi", () => ({ classiDelDocente: vi.fn() }));
vi.mock("@/lib/esercizi/elenco-compiti", () => ({ elencoCompitiEVerifiche: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard/esercizi/compiti", useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "it"),
  getTranslations: vi.fn(async () => (chiave: string, valori?: Record<string, unknown>) =>
    valori ? `${chiave}:${JSON.stringify(valori)}` : chiave),
}));

import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { classiDelDocente } from "@/lib/esercizi/classi";
import { elencoCompitiEVerifiche } from "@/lib/esercizi/elenco-compiti";
import Page from "../page";

const comune = { classeId: "c1", classe: "1A", esercizi: 3, createdAt: new Date("2030-01-01"), iscritti: 20 };
const COMPITO: RigaElenco = {
  ...comune, id: "comp1", tipo: "COMPITO", titolo: "Percentuali", consegnati: 4, opensAt: null, dueAt: new Date("2030-01-20T00:00:00Z"),
  stato: { fase: "assegnato", azione: "risultati", scheda: "risultati" },
};
const VERIFICA: RigaElenco = {
  ...comune, id: "ver1", tipo: "VERIFICA", titolo: "Equazioni", consegnati: 7, statoVerifica: "IN_CORSO", avvioProgrammatoAt: null,
  stato: { fase: "in_corso", azione: "segui", scheda: "svolgimento" },
};

beforeEach(() => {
  vi.mocked(redirectUnlessTeacher).mockReset().mockResolvedValue({ user: { id: "doc1" } } as never);
  vi.mocked(classiDelDocente).mockReset().mockResolvedValue([
    { id: "c1", name: "1A", yearLevel: 1, studenti: 20, codice: null },
  ]);
  vi.mocked(elencoCompitiEVerifiche).mockReset().mockResolvedValue([]);
});

async function rendi(parametri: { tipo?: string; classe?: string } = {}) {
  return render(await Page({ searchParams: Promise.resolve(parametri) }));
}

describe("pagina «Compiti e verifiche»", () => {
  it("chiama redirectUnlessTeacher", async () => {
    await rendi();
    expect(redirectUnlessTeacher).toHaveBeenCalled();
  });

  it("in alto c'è \"Nuovo compito\", che porta alla pagina Nuovo compito; niente modulo di assegnazione", async () => {
    const { container } = await rendi();
    expect(screen.getByRole("link", { name: "nuovo" })).toHaveAttribute("href", "/dashboard/esercizi/compiti/nuovo");
    expect(container.querySelector("form")).toBeNull();
  });

  it("compiti e verifiche in un elenco solo: che cos'è, per quale classe, lo stato e UN pulsante", async () => {
    vi.mocked(elencoCompitiEVerifiche).mockResolvedValue([VERIFICA, COMPITO]);
    await rendi();
    // Le righe dell'elenco, non le tappe del percorso (un <ol> dentro ogni riga).
    const [rv, rc] = screen.getAllByRole("listitem").filter((li) => li.closest("ol") === null);
    expect(within(rv!).getByText("tipo.VERIFICA")).toBeInTheDocument();
    expect(within(rv!).getByText("tappa.in_corso")).toBeInTheDocument();
    expect(within(rv!).getByText(/consegnate:\{"n":7,"m":20\}/)).toBeInTheDocument();
    expect(within(rv!).getByRole("link", { name: /azione\.segui/ })).toHaveAttribute(
      "href", "/dashboard/esercizi/verifiche/ver1?scheda=svolgimento",
    );
    expect(within(rc!).getByText("tipo.COMPITO")).toBeInTheDocument();
    // La classe: nella sua colonna (schermo largo) o sotto il titolo (stretto); il CSS ne mostra una.
    expect(within(rc!).getAllByText(/1A/).length).toBeGreaterThan(0);
    expect(within(rc!).getByRole("link", { name: "Percentuali" })).toHaveAttribute("href", "/dashboard/esercizi/compiti/comp1?scheda=risultati");
  });

  it("i filtri arrivano dall'indirizzo; una classe che non insegni vale «tutte»", async () => {
    await rendi({ tipo: "verifiche", classe: "c1" });
    expect(elencoCompitiEVerifiche).toHaveBeenLastCalledWith("doc1", { classeId: "c1", tipo: "VERIFICA" });
    await rendi({ tipo: "boh", classe: "altrui" });
    expect(elencoCompitiEVerifiche).toHaveBeenLastCalledWith("doc1", {});
  });

  it("il filtro attivo è segnato; quello per classe compare solo con più classi", async () => {
    await rendi({ tipo: "compiti" });
    expect(screen.getByRole("link", { name: "filtri.compiti" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "filtri.verifiche" })).toHaveAttribute("href", "/dashboard/esercizi/compiti?tipo=verifiche");
    expect(screen.queryByRole("navigation", { name: "filtroClasse" })).toBeNull();
  });

  it("senza classi insegnate lo dice, e \"Nuovo compito\" resta", async () => {
    vi.mocked(classiDelDocente).mockResolvedValue([]);
    await rendi();
    expect(screen.getByText("nessunaClasseInsegnata")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "nuovo" })).toBeInTheDocument();
  });

  it("senza niente lo dice, distinguendo un elenco vuoto da un filtro senza risultati", async () => {
    await rendi();
    expect(screen.getByText("nessuno")).toBeInTheDocument();
    await rendi({ tipo: "verifiche" });
    expect(screen.getByText("nessunoFiltro")).toBeInTheDocument();
  });
});
