import { describe, it, expect, vi } from "vitest";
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

const sessione = {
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
