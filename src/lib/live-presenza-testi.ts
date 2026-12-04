/** Testi della presenza per il dettaglio della sessione (solo docente).
 * Importare solo da componenti server: non vanno in src/messages perché
 * quei file arrivano a ogni pagina, anche a quella del giocatore. */
export type TestiPresenza = {
  colonna: string;
  volte(n: number): string;
  perDomanda: string;
  durata(ms: number): string;
  /** Su quante domande diverse è uscito, su quelle del quiz. */
  inDomande(n: number, totale: number): string;
  /** Tra le domande con un'uscita, quante con risposta corretta. */
  giusteDopo(giuste: number, n: number): string;
};

function durata(ms: number): string {
  const secondi = Math.round(ms / 1000);
  if (ms > 0 && secondi === 0) return "<1 s";
  const min = Math.floor(secondi / 60);
  const s = secondi % 60;
  return min > 0 ? `${min} min ${s} s` : `${s} s`;
}

const TESTI: Record<string, TestiPresenza> = {
  it: {
    colonna: "Uscite dalla scheda",
    volte: (n) => `${n} ${n === 1 ? "volta" : "volte"}`,
    perDomanda: "Hanno lasciato la scheda",
    durata,
    inDomande: (n, totale) => `in ${n} ${n === 1 ? "domanda" : "domande"} su ${totale}`,
    giusteDopo: (giuste, n) => `giuste dopo un'uscita: ${giuste} su ${n}`,
  },
  en: {
    colonna: "Times away from the page",
    volte: (n) => `${n} ${n === 1 ? "time" : "times"}`,
    perDomanda: "Left the page",
    durata,
    inDomande: (n, totale) => `on ${n} ${n === 1 ? "question" : "questions"} out of ${totale}`,
    giusteDopo: (giuste, n) => `correct after leaving: ${giuste} of ${n}`,
  },
};

export function testiPresenza(locale: string): TestiPresenza {
  return TESTI[locale] ?? TESTI.it;
}
