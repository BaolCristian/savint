import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messaggiIt from "@/messages/it.json";

// Il controllo del ruolo è quello vero (redirectUnlessTeacher): si finge
// solo la sessione. Il dominio è finto: chi può vedere la verifica lo
// decide `provaDiEsempio` (vedi prova-esempio.test.ts).
vi.mock("@/lib/auth/config", () => ({ auth: vi.fn() }));
vi.mock("@/lib/esercizi/prova-esempio", () => ({ provaDiEsempio: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((dove: string) => {
    throw new Error(`NEXT_REDIRECT ${dove}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => (chiave: string) => chiave),
  getLocale: vi.fn(async () => "it"),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import { auth } from "@/lib/auth/config";
import { provaDiEsempio } from "@/lib/esercizi/prova-esempio";
import Page from "../[id]/prova/page";

const sessione = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role } } as never);
const apri = () => Page({ params: Promise.resolve({ id: "v1" }) });

beforeEach(() => {
  vi.clearAllMocks();
  sessione("TEACHER");
  vi.mocked(provaDiEsempio).mockResolvedValue({
    compitoId: "v1",
    titolo: "Frazioni",
    classe: "2B",
    quando: new Date("2026-12-05T09:00:00Z"),
    durataMinuti: 30,
    esercizi: [],
    totalePieno: 0,
    calcolatrice: false,
    formulario: false,
    formularioTipo: null,
  });
});

describe("pagina «Prova come studente»", () => {
  it("uno studente non la apre: torna alla sua home, senza leggere la verifica", async () => {
    sessione("STUDENT");
    await expect(apri()).rejects.toThrow("NEXT_REDIRECT /studente");
    expect(provaDiEsempio).not.toHaveBeenCalled();
  });

  it("senza sessione: al login", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    await expect(apri()).rejects.toThrow("NEXT_REDIRECT /login");
    expect(provaDiEsempio).not.toHaveBeenCalled();
  });

  it("un docente che non può vedere la verifica trova un 404", async () => {
    vi.mocked(provaDiEsempio).mockResolvedValue(null);
    await expect(apri()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(provaDiEsempio).toHaveBeenCalledWith("v1", "u1");
  });

  it("al docente con titolo: la prova con la fascia e il ritorno alla verifica", async () => {
    const pagina = await apri();
    render(<NextIntlClientProvider locale="it" messages={messaggiIt}>{pagina}</NextIntlClientProvider>);
    expect(screen.getByRole("note")).toHaveTextContent(messaggiIt.esercizi.verifica.provaEsempio.fascia);
    expect(screen.getByRole("link", { name: "tornaVerifica" })).toHaveAttribute("href", "/dashboard/esercizi/verifiche/v1");
    expect(screen.getByRole("button", { name: messaggiIt.esercizi.provaStudente.inizia })).toBeInTheDocument();
  });
});
