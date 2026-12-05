// Il «registro a colori»: in quale fascia cade un punteggio, e con quali
// classi si disegna. Pura (nessun hook): la usano le pagine del server e
// quelle del browser, del docente e dello studente.
//
// Tre fasce, sulla percentuale dei punti presi:
//   alto   da 75% in su   «tutti o quasi tutti i punti»   verde
//   medio  da 50% a 75%   «circa metà»                    arancio
//   basso  sotto il 50%   «pochi o nessuno»               magenta
// 50% esatto è medio, 75% esatto è alto. Il colore non è mai l'unico
// segnale: nella casella c'è sempre il numero, e sotto c'è la legenda.

export type Fascia = "alto" | "medio" | "basso";

/** Da questa percentuale in su: «alto». */
export const SOGLIA_ALTO = 75;
/** Da questa percentuale in su (e sotto SOGLIA_ALTO): «medio». */
export const SOGLIA_MEDIO = 50;

/** La fascia di una percentuale (0–100); null se non c'è. */
export function fasciaPercentuale(percentuale: number | null | undefined): Fascia | null {
  if (percentuale === null || percentuale === undefined || !Number.isFinite(percentuale)) return null;
  if (percentuale >= SOGLIA_ALTO) return "alto";
  if (percentuale >= SOGLIA_MEDIO) return "medio";
  return "basso";
}

/** La fascia di un punteggio su un massimo; null se il massimo è zero (non
 * c'è niente da misurare) o se manca un numero. */
export function fasciaPunteggio(punti: number | null | undefined, massimo: number | null | undefined): Fascia | null {
  if (punti === null || punti === undefined || massimo === null || massimo === undefined) return null;
  if (!(massimo > 0)) return null;
  // Un errore di virgola mobile (1,5 / 2 × 100 = 74,99999…) non deve
  // spostare la fascia: si arrotonda al centesimo.
  return fasciaPercentuale(Math.round((punti / massimo) * 10_000) / 100);
}

/** Le classi Tailwind di ogni fascia, scritte per intero (Tailwind non
 * genera classi composte a runtime). I colori sono token del tema:
 * reggono anche la modalità scura. */
export const STILE_FASCIA: Record<Fascia, { casella: string; barra: string; campione: string; testo: string }> = {
  alto: {
    casella: "bg-punteggio-alto text-punteggio-alto-testo",
    barra: "bg-brand-green",
    campione: "bg-punteggio-alto border-brand-green",
    testo: "text-brand-green-text",
  },
  medio: {
    casella: "bg-punteggio-medio text-punteggio-medio-testo",
    barra: "bg-brand-orange",
    campione: "bg-punteggio-medio border-brand-orange",
    testo: "text-brand-orange-text",
  },
  basso: {
    casella: "bg-punteggio-basso text-punteggio-basso-testo",
    barra: "bg-brand-magenta",
    campione: "bg-punteggio-basso border-brand-magenta",
    testo: "text-brand-magenta-text",
  },
};

/** Senza fascia (massimo zero, nessun dato): grigio neutro. */
export const STILE_NEUTRO = { casella: "bg-muted text-foreground", barra: "bg-muted-foreground/40" };

export const FASCE: Fascia[] = ["alto", "medio", "basso"];
