import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { prisma } from "@/lib/db/client";
import { elencoCompitiEVerifiche } from "../elenco-compiti";

// L'elenco «Compiti e verifiche»: un elenco solo, con lo stato ricavato dai
// dati (consegne, date, stato della verifica).
const P = "elencocompititest-";
const ORA = new Date("2030-01-10T10:00:00Z");
const giorni = (n: number) => new Date(ORA.getTime() + n * 86_400_000);

let docenteId: string;
let altroId: string;
let studenti: string[];
let versioni: string[];

async function pulisci() {
  await prisma.compito.deleteMany({ where: { classe: { googleGroupEmail: { startsWith: P } } } });
  await prisma.batteria.deleteMany({ where: { createdBy: { email: { startsWith: P } } } });
  await prisma.classe.deleteMany({ where: { googleGroupEmail: { startsWith: P } } });
  await prisma.esercizio.deleteMany({ where: { id: { startsWith: P } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: P } } });
}

beforeEach(async () => {
  await pulisci();
  docenteId = (await prisma.user.create({ data: { email: `${P}d@test.it`, name: "D", role: "TEACHER" } })).id;
  altroId = (await prisma.user.create({ data: { email: `${P}x@test.it`, name: "X", role: "TEACHER" } })).id;
  studenti = [];
  for (let i = 0; i < 3; i++) {
    studenti.push((await prisma.user.create({ data: { email: `${P}s${i}@test.it`, name: `S${i}`, role: "STUDENT" } })).id);
  }
  versioni = [];
  for (let n = 1; n <= 2; n++) {
    await prisma.esercizio.create({ data: { id: `${P}e${n}`, title: `E${n}`, topic: "t", yearLevel: 2, tags: [], difficulty: 1 } });
    versioni.push((await prisma.esercizioVersione.create({ data: { esercizioId: `${P}e${n}`, version: 1, content: {}, hash: `${P}h${n}` } })).id);
  }
});

afterAll(pulisci);

async function classe(nome: string, iscritti: string[], docente = docenteId) {
  const c = await prisma.classe.create({ data: { name: nome, yearLevel: 2, googleGroupEmail: `${P}${nome}@test.it` } });
  await prisma.classeDocente.create({ data: { classeId: c.id, teacherId: docente } });
  await prisma.classeStudente.createMany({ data: iscritti.map((studentId) => ({ classeId: c.id, studentId })) });
  return c.id;
}

async function compito(classeId: string, nome: string, extra: { opensAt?: Date; dueAt?: Date; createdAt?: Date } = {}) {
  const b = await prisma.batteria.create({ data: { name: nome, createdById: docenteId, automatica: true } });
  return (await prisma.compito.create({
    data: { batteriaId: b.id, classeId, assignedById: docenteId, drawSeed: "s", drawnVersionIds: versioni, ...extra },
  })).id;
}

async function verifica(classeId: string, nome: string, date: { avviataAt?: Date; chiusaAt?: Date; pubblicataAt?: Date; avvioProgrammatoAt?: Date } = {}) {
  const id = await compito(classeId, nome);
  await prisma.compito.update({ where: { id }, data: { tipo: "VERIFICA" } });
  await prisma.verifica.create({
    data: { compitoId: id, durataMinuti: 60, layout: [{ quanti: 2, punti: 1, quantiPdp: 2, scelti: false, nonPerPdp: [] }], ...date },
  });
  return id;
}

const completa = (compitoId: string, studentId: string, versioneId: string) =>
  prisma.tentativo.create({ data: { compitoId, studentId, esercizioVersioneId: versioneId, seed: "x", status: "COMPLETED" } });

describe("elencoCompitiEVerifiche", () => {
  it("compiti e verifiche delle classi del docente, dal più recente, con le consegne", async () => {
    const a = await classe("2A", studenti);
    const b = await classe("2B", [studenti[0]!], altroId);
    const c1 = await compito(a, "Frazioni", { dueAt: giorni(-1), createdAt: new Date("2020-01-01T00:00:00Z") });
    await compito(b, "Di un altro");
    // S0 ha fatto tutto, S1 metà, S2 niente: 1 su 3.
    await completa(c1, studenti[0]!, versioni[0]!);
    await completa(c1, studenti[0]!, versioni[1]!);
    await completa(c1, studenti[1]!, versioni[0]!);
    const v1 = await verifica(a, "Verifica equazioni", { avviataAt: giorni(-1), chiusaAt: giorni(-1) });
    await prisma.provaVerifica.create({ data: { compitoId: v1, studentId: studenti[0]!, entrataAt: giorni(-1), consegnataAt: giorni(-1) } });

    const elenco = await elencoCompitiEVerifiche(docenteId, {}, ORA);
    expect(elenco.map((r) => r.titolo)).toEqual(["Verifica equazioni", "Frazioni"]);
    const [rv, rc] = elenco;
    expect(rc).toMatchObject({ tipo: "COMPITO", classe: "2A", iscritti: 3, consegnati: 1, esercizi: 2, stato: { fase: "scaduto", scheda: "risultati" } });
    expect(rv).toMatchObject({ tipo: "VERIFICA", statoVerifica: "CHIUSA", iscritti: 3, consegnati: 1, stato: { fase: "da_pubblicare", scheda: "risultati" } });
  });

  it("una verifica con l'avvio programmato passato è in corso (stato di diritto)", async () => {
    const a = await classe("2A", studenti);
    await verifica(a, "Programmata", { avvioProgrammatoAt: giorni(-0.01) });
    const [r] = await elencoCompitiEVerifiche(docenteId, {}, ORA);
    expect(r).toMatchObject({ statoVerifica: "IN_CORSO", stato: { fase: "in_corso", azione: "segui", scheda: "svolgimento" } });
  });

  it("filtri per tipo e per classe; i compiti ritirati non ci sono", async () => {
    const a = await classe("2A", studenti);
    const b = await classe("2B", studenti);
    await compito(a, "Compito A");
    const ritirato = await compito(a, "Ritirato");
    await prisma.compito.update({ where: { id: ritirato }, data: { ritiratoAt: ORA } });
    await verifica(b, "Verifica B");
    expect((await elencoCompitiEVerifiche(docenteId, { tipo: "VERIFICA" }, ORA)).map((r) => r.titolo)).toEqual(["Verifica B"]);
    expect((await elencoCompitiEVerifiche(docenteId, { tipo: "COMPITO" }, ORA)).map((r) => r.titolo)).toEqual(["Compito A"]);
    expect((await elencoCompitiEVerifiche(docenteId, { classeId: a }, ORA)).map((r) => r.titolo)).toEqual(["Compito A"]);
    expect(await elencoCompitiEVerifiche(altroId, {}, ORA)).toEqual([]);
  });
});
