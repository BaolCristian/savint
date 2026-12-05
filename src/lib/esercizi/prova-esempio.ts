import { randomUUID } from "crypto";
import type { ModoStrumento } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { haTitoloSulCompito } from "./compiti";
import { versioniConContenuto } from "./estrazione";
import { semeNumeriUguali } from "./seme-numeri";
import { contenutoPerVerifica, posizioniDellaProva, totalePieno, type LayoutBlocco } from "./verifica-regole";
import { baciniCongelati, estrazioneDaBaciniCongelati } from "./versioni-compito";

/**
 * «Prova come studente»: la prova di esempio del docente, per vedere (e far
 * vedere ai colleghi) una verifica come la vive uno studente.
 *
 * Tutto si gioca nel browser (trasporto-locale.ts): da qui escono soltanto
 * gli esercizi da svolgere, con il contenuto ripulito come per lo studente
 * (`contenutoPerVerifica`), e — dopo la consegna — i contenuti originali
 * per la correzione. SOLO LETTURE: nessuna riga di prova, di tentativo o di
 * estrazione, nemmeno nel modo «diverse per studente» (l'estrazione si
 * calcola dal bacino congelato senza memorizzarla, invece di
 * `versioniDelloStudente`, che la scriverebbe). Niente
 * `sincronizzaVerifica`: le sue scritture riguardano gli studenti veri.
 *
 * Chi può: come l'anteprima del compito, chi ha titolo sul compito
 * (`haTitoloSulCompito`); per chiunque altro, per un compito ritirato,
 * inesistente o che non è una verifica, null (le pagine ne fanno un 404).
 *
 * La prova è quella di uno studente senza misure PDP: tutti gli esercizi,
 * la durata della verifica, calcolatrice e formulario solo se «a tutti».
 */

export type EsercizioEsempio = {
  tentativoId: string;
  numero: number;
  versioneId: string;
  seed: string;
  /** Il contenuto ripulito da `contenutoPerVerifica`. */
  content: unknown;
  /** I punti della sua posizione nella verifica. */
  punti: number;
};

export type ProvaEsempio = {
  compitoId: string;
  titolo: string;
  classe: string;
  /** avvioProgrammatoAt ?? avviataAt ?? createdAt, come per lo studente */
  quando: Date;
  durataMinuti: number;
  esercizi: EsercizioEsempio[];
  totalePieno: number;
  calcolatrice: boolean;
  formulario: boolean;
  formularioTipo: "immagine" | "pdf" | null;
};

const SELEZIONE = {
  id: true,
  classeId: true,
  assignedById: true,
  ritiratoAt: true,
  tipo: true,
  modo: true,
  drawnVersionIds: true,
  drawSeed: true,
  bacini: true,
  batteria: { select: { name: true } },
  classe: { select: { name: true } },
  verifica: {
    select: {
      createdAt: true,
      avvioProgrammatoAt: true,
      avviataAt: true,
      durataMinuti: true,
      numeriUguali: true,
      calcolatrice: true,
      formulario: true,
      formularioFile: true,
      layout: true,
    },
  },
} as const;

/** La verifica, se il docente ha titolo sul compito; null altrimenti. */
async function verificaVisibile(compitoId: string, teacherId: string) {
  const compito = await prisma.compito.findUnique({ where: { id: compitoId }, select: SELEZIONE });
  if (!compito || compito.ritiratoAt != null || compito.tipo !== "VERIFICA" || !compito.verifica) return null;
  if (!(await haTitoloSulCompito(compito, teacherId))) return null;
  return { ...compito, verifica: compito.verifica };
}

/** Uno strumento per uno studente senza misure: solo se è «a tutti». */
const aTutti = (modo: ModoStrumento) => modo === "TUTTI";

/** La prova di esempio: gli esercizi di uno studente qualunque, ognuno con
 * il suo seme (con «numeri uguali» il seme comune vero, altrimenti uno
 * casuale nuovo a ogni apertura). Null se il docente non può vederla. */
export async function provaDiEsempio(compitoId: string, teacherId: string): Promise<ProvaEsempio | null> {
  const c = await verificaVisibile(compitoId, teacherId);
  if (!c) return null;
  const v = c.verifica;
  const layout = v.layout as LayoutBlocco[];

  // Nel modo «diverse per studente», l'estrazione di uno studente
  // immaginario, nuova a ogni apertura: è pura, non si memorizza.
  const versioni =
    c.modo === "STUDENTE"
      ? estrazioneDaBaciniCongelati(baciniCongelati(c.bacini), `${c.drawSeed}:esempio:${randomUUID()}`)
      : c.drawnVersionIds;
  const righe = await versioniConContenuto(versioni);
  const posizioni = posizioniDellaProva(layout, versioni.map((id) => righe.get(id)?.esercizioId ?? ""), false);

  const esercizi: EsercizioEsempio[] = [];
  for (const { posizione, punti } of posizioni) {
    const versioneId = versioni[posizione];
    const riga = versioneId ? righe.get(versioneId) : undefined;
    // Una versione sparita non si mostra, come nell'anteprima.
    if (!versioneId || !riga) continue;
    const numero = esercizi.length + 1;
    esercizi.push({
      tentativoId: `esempio-${numero}`,
      numero,
      versioneId,
      seed: v.numeriUguali ? semeNumeriUguali(c.drawSeed, versioneId) : randomUUID(),
      content: contenutoPerVerifica(riga.content),
      punti,
    });
  }

  const formulario = v.formularioFile != null && aTutti(v.formulario);
  return {
    compitoId,
    titolo: c.batteria.name,
    classe: c.classe.name,
    quando: v.avvioProgrammatoAt ?? v.avviataAt ?? v.createdAt,
    durataMinuti: v.durataMinuti,
    esercizi,
    totalePieno: totalePieno(layout),
    calcolatrice: aTutti(v.calcolatrice),
    formulario,
    formularioTipo: formulario ? (v.formularioFile!.endsWith(".pdf") ? "pdf" : "immagine") : null,
  };
}

/** Il file del formulario della verifica, per la prova di esempio: null se
 * il docente non può vederla o se non ce n'è uno. Solo una lettura: niente
 * `sincronizzaVerifica`, che potrebbe avviare, chiudere o consegnare. */
export async function formularioDiEsempio(compitoId: string, teacherId: string): Promise<string | null> {
  const c = await verificaVisibile(compitoId, teacherId);
  return c?.verifica.formularioFile ?? null;
}

/** I contenuti ORIGINALI (con svolgimento) di versioni della verifica, per
 * la correzione della prova di esempio dopo la consegna. Null se il docente
 * non può vedere la verifica o se una versione chiesta non è della verifica
 * (nel modo «diverse per studente»: di uno dei suoi bacini congelati). */
export async function contenutiOriginaliEsempio(
  compitoId: string,
  teacherId: string,
  versioneIds: string[],
): Promise<Record<string, unknown> | null> {
  const c = await verificaVisibile(compitoId, teacherId);
  if (!c) return null;
  const ammesse = new Set(c.modo === "STUDENTE" ? baciniCongelati(c.bacini).flatMap((b) => b.versionIds) : c.drawnVersionIds);
  if (!versioneIds.every((id) => ammesse.has(id))) return null;
  const righe = await versioniConContenuto(versioneIds);
  return Object.fromEntries(versioneIds.flatMap((id) => {
    const riga = righe.get(id);
    return riga ? [[id, riga.content]] : [];
  }));
}
