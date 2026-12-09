/**
 * La stampa di un compito come verifica su carta: gli esercizi estratti per
 * il compito, in più versioni con numeri diversi. Ogni versione ha un seme
 * fisso, quindi ristampare dà gli stessi fogli e lo stesso correttore.
 *
 * Una VERIFICA online si stampa invece com'è stata data agli studenti:
 * stessi esercizi, stessi numeri, stesso ordine delle risposte (vedi
 * `stampaDellaVerifica`).
 */
import { prisma } from "@/lib/db/client";
import type { ModoEstrazione } from "@prisma/client";
import { haTitoloSulCompito } from "./compiti";
import { semeNumeriUguali } from "./seme-numeri";
import { posizioniDellaProva, type LayoutBlocco } from "./verifica-regole";
import { versioniDiTuttiGliStudenti } from "./versioni-compito";

/** Quante versioni si possono chiedere, oltre a "una per studente". */
export const MAX_VERSIONI = 6;

export type SceltaVersioni = { tipo: "file"; quante: number } | { tipo: "studenti" };

export type FoglioStampa = {
  /** "A", "B"... oppure il nome dello studente. */
  etichetta: string;
  /** Vero se l'etichetta è il nome di uno studente. */
  nominativo: boolean;
  seme: string;
  /** Solo nel modo STUDENTE: gli esercizi di QUESTO foglio, cioè le
   * versioni del suo studente. Assente = gli esercizi comuni
   * (`DatiStampa.esercizi`). */
  esercizi?: EsercizioStampa[];
};

export type EsercizioStampa = {
  titolo: string;
  content: unknown;
  /** Il seme esatto con cui caricare l'esercizio (quello del tentativo di
   * una verifica): se c'è vince su quello costruito dal foglio. */
  seme?: string;
  /** Solo per una verifica: i punti dell'esercizio nel suo blocco del
   * layout, quelli della correzione (`puntiCella`). Se ci sono, la stampa
   * mostra questi accanto all'esercizio e non i punti del motore. */
  punti?: number;
};

/** La stampa di una VERIFICA, com'è stata data online. */
export type StampaVerifica = {
  /** Falso: un solo foglio comune (numeri uguali, modo CLASSE). Vero: un
   * foglio per studente entrato, coi suoi tentativi. */
  perStudente: boolean;
  fogli: FoglioStampa[];
  /** Gli iscritti che non sono ancora entrati: i loro numeri non esistono
   * ancora (si sorteggiano all'ingresso), quindi non hanno foglio. */
  nonEntrati: number;
};

export type DatiStampa = {
  compitoId: string;
  titolo: string;
  classe: string;
  /** CLASSE: gli esercizi del compito, uguali su ogni foglio. STUDENTE:
   * vuoto — gli esercizi sono per studente (`eserciziPerStudente`). */
  modo: ModoEstrazione;
  esercizi: EsercizioStampa[];
  /** Solo nel modo STUDENTE: studente → le sue versioni da stampare. */
  eserciziPerStudente: Record<string, EsercizioStampa[]> | null;
  studenti: { id: string; nome: string }[];
  /** Solo per una VERIFICA: i fogli già decisi, com'erano online. */
  verifica?: StampaVerifica;
};

/** Il valore di `?versioni=`: "studenti" oppure un numero da 1 a MAX_VERSIONI (2 se manca o non vale). */
export function leggiSceltaVersioni(valore: string | undefined): SceltaVersioni {
  if (valore === "studenti") return { tipo: "studenti" };
  const n = Number(valore);
  return { tipo: "file", quante: Number.isInteger(n) && n >= 1 && n <= MAX_VERSIONI ? n : 2 };
}

/** I fogli da stampare. Il seme dipende dal compito e dalla versione (o dallo
 * studente), mai dall'ordine: aggiungere uno studente non cambia i fogli degli altri.
 *
 * Nel modo STUDENTE la scelta "file" non esiste: ogni studente ha esercizi
 * suoi, quindi un foglio A uguale per più studenti non corrisponderebbe al
 * compito di nessuno. Si stampa sempre un foglio per studente, con le sue
 * versioni, qualunque cosa chieda la scelta. */
