import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";

// Classifica del dettaglio sessione: chi compare solo nelle presenze va in
// fondo e non riceve medaglie.

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (k: string) => k,
  getLocale: async () => "it",
}));
vi.mock("@/lib/auth/config", () => ({ auth: async () => ({ user: { id: "docente" } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
  redirect: () => { throw new Error("redirect"); },
}));
vi.mock("@/components/session/export-buttons", () => ({ ExportButtons: () => null }));
vi.mock("@/components/session/terminate-button", () => ({ TerminateButton: () => null }));
vi.mock("@/components/session/delete-session-button", () => ({ DeleteSessionButton: () => null }));
vi.mock("@/components/stats/session-stats-charts", () => ({ SessionStatsCharts: () => null }));
vi.mock("../rientra-button", () => ({ RientraButton: () => null }));
vi.mock("@/components/live/pannello-dal-vivo", () => ({
  PannelloDalVivo: (p: { sessionId: string; token: string; locale: string }) => (
    <div data-testid="pannello" data-session={p.sessionId} data-token={p.token} data-locale={p.locale} />
  ),
}));
vi.stubEnv("AUTH_SECRET", "segreto-di-prova");

const sessione: { status: string } & Record<string, unknown> = {
  id: "s1",
  pin: "123456",
  status: "FINISHED",
  createdAt: new Date("2026-11-19T09:00:00Z"),
  endedAt: new Date("2026-11-19T09:30:00Z"),
  quiz: {
    title: "Quiz",
    questions: [
      { id: "q1", text: "2+2?", type: "MULTIPLE_CHOICE", order: 0, options: { choices: [] } },
      { id: "q2", text: "3+3?", type: "MULTIPLE_CHOICE", order: 1, options: { choices: [] } },
      { id: "q3", text: "4+4?", type: "MULTIPLE_CHOICE", order: 2, options: { choices: [] } },
      { id: "q4", text: "5+5?", type: "MULTIPLE_CHOICE", order: 3, options: { choices: [] } },
    ],
  },
  answers: [
    { playerName: "Anna", questionId: "q1", score: 900, isCorrect: true, responseTimeMs: 1000, value: [0] },
    { playerName: "Dario", questionId: "q1", score: 300, isCorrect: true, responseTimeMs: 1000, value: [0] },
    { playerName: "Dario", questionId: "q2", score: 0, isCorrect: false, responseTimeMs: 1000, value: [1] },
    { playerName: "Dario", questionId: "q3", score: 200, isCorrect: true, responseTimeMs: 1000, value: [0] },
  ],
  presences: [
    { playerName: "Bruno", questionId: "q1", count: 1, totalMs: 4000 },
    { playerName: "Carla", questionId: "q1", count: 2, totalMs: 5000 },
    { playerName: "Dario", questionId: "q1", count: 1, totalMs: 500 },
    { playerName: "Dario", questionId: "q2", count: 1, totalMs: 700 },
    { playerName: "Dario", questionId: "q3", count: 1, totalMs: 800 },
    { playerName: "Elena", questionId: "q2", count: 3, totalMs: 3000 },
  ],
};

vi.mock("@/lib/db/client", () => ({
  prisma: { session: { findUnique: async () => sessione } },
}));

import SessionDetailPage from "../page";

const rigaDi = (nome: string) => screen.getAllByText(nome)
  .map((el) => el.closest("tr"))
  .find((tr): tr is HTMLTableRowElement => !!tr && tr.cells.length === 5)!;

describe("classifica con giocatori presenti solo nelle presenze", () => {
  it("medaglie solo a chi ha risposto; gli altri in fondo con —", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(within(rigaDi("Anna")).getByText("🥇")).toBeTruthy();
    expect(within(rigaDi("Dario")).getByText("🥈")).toBeTruthy();
    for (const nome of ["Bruno", "Carla", "Elena"]) {
      const riga = rigaDi(nome);
      expect(riga.cells[0].textContent).toBe("—");
    }
    expect(screen.queryByText("🥉")).toBeNull();
  });
});

describe("colonna delle uscite nella classifica", () => {
  it("seconda riga con domande e risposte giuste solo per chi è uscito", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    const cella = (nome: string) => rigaDi(nome).cells[4];

    expect(cella("Dario").textContent).toContain("in 3 domande su 4 · giuste dopo un'uscita: 2 su 3");
    expect(cella("Carla").textContent).toContain("in 1 domanda su 4 · giuste dopo un'uscita: 0 su 1");
    expect(cella("Anna").textContent).toBe("—");
  });

  it("⚠ con uscite in 3 domande anche se brevi, non con 2 uscite su una domanda", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    const cella = (nome: string) => rigaDi(nome).cells[4];

    // Dario: 3 domande, 2 s in tutto → segnalato
    expect(cella("Dario").textContent).toContain("⚠ 3 volte · 2 s");
    // Carla: 2 uscite su una sola domanda, 5 s → non segnalata
    expect(cella("Carla").textContent).toContain("2 volte · 5 s");
    expect(cella("Carla").textContent).not.toContain("⚠");
    // Elena: 3 uscite ma tutte sulla stessa domanda, 3 s → non segnalata
    expect(cella("Elena").textContent).toContain("3 volte · 3 s");
    expect(cella("Elena").textContent).not.toContain("⚠");
    expect(cella("Anna").textContent).not.toContain("⚠");
  });
});

