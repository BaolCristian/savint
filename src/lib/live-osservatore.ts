import type { RegistroPresenze, RigaPresenza } from "./live-presenza";

export type MotivoUscita = "scheda" | "focus" | "schermo";
export type Cumulato = { count: number; totalMs: number; domande: number };
/** Chi è fuori in questo istante; `contata` falso = ha già risposto (grigio). */
export type FuoriOra = { da: number; motivo: MotivoUscita; contata: boolean };
export type GiocatoreOsservato = {
  nome: string;
  connesso: boolean;
  haRisposto: boolean;
  fuori: FuoriOra | null;
  /** Uscite già chiuse o aperte della domanda in corso (count comprende quella aperta). */
  domanda: { count: number; totalMs: number };
  precedenti: Cumulato;
  senzaSchermoIntero: boolean;
};
export type StatoOsservatore = {
  fase: "lobby" | "in-question" | "between-questions" | "ended";
  /** 1-based; 0 in sala d'attesa. */
  domanda: number;
  totaleDomande: number;
  schermoIntero: boolean;
  /** Date.now() del server quando la fotografia è stata scattata. */
  oraServer: number;
  giocatori: GiocatoreOsservato[];
};
export type EventoOsservatore =
  | { tipo: "uscita"; nome: string; at: number; motivo: MotivoUscita; contata: boolean }
  | { tipo: "rientro"; nome: string; at: number }
  | { tipo: "risposta"; nome: string };

/** Somma le righe di una domanda chiusa nel cumulato della partita. */
export function accumula(prec: Map<string, Cumulato>, righe: RigaPresenza[]): void {
  for (const r of righe) {
    if (r.count <= 0) continue;
    const c = prec.get(r.playerName) ?? { count: 0, totalMs: 0, domande: 0 };
    prec.set(r.playerName, {
      count: c.count + r.count,
      totalMs: c.totalMs + r.totalMs,
      domande: c.domande + 1,
    });
  }
}

/**
 * Somma la domanda `indice` nel cumulato solo se non è già stata sommata
 * (`giaAccumulata`): la chiusura di una domanda può arrivare due volte.
 * Restituisce l'indice dell'ultima domanda sommata.
 */
export function accumulaDomanda(
  prec: Map<string, Cumulato>,
  righe: RigaPresenza[],
  indice: number,
  giaAccumulata: number,
): number {
  if (indice === giaAccumulata) return giaAccumulata;
  accumula(prec, righe);
  return indice;
}

/**
 * Scatta la fotografia della partita; il giocatore `__host__` (il docente) non compare.
 * Il registro conta solo durante la domanda: dopo è già sommato nei precedenti.
 */
export function fotografia(i: {
  fase: StatoOsservatore["fase"];
  indiceDomanda: number;
  totaleDomande: number;
  schermoIntero: boolean;
  ora: number;
  giocatori: { nome: string; connesso: boolean; senzaSchermoIntero: boolean }[];
  risposte: ReadonlySet<string>;
  registro: RegistroPresenze;
  fuori: ReadonlyMap<string, FuoriOra>;
  precedenti: ReadonlyMap<string, Cumulato>;
}): StatoOsservatore {
  const giocatori = i.giocatori
    .filter((g) => g.nome !== "__host__")
    .map((g): GiocatoreOsservato => {
      const p = i.fase === "in-question" ? i.registro.get(g.nome) : undefined;
      return {
        nome: g.nome,
        connesso: g.connesso,
        haRisposto: i.risposte.has(g.nome),
        fuori: g.connesso ? (i.fuori.get(g.nome) ?? null) : null,
        domanda: { count: p?.count ?? 0, totalMs: p?.totalMs ?? 0 },
        precedenti: i.precedenti.get(g.nome) ?? { count: 0, totalMs: 0, domande: 0 },
        senzaSchermoIntero: g.senzaSchermoIntero,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome));
  return {
    fase: i.fase,
    domanda: i.fase === "lobby" ? 0 : i.indiceDomanda + 1,
    totaleDomande: i.totaleDomande,
    schermoIntero: i.schermoIntero,
    oraServer: i.ora,
    giocatori,
  };
}

/** Applica un evento alla fotografia (usata dal browser). Non muta l'ingresso. */
export function applica(stato: StatoOsservatore, e: EventoOsservatore): StatoOsservatore {
  if (!stato.giocatori.some((g) => g.nome === e.nome)) return stato;
  const giocatori = stato.giocatori.map((g): GiocatoreOsservato => {
    if (g.nome !== e.nome) return g;
    if (e.tipo === "risposta") return { ...g, haRisposto: true };
    if (e.tipo === "uscita") {
      return {
        ...g,
        fuori: { da: e.at, motivo: e.motivo, contata: e.contata },
        domanda: e.contata ? { ...g.domanda, count: g.domanda.count + 1 } : g.domanda,
      };
    }
    const durata = g.fuori?.contata ? Math.max(0, e.at - g.fuori.da) : 0;
    return { ...g, fuori: null, domanda: { ...g.domanda, totalMs: g.domanda.totalMs + durata } };
  });
  return { ...stato, giocatori };
}

/** Totale della partita per il colore: precedenti + domanda in corso. */
export function totale(g: GiocatoreOsservato): Cumulato {
  return {
    count: g.precedenti.count + g.domanda.count,
    totalMs: g.precedenti.totalMs + g.domanda.totalMs,
    domande: g.precedenti.domande + (g.domanda.count > 0 ? 1 : 0),
  };
}

/** Normalizza il motivo arrivato dal client; qualunque altro valore → "scheda". */
export function motivoDa(v: unknown): MotivoUscita {
  return v === "focus" || v === "schermo" ? v : "scheda";
}
