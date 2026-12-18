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

// ── Per il registro a colori: la frase in cima, l'esercizio andato peggio,
// il voto più alto, le fasce di voto e che cosa controllare prima di
// pubblicare. Tutto dai risultati che la pagina ha già: nessun dato nuovo.

/** La frase di sintesi sopra la tabella: «5 studenti su 6 hanno
 * consegnato. La media della classe è 6 su 10.» `chiave` sceglie il testo:
 * nessuno ha consegnato, tutti, o una parte. */
export type FraseSintesi = {
  chiave: "nessuno" | "tutti" | "alcuni";
  consegnati: number;
  iscritti: number;
  media: number | null;
  totalePieno: number;
};

export function fraseSintesi(s: SintesiRisultati): FraseSintesi {
  const chiave = s.consegnati === 0 ? "nessuno" : s.consegnati === s.iscritti ? "tutti" : "alcuni";
  return { chiave, consegnati: s.consegnati, iscritti: s.iscritti, media: s.mediaFinale, totalePieno: s.totalePieno };
}

/** Sotto questa percentuale media un esercizio «è andato male» e la pagina
 * lo segnala (la stessa soglia della fascia «pochi o nessuno»). */
export const SOGLIA_ESERCIZIO_MALE = 50;

/** L'esercizio andato peggio, se è andato male: la media più bassa, sotto
 * SOGLIA_ESERCIZIO_MALE. A pari merito il primo. Null se nessuno è sotto la
 * soglia o se nessuno l'ha svolto. */
export function esercizioPeggiore(s: SintesiRisultati): SintesiEsercizio | null {
  let peggiore: SintesiEsercizio | null = null;
  for (const e of s.perEsercizio) {
    if (e.percentuale === null) continue;
    if (peggiore === null || e.percentuale < peggiore.percentuale!) peggiore = e;
  }
  return peggiore && peggiore.percentuale! < SOGLIA_ESERCIZIO_MALE ? peggiore : null;
}

type RigaConNome = RisultatiPerSintesi["righe"][number] & { nome: string };
const consegnata = (r: { stato: RisultatiPerSintesi["righe"][number]["stato"] }) =>
  r.stato === "consegnato" || r.stato === "consegnato_auto";

/** Il voto finale più alto fra chi ha consegnato, con chi l'ha preso (a
 * pari merito tutti, nell'ordine della tabella). Null senza consegne. */
export function votoPiuAlto(righe: RigaConNome[]): { finale: number; nomi: string[] } | null {
  const consegnate = righe.filter(consegnata);
  if (consegnate.length === 0) return null;
  const finale = Math.max(...consegnate.map((r) => r.finale));
  return { finale, nomi: consegnate.filter((r) => r.finale === finale).map((r) => r.nome) };
}

/** L'intervallo dei voti scelto dal docente: 0% dei punti vale `min`, 100%
 * vale `max`, in mezzo in proporzione. Di partenza 0–10 (60% è 6). */
export type ScalaVoti = { min: number; max: number };
export const SCALA_VOTI_PREDEFINITA: ScalaVoti = { min: 0, max: 10 };
export const VOTI_MINIMI = [0, 1, 2, 3, 4, 5] as const;
export const VOTI_MASSIMI = [6, 7, 8, 9, 10] as const;

function votoEsatto(percentuale: number, scala: ScalaVoti): number {
  return scala.min + ((scala.max - scala.min) * percentuale) / 100;
}

/** Il voto in decimi di una prova, dalla percentuale dei punti, sulla scala
 * data: con 0–10 l'81,25% è 8,1; con 2–8 è 6,9. Un decimale, arrotondato. */
export function votoInDecimi(percentuale: number, scala: ScalaVoti = SCALA_VOTI_PREDEFINITA): number {
  return Math.round(votoEsatto(percentuale, scala) * 10 + 1e-9) / 10;
}

