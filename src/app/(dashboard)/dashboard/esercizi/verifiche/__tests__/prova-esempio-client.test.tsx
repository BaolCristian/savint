import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { NumbasQuestionJSON } from "@savint/engine";
import messaggiIt from "@/messages/it.json";
import { ProvaEsempioClient, type ProvaEsempioJson } from "../[id]/prova/prova-esempio-client";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

// Il contenuto ORIGINALE (con lo svolgimento) e quello ripulito che la
// pagina passa alla prova, come per lo studente.
const originale = (risposta: string) => ({
  name: "Esercizio",
  statement: "<p>Testo</p>",
  advice: "<p>Svolgimento segreto</p>",
  variables: {},
  parts: [{ type: "patternmatch", marks: 1, matchMode: "exact", answer: risposta, prompt: "<p>Scrivi</p>" }],
}) as unknown as NumbasQuestionJSON;
const ripulito = (risposta: string) => ({ ...originale(risposta), advice: "" });

const ORA_PC = Date.parse("2026-12-05T09:00:00.000Z");

const prova: ProvaEsempioJson = {
  compitoId: "v1",
  titolo: "Frazioni",
  classe: "2B",
  quando: new Date(ORA_PC).toISOString(),
  durataMinuti: 30,
  esercizi: [
    { tentativoId: "esempio-1", numero: 1, versioneId: "ver1", seed: "s1", content: ripulito("r1"), punti: 3 },
    { tentativoId: "esempio-2", numero: 2, versioneId: "ver2", seed: "s2", content: ripulito("r2"), punti: 2 },
  ],
  totalePieno: 5,
  calcolatrice: false,
  formulario: false,
  formularioTipo: null,
};

const p = messaggiIt.esercizi.provaStudente;
const e = messaggiIt.esercizi.verifica.provaEsempio;
const URL_ESEMPIO = "/api/esercizi/verifiche/v1/esempio?versione=ver1&versione=ver2";

