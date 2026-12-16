import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { EventEmitter } from "node:events";

/** Socket finto: emit() del componente registra; gli eventi del server con fire() */
class FakeSocket extends EventEmitter {
  sent: { event: string; payload: unknown }[] = [];
  emit(event: string, payload?: unknown) {
    this.sent.push({ event, payload });
    return true;
  }
  fire(event: string, payload: unknown) {
    act(() => {
      super.emit(event, payload);
    });
  }
}

const fake = new FakeSocket();

vi.mock("@/lib/socket/client", () => ({
  useSocket: () => ({ socket: fake, connected: true, reconnecting: false }),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("pin=123456"),
}));
vi.mock("@/lib/emoji-avatars", () => ({
  // Mai risolta: niente aggiornamenti fuori da act()
  fetchCustomEmoticons: () => new Promise(() => {}),
  buildCategories: () => [{ name: "x", emojis: ["🙂", "🦊"] }],
  randomEmoji: () => "🙂",
  isCustomAvatar: () => false,
}));
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => null }));
// jsdom non ha AudioContext: i suoni del riscontro tacciono
vi.mock("@/lib/sounds", () => ({
  playCorrect: () => {},
  playWrong: () => {},
  playTick: () => {},
  playTimeUp: () => {},
  setMuted: () => {},
}));

import { PlayerView } from "../player-view";

// jsdom non ha l'API dello schermo intero: la si finge qui.
let abilitato = true;
let elemento: Element | null = null;
let visibilita: DocumentVisibilityState = "visible";
const richiesta = vi.fn<() => Promise<void>>();
const uscita = vi.fn<() => Promise<void>>();

beforeEach(() => {
  fake.removeAllListeners();
  fake.sent = [];
  sessionStorage.clear();
  localStorage.clear();
  abilitato = true;
  elemento = null;
  visibilita = "visible";
  richiesta.mockReset();
  richiesta.mockResolvedValue(undefined);
  uscita.mockReset();
  uscita.mockImplementation(() => {
    elemento = null;
    return Promise.resolve();
  });
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => abilitato });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => elemento });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibilita });
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: richiesta });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: uscita });
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const k of ["fullscreenEnabled", "fullscreenElement", "visibilityState", "exitFullscreen"]) {
    delete (document as unknown as Record<string, unknown>)[k];
  }
  delete (document.documentElement as unknown as Record<string, unknown>)["requestFullscreen"];
});