export function fogliDiStampa(
  dati: Pick<DatiStampa, "compitoId" | "studenti"> & Partial<Pick<DatiStampa, "modo" | "eserciziPerStudente" | "verifica">>,
  scelta: SceltaVersioni,
): FoglioStampa[] {
  // Una verifica non ha versioni da scegliere: i fogli sono quelli avuti online.
  if (dati.verifica) return dati.verifica.fogli;
  if (dati.modo === "STUDENTE") {
    return dati.studenti.map((s) => ({
      etichetta: s.nome,
      nominativo: true,
      seme: `${dati.compitoId}:${s.id}`,
      esercizi: dati.eserciziPerStudente?.[s.id] ?? [],
    }));
  }
  if (scelta.tipo === "studenti") {
    return dati.studenti.map((s) => ({ etichetta: s.nome, nominativo: true, seme: `${dati.compitoId}:${s.id}` }));
  }
  return Array.from({ length: scelta.quante }, (_, i) => {
    const lettera = String.fromCharCode(65 + i);
    return { etichetta: lettera, nominativo: false, seme: `${dati.compitoId}:${lettera}` };
  });
}

/** Quello che serve alla stampa, oppure null se il compito non c'è, è
 * ritirato o il docente non ha titolo su di esso (stessa regola delle consegne).
 * Per una verifica è una sola lettura: non crea estrazioni né prove. */