describe("pannello dal vivo", () => {
  afterEach(() => {
    sessione.status = "FINISHED";
  });

  it("con la sessione in corso rende il pannello con l'id e un gettone", async () => {
    sessione.status = "IN_PROGRESS";
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    const pannello = screen.getByTestId("pannello");
    expect(pannello.getAttribute("data-session")).toBe("s1");
    expect(pannello.getAttribute("data-token")).toMatch(/^[0-9a-f]{64}$/);
    expect(pannello.getAttribute("data-locale")).toBe("it");
  });

  it("anche in attesa (LOBBY)", async () => {
    sessione.status = "LOBBY";
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(screen.getByTestId("pannello")).toBeTruthy();
  });

  it("a sessione finita non c'è", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(screen.queryByTestId("pannello")).toBeNull();
  });
});

describe("etichette colorate delle uscite", () => {
  const etichetta = (nome: string) => rigaDi(nome).cells[4].querySelector("span.rounded-full")!;

  it("verde con — per chi non è uscito", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(etichetta("Anna").textContent).toBe("—");
    expect(etichetta("Anna").className).toContain("green");
  });

  it("gialla sotto la soglia, con volte · durata", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(etichetta("Carla").textContent).toBe("2 volte · 5 s");
    expect(etichetta("Carla").className).toContain("amber");
    expect(etichetta("Carla").className).not.toContain("red");
  });

  it("rossa con ⚠ oltre la soglia; la riga di dettaglio resta", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(etichetta("Dario").textContent).toBe("⚠ 3 volte · 2 s");
    expect(etichetta("Dario").className).toContain("red");
    expect(rigaDi("Dario").cells[4].textContent).toContain("in 3 domande su 4 · giuste dopo un'uscita: 2 su 3");
  });

  it("nel dettaglio domanda ogni nome uscito è un'etichetta a sé", async () => {
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    const etichette = [...document.querySelectorAll("tr span.rounded-full")].map((e) => e.textContent);
    expect(etichette).toContain("Bruno · 1 volta · 4 s");
    expect(etichette).toContain("Carla · 2 volte · 5 s");
    expect(etichette).toContain("Dario · 1 volta · 1 s");
    expect(etichette).toContain("Elena · 3 volte · 3 s");
  });
});

describe("etichetta «Schermo intero: sì» nell'intestazione", () => {
  afterEach(() => {
    delete sessione.schermoIntero;
  });

  it("c'è se la sessione aveva l'opzione accesa", async () => {
    sessione.schermoIntero = true;
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));

    expect(screen.getByText("Schermo intero: sì")).toBeTruthy();
  });

  it("non c'è con l'opzione spenta o assente", async () => {
    sessione.schermoIntero = false;
    const { unmount } = render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));
    expect(screen.queryByText("Schermo intero: sì")).toBeNull();
    unmount();

    delete sessione.schermoIntero;
    render(await SessionDetailPage({ params: Promise.resolve({ id: "s1" }) }));
    expect(screen.queryByText("Schermo intero: sì")).toBeNull();
  });
});