function cambiaSchermo(dentro: boolean) {
  act(() => {
    elemento = dentro ? document.documentElement : null;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
}

function entra(stato: { status: string; schermoIntero?: boolean }) {
  render(<PlayerView />);
  fireEvent.change(screen.getByLabelText("yourName"), { target: { value: "Mario" } });
  fireEvent.click(screen.getByRole("button", { name: /Entra nel quiz/ }));
  fake.fire("gameState", { sessionId: "s1", playerToken: "tok-1", ...stato });
}

const domanda = {
  questionIndex: 0,
  totalQuestions: 3,
  question: { text: "Quanto fa 2+2?", type: "OPEN_ANSWER", options: {}, timeLimit: 30, points: 1000, mediaUrl: null },
};

const inviati = (evento: string) => fake.sent.filter((e) => e.event === evento).map((e) => e.payload);

describe("PlayerView, schermo intero: la sala d'attesa", () => {
  it("opzione accesa: avviso, pulsante e sf { ok: true }", () => {
    entra({ status: "WAITING", schermoIntero: true });
    expect(screen.getByText("fullscreenNotice")).toBeTruthy();
    expect(screen.getByRole("button", { name: "fullscreenEnter" })).toBeTruthy();
    expect(inviati("sf")).toEqual([{ ok: true }]);
  });

  it("il clic sul pulsante chiede lo schermo intero, una volta", () => {
    entra({ status: "WAITING", schermoIntero: true });
    fireEvent.click(screen.getByRole("button", { name: "fullscreenEnter" }));
    expect(richiesta).toHaveBeenCalledTimes(1);
  });

  it("browser senza schermo intero: sf { ok: false }", () => {
    abilitato = false;
    entra({ status: "WAITING", schermoIntero: true });
    expect(inviati("sf")).toEqual([{ ok: false }]);
  });

  it("ogni gameState o rejoinSuccess con l'opzione accesa ridice sf (server riavviato)", () => {
    abilitato = false;
    entra({ status: "WAITING", schermoIntero: true });
    expect(inviati("sf")).toEqual([{ ok: false }]);
    fake.fire("gameState", { sessionId: "s1", playerToken: "tok-1", status: "WAITING", schermoIntero: true });
    expect(inviati("sf")).toEqual([{ ok: false }, { ok: false }]);
    fake.fire("rejoinSuccess", { totalScore: 0, totalQuestions: 3, phase: "waiting", schermoIntero: true });
    expect(inviati("sf")).toEqual([{ ok: false }, { ok: false }, { ok: false }]);
    // Opzione spenta: mai
    fake.fire("gameState", { sessionId: "s1", playerToken: "tok-1", status: "WAITING", schermoIntero: false });
    fake.fire("rejoinSuccess", { totalScore: 0, totalQuestions: 3, phase: "waiting" });
    expect(inviati("sf")).toHaveLength(3);
  });

  it("opzione spenta: niente avviso, niente pulsante, nessun sf", () => {
    entra({ status: "WAITING", schermoIntero: false });
    expect(screen.queryByText("fullscreenNotice")).toBeNull();
    expect(screen.queryByRole("button", { name: "fullscreenEnter" })).toBeNull();
    expect(inviati("sf")).toEqual([]);
  });

  it("l'evento schermoIntero fa comparire e sparire l'avviso", () => {
    entra({ status: "WAITING" });
    expect(screen.queryByText("fullscreenNotice")).toBeNull();
    fake.fire("schermoIntero", { on: true });
    expect(screen.getByText("fullscreenNotice")).toBeTruthy();
    expect(inviati("sf")).toEqual([{ ok: true }]);
    fake.fire("schermoIntero", { on: false });
    expect(screen.queryByText("fullscreenNotice")).toBeNull();
    // Riacceso: il server lo risente
    fake.fire("schermoIntero", { on: true });
    expect(inviati("sf")).toEqual([{ ok: true }, { ok: true }]);
  });
});

describe("PlayerView, schermo intero: durante la partita", () => {
  it("non a schermo intero: sovrapposizione, ps schermo, Rientra, poi ps on", () => {
    entra({ status: "WAITING", schermoIntero: true });
    fake.fire("questionStart", domanda);

    const dialogo = screen.getByRole("dialog");
    expect(dialogo.textContent).toContain("fullscreenOutTitle");
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }]);

    fireEvent.click(screen.getByRole("button", { name: "fullscreenBack" }));
    expect(richiesta).toHaveBeenCalledTimes(1);

    cambiaSchermo(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }, { on: true }]);
  });

  it("la sovrapposizione resta anche tra una domanda e l'altra, senza ps", () => {
    entra({ status: "WAITING", schermoIntero: true });
    fake.fire("questionStart", domanda);
    fake.fire("answerFeedback", { isCorrect: true, score: 900, totalScore: 900, classCorrectPercent: 50 });
    fake.sent = [];
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(inviati("ps")).toEqual([]);
  });

  it("schermo intero non supportato: MAI sovrapposizione; scheda nascosta → ps scheda", () => {
    abilitato = false;
    entra({ status: "WAITING", schermoIntero: true });
    fake.fire("questionStart", domanda);
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      visibilita = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(inviati("ps")).toEqual([{ on: false, m: "scheda" }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("requestFullscreen rifiutato: niente sovrapposizione, sf { ok: false }, poi scheda e focus come senza schermo intero", async () => {
    richiesta.mockRejectedValue(new Error("rifiutato"));
    entra({ status: "WAITING", schermoIntero: true });
    fake.fire("questionStart", domanda);
    expect(richiesta).not.toHaveBeenCalled();
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }]);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "fullscreenBack" }));
    });
    // Una sola richiesta per clic, nessun nuovo tentativo da sola
    expect(richiesta).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(inviati("sf")).toEqual([{ ok: true }, { ok: false }]);
    // L'uscita aperta a inizio domanda si chiude: lo studente ha cliccato
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }, { on: true }]);

    fake.sent = [];
    act(() => {
      visibilita = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(inviati("ps")).toEqual([{ on: false }]);
    act(() => {
      visibilita = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(inviati("ps")).toEqual([{ on: false }, { on: true }]);

    // La domanda dopo non lo conta fuori per lo schermo intero
    fake.sent = [];
    fake.fire("questionStart", { ...domanda, questionIndex: 1 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(inviati("ps")).toEqual([]);
    expect(richiesta).toHaveBeenCalledTimes(1);
  });

  it("rifiutato in sala d'attesa: niente pulsante né sovrapposizione dopo; se poi entra, torna tutto come prima", async () => {
    richiesta.mockRejectedValue(new Error("rifiutato"));
    entra({ status: "WAITING", schermoIntero: true });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "fullscreenEnter" }));
    });
    expect(richiesta).toHaveBeenCalledTimes(1);
    expect(screen.getByText("fullscreenNotice")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "fullscreenEnter" })).toBeNull();
    expect(inviati("sf")).toEqual([{ ok: true }, { ok: false }]);

    fake.fire("questionStart", domanda);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(inviati("ps")).toEqual([]);

    // Ci entra davvero (per esempio dal menu del browser): di nuovo come gli altri
    cambiaSchermo(true);
    expect(inviati("sf")).toEqual([{ ok: true }, { ok: false }, { ok: true }]);
    cambiaSchermo(false);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }]);
  });

  it("al podio esce dallo schermo intero", () => {
    entra({ status: "WAITING", schermoIntero: true });
    fake.fire("questionStart", domanda);
    cambiaSchermo(true);
    fake.fire("gameOver", { podium: [], fullResults: [{ playerName: "Mario", score: 900 }] });
    expect(uscita).toHaveBeenCalledTimes(1);
  });

  it("fuori dallo schermo intero, senza risposta: la domanda dopo (senza riscontro) conta di nuovo", () => {
    entra({ status: "WAITING", schermoIntero: true });
    fake.fire("questionStart", domanda);
    // Chi non risponde non riceve answerFeedback: dritto alla domanda dopo
    fake.fire("questionStart", { ...domanda, questionIndex: 1 });
    expect(inviati("ps")).toEqual([
      { on: false, m: "schermo" },
      { on: false, m: "schermo" },
    ]);
  });

  it("a schermo intero nella domanda, uscito durante la rivelazione: la domanda dopo conta l'uscita", () => {
    entra({ status: "WAITING", schermoIntero: true });
    cambiaSchermo(true);
    fake.fire("questionStart", domanda);
    expect(inviati("ps")).toEqual([]);
    cambiaSchermo(false); // la rivelazione, senza risposta: fase ancora "question"
    fake.sent = [];
    fake.fire("questionStart", { ...domanda, questionIndex: 1 });
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }]);
  });

  it("ricarica a metà partita: rejoinSuccess accende l'opzione", () => {
    localStorage.setItem("savint-session", JSON.stringify({
      sessionId: "s1", playerName: "Mario", playerToken: "tok-1", pin: "123456",
    }));
    render(<PlayerView />);
    fake.fire("rejoinSuccess", {
      totalScore: 0, currentQuestion: 0, totalQuestions: 3, phase: "question", schermoIntero: true,
    });
    expect(inviati("sf")).toEqual([{ ok: true }]);
    expect(screen.getByRole("dialog")).toBeTruthy();

    fake.fire("questionStart", { ...domanda, questionIndex: 1 });
    expect(screen.getByRole("dialog").textContent).toContain("fullscreenOutTitle");
    expect(inviati("ps")).toEqual([{ on: false, m: "schermo" }]);
  });

  it("opzione spenta, già a schermo intero per altri motivi: al podio non ne esce", () => {
    elemento = document.documentElement;
    entra({ status: "WAITING", schermoIntero: false });
    fake.fire("questionStart", domanda);
    fake.fire("gameOver", { podium: [], fullResults: [{ playerName: "Mario", score: 900 }] });
    expect(uscita).not.toHaveBeenCalled();
  });

  it("opzione spenta: ps come oggi, senza m, nessuna sovrapposizione", () => {
    entra({ status: "WAITING", schermoIntero: false });
    fake.fire("questionStart", domanda);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(inviati("ps")).toEqual([{ on: false }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("PlayerView, schermo intero: modalità di prova", () => {
  it("nulla di tutto questo", () => {
    render(<PlayerView testMode testPin="123456" testPlayerName="Prof" />);
    fake.fire("gameState", { sessionId: "s1", status: "WAITING", schermoIntero: true });
    expect(screen.queryByText("fullscreenNotice")).toBeNull();
    expect(inviati("sf")).toEqual([]);

    fake.fire("questionStart", domanda);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => {
      visibilita = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(inviati("ps")).toEqual([]);
  });
});
