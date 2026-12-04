import { useEffect, useRef } from "react";

/** Finché `attiva`, comunica la presenza della pagina: `invia(false)` quando cala, `invia(true)` quando torna. Riparte da capo a ogni nuovo `giro`. */
export function usePresenza(attiva: boolean, invia: (on: boolean) => void, giro?: number): void {
  const ultima = useRef(invia);
  useEffect(() => {
    ultima.current = invia;
  });

  useEffect(() => {
    if (!attiva) return;
    let presente = true;
    const imposta = (on: boolean) => {
      if (presente === on) return;
      presente = on;
      ultima.current(on);
    };
    const valuta = () => {
      if (document.visibilityState === "hidden") imposta(false);
      else if (document.visibilityState === "visible" && document.hasFocus()) imposta(true);
    };
    const cala = () => imposta(false);
    if (document.visibilityState === "hidden" || !document.hasFocus()) imposta(false);

    window.addEventListener("blur", cala);
    window.addEventListener("focus", valuta);
    document.addEventListener("visibilitychange", valuta);
    return () => {
      window.removeEventListener("blur", cala);
      window.removeEventListener("focus", valuta);
      document.removeEventListener("visibilitychange", valuta);
    };
  }, [attiva, giro]);
}
