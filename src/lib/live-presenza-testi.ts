import type { MotivoUscita } from "./live-osservatore";

/** Testi della presenza per il dettaglio della sessione (solo docente).
 * Importabili dai componenti server e anche dai componenti client della
 * dashboard del docente (pannello dal vivo), mai dalle pagine del giocatore.
 * Non vanno in src/messages perché quei file arrivano a ogni pagina, anche a
 * quella del giocatore. */
export type TestiPresenza = {
  colonna: string;
  volte(n: number): string;
  perDomanda: string;
  durata(ms: number): string;
  /** Su quante domande diverse è uscito, su quelle del quiz. */
  inDomande(n: number, totale: number): string;
  /** Tra le domande con un'uscita, quante con risposta corretta. */
  giusteDopo(giuste: number, n: number): string;
  // Pannello dal vivo
  inDiretta: string;
  inAttesa: string;
  collegamentoPerso: string;
  domandaDi(n: number, tot: number): string;
  hannoRisposto(n: number, tot: number): string;
  fuoriAdesso(n: number): string;
  inClasse(n: number): string;
  /** Cronometro m:ss di chi è fuori ora. */
  fuoriDa(ms: number): string;
  ennesimaVolta(n: number): string;
  /** Su quante domande diverse è uscito, in breve (scheda rossa). */
  domandeBreve(n: number): string;
  motivo(m: MotivoUscita): string;
  giaRisposto: string;
  scollegato: string;
  senzaSchermoIntero: string;
  ultimiEventi: string;
  eUscito(nome: string): string;
  eRientrato(nome: string, ms: number): string;
  nessunoFuori: string;
  schermoInteroSi: string;
};

function durata(ms: number): string {
  const secondi = Math.round(ms / 1000);
  if (ms > 0 && secondi === 0) return "<1 s";
  const min = Math.floor(secondi / 60);
  const s = secondi % 60;
  return min > 0 ? `${min} min ${s} s` : `${s} s`;
}

/** m:ss, mai negativo. */
function cronometro(ms: number): string {
  const secondi = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(secondi / 60)}:${String(secondi % 60).padStart(2, "0")}`;
}

function ordinaleInglese(n: number): string {
  const r100 = n % 100;
  if (r100 >= 11 && r100 <= 13) return `${n}th`;
  const r10 = n % 10;
  return `${n}${r10 === 1 ? "st" : r10 === 2 ? "nd" : r10 === 3 ? "rd" : "th"}`;
}

const TESTI: Record<string, TestiPresenza> = {
  it: {
    colonna: "Uscite dalla scheda",
    volte: (n) => `${n} ${n === 1 ? "volta" : "volte"}`,
    perDomanda: "Hanno lasciato la scheda",
    durata,
    inDomande: (n, totale) => `in ${n} ${n === 1 ? "domanda" : "domande"} su ${totale}`,
    giusteDopo: (giuste, n) => `giuste dopo un'uscita: ${giuste} su ${n}`,
    inDiretta: "In diretta",
    inAttesa: "In attesa che il quiz venga aperto",
    collegamentoPerso: "Collegamento perso, riprovo…",
    domandaDi: (n, tot) => `Domanda ${n} di ${tot}`,
    hannoRisposto: (n, tot) => `hanno risposto ${n}/${tot}`,
    fuoriAdesso: (n) => `Fuori adesso (${n})`,
    inClasse: (n) => `In classe (${n})`,
    fuoriDa: (ms) => `fuori da ${cronometro(ms)}`,
    ennesimaVolta: (n) => `${n}ª volta`,
    domandeBreve: (n) => `${n} dom.`,
    motivo: (m) =>
      m === "focus" ? "finestra senza focus" : m === "schermo" ? "uscito dallo schermo intero" : "ha cambiato scheda",
    giaRisposto: "ha già risposto",
    scollegato: "scollegato",
    senzaSchermoIntero: "senza schermo intero",
    ultimiEventi: "Ultimi eventi",
    eUscito: (nome) => `${nome} è uscito`,
    eRientrato: (nome, ms) => `${nome} è rientrato dopo ${durata(ms)}`,
    nessunoFuori: "Nessuno è fuori",
    schermoInteroSi: "Schermo intero: sì",
  },
  en: {
    colonna: "Times away from the page",
    volte: (n) => `${n} ${n === 1 ? "time" : "times"}`,
    perDomanda: "Left the page",
    durata,
    inDomande: (n, totale) => `on ${n} ${n === 1 ? "question" : "questions"} out of ${totale}`,
    giusteDopo: (giuste, n) => `correct after leaving: ${giuste} of ${n}`,
    inDiretta: "Live",
    inAttesa: "Waiting for the quiz to be opened",
    collegamentoPerso: "Connection lost, retrying…",
    domandaDi: (n, tot) => `Question ${n} of ${tot}`,
    hannoRisposto: (n, tot) => `answered ${n}/${tot}`,
    fuoriAdesso: (n) => `Away now (${n})`,
    inClasse: (n) => `In class (${n})`,
    fuoriDa: (ms) => `away for ${cronometro(ms)}`,
    ennesimaVolta: (n) => `${ordinaleInglese(n)} time`,
    domandeBreve: (n) => `${n} q.`,
    motivo: (m) => (m === "focus" ? "window lost focus" : m === "schermo" ? "left full screen" : "switched tab"),
    giaRisposto: "has already answered",
    scollegato: "disconnected",
    senzaSchermoIntero: "no full screen on this device",
    ultimiEventi: "Latest events",
    eUscito: (nome) => `${nome} left`,
    eRientrato: (nome, ms) => `${nome} came back after ${durata(ms)}`,
    nessunoFuori: "Nobody is away",
    schermoInteroSi: "Full screen: yes",
  },
};

export function testiPresenza(locale: string): TestiPresenza {
  return TESTI[locale] ?? TESTI.it;
}
