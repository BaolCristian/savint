// Le uscite di una prova raggruppate per esercizio, per dirle in una riga:
// «2 uscite: esercizio 3, esercizio 5». Pura, senza database: la usano il
// monitoraggio, i risultati e la prova di esempio del docente.

export type UsciteRaggruppate = {
  /** Gli esercizi (la colonna, da 1) in ordine, con quante uscite in ciascuno. */
  perEsercizio: { esercizio: number; volte: number }[];
  /** Le uscite che non dicono l'esercizio (registrate prima che si salvasse). */
  senzaEsercizio: number;
};

export function raggruppaUscite(esercizi: (number | null)[]): UsciteRaggruppate {
  const volte = new Map<number, number>();
  let senzaEsercizio = 0;
  for (const e of esercizi) {
    if (e === null) senzaEsercizio++;
    else volte.set(e, (volte.get(e) ?? 0) + 1);
  }
  const perEsercizio = [...volte.entries()].sort(([a], [b]) => a - b).map(([esercizio, v]) => ({ esercizio, volte: v }));
  return { perEsercizio, senzaEsercizio };
}
