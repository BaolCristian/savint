import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useSchermoIntero } from "../usa-schermo-intero";

// jsdom non ha l'API dello schermo intero: la si finge qui.
let abilitato = true;
let elemento: Element | null = null;
const richiesta = vi.fn<() => Promise<void>>();

beforeEach(() => {
  abilitato = true;
  elemento = null;
  richiesta.mockReset();
  richiesta.mockResolvedValue(undefined);
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => abilitato });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => elemento });
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: richiesta });
});
afterEach(() => {
  delete (document as unknown as Record<string, unknown>)["fullscreenEnabled"];
  delete (document as unknown as Record<string, unknown>)["fullscreenElement"];
  delete (document.documentElement as unknown as Record<string, unknown>)["requestFullscreen"];
});

function cambiaSchermo(dentro: boolean) {
  elemento = dentro ? document.documentElement : null;
  document.dispatchEvent(new Event("fullscreenchange"));
}

describe("useSchermoIntero", () => {
  it("supportato segue document.fullscreenEnabled", () => {
    expect(renderHook(() => useSchermoIntero()).result.current.supportato).toBe(true);
    abilitato = false;
    expect(renderHook(() => useSchermoIntero()).result.current.supportato).toBe(false);
  });

  it("attivo segue fullscreenchange", () => {
    const { result } = renderHook(() => useSchermoIntero());
    expect(result.current.attivo).toBe(false);
    act(() => cambiaSchermo(true));
    expect(result.current.attivo).toBe(true);
    act(() => cambiaSchermo(false));
    expect(result.current.attivo).toBe(false);
  });

  it("entra() chiama requestFullscreen e dice true se il browser accetta", async () => {
    const { result } = renderHook(() => useSchermoIntero());
    let esito: boolean | undefined;
    await act(async () => {
      esito = await result.current.entra();
    });
    expect(esito).toBe(true);
    expect(richiesta).toHaveBeenCalledTimes(1);
  });

  it("entra() non lancia se requestFullscreen rifiuta: dice false", async () => {
    richiesta.mockRejectedValue(new Error("rifiutato"));
    const { result } = renderHook(() => useSchermoIntero());
    let esito: boolean | undefined;
    await act(async () => {
      esito = await result.current.entra();
    });
    expect(esito).toBe(false);
    expect(richiesta).toHaveBeenCalledTimes(1);
  });
});
