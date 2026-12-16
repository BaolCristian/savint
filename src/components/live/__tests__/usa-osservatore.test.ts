import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { EventEmitter } from "node:events";
import type { EventoOsservatore, GiocatoreOsservato, StatoOsservatore } from "@/lib/live-osservatore";

/** Socket finto: emit() del componente registra; gli eventi del server con fire(). */
class SocketFinto extends EventEmitter {
  inviati: { event: string; payload: unknown }[] = [];
  connected = false;
  disconnect = vi.fn(() => {
    this.connected = false;
  });
  emit(event: string, payload?: unknown) {
    this.inviati.push({ event, payload });
    return true;
  }
  fire(event: string, payload?: unknown) {
    act(() => {
      super.emit(event, payload);
    });
  }
  connetti() {
    this.connected = true;
    this.fire("connect");
  }
  scollega() {
    this.connected = false;
    this.fire("disconnect");
  }
  osserva() {
    return this.inviati.filter((e) => e.event === "osserva");
  }
}

let finto: SocketFinto;

vi.mock("@/lib/socket/client", () => ({
  creaSocket: () => finto,
}));

import { useOsservatore } from "../usa-osservatore";

function giocatore(nome: string, extra: Partial<GiocatoreOsservato> = {}): GiocatoreOsservato {
  return {
    nome,
    connesso: true,
    haRisposto: false,
    fuori: null,
    domanda: { count: 0, totalMs: 0 },
    precedenti: { count: 0, totalMs: 0, domande: 0 },
    senzaSchermoIntero: false,
    ...extra,
  };
}

function stato(extra: Partial<StatoOsservatore> = {}): StatoOsservatore {
  return {
    fase: "in-question",
    domanda: 1,
    totaleDomande: 5,
    schermoIntero: false,
    oraServer: Date.now(),
    giocatori: [giocatore("Anna")],
    ...extra,
  };
}

beforeEach(() => {
  finto = new SocketFinto();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useOsservatore", () => {
  it("alla connessione emette osserva e lo riemette a ogni riconnessione", () => {
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    expect(result.current.collegato).toBe(false);
    finto.connetti();
    expect(result.current.collegato).toBe(true);
    expect(finto.osserva()).toEqual([{ event: "osserva", payload: { sessionId: "s1", token: "tok" } }]);

    finto.scollega();
    expect(result.current.collegato).toBe(false);
    finto.connetti();
    expect(finto.osserva()).toHaveLength(2);
  });

  it("finché stato è null riemette osserva ogni 5 s, poi smette", () => {
    vi.useFakeTimers();
    renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    expect(finto.osserva()).toHaveLength(1);
    act(() => vi.advanceTimersByTime(5000));
    expect(finto.osserva()).toHaveLength(2);
    act(() => vi.advanceTimersByTime(5000));
    expect(finto.osserva()).toHaveLength(3);

    finto.fire("statoOsservatore", stato());
    act(() => vi.advanceTimersByTime(20000));
    expect(finto.osserva()).toHaveLength(3);
  });

  it("statoOsservatore sostituisce lo stato e ricalcola scartoMs; dopo una riconnessione nessuna somma", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    expect(result.current.stato).toBeNull();

    const primo = stato({
      oraServer: 103_000,
      giocatori: [giocatore("Anna", { domanda: { count: 2, totalMs: 4000 } })],
    });
    finto.fire("statoOsservatore", primo);
    expect(result.current.stato).toEqual(primo);
    expect(result.current.scartoMs).toBe(3000);

    finto.scollega();
    finto.connetti();
    const secondo = stato({
      oraServer: 99_000,
      giocatori: [giocatore("Anna", { domanda: { count: 3, totalMs: 6000 } })],
    });
    finto.fire("statoOsservatore", secondo);
    expect(result.current.stato).toEqual(secondo);
    expect(result.current.stato?.giocatori[0].domanda).toEqual({ count: 3, totalMs: 6000 });
    expect(result.current.scartoMs).toBe(-1000);
  });

  it("eventoOsservatore passa da applica; uscita e rientro vanno nel registro", () => {
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    finto.fire("statoOsservatore", stato());

    const uscita: EventoOsservatore = { tipo: "uscita", nome: "Anna", at: 10_000, motivo: "scheda", contata: true };
    finto.fire("eventoOsservatore", uscita);
    expect(result.current.stato?.giocatori[0].fuori).toEqual({ da: 10_000, motivo: "scheda", contata: true });
    expect(result.current.stato?.giocatori[0].domanda.count).toBe(1);
    expect(result.current.registro).toEqual([{ at: 10_000, nome: "Anna", tipo: "uscita", motivo: "scheda" }]);

    finto.fire("eventoOsservatore", { tipo: "rientro", nome: "Anna", at: 16_000 });
    expect(result.current.stato?.giocatori[0].fuori).toBeNull();
    expect(result.current.registro[0]).toEqual({ at: 16_000, nome: "Anna", tipo: "rientro", durataMs: 6000 });
    expect(result.current.registro).toHaveLength(2);

    finto.fire("eventoOsservatore", { tipo: "risposta", nome: "Anna" });
    expect(result.current.stato?.giocatori[0].haRisposto).toBe(true);
    expect(result.current.registro).toHaveLength(2);
  });

  it("31 eventi → 30 voci, la più recente per prima", () => {
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    finto.fire("statoOsservatore", stato());
    for (let i = 0; i < 31; i++) {
      finto.fire("eventoOsservatore", { tipo: "uscita", nome: "Anna", at: i, motivo: "focus", contata: true });
    }
    expect(result.current.registro).toHaveLength(30);
    expect(result.current.registro[0].at).toBe(30);
    expect(result.current.registro[29].at).toBe(1);
  });

  it("fineOsservazione → finita", () => {
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    expect(result.current.finita).toBe(false);
    finto.fire("fineOsservazione");
    expect(result.current.finita).toBe(true);
  });

  it("fine → stato null e osserva riemesso dopo 5 s", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    finto.fire("statoOsservatore", stato());
    act(() => vi.advanceTimersByTime(10000));
    expect(finto.osserva()).toHaveLength(1);

    finto.fire("fineOsservazione");
    expect(result.current.stato).toBeNull();
    expect(result.current.finita).toBe(true);
    act(() => vi.advanceTimersByTime(5000));
    expect(finto.osserva()).toHaveLength(2);
  });

  it("riconnessione → stato null finché non arriva una nuova fotografia", () => {
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    finto.fire("statoOsservatore", stato());
    finto.scollega();
    expect(result.current.stato).not.toBeNull();
    finto.connetti();
    expect(result.current.stato).toBeNull();
    const nuova = stato({ domanda: 2 });
    finto.fire("statoOsservatore", nuova);
    expect(result.current.stato).toEqual(nuova);
  });

  it("fine → nuova fotografia → finita torna falso", () => {
    const { result } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    finto.fire("fineOsservazione");
    expect(result.current.finita).toBe(true);
    finto.fire("statoOsservatore", stato());
    expect(result.current.finita).toBe(false);
  });

  it("allo smontaggio toglie gli ascoltatori e chiude il socket", () => {
    const { unmount } = renderHook(() => useOsservatore("s1", "tok"));
    finto.connetti();
    unmount();
    expect(finto.disconnect).toHaveBeenCalledTimes(1);
    for (const ev of ["connect", "disconnect", "statoOsservatore", "eventoOsservatore", "fineOsservazione"]) {
      expect(finto.listenerCount(ev)).toBe(0);
    }
  });
});
