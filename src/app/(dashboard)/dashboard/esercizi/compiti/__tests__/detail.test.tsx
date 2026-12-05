import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";

vi.mock("@/lib/auth/require-role", () => ({ redirectUnlessTeacher: vi.fn() }));
vi.mock("@/lib/esercizi/compiti", () => ({ consegneDelCompito: vi.fn(), haTitoloSulCompito: vi.fn() }));
vi.mock("@/lib/esercizi/statistiche", () => ({ statisticheDelCompito: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ prisma: { compito: { findUnique: vi.fn() } } }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/esercizi/compiti/comp1",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "it"),
  getTranslations: vi.fn(async () => (chiave: string, valori?: Record<string, unknown>) =>
    valori ? `${chiave}:${JSON.stringify(valori)}` : chiave),
}));

// Il modulo per date e ritiro (client component) traduce da sé: stesso
// schema chiave:valori del mock server-side qui sopra.
vi.mock("next-intl", () => ({
  useTranslations: vi.fn(() => (chiave: string) => chiave),
}));

import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { consegneDelCompito, haTitoloSulCompito } from "@/lib/esercizi/compiti";
import { statisticheDelCompito } from "@/lib/esercizi/statistiche";
import { prisma } from "@/lib/db/client";
import { notFound, redirect } from "next/navigation";
import Page from "../[id]/page";

beforeEach(() => {
  vi.mocked(redirectUnlessTeacher).mockReset().mockResolvedValue({ user: { id: "doc1" } } as never);
  vi.mocked(consegneDelCompito).mockReset();
  vi.mocked(prisma.compito.findUnique).mockReset();
  vi.mocked(haTitoloSulCompito).mockReset();
  vi.mocked(redirect).mockClear();
  vi.mocked(statisticheDelCompito).mockReset().mockResolvedValue({ ok: true, iscritti: 0, righe: [] });
});

// La pagina è a schede (Contenuto, Risultati): `scheda` come dall'indirizzo.
async function rendi(id = "comp1", scheda?: "contenuto" | "risultati") {
  render(await Page({ params: Promise.resolve({ id }), searchParams: Promise.resolve(scheda ? { scheda } : {}) }));
}

