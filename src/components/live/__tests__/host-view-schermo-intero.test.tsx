import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { EventEmitter } from "node:events";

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
  useTranslations: () => (key: string, vars?: Record<string, unknown>) =>
    vars ? `${key}:${JSON.stringify(vars)}` : key,
}));
vi.mock("@/lib/sounds", () => ({
  playTick: vi.fn(), playTimeUp: vi.fn(), playDrumroll: vi.fn(), playFanfare: vi.fn(),
  isMuted: vi.fn(() => false), toggleMute: vi.fn(), startBgm: vi.fn(), stopBgm: vi.fn(),
}));

import { HostView } from "../host-view";

const SESSION = { id: "s1", pin: "123456", hostToken: "t", quiz: { title: "Quiz", questions: [] } };

const interruttore = () => screen.queryByRole("switch", { name: /fullscreenOption/ });

describe("HostView: opzione «risposte a schermo intero»", () => {
  beforeEach(() => {
    fake.removeAllListeners();
    fake.sent = [];
  });

  it("in sala d'attesa c'è l'interruttore, spento se la sessione non lo chiede", () => {
    render(<HostView session={{ ...SESSION, schermoIntero: false }} />);
    const sw = interruttore();
    expect(sw).not.toBeNull();
    expect(sw!.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("fullscreenOptionHelp")).toBeTruthy();
  });

  it("acceso se la sessione salvata lo chiede (dopo un ricaricamento)", () => {
    render(<HostView session={{ ...SESSION, schermoIntero: true }} />);
    expect(interruttore()!.getAttribute("aria-checked")).toBe("true");
  });

  it("il clic chiede al server di accenderlo; l'interruttore segue la conferma del server", () => {
    render(<HostView session={{ ...SESSION, schermoIntero: false }} />);
    fireEvent.click(interruttore()!);
    expect(fake.sent).toContainEqual({ event: "impostaSchermoIntero", payload: { on: true } });
    // Finché il server non conferma resta com'era
    expect(interruttore()!.getAttribute("aria-checked")).toBe("false");
    fake.fire("schermoIntero", { on: true });
    expect(interruttore()!.getAttribute("aria-checked")).toBe("true");
  });

  it("fuori dalla sala d'attesa l'interruttore non c'è", () => {
    render(<HostView session={{ ...SESSION, schermoIntero: false }} />);
    fake.fire("questionStart", {
      questionIndex: 0,
      totalQuestions: 1,
      question: { text: "2+2?", type: "TRUE_FALSE", options: { correct: true }, timeLimit: 20, points: 1000, mediaUrl: null },
    });
    expect(interruttore()).toBeNull();
  });
});
