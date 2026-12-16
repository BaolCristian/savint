"use client";

import { useCallback, useSyncExternalStore } from "react";

// Lo schermo intero del quiz dal vivo, visto dallo studente: se il browser
// lo offre, se la pagina ci sta adesso, e il modo di chiederlo. Sul server
// (e prima dell'idratazione) vale tutto falso.

const nessunaIscrizione = () => () => {};
const leggiSupportato = () => document.fullscreenEnabled === true;
const leggiAttivo = () => document.fullscreenElement != null;
const falso = () => false;

function iscriviSchermo(avvisa: () => void) {
  document.addEventListener("fullscreenchange", avvisa);
  return () => document.removeEventListener("fullscreenchange", avvisa);
}

export function useSchermoIntero(): {
  /** Il browser offre l'API (falso su Safari per iPhone). */
  supportato: boolean;
  attivo: boolean;
  /** Da chiamare dentro un clic. Non lancia mai. */
  entra: () => Promise<void>;
} {
  const supportato = useSyncExternalStore(nessunaIscrizione, leggiSupportato, falso);
  const attivo = useSyncExternalStore(iscriviSchermo, leggiAttivo, falso);

  // Fuori dal gesto il browser rifiuta: la chiama solo un clic, una volta.
  const entra = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // Rifiutato: la sovrapposizione resta, lo studente può riprovare.
    }
  }, []);

  return { supportato, attivo, entra };
}