describe("pagina di dettaglio di un compito (consegne)", () => {
  it("chiama redirectUnlessTeacher", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    await rendi();
    expect(redirectUnlessTeacher).toHaveBeenCalled();
  });

  it("offre la stampa del compito come verifica su carta", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    await rendi();
    expect(screen.getByRole("link", { name: "link" })).toHaveAttribute("href", "/stampa/compito/comp1");
  });

  it("passa il docente della sessione (chi guarda), non un id arbitrario", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    await rendi();
    expect(consegneDelCompito).toHaveBeenCalledWith("comp1", "doc1");
  });

  // Fix round 1: prima di questo test, la pagina non passava affatto un
  // secondo argomento a `consegneDelCompito` e mostrava le consegne di
  // QUALUNQUE compito a QUALUNQUE docente autenticato. Il rifiuto del
  // dominio deve tradursi in un 404 — non un 403, che confermerebbe
  // l'esistenza del compito a un docente che sta sondando id altrui.
  it("404 (non un errore diverso) se il docente non insegna la classe del compito, e non legge i metadati", async () => {
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: false, motivo: "non_insegni_questa_classe" });
    await expect(Page({ params: Promise.resolve({ id: "comp1" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
    // Il nome della batteria/classe non deve nemmeno essere interrogato dopo
    // un rifiuto: nessuna occasione di far trapelare quei dati altrove.
    expect(prisma.compito.findUnique).not.toHaveBeenCalled();
  });

  it("404 se il compito non esiste", async () => {
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    vi.mocked(prisma.compito.findUnique).mockResolvedValue(null);
    await expect(Page({ params: Promise.resolve({ id: "boh" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("mostra, per ciascuno studente, nome, quanti esercizi su quanti e il punteggio", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({
      ok: true,
      righe: [{ studentId: "s1", nome: "Mario Rossi", fatti: 2, totali: 3, punteggio: 7, massimo: 10 }],
    });

    await rendi();

    expect(screen.getByText("Mario Rossi")).toBeInTheDocument();
    expect(screen.getByText("2/3")).toBeInTheDocument();
    expect(screen.getByText("7/10")).toBeInTheDocument();
  });

  it("non presenta un punteggio 0/0 come se fosse una valutazione", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({
      ok: true,
      righe: [{ studentId: "s1", nome: "Mario Rossi", fatti: 0, totali: 0, punteggio: 0, massimo: 0 }],
    });

    await rendi();

    expect(screen.queryByText("0/0")).toBeNull();
    expect(screen.getByText("tasks.progressToDo")).toBeInTheDocument();
    expect(screen.getByText("tasks.noScore")).toBeInTheDocument();
  });

  it("senza studenti iscritti mostra il messaggio vuoto", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    await rendi();
    expect(screen.getByText("nessunoIscritto")).toBeInTheDocument();
  });

  // Il ritiro è un soft delete: la riga esiste ancora, e una lettura per id
  // la troverebbe. La pagina deve trattarla come inesistente, non mostrarne
  // le consegne né il modulo per cambiarle le date.
  // Modalità verifica: una verifica ha la sua pagina. Chi ne ha titolo ci
  // viene mandato prima delle statistiche; chi no riceve il 404 di sempre.
  it("una verifica rimanda alla sua pagina, prima delle statistiche", async () => {
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    vi.mocked(haTitoloSulCompito).mockResolvedValue(true);
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "ver1", tipo: "VERIFICA", classeId: "c1", assignedById: "doc1", classe: { name: "1A" },
      batteria: { name: "Verifica 1" }, dueAt: null, opensAt: null, ritiratoAt: null,
    } as never);
    await expect(Page({ params: Promise.resolve({ id: "ver1" }) }))
      .rejects.toThrow("NEXT_REDIRECT:/dashboard/esercizi/verifiche/ver1");
    expect(redirect).toHaveBeenCalledWith("/dashboard/esercizi/verifiche/ver1");
    expect(haTitoloSulCompito).toHaveBeenCalledWith(expect.objectContaining({ id: "ver1" }), "doc1");
    expect(statisticheDelCompito).not.toHaveBeenCalled();
  });

  it("una verifica senza titolo è un 404, non un rimando", async () => {
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    vi.mocked(haTitoloSulCompito).mockResolvedValue(false);
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "ver1", tipo: "VERIFICA", classeId: "c1", assignedById: "altro", classe: { name: "1A" },
      batteria: { name: "Verifica 1" }, dueAt: null, opensAt: null, ritiratoAt: null,
    } as never);
    await expect(Page({ params: Promise.resolve({ id: "ver1" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("404 se il compito è stato ritirato", async () => {
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null, opensAt: null,
      ritiratoAt: new Date(),
    } as never);
    await expect(Page({ params: Promise.resolve({ id: "comp1" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("offre il modulo per cambiare le date, precompilato, e il pulsante per ritirarlo", async () => {
    vi.mocked(prisma.compito.findUnique).mockResolvedValue({
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" },
      opensAt: new Date("2099-01-02T00:00:00.000Z"), dueAt: new Date("2099-01-09T00:00:00.000Z"), ritiratoAt: null,
    } as never);
    vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
    await rendi();
    expect(screen.getByLabelText("apertura")).toHaveValue("2099-01-02");
    expect(screen.getByLabelText("scadenza")).toHaveValue("2099-01-09");
    expect(screen.getByRole("button", { name: "ritira" })).toBeInTheDocument();
  });

  describe("esercizio per esercizio", () => {
    const compitoValido = {
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, opensAt: null, dueAt: null, ritiratoAt: null,
    };

    it("chiede le statistiche per il docente della sessione", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compitoValido as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      await rendi();
      expect(statisticheDelCompito).toHaveBeenCalledWith("comp1", "doc1");
    });

    it("mostra titolo, argomento, completati su iscritti, iniziati e punteggio medio di ogni esercizio", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compitoValido as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      vi.mocked(statisticheDelCompito).mockResolvedValue({
        ok: true,
        iscritti: 4,
        righe: [
          { esercizioId: "e1", titolo: "Somma di frazioni", argomento: "frazioni", assegnatoA: 4, completati: 3, iniziati: 1, mediaPercentuale: 72 },
          { esercizioId: "e2", titolo: "Equazione lineare", argomento: "equazioni", assegnatoA: 4, completati: 0, iniziati: 0, mediaPercentuale: null },
        ],
      });
      await rendi();

      const tabella = screen.getByRole("table", { name: "statistiche.perEsercizioTitolo" });
      const righe = within(tabella).getAllByRole("row").slice(1);
      expect(within(righe[0]!).getByText("Somma di frazioni")).toBeInTheDocument();
      expect(within(righe[0]!).getByText("frazioni")).toBeInTheDocument();
      expect(within(righe[0]!).getByText('statistiche.completatiValore:{"completati":3,"iscritti":4}')).toBeInTheDocument();
      expect(within(righe[0]!).getByText("1")).toBeInTheDocument();
      expect(within(righe[0]!).getByText('statistiche.percentuale:{"valore":72}')).toBeInTheDocument();
      // Nessuna media non è uno 0%: nessuno l'ha completato.
      expect(within(righe[1]!).getByText("statistiche.nessunaMedia")).toBeInTheDocument();
    });

    it("modo STUDENTE: ogni riga dice a quanti studenti l'esercizio è assegnato", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...compitoValido, modo: "STUDENTE" } as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      vi.mocked(statisticheDelCompito).mockResolvedValue({
        ok: true,
        iscritti: 4,
        righe: [{ esercizioId: "e1", titolo: "Uno", argomento: "a", assegnatoA: 2, completati: 1, iniziati: 0, mediaPercentuale: 50 }],
      });
      await rendi();
      const [riga] = within(screen.getByRole("table", { name: "statistiche.perEsercizioTitolo" })).getAllByRole("row").slice(1);
      expect(within(riga!).getByText('statistiche.completatiValoreAssegnato:{"completati":1,"assegnatoA":2}')).toBeInTheDocument();
    });

    // L'evidenza è un testo, non solo un colore: si legge anche senza
    // distinguere i colori, e da uno screen reader.
    it("segnala a parole gli esercizi completati da meno della metà della classe", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compitoValido as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      vi.mocked(statisticheDelCompito).mockResolvedValue({
        ok: true,
        iscritti: 4,
        righe: [
          { esercizioId: "e1", titolo: "Metà esatta", argomento: "a", assegnatoA: 4, completati: 2, iniziati: 0, mediaPercentuale: 50 },
          { esercizioId: "e2", titolo: "Sotto la metà", argomento: "a", assegnatoA: 4, completati: 1, iniziati: 2, mediaPercentuale: 40 },
        ],
      });
      await rendi();

      const righe = within(screen.getByRole("table", { name: "statistiche.perEsercizioTitolo" })).getAllByRole("row").slice(1);
      expect(within(righe[0]!).queryByText("statistiche.sottoMeta")).toBeNull();
      expect(within(righe[1]!).getByText("statistiche.sottoMeta")).toBeInTheDocument();
    });

    it("senza iscritti non mostra la tabella per esercizio", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compitoValido as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      vi.mocked(statisticheDelCompito).mockResolvedValue({
        ok: true,
        iscritti: 0,
        righe: [{ esercizioId: "e1", titolo: "Uno", argomento: "a", assegnatoA: 0, completati: 0, iniziati: 0, mediaPercentuale: null }],
      });
      await rendi();
      expect(screen.queryByRole("table", { name: "statistiche.perEsercizioTitolo" })).toBeNull();
    });

    it("404 se le statistiche rispondono 'non trovato' (ritirato nel frattempo)", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compitoValido as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      vi.mocked(statisticheDelCompito).mockResolvedValue({ ok: false, motivo: "compito_non_trovato" });
      await expect(Page({ params: Promise.resolve({ id: "comp1" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    });
  });
  describe("anteprima e modo di estrazione (Nuovo compito)", () => {
    const compito = (modo: "CLASSE" | "STUDENTE") =>
      ({ id: "comp1", classe: { name: "1A" }, batteria: { name: "Verifica 1" }, dueAt: null, modo }) as never;
    const righe = [
      { studentId: "s1", nome: "Mario Rossi", fatti: 1, totali: 3, punteggio: 2, massimo: 5 },
      { studentId: "s2", nome: "Lia Bianchi", fatti: 0, totali: 4, punteggio: 0, massimo: 0 },
    ];

    it("offre l'anteprima come la vedono i ragazzi", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compito("CLASSE"));
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      await rendi();
      expect(screen.getByRole("link", { name: "anteprimaLink" })).toHaveAttribute("href", "/dashboard/esercizi/compiti/comp1/anteprima");
    });

    it("dice il modo di estrazione", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compito("CLASSE"));
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      await rendi();
      expect(screen.getByText('modo:{"modo":"modoClasse"}')).toBeInTheDocument();
    });

    it("modo stesse domande: nessuna colonna \"ha N esercizi\" (sono gli stessi per tutti)", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compito("CLASSE"));
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe });
      await rendi();
      expect(screen.queryByRole("columnheader", { name: "eserciziCol" })).not.toBeInTheDocument();
    });

    it("modo diverse per studente: le consegne dicono quanti esercizi ha ciascuno", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(compito("STUDENTE"));
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe });
      await rendi();
      expect(screen.getByText('modo:{"modo":"modoStudente"}')).toBeInTheDocument();
      expect(screen.getByRole("columnheader", { name: "eserciziCol" })).toBeInTheDocument();
      const riga = screen.getByRole("row", { name: /Lia Bianchi/ });
      expect(within(riga).getByText('haEsercizi:{"n":4}')).toBeInTheDocument();
    });
  });

  // Come la pagina di una verifica: stessa intestazione, schede fisse.
  describe("schede", () => {
    const aperto = {
      id: "comp1", classe: { name: "1A" }, batteria: { name: "Frazioni" }, opensAt: null, dueAt: null, ritiratoAt: null, modo: "CLASSE",
    };
    const righe = [{ studentId: "s1", nome: "Anna", fatti: 2, totali: 2, punteggio: 2, massimo: 2 }, { studentId: "s2", nome: "Bruno", fatti: 0, totali: 2, punteggio: 0, massimo: 0 }];

    it("intestazione: che cos'è, lo stato in parole, il titolo; due schede, aperta quella dello stato", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(aperto as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe });
      await rendi();
      expect(screen.getByRole("heading", { level: 1, name: "Frazioni" })).toBeInTheDocument();
      expect(screen.getByText("tipo.COMPITO")).toBeInTheDocument();
      expect(screen.getByText("fase.assegnato")).toBeInTheDocument();
      expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["contenuto", "risultati"]);
      expect(screen.getByRole("tab", { name: "risultati" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText('consegneTitolo:{"n":1,"m":2}')).toBeInTheDocument();
      expect(screen.queryByLabelText("apertura")).toBeNull();
    });

    it("?scheda=contenuto apre le date e il ritiro", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue(aperto as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe });
      await rendi("comp1", "contenuto");
      expect(screen.getByRole("tab", { name: "contenuto" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByLabelText("apertura")).toBeInTheDocument();
    });

    it("una verifica chiesta sui Risultati arriva ai Risultati della verifica", async () => {
      vi.mocked(prisma.compito.findUnique).mockResolvedValue({ ...aperto, tipo: "VERIFICA" } as never);
      vi.mocked(consegneDelCompito).mockResolvedValue({ ok: true, righe: [] });
      vi.mocked(haTitoloSulCompito).mockResolvedValue(true);
      await expect(rendi("comp1", "risultati")).rejects.toThrow("NEXT_REDIRECT:/dashboard/esercizi/verifiche/comp1?scheda=risultati");
    });
  });
});