export async function datiStampaCompito(compitoId: string, teacherId: string): Promise<DatiStampa | null> {
  const compito = await prisma.compito.findUnique({
    where: { id: compitoId },
    include: {
      batteria: { select: { name: true } },
      verifica: { select: { numeriUguali: true, layout: true } },
      classe: {
        select: {
          name: true,
          studenti: { select: { studente: { select: { id: true, name: true, email: true } } } },
        },
      },
    },
  });
  if (!compito || compito.ritiratoAt != null) return null;
  if (!(await haTitoloSulCompito(compito, teacherId))) return null;

  const studenti = compito.classe.studenti
    .map(({ studente }) => ({ id: studente.id, nome: studente.name ?? studente.email }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  const base = { compitoId: compito.id, titolo: compito.batteria.name, classe: compito.classe.name, studenti };

  if (compito.tipo === "VERIFICA") {
    const verifica = await stampaDellaVerifica(
      compito,
      studenti,
      compito.verifica?.numeriUguali ?? false,
      (compito.verifica?.layout ?? []) as LayoutBlocco[],
    );
    const esercizi = verifica.perStudente ? [] : (verifica.fogli[0]?.esercizi ?? []);
    return { ...base, modo: compito.modo, esercizi, eserciziPerStudente: null, verifica };
  }

  // Nel modo STUDENTE le versioni di ogni iscritto (chi non ha ancora
  // un'estrazione la riceve ora): un foglio per studente con le SUE.
  const perStudente = compito.modo === "STUDENTE" ? await versioniDiTuttiGliStudenti(compito.id) : null;
  const ids = perStudente ? [...new Set([...perStudente.values()].flat())] : compito.drawnVersionIds;

  const versioni = await prisma.esercizioVersione.findMany({
    where: { id: { in: ids } },
    include: { esercizio: { select: { title: true } } },
  });
  const perId = new Map(versioni.map((v) => [v.id, v]));
  const daStampare = (pescate: string[]): EsercizioStampa[] => pescate.flatMap((id) => {
    const v = perId.get(id);
    return v ? [{ titolo: v.esercizio.title, content: v.content as unknown }] : [];
  });

  if (perStudente) {
    const eserciziPerStudente = Object.fromEntries(studenti.map((s) => [s.id, daStampare(perStudente.get(s.id) ?? [])]));
    return { ...base, modo: "STUDENTE", esercizi: [], eserciziPerStudente };
  }
  return { ...base, modo: "CLASSE", esercizi: daStampare(compito.drawnVersionIds), eserciziPerStudente: null };
}

/**
 * I fogli di una verifica, letti da ciò che gli studenti hanno avuto online.
 *
 * Numeri uguali nel modo CLASSE: tutti hanno gli stessi esercizi
 * (`drawnVersionIds`) coi semi comuni (`semeNumeriUguali`), quindi basta un
 * foglio, valido anche prima che qualcuno entri.
 *
 * Negli altri casi (numeri diversi, oppure esercizi diversi per studente,
 * anche con numeri uguali) un foglio per ogni studente entrato: i suoi
 * tentativi, ciascuno col proprio seme, nell'ordine della sua prova
 * (`posizioni` nella sua estrazione, come in `entraNellaProva`). Con «meno
 * esercizi» ha semplicemente meno tentativi. Chi non è entrato non ha
 * ancora numeri: niente foglio, lo si conta in `nonEntrati`.
 *
 * Solo letture: l'estrazione del modo STUDENTE si rilegge, non si crea
 * (chi è entrato l'ha già).
 */
async function stampaDellaVerifica(
  compito: { id: string; modo: ModoEstrazione; drawSeed: string; drawnVersionIds: string[] },
  studenti: { id: string; nome: string }[],
  numeriUguali: boolean,
  layout: LayoutBlocco[],
): Promise<StampaVerifica> {
  // I punti di ogni posizione dell'estrazione, dal blocco del layout che la
  // contiene: gli stessi su cui si riporta il punteggio del motore.
  const puntiDi = new Map(posizioniDellaProva(layout, [], false).map((p) => [p.posizione, p.punti]));
  if (numeriUguali && compito.modo === "CLASSE") {
    const versioni = await prisma.esercizioVersione.findMany({
      where: { id: { in: compito.drawnVersionIds } },
      include: { esercizio: { select: { title: true } } },
    });
    const perId = new Map(versioni.map((v) => [v.id, v]));
    const esercizi = compito.drawnVersionIds.flatMap((id, k): EsercizioStampa[] => {
      const v = perId.get(id);
      return v
        ? [{ titolo: v.esercizio.title, content: v.content as unknown, seme: semeNumeriUguali(compito.drawSeed, id), punti: puntiDi.get(k) }]
        : [];
    });
    return { perStudente: false, nonEntrati: 0, fogli: [{ etichetta: "", nominativo: false, seme: `${compito.id}:verifica`, esercizi }] };
  }

  const prove = (await prisma.provaVerifica.findMany({
    where: { compitoId: compito.id },
    select: {
      studentId: true,
      posizioni: true,
      student: { select: { name: true, email: true } },
      tentativi: {
        select: {
          esercizioVersioneId: true,
          seed: true,
          versione: { select: { content: true, esercizio: { select: { title: true } } } },
        },
      },
    },
  })).filter((p) => p.tentativi.length > 0);

  const estrazioni = compito.modo === "STUDENTE" && prove.length > 0
    ? new Map((await prisma.estrazioneStudente.findMany({
        where: { compitoId: compito.id, studentId: { in: prove.map((p) => p.studentId) } },
        select: { studentId: true, versionIds: true },
      })).map((e) => [e.studentId, e.versionIds]))
    : null;

  const fogli = prove.map((p): FoglioStampa => {
    const versioni = estrazioni ? (estrazioni.get(p.studentId) ?? []) : compito.drawnVersionIds;
    const ordine = p.posizioni.map((k) => versioni[k]);
    // Nell'ordine della prova; un tentativo che non vi si ritrova (non
    // dovrebbe succedere) va in fondo piuttosto che sparire.
    const rango = (t: { esercizioVersioneId: string }) => {
      const r = ordine.indexOf(t.esercizioVersioneId);
      return r < 0 ? ordine.length : r;
    };
    const tentativi = [...p.tentativi].sort((a, b) => rango(a) - rango(b));
    return {
      etichetta: p.student.name ?? p.student.email,
      nominativo: true,
      seme: `${compito.id}:${p.studentId}`,
      esercizi: tentativi.map((t) => ({
        titolo: t.versione.esercizio.title,
        content: t.versione.content as unknown,
        seme: t.seed,
        punti: puntiDi.get(versioni.indexOf(t.esercizioVersioneId)),
      })),
    };
  }).sort((a, b) => a.etichetta.localeCompare(b.etichetta, "it"));

  const entrati = new Set(prove.map((p) => p.studentId));
  return { perStudente: true, nonEntrati: studenti.filter((s) => !entrati.has(s.id)).length, fogli };
}
