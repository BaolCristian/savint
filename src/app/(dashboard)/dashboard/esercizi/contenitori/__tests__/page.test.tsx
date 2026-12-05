import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/auth/require-role", () => ({ redirectUnlessTeacher: vi.fn() }));
vi.mock("@/lib/esercizi/contenitori", () => ({ elencoContenitori: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard/esercizi/contenitori", useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => (chiave: string, valori?: Record<string, unknown>) =>
    valori ? `${chiave}:${JSON.stringify(valori)}` : chiave),
}));

import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { elencoContenitori } from "@/lib/esercizi/contenitori";
import Page from "../page";

beforeEach(() => {
  vi.mocked(redirectUnlessTeacher).mockReset().mockResolvedValue({ user: { id: "doc1" } } as never);
  vi.mocked(elencoContenitori).mockReset();
});

async function rendi() {
  render(await Page());
}

describe("pagina dei contenitori", () => {
  it("chiama redirectUnlessTeacher", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([]);
    await rendi();
    expect(redirectUnlessTeacher).toHaveBeenCalled();
    expect(elencoContenitori).toHaveBeenCalledWith({ id: "doc1", admin: false });
  });

  it("il pulsante Elimina c'è solo sulle raccolte proprie", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([
      { id: "mia", name: "Mia", description: null, esercizi: 1, ruolo: "PROPRIETARIO" },
      { id: "altrui", name: "Altrui", description: null, esercizi: 1, ruolo: "EDITOR" },
    ]);
    await rendi();
    expect(screen.getAllByRole("button", { name: "elimina" })).toHaveLength(1);
  });

  it("elenca i contenitori con il conteggio degli esercizi e un link al dettaglio", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([
      { id: "cont1", name: "Equazioni", description: null, esercizi: 5, ruolo: "PROPRIETARIO" },
    ]);
    await rendi();
    expect(screen.getByText("Equazioni")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Equazioni/ });
    expect(link).toHaveAttribute("href", "/dashboard/esercizi/contenitori/cont1");
  });

  // Nuovo compito, Task 7: le raccolte sono solo cartelle. Niente più
  // "Prepara un compito" né link alla vecchia pagina delle batterie: la
  // pagina spiega a cosa servono, e si assegna dalla raccolta stessa.
  it("spiega che le raccolte sono cartelle e non porta più a preparare un compito", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([]);
    await rendi();
    expect(screen.getByText("descrizione")).toBeInTheDocument();
    expect(screen.queryByText("collections.prepareTitle")).toBeNull();
    expect(screen.queryByRole("link", { name: "collections.prepareAction" })).toBeNull();
    for (const a of screen.queryAllByRole("link")) {
      expect(a.getAttribute("href")).not.toContain("/batterie");
    }
  });

  it("senza contenitori mostra il messaggio vuoto", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([]);
    await rendi();
    expect(screen.getByText("nessunContenitore")).toBeInTheDocument();
  });

  it("crea un contenitore nuovo tramite l'API", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([]);
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ id: "nuovo1" }), { status: 201 })) as typeof fetch;

    await rendi();
    fireEvent.change(screen.getByLabelText("nome"), { target: { value: "Sistemi" } });
    fireEvent.click(screen.getByRole("button", { name: "crea" }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/esercizi/contenitori",
        expect.objectContaining({ method: "POST" }),
      );
    });
    const body = JSON.parse((vi.mocked(global.fetch).mock.calls[0]![1] as RequestInit).body as string);
    expect(body.name).toBe("Sistemi");
  });

  it("eliminare un contenitore in uso mostra il motivo del rifiuto", async () => {
    vi.mocked(elencoContenitori).mockResolvedValue([
      { id: "cont1", name: "Equazioni", description: null, esercizi: 5, ruolo: "PROPRIETARIO" },
    ]);
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: "in_uso" }), { status: 409 })) as typeof fetch;

    await rendi();
    fireEvent.click(screen.getByRole("button", { name: "elimina" }));

    expect(await screen.findByText("erroreInUso")).toBeInTheDocument();
  });
});
