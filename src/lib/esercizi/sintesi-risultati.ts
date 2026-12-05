// La classe in sintesi, in cima ai risultati di una verifica: quanti hanno
// consegnato, la media e, per ogni esercizio, come è andata la classe. Pura,
// dai risultati come li dà `risultatiVerifica` (anche in JSON): la usa la
// pagina del docente nel browser.

/** La parte dei risultati che serve alla sintesi. */
export type RisultatiPerSintesi = {
  totalePieno: number;
  colonne: { posizione: number; punti: number }[];
  righe: {
    stato: "assente" | "in_corso" | "consegnato" | "consegnato_auto";
    celle: ({ posizione: number; punti: number; puntiMax: number } | null)[];
    finale: number;
    percentuale: number;
  }[];
};

export type SintesiEsercizio = {
  /** Il numero della colonna (da 1). */
  numero: number;
  puntiMax: number;
  /** Quanti fra chi ha consegnato l'hanno avuto (con «meno esercizi» non tutti). */
  svolti: number;
  media: number | null;
  percentuale: number | null;
};

export type SintesiRisultati = {
  iscritti: number;
  consegnati: number;
  totalePieno: number;
  /** La media del voto finale (sulla scala della verifica completa). */
  mediaFinale: number | null;
  mediaPercentuale: number | null;
  perEsercizio: SintesiEsercizio[];
};

const arrotonda2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;
const media = (xs: number[]) => (xs.length === 0 ? null : arrotonda2(xs.reduce((a, b) => a + b, 0) / xs.length));

export function sintesiRisultati(r: RisultatiPerSintesi): SintesiRisultati {
  const consegnate = r.righe.filter((x) => x.stato === "consegnato" || x.stato === "consegnato_auto");
  return {
    iscritti: r.righe.length,
    consegnati: consegnate.length,
    totalePieno: r.totalePieno,
    mediaFinale: media(consegnate.map((x) => x.finale)),
    mediaPercentuale: media(consegnate.map((x) => x.percentuale)),
    perEsercizio: r.colonne.map((c, i) => {
      const celle = consegnate.flatMap((x) => (x.celle[i] ? [x.celle[i]!] : []));
      const m = media(celle.map((x) => x.punti));
      return {
        numero: i + 1,
        puntiMax: c.punti,
        svolti: celle.length,
        media: m,
        percentuale: m === null || c.punti === 0 ? null : media(celle.map((x) => (x.punti / c.punti) * 100)),
      };
    }),
  };
}
