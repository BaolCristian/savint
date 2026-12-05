import type { TipoCompito } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { classiDelDocente } from "./classi";
import { statoDelCompito, statoDellaVerifica, type StatoRigaCompito, type StatoRigaVerifica } from "./stato-compiti";
import { sincronizzaVerifica } from "./verifiche";
import { estrazioniDegliStudenti, eserciziPerStudente } from "./versioni-compito";
import { statoVerifica, type StatoVerifica } from "./verifica-regole";

// L'elenco «Compiti e verifiche» del docente: compiti e verifiche delle
// classi che insegna, in un elenco solo, ognuno con il suo stato in parole
// e il passo successivo. Stessa regola di `compitiDellaClasse`: le classi
// che il docente insegna oggi, i compiti non ritirati, dal più recente.

type Comune = {
  id: string;
  titolo: string;
  classeId: string;
  classe: string;
  /** Quanti esercizi riceve ogni studente (con «meno esercizi» meno). */
  esercizi: number;
  createdAt: Date;
  /** Gli iscritti di oggi, e quanti di loro hanno consegnato. */
  iscritti: number;
  consegnati: number;
};

export type RigaCompito = Comune & { tipo: "COMPITO"; opensAt: Date | null; dueAt: Date | null; stato: StatoRigaCompito };
export type RigaVerifica = Comune & {
  tipo: "VERIFICA";
  statoVerifica: StatoVerifica;
  avvioProgrammatoAt: Date | null;
  stato: StatoRigaVerifica;
};
export type RigaElenco = RigaCompito | RigaVerifica;

/** Compiti e verifiche del docente, dal più recente. `classeId`: solo
 * quella classe (se la insegna). */
export async function elencoCompitiEVerifiche(
  teacherId: string,
  opzioni: { classeId?: string; tipo?: TipoCompito; limite?: number } = {},
  ora: Date = new Date(),
): Promise<RigaElenco[]> {
  const classi = await classiDelDocente(teacherId);
  const classeIds = classi.map((c) => c.id).filter((id) => !opzioni.classeId || id === opzioni.classeId);
  if (classeIds.length === 0) return [];

  const compiti = await prisma.compito.findMany({
    where: { classeId: { in: classeIds }, ritiratoAt: null, ...(opzioni.tipo ? { tipo: opzioni.tipo } : {}) },
    include: { batteria: { select: { name: true } }, classe: { select: { name: true } }, verifica: true },
    orderBy: { createdAt: "desc" },
    ...(opzioni.limite ? { take: opzioni.limite } : {}),
  });
  if (compiti.length === 0) return [];

  const iscrizioni = await prisma.classeStudente.findMany({
    where: { classeId: { in: [...new Set(compiti.map((c) => c.classeId))] } },
    select: { classeId: true, studentId: true },
  });
  const iscrittiDi = new Map<string, string[]>();
  for (const i of iscrizioni) iscrittiDi.set(i.classeId, [...(iscrittiDi.get(i.classeId) ?? []), i.studentId]);

  // Le verifiche: lo stato di diritto (un avvio programmato passato, una
  // chiusura automatica), come lo vedrebbe la loro pagina. Chiuse e
  // pubblicate non cambiano più da sole: non serve sincronizzarle.
  const statoDi = new Map<string, StatoVerifica>();
  for (const c of compiti) {
    if (c.tipo !== "VERIFICA" || !c.verifica) continue;
    const letto = statoVerifica(c.verifica);
    if (letto === "CHIUSA" || letto === "PUBBLICATA") statoDi.set(c.id, letto);
    else statoDi.set(c.id, (await sincronizzaVerifica(c.id, ora))?.stato ?? letto);
  }
  const verificaIds = [...statoDi.keys()];
  const prove = verificaIds.length === 0 ? [] : await prisma.provaVerifica.findMany({
    where: { compitoId: { in: verificaIds }, consegnataAt: { not: null } },
    select: { compitoId: true, studentId: true, pubblicataAt: true },
  });

  // I compiti: consegnato chi ha completato ogni esercizio della SUA
  // estrazione (lo stesso «fatti su totali» della pagina del compito).
  const soloCompiti = compiti.filter((c) => c.tipo === "COMPITO");
  const completati = soloCompiti.length === 0 ? [] : await prisma.tentativo.findMany({
    where: { compitoId: { in: soloCompiti.map((c) => c.id) }, status: "COMPLETED" },
    select: { compitoId: true, studentId: true, esercizioVersioneId: true },
    distinct: ["compitoId", "studentId", "esercizioVersioneId"],
  });
  const fatte = new Set(completati.map((t) => `${t.compitoId}|${t.studentId}|${t.esercizioVersioneId}`));
  const estrazioni = new Map<string, Map<string, string[]>>();
  for (const classeId of new Set(soloCompiti.map((c) => c.classeId))) {
    const dellaClasse = await estrazioniDegliStudenti(soloCompiti.filter((c) => c.classeId === classeId), iscrittiDi.get(classeId) ?? []);
    for (const [id, m] of dellaClasse) estrazioni.set(id, m);
  }

  return compiti.map((c): RigaElenco => {
    const iscritti = iscrittiDi.get(c.classeId) ?? [];
    const comune = {
      id: c.id,
      titolo: c.batteria.name,
      classeId: c.classeId,
      classe: c.classe.name,
      esercizi: eserciziPerStudente(c),
      createdAt: c.createdAt,
      iscritti: iscritti.length,
    };
    if (c.tipo === "VERIFICA" && c.verifica) {
      const presenti = new Set(iscritti);
      const consegnate = prove.filter((p) => p.compitoId === c.id && presenti.has(p.studentId));
      const stato = statoDi.get(c.id)!;
      return {
        ...comune,
        tipo: "VERIFICA",
        consegnati: consegnate.length,
        statoVerifica: stato,
        avvioProgrammatoAt: c.verifica.avvioProgrammatoAt,
        stato: statoDellaVerifica({
          stato,
          avvioProgrammatoAt: c.verifica.avvioProgrammatoAt,
          daPubblicare: consegnate.filter((p) => p.pubblicataAt === null).length,
        }),
      };
    }
    const versioni = estrazioni.get(c.id);
    const consegnati = iscritti.filter((s) => {
      const sue = versioni?.get(s) ?? [];
      return sue.length > 0 && sue.every((v) => fatte.has(`${c.id}|${s}|${v}`));
    }).length;
    return {
      ...comune,
      tipo: "COMPITO",
      consegnati,
      opensAt: c.opensAt,
      dueAt: c.dueAt,
      stato: statoDelCompito({ opensAt: c.opensAt, dueAt: c.dueAt, consegnati, iscritti: iscritti.length }, ora),
    };
  });
}