let fetchMock: ReturnType<typeof vi.fn>;
const requestFullscreenOriginale = document.documentElement.requestFullscreen;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(ORA_PC);
  localStorage.clear();
  // Ogni chiamata alle rotte della prova fa fallire il test; l'unica rotta
  // ammessa è quella di sola lettura dei contenuti, dopo la consegna.
  fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/prova")) throw new Error(`la prova di esempio ha chiamato il server: ${url}`);
    if (url === URL_ESEMPIO) {
      return new Response(JSON.stringify({ contenuti: { ver1: originale("r1"), ver2: originale("r2") } }), { status: 200 });
    }
    throw new Error(`rotta non prevista: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  document.documentElement.requestFullscreen = vi.fn(async () => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.requestFullscreen = requestFullscreenOriginale;
  vi.useRealTimers();
});

const chiamateProva = () => fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/esercizi/verifiche/v1/prova"));

function monta() {
  return render(
    <NextIntlClientProvider locale="it" messages={messaggiIt}>
      <ProvaEsempioClient prova={prova} locale="it" />
    </NextIntlClientProvider>,
  );
}

async function entra() {
  fireEvent.click(screen.getByRole("button", { name: p.inizia }));
  await act(() => vi.advanceTimersByTimeAsync(0));
}

async function rispondi(indice: number, valore: string) {
  fireEvent.change(screen.getAllByRole("textbox", { hidden: true })[indice]!, { target: { value: valore } });
  await act(() => vi.advanceTimersByTimeAsync(700));
}

async function consegna() {
  fireEvent.click(screen.getByRole("button", { name: p.consegna }));
  fireEvent.click(screen.getByRole("button", { name: p.consegnaConferma }));
  await act(() => vi.advanceTimersByTimeAsync(0));
}

describe("ProvaEsempioClient", () => {
  it("l'introduzione dello studente con la regola dello schermo intero, sotto la fascia «niente viene salvato»", () => {
    monta();
    expect(screen.getByRole("note")).toHaveTextContent(e.fascia);
    expect(screen.getByText(p.introRegola)).toBeInTheDocument();
    expect(screen.getByText(/30 minuti/)).toBeInTheDocument();
    expect(screen.getByText(/2 esercizi/)).toBeInTheDocument();
  });

  it("la prova: schermo intero, timer, navigazione e fascia; nessuna chiamata di rete, né rotte della prova né localStorage", async () => {
    monta();
    await entra();
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    expect(screen.getByRole("timer")).toHaveTextContent("30:00");
    expect(screen.getByRole("navigation", { name: p.navigazione })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(e.fascia);

    await rispondi(0, "r1");
    expect(screen.getByText(p.salvato)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Esercizio 1: risposto" })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("alla consegna: punti per esercizio, totale, correzione con lo svolgimento e le uscite registrate", async () => {
    monta();
    await entra();
    // Un'uscita: la finestra perde il focus per più di 2 s, poi lo riprende.
    fireEvent.blur(window);
    await act(() => vi.advanceTimersByTimeAsync(2100));
    expect(screen.getByRole("dialog")).toHaveTextContent(p.fuoriTitolo);
    fireEvent.focus(window);
    await act(() => vi.advanceTimersByTimeAsync(0));

    await rispondi(0, "r1");
    await rispondi(1, "sbagliata");
    // Prima della consegna, niente svolgimento in pagina.
    expect(screen.queryByText("Svolgimento segreto")).toBeNull();
    await consegna();
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(chiamateProva()).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(URL_ESEMPIO);

    const r = messaggiIt.esercizi.verifica.risultati.studente;
    expect(screen.getByRole("heading", { name: r.titolo })).toBeInTheDocument();
    expect(screen.getByText("3 / 5 punti (60%)")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Esercizio 1 — 3/3" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Esercizio 2 — 0/2" })).toBeInTheDocument();
    expect(screen.getByText("1 uscita registrata durante la prova")).toBeInTheDocument();
    // L'uscita è avvenuta con il primo esercizio aperto.
    expect(screen.getByText("esercizio 1")).toBeInTheDocument();
    expect(screen.getAllByText("Svolgimento segreto")).toHaveLength(2);
    expect(screen.getByRole("link", { name: e.tornaVerifica })).toHaveAttribute("href", "/dashboard/esercizi/verifiche/v1");
    expect(screen.getByRole("note")).toHaveTextContent(e.fascia);
  });

  it("allo zero dell'orologio consegna da sé e mostra il risultato, sempre senza le rotte della prova", async () => {
    monta();
    await entra();
    await rispondi(1, "r2");
    await act(() => vi.advanceTimersByTimeAsync(30 * 60_000 + 1000));

    expect(chiamateProva()).toHaveLength(0);
    expect(screen.getByText(e.consegnataAllaScadenza)).toBeInTheDocument();
    expect(screen.getByText("2 / 5 punti (40%)")).toBeInTheDocument();
    expect(screen.getByText("Nessuna uscita registrata durante la prova")).toBeInTheDocument();
  });

  it("«Ricomincia» riparte da capo: introduzione, risposte vuote, tempo pieno", async () => {
    monta();
    await entra();
    await rispondi(0, "r1");
    await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
    await consegna();
    await act(() => vi.advanceTimersByTimeAsync(0));

    fireEvent.click(screen.getByRole("button", { name: e.ricomincia }));
    expect(screen.getByRole("button", { name: p.inizia })).toBeInTheDocument();
    await entra();
    expect(screen.getByRole("timer")).toHaveTextContent("30:00");
    expect(screen.getByRole("button", { name: "Esercizio 1: non risposto" })).toBeInTheDocument();
    expect(chiamateProva()).toHaveLength(0);
  });

  it("ricaricare la pagina a metà prova riparte da capo, senza errori", async () => {
    const prima = monta();
    await entra();
    await rispondi(0, "r1");
    prima.unmount();

    monta();
    // «Inizia», non «Riprendi»: niente è rimasto da riprendere.
    expect(screen.getByRole("button", { name: p.inizia })).toBeInTheDocument();
    await entra();
    expect(screen.getByRole("button", { name: "Esercizio 1: non risposto" })).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent("30:00");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("se la correzione non arriva lo dice e si può riprovare", async () => {
    let falliscono = true;
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/prova")) throw new Error(`la prova di esempio ha chiamato il server: ${url}`);
      if (falliscono) return new Response(null, { status: 500 });
      return new Response(JSON.stringify({ contenuti: { ver1: originale("r1"), ver2: originale("r2") } }), { status: 200 });
    });
    monta();
    await entra();
    await consegna();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole("alert")).toHaveTextContent(e.erroreCorrezione);

    falliscono = false;
    fireEvent.click(screen.getByRole("button", { name: e.riprova }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("0 / 5 punti (0%)")).toBeInTheDocument();
  });
});
