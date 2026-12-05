import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionState } from "@savint/engine";
import { GRAZIA_MS } from "@/lib/esercizi/verifica-regole";
import { TrasportoLocale } from "../trasporto-locale";

const ORA = Date.parse("2026-12-05T09:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const stato = (risposta: string) => ({ seed: "x", score: 0, parts: [{ answer: risposta, answered: true }] }) as unknown as QuestionState;

let adesso = ORA;
let fetchMock: ReturnType<typeof vi.fn>;

function crea() {
  return new TrasportoLocale({
    esercizi: [
      { tentativoId: "esempio-1", numero: 1, seed: "s1", content: { name: "a" } },
      { tentativoId: "esempio-2", numero: 2, seed: "s2", content: { name: "b" } },
    ],
    durataMinuti: 30,
    calcolatrice: true,
    formulario: false,
    formularioTipo: null,
    indirizzoFormulario: "/api/esercizi/verifiche/v1/formulario",
    ora: () => adesso,
  });
}

beforeEach(() => {
  adesso = ORA;
  localStorage.clear();
  fetchMock = vi.fn(async () => {
    throw new Error("la prova di esempio non deve chiamare il server");
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  // Nessuna chiamata di rete, qualunque cosa abbia fatto il test.
  expect(fetchMock).not.toHaveBeenCalled();
});

describe("TrasportoLocale", () => {
  it("entra: gli esercizi dati, la scadenza dalla durata e l'ora del PC come ora del server", async () => {
    const t = crea();
    const r = await t.entra();
    expect(r.ok).toBe(true);
    expect(await r.json()).toEqual({
      esercizi: [
        { tentativoId: "esempio-1", numero: 1, seed: "s1", content: { name: "a" }, state: null },
        { tentativoId: "esempio-2", numero: 2, seed: "s2", content: { name: "b" }, state: null },
      ],
      scadenza: iso(ORA + 30 * 60_000),
      oraServer: iso(ORA),
      calcolatrice: true,
      formulario: false,
      formularioTipo: null,
    });
  });

  it("rientrare non sposta la scadenza e restituisce le risposte salvate", async () => {
    const t = crea();
    await t.entra();
    await t.salvaRisposta("esempio-2", stato("r2"));
    adesso = ORA + 60_000;
    const corpo = (await (await t.entra()).json()) as { scadenza: string; esercizi: { state: unknown }[] };
    expect(corpo.scadenza).toBe(iso(ORA + 30 * 60_000));
    expect(corpo.esercizi[1]!.state).toEqual(stato("r2"));
  });

  it("rileggi: 404 prima di entrare, poi scadenza e ora", async () => {
    const t = crea();
    expect((await t.rileggi()).status).toBe(404);
    await t.entra();
    adesso = ORA + 5000;
    expect(await (await t.rileggi()).json()).toEqual({ scadenza: iso(ORA + 30 * 60_000), oraServer: iso(ORA + 5000), consegnata: false });
  });

  it("salva in memoria, mai nel localStorage, e rifiuta un tentativo che non c'è", async () => {
    const t = crea();
    await t.entra();
    const r = await t.salvaRisposta("esempio-1", stato("r1"));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ scadenza: iso(ORA + 30 * 60_000), oraServer: iso(ORA) });
    expect(t.stati().get("esempio-1")).toEqual(stato("r1"));
    expect((await t.salvaRisposta("altro", stato("x"))).status).toBe(404);
    expect(localStorage.length).toBe(0);
  });

  it("la coda dei salvataggi non conserva niente: ricaricare riparte da capo", () => {
    const t = crea();
    t.storageCoda.setItem("savint:verifica:v1:esempio", "{\"esempio-1\":{}}");
    expect(t.storageCoda.getItem("savint:verifica:v1:esempio")).toBeNull();
  });

  it("oltre scadenza e grazia non salva più (tempo scaduto)", async () => {
    const t = crea();
    await t.entra();
    adesso = ORA + 30 * 60_000 + GRAZIA_MS + 1;
    const r = await t.salvaRisposta("esempio-1", stato("r1"));
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: "tempo_scaduto" });
  });

  it("consegna: poi i salvataggi sono rifiutati; idempotente", async () => {
    const t = crea();
    await t.entra();
    expect((await t.consegna(false)).ok).toBe(true);
    expect(t.consegnata).toBe(true);
    expect((await t.consegna(false)).ok).toBe(true);
    const r = await t.salvaRisposta("esempio-1", stato("r1"));
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: "consegnata" });
  });

  it("la consegna automatica prima della scadenza è rifiutata con la scadenza (come il server)", async () => {
    const t = crea();
    await t.entra();
    const r = await t.consegna(true);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: "non_scaduta", scadenza: iso(ORA + 30 * 60_000) });
    adesso = ORA + 30 * 60_000;
    expect((await t.consegna(true)).ok).toBe(true);
  });

  it("raccoglie le uscite e i rientri; conta le uscite", () => {
    const t = crea();
    const registro = t.creaRegistroEventi();
    registro.aggiungi({ tipo: "USCITA", motivo: "SCHEDA", at: iso(ORA), esercizio: 2 });
    registro.aggiungi({ tipo: "RIENTRO", at: iso(ORA + 1000), durataMs: 1000, esercizio: 2 });
    registro.aggiungi({ tipo: "USCITA", motivo: "SCHERMO_INTERO", at: iso(ORA + 2000) });
    registro.ferma();
    expect(t.eventi()).toHaveLength(3);
    expect(t.uscite()).toBe(2);
    // In quale esercizio, uscita per uscita.
    expect(t.esercizioUscite()).toEqual([2, null]);
  });

  it("il formulario resta all'indirizzo dato", () => {
    expect(crea().indirizzoFormulario).toBe("/api/esercizi/verifiche/v1/formulario");
  });
});
