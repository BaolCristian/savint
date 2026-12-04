import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePresenza } from "../usa-presenza";

let visibilita: DocumentVisibilityState = "visible";
let conFocus = true;

function imposta(v: DocumentVisibilityState, f: boolean) {
  visibilita = v;
  conFocus = f;
}
function sfocatura() {
  window.dispatchEvent(new Event("blur"));
}
function ritorno() {
  window.dispatchEvent(new Event("focus"));
}
function cambioVisibilita() {
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  visibilita = "visible";
  conFocus = true;
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibilita });
  vi.spyOn(document, "hasFocus").mockImplementation(() => conFocus);
});
afterEach(() => {
  vi.restoreAllMocks();
  delete (document as unknown as Record<string, unknown>)["visibilityState"];
});

describe("usePresenza", () => {
  it("non attiva: nessuna chiamata", () => {
    const invia = vi.fn();
    renderHook(() => usePresenza(false, invia));
    act(() => sfocatura());
    expect(invia).not.toHaveBeenCalled();
  });

  it("attiva: una sola chiamata false anche con eventi ripetuti, poi true al ritorno", () => {
    const invia = vi.fn();
    renderHook(() => usePresenza(true, invia));
    imposta("visible", false);
    act(() => sfocatura());
    expect(invia).toHaveBeenCalledTimes(1);
    expect(invia).toHaveBeenLastCalledWith(false);

    act(() => sfocatura());
    imposta("hidden", false);
    act(() => cambioVisibilita());
    expect(invia).toHaveBeenCalledTimes(1);

    imposta("visible", true);
    act(() => ritorno());
    expect(invia).toHaveBeenCalledTimes(2);
    expect(invia).toHaveBeenLastCalledWith(true);
  });

  it("focus con pagina nascosta: nessuna chiamata true", () => {
    const invia = vi.fn();
    renderHook(() => usePresenza(true, invia));
    imposta("hidden", false);
    act(() => cambioVisibilita());
    expect(invia).toHaveBeenCalledTimes(1);
    imposta("hidden", true);
    act(() => ritorno());
    expect(invia).toHaveBeenCalledTimes(1);
  });

  it("da attiva a non attiva: i listener sono rimossi", () => {
    const invia = vi.fn();
    const { rerender } = renderHook((p: { attiva: boolean }) => usePresenza(p.attiva, invia), {
      initialProps: { attiva: true },
    });
    rerender({ attiva: false });
    act(() => sfocatura());
    expect(invia).not.toHaveBeenCalled();
  });

  it("spenta mentre la pagina è fuori: non invia nulla e, riaccesa, riparte pulita", () => {
    const invia = vi.fn();
    const { rerender } = renderHook((p: { attiva: boolean }) => usePresenza(p.attiva, invia), {
      initialProps: { attiva: true },
    });
    imposta("visible", false);
    act(() => sfocatura());
    expect(invia).toHaveBeenCalledTimes(1);
    rerender({ attiva: false });
    expect(invia).toHaveBeenCalledTimes(1);
    imposta("visible", true);
    rerender({ attiva: true });
    expect(invia).toHaveBeenCalledTimes(1);
    act(() => sfocatura());
    expect(invia).toHaveBeenCalledTimes(2);
    expect(invia).toHaveBeenLastCalledWith(false);
  });

  it("una nuova funzione a ogni render non fa reiscrivere né reinviare: la chiamata va all'ultima", () => {
    const prima = vi.fn();
    const ultima = vi.fn();
    const aggiunti = vi.spyOn(window, "addEventListener");
    const { rerender } = renderHook((p: { invia: (on: boolean) => void }) => usePresenza(true, p.invia), {
      initialProps: { invia: prima },
    });
    const iscrizioni = aggiunti.mock.calls.length;
    rerender({ invia: ultima });
    expect(aggiunti.mock.calls.length).toBe(iscrizioni);
    imposta("visible", false);
    act(() => sfocatura());
    expect(prima).not.toHaveBeenCalled();
    expect(ultima).toHaveBeenCalledTimes(1);
    expect(ultima).toHaveBeenCalledWith(false);
  });

  it("già nascosta all'accensione: invia false, poi true al ritorno", () => {
    imposta("hidden", false);
    const invia = vi.fn();
    renderHook(() => usePresenza(true, invia));
    expect(invia).toHaveBeenCalledTimes(1);
    expect(invia).toHaveBeenLastCalledWith(false);
    imposta("visible", true);
    act(() => ritorno());
    expect(invia).toHaveBeenCalledTimes(2);
    expect(invia).toHaveBeenLastCalledWith(true);
  });

  it("visibile ma senza il primo piano all'accensione: invia false, poi true al ritorno", () => {
    imposta("visible", false);
    const invia = vi.fn();
    renderHook(() => usePresenza(true, invia));
    expect(invia).toHaveBeenCalledTimes(1);
    expect(invia).toHaveBeenLastCalledWith(false);
    imposta("visible", true);
    act(() => ritorno());
    expect(invia).toHaveBeenCalledTimes(2);
    expect(invia).toHaveBeenLastCalledWith(true);
  });

  it("nuovo giro con la pagina ancora fuori: invia di nuovo false", () => {
    const invia = vi.fn();
    const { rerender } = renderHook((p: { giro: number }) => usePresenza(true, invia, p.giro), {
      initialProps: { giro: 0 },
    });
    imposta("hidden", false);
    act(() => cambioVisibilita());
    expect(invia).toHaveBeenCalledTimes(1);
    expect(invia).toHaveBeenLastCalledWith(false);
    rerender({ giro: 1 });
    expect(invia).toHaveBeenCalledTimes(2);
    expect(invia).toHaveBeenLastCalledWith(false);
    imposta("visible", true);
    act(() => ritorno());
    expect(invia).toHaveBeenCalledTimes(3);
    expect(invia).toHaveBeenLastCalledWith(true);
  });

  it("nuovo giro con la pagina in primo piano: nessuna chiamata", () => {
    const invia = vi.fn();
    const { rerender } = renderHook((p: { giro: number }) => usePresenza(true, invia, p.giro), {
      initialProps: { giro: 0 },
    });
    rerender({ giro: 1 });
    expect(invia).not.toHaveBeenCalled();
  });
});