/** Le fasce di voto in decimi (dalla percentuale: 60% è 6), con quanti
 * studenti ci cadono. Il voto si tronca all'intero: 6,9 sta in «5–6». */
export const FASCE_VOTO = [
  { da: 0, a: 4 },
  { da: 5, a: 6 },
  { da: 7, a: 8 },
  { da: 9, a: 10 },
] as const;

export function studentiPerFasciaDiVoto(righe: { stato: RisultatiPerSintesi["righe"][number]["stato"]; percentuale: number }[], scala: ScalaVoti = SCALA_VOTI_PREDEFINITA): number[] {
  const conti = FASCE_VOTO.map(() => 0);
  for (const r of righe.filter(consegnata)) {
    // Il margine assorbe l'errore di virgola mobile (60% non diventa 5,999…).
    const voto = Math.floor(votoEsatto(r.percentuale, scala) + 1e-9);
    const i = FASCE_VOTO.findIndex((f) => voto >= f.da && voto <= f.a);
    conti[i === -1 ? (voto < 0 ? 0 : FASCE_VOTO.length - 1) : i]! += 1;
  }
  return conti;
}

/** Una cosa da controllare prima di pubblicare, ricavata dai risultati:
 * le consegne già corrette (sempre, se ce ne sono), i punteggi cambiati a
 * mano, chi è uscito dalla verifica, chi non ha consegnato, chi sta ancora
 * facendo il recupero e, a risultati già pubblicati, le prove arrivate
 * dopo. Nell'ordine in cui la pagina le elenca. */
export type Controllo =
  | { tipo: "corrette"; n: number }
  | { tipo: "modificate"; n: number }
  | { tipo: "uscite"; nomi: string[] }
  | { tipo: "assenti"; nomi: string[] }
  | { tipo: "recupero"; nomi: string[] }
  | { tipo: "nuove"; n: number };

export type RisultatiPerControlli = {
  stato: string;
  righe: {
    nome: string;
    stato: RisultatiPerSintesi["righe"][number]["stato"];
    uscite: number;
    pubblicata: boolean;
    celle: ({ manuale?: boolean } | null)[];
  }[];
};

export function controlliPrimaDiPubblicare(r: RisultatiPerControlli): Controllo[] {
  const consegnate = r.righe.filter(consegnata);
  const controlli: Controllo[] = [];
  if (consegnate.length > 0) controlli.push({ tipo: "corrette", n: consegnate.length });
  const modificate = consegnate.reduce((n, x) => n + x.celle.filter((c) => c?.manuale === true).length, 0);
  if (modificate > 0) controlli.push({ tipo: "modificate", n: modificate });
  const usciti = consegnate.filter((x) => x.uscite > 0).map((x) => x.nome);
  if (usciti.length > 0) controlli.push({ tipo: "uscite", nomi: usciti });
  const assenti = r.righe.filter((x) => x.stato === "assente").map((x) => x.nome);
  if (assenti.length > 0) controlli.push({ tipo: "assenti", nomi: assenti });
  const inRecupero = r.righe.filter((x) => x.stato === "in_corso").map((x) => x.nome);
  if (inRecupero.length > 0) controlli.push({ tipo: "recupero", nomi: inRecupero });
  if (r.stato === "PUBBLICATA") {
    const nuove = consegnate.filter((x) => !x.pubblicata).length;
    if (nuove > 0) controlli.push({ tipo: "nuove", n: nuove });
  }
  return controlli;
}

/** I nomi da scrivere in una frase: i primi `massimo`, e quanti altri. Con
 * una classe di 25 la frase resta corta. */
export function nomiInBreve(nomi: string[], massimo = 3): { visibili: string[]; altri: number } {
  // Con un solo nome in più lo si scrive: «e altri 1» non si dice.
  if (nomi.length <= massimo + 1) return { visibili: nomi, altri: 0 };
  return { visibili: nomi.slice(0, massimo), altri: nomi.length - massimo };
}
