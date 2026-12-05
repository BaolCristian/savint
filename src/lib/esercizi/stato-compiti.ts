import type { StatoVerifica } from "./verifica-regole";

// Lo stato di un compito o di una verifica in parole, per l'elenco «Compiti
// e verifiche»: in che fase è, qual è il passo successivo (UN pulsante) e
// quale scheda della sua pagina apre quel pulsante. Puro: si ricava solo
// dai dati che esistono (date, stato della verifica, consegne).

/** Le schede della pagina di una verifica e di quella di un compito. */
export type SchedaVerifica = "prepara" | "svolgimento" | "risultati";
export type SchedaCompito = "contenuto" | "risultati";

/** Il passo successivo: «Avvia o apri», «Apri», «Segui lo svolgimento»,
 * «Vedi i risultati». */
export type Azione = "avvia" | "apri" | "segui" | "risultati";

export type FaseVerifica = "da_avviare" | "programmata" | "in_corso" | "da_pubblicare" | "pubblicata" | "nuovi_da_pubblicare";
export type FaseCompito = "non_aperto" | "assegnato" | "scaduto" | "completato";

export type StatoRigaVerifica = { fase: FaseVerifica; azione: Azione; scheda: SchedaVerifica };
export type StatoRigaCompito = { fase: FaseCompito; azione: Azione; scheda: SchedaCompito };

/** `daPubblicare`: prove consegnate e non ancora pubblicate (un recupero
 * consegnato dopo la pubblicazione). */
export function statoDellaVerifica(v: {
  stato: StatoVerifica;
  /** Conta solo se c'è (anche come stringa ISO, dal JSON del client). */
  avvioProgrammatoAt: Date | string | null;
  daPubblicare: number;
}): StatoRigaVerifica {
  switch (v.stato) {
    case "PREPARATA":
      return v.avvioProgrammatoAt
        ? { fase: "programmata", azione: "apri", scheda: "prepara" }
        : { fase: "da_avviare", azione: "avvia", scheda: "prepara" };
    case "IN_CORSO":
      return { fase: "in_corso", azione: "segui", scheda: "svolgimento" };
    case "CHIUSA":
      return { fase: "da_pubblicare", azione: "risultati", scheda: "risultati" };
    case "PUBBLICATA":
      return v.daPubblicare > 0
        ? { fase: "nuovi_da_pubblicare", azione: "risultati", scheda: "risultati" }
        : { fase: "pubblicata", azione: "risultati", scheda: "risultati" };
  }
}

/** `consegnati`: chi ha completato tutti i suoi esercizi; `iscritti`: la
 * classe di oggi. */
export function statoDelCompito(
  c: { opensAt: Date | null; dueAt: Date | null; consegnati: number; iscritti: number },
  ora: Date,
): StatoRigaCompito {
  if (c.opensAt && c.opensAt.getTime() > ora.getTime()) return { fase: "non_aperto", azione: "apri", scheda: "contenuto" };
  if (c.iscritti > 0 && c.consegnati >= c.iscritti) return { fase: "completato", azione: "risultati", scheda: "risultati" };
  if (c.dueAt && c.dueAt.getTime() < ora.getTime()) return { fase: "scaduto", azione: "risultati", scheda: "risultati" };
  return { fase: "assegnato", azione: "risultati", scheda: "risultati" };
}
