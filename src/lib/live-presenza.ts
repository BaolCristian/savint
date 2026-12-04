/** Su quante domande diverse della sessione un giocatore deve essere uscito
 * almeno una volta per essere segnalato. */
export const SOGLIA_DOMANDE = 3;
/** Quanti millisecondi complessivi, sommati su tutta la sessione, bastano per segnalarlo. */
export const SOGLIA_MS = 20_000;

/** Presenza di un giocatore nel corso di una domanda. */
export type Presenza = { count: number; totalMs: number; awaySince: number | null };
/** Registro in memoria di una domanda; chiave: nome del giocatore. */
export type RegistroPresenze = Map<string, Presenza>;
export type RigaPresenza = { playerName: string; count: number; totalMs: number };

/** Il server accetta il segnale solo durante la domanda, da un giocatore
 * vero che non ha ancora risposto. */
export function puoRegistrare(i: { phase: string; playerName: string; haRisposto: boolean }): boolean {
  return i.phase === "in-question" && i.playerName !== "__host__" && !i.haRisposto;
}

/** Apre un intervallo e incrementa count; nessun effetto se già via. */
export function segnaVia(reg: RegistroPresenze, playerName: string, now: number): void {
  const p = reg.get(playerName) ?? { count: 0, totalMs: 0, awaySince: null };
  if (p.awaySince !== null) return;
  reg.set(playerName, { ...p, count: p.count + 1, awaySince: now });
}

/** Chiude l'intervallo aperto sommando a totalMs; nessun effetto se non era via. */
export function segnaTornato(reg: RegistroPresenze, playerName: string, now: number): void {
  const p = reg.get(playerName);
  if (!p || p.awaySince === null) return;
  reg.set(playerName, { ...p, totalMs: p.totalMs + (now - p.awaySince), awaySince: null });
}

/** Chiude tutti gli intervalli aperti (fine domanda). */
export function chiudiTutti(reg: RegistroPresenze, now: number): void {
  for (const nome of reg.keys()) segnaTornato(reg, nome, now);
}

/** Solo i giocatori con count > 0. */
export function righe(reg: RegistroPresenze): RigaPresenza[] {
  return [...reg.entries()]
    .filter(([, p]) => p.count > 0)
    .map(([playerName, p]) => ({ playerName, count: p.count, totalMs: p.totalMs }));
}

export type RigaPresenzaDomanda = RigaPresenza & { questionId: string };
export type RispostaData = { playerName: string; questionId: string; isCorrect: boolean };
export type RiepilogoPresenza = {
  /** Uscite totali nella sessione. */
  count: number;
  /** Durata totale delle uscite. */
  totalMs: number;
  /** Numero di domande diverse con almeno un'uscita. */
  domande: number;
  /** Tra quelle domande, quante hanno una risposta corretta del giocatore. */
  giusteDopo: number;
};

/** Riepilogo della sessione per giocatore; compare solo chi ha almeno
 * un'uscita (le righe con count 0 non contano). */
export function riepilogoPerGiocatore(
  rows: RigaPresenzaDomanda[],
  risposte: RispostaData[],
): Map<string, RiepilogoPresenza> {
  const chiave = (playerName: string, questionId: string) => JSON.stringify([playerName, questionId]);
  const giuste = new Set(risposte.filter((r) => r.isCorrect).map((r) => chiave(r.playerName, r.questionId)));
  const viste = new Set<string>();
  const riepilogo = new Map<string, RiepilogoPresenza>();
  for (const r of rows) {
    if (r.count <= 0) continue;
    const s = riepilogo.get(r.playerName) ?? { count: 0, totalMs: 0, domande: 0, giusteDopo: 0 };
    const k = chiave(r.playerName, r.questionId);
    const nuova = !viste.has(k);
    viste.add(k);
    riepilogo.set(r.playerName, {
      count: s.count + r.count,
      totalMs: s.totalMs + r.totalMs,
      domande: s.domande + (nuova ? 1 : 0),
      giusteDopo: s.giusteDopo + (nuova && giuste.has(k) ? 1 : 0),
    });
  }
  return riepilogo;
}

/** Vero se il giocatore è uscito su almeno `SOGLIA_DOMANDE` (3) domande
 * diverse della sessione, oppure per almeno `SOGLIA_MS` (20 s) in totale
 * (vedi `riepilogoPerGiocatore`). */
export function daSegnalare(r: { domande: number; totalMs: number }): boolean {
  return r.domande >= SOGLIA_DOMANDE || r.totalMs >= SOGLIA_MS;
}

/** Giocatori che compaiono nelle presenze ma non tra `nomiConRisposte`;
 * una volta sola ciascuno, in ordine alfabetico. */
export function soloPresenze(nomiConRisposte: Iterable<string>, rows: RigaPresenza[]): string[] {
  const conRisposte = new Set(nomiConRisposte);
  const nomi = new Set(rows.map((r) => r.playerName).filter((n) => !conRisposte.has(n)));
  return [...nomi].sort((a, b) => a.localeCompare(b));
}
