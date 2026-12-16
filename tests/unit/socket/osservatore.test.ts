/* eslint-disable @typescript-eslint/no-explicit-any -- mock del socket e di Prisma, come negli altri test di questa cartella */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { EventEmitter } from "node:events";

// Canale dell'osservatore (secondo computer del docente): entra solo con il
// suo gettone, riceve fotografie ed eventi che nessun giocatore e nemmeno lo
// schermo del docente ricevono, e non può comandare la partita.

vi.mock("@/lib/db/client", () => ({
  prisma: {
    session: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    answer: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
    },
    playerPresence: {
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}));

import { setupSocketHandlers } from "@/lib/socket/server";
import { createHostToken, createObserverToken } from "@/lib/socket/host-token";

process.env.AUTH_SECRET = "test-secret-live-host";
import { prisma } from "@/lib/db/client";

class FakeSocket extends EventEmitter {
  id: string;
  connected = true;
  rooms = new Set<string>();
  emitted: { event: string; payload: any }[] = [];
  constructor(id: string) {
    super();
    this.id = id;
    this.setMaxListeners(50);
  }
  emit(event: string, ...args: any[]) {
    if (isServerClientEvent(event)) {
      this.emitted.push({ event, payload: args[0] });
      return true;
    }
    return super.emit(event, ...args);
  }
  join(room: string) { this.rooms.add(room); }
  leave(room: string) { this.rooms.delete(room); }
}

function isServerClientEvent(event: string) {
  return [
    "playerJoined", "playerLeft", "playerReconnected", "rejoinSuccess",
    "questionStart", "answerCount", "confidenceCount", "questionResult",
    "answerReceived", "answerFeedback", "playerStats", "gameOver", "sessionError",
    "gameState", "muteChanged", "kicked", "gameCancelled",
    "playerRenamed", "renameSuccess",
    "schermoIntero", "statoOsservatore", "eventoOsservatore", "fineOsservazione",
  ].includes(event);
}

/** Come gli altri FakeIO, ma recapita anche ai socket che sono nella stanza */
class FakeIO {
  sockets = { sockets: new Map<string, FakeSocket>() };
  roomEmits: { room: string; event: string; payload: any }[] = [];
  private connectionHandlers: any[] = [];
  to(room: string) {
    return {
      emit: (event: string, payload: any) => {
        this.roomEmits.push({ room, event, payload });
        for (const s of this.sockets.sockets.values()) {
          if (s.rooms.has(room)) s.emitted.push({ event, payload });
        }
      },
    };
  }
  on(_event: string, fn: any) { this.connectionHandlers.push(fn); }
  fireConnection(socket: FakeSocket) {
    this.sockets.sockets.set(socket.id, socket);
    for (const fn of this.connectionHandlers) fn(socket);
  }
}

const tick = () => new Promise<void>((r) => setImmediate(r));
const ticks = async (n = 3) => { for (let i = 0; i < n; i++) await tick(); };

const QUESTION = {
  id: "q1",
  text: "2+2?",
  type: "MULTIPLE_CHOICE",
  options: { choices: [{ text: "4", isCorrect: true }, { text: "5", isCorrect: false }] },
  timeLimit: 30,
  points: 1000,
  mediaUrl: null,
  order: 0,
  confidenceEnabled: false,
};

const RISERVATI = ["statoOsservatore", "eventoOsservatore", "fineOsservazione"];

let counter = 0;
let now = 1_000_000;

describe("osservatore: regole del server", () => {
  let io: FakeIO;
  let sessionId: string;
  let pin: string;
  let host: FakeSocket;
  let alice: FakeSocket;

  function prepara() {
    counter += 1;
    sessionId = `osserva-${counter}`;
    pin = `pin-osserva-${counter}`;
    io = new FakeIO();
    host = new FakeSocket(`host-${counter}`);
    alice = new FakeSocket(`alice-${counter}`);
    setupSocketHandlers(io as any);
    io.fireConnection(host);
    io.fireConnection(alice);
    (prisma.session.findUnique as any).mockResolvedValue({
      id: sessionId,
      pin,
      status: "LOBBY",
      isTest: false,
      schermoIntero: false,
      quiz: { questions: [QUESTION, { ...QUESTION, id: "q2", order: 1 }] },
    });
    (prisma.session.update as any).mockResolvedValue({});
  }

  async function entrano() {
    for (const [s, name] of [[host, "__host__"], [alice, "Alice"]] as const) {
      s.emit("joinSession", { pin, playerName: name, hostToken: createHostToken(sessionId) });
      await ticks(2);
    }
  }

  /** Un osservatore; senza argomenti, con il gettone giusto */
  async function osservatore(...args: unknown[]) {
    const data = args.length > 0 ? args[0] : { sessionId, token: createObserverToken(sessionId) };
    const obs = new FakeSocket(`obs-${counter}-${Math.random()}`);
    io.fireConnection(obs);
    obs.emit("osserva", data);
    await ticks(1);
    return obs;
  }

  const di = (s: FakeSocket, event: string) => s.emitted.filter((e) => e.event === event);
  const eventi = (s: FakeSocket) => di(s, "eventoOsservatore").map((e) => e.payload);

  /** Nessun dato dell'osservatore a giocatori o schermo del docente */
  function nessunaFuga(...sockets: FakeSocket[]) {
    for (const s of sockets) {
      expect(s.emitted.filter((e) => RISERVATI.includes(e.event))).toEqual([]);
    }
  }

  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.answer.findMany as any).mockResolvedValue([]);
    (prisma.answer.findUnique as any).mockResolvedValue(null);
    (prisma.playerPresence.createMany as any).mockResolvedValue({ count: 0 });
    now = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gettone valido a partita in memoria: riceve la fotografia", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    expect(di(obs, "statoOsservatore")).toHaveLength(1);
    expect(di(obs, "statoOsservatore")[0].payload.giocatori.map((g: any) => g.nome)).toEqual(["Alice"]);
  });

  it("gettone sbagliato, vuoto, non stringa o dati nulli: niente, nessun errore", async () => {
    prepara();
    await entrano();
    const casi: unknown[] = [
      { sessionId, token: createObserverToken("un-altra-sessione") },
      { sessionId, token: createHostToken(sessionId) },
      { sessionId, token: "" },
      { sessionId, token: 123 },
      { sessionId },
      { sessionId: 42, token: createObserverToken(sessionId) },
      null,
      undefined,
      "osserva",
    ];
    for (const data of casi) {
      let obs!: FakeSocket;
      await expect((async () => { obs = await osservatore(data); })()).resolves.toBeUndefined();
      expect(obs.emitted).toEqual([]);
      expect(obs.rooms.size).toBe(0);
    }
  });

  it("gettone valido prima che la partita esista: niente subito, poi la fotografia al primo ingresso", async () => {
    prepara();
    const obs = await osservatore();
    expect(obs.emitted).toEqual([]);
    host.emit("joinSession", { pin, playerName: "__host__", hostToken: createHostToken(sessionId) });
    await ticks(2);
    expect(di(obs, "statoOsservatore").length).toBeGreaterThan(0);
  });

  it("uscita e rientro durante la domanda arrivano solo all'osservatore", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    host.emit("startGame");
    await ticks();
    alice.emit("ps", { on: false, m: "scheda" });
    now += 4_000;
    alice.emit("ps", { on: true });
    await ticks(1);

    expect(eventi(obs).map((e) => e.tipo)).toEqual(["uscita", "rientro"]);
    expect(eventi(obs)[0]).toMatchObject({ nome: "Alice", motivo: "scheda", contata: true });
    expect(eventi(obs)[1]).toMatchObject({ nome: "Alice" });

    host.emit("showResults");
    await ticks();
    host.emit("endGame");
    await ticks();
    nessunaFuga(host, alice);
    // E nessuna stanza dei giocatori li ha mai ricevuti
    expect(
      io.roomEmits.filter((e) => RISERVATI.includes(e.event) && e.room !== `osservatori:${sessionId}`),
    ).toEqual([]);
  });

  it("uscita dopo aver risposto: contata falso, nessuna riga salvata", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    host.emit("startGame");
    await ticks();
    alice.emit("submitAnswer", { value: { selected: [0] } });
    await ticks();
    expect(di(alice, "answerReceived")).toHaveLength(1);
    alice.emit("ps", { on: false });
    now += 5_000;
    host.emit("showResults");
    await ticks();

    const uscita = eventi(obs).find((e) => e.tipo === "uscita");
    expect(uscita).toMatchObject({ nome: "Alice", contata: false });
    const righe = (prisma.playerPresence.createMany as any).mock.calls.flatMap((c: any[]) => c[0].data);
    expect(righe).toEqual([]);
    nessunaFuga(host, alice);
  });

  it("l'osservatore non comanda la partita", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    (prisma.session.update as any).mockClear();
    const stanzaPrima = io.roomEmits.length;

    obs.emit("startGame");
    obs.emit("nextQuestion");
    obs.emit("showResults");
    obs.emit("endGame");
    obs.emit("kickPlayer", { playerName: "Alice" });
    obs.emit("impostaSchermoIntero", { on: true });
    obs.emit("cancelGame");
    await ticks();

    expect(prisma.session.update).not.toHaveBeenCalled();
    expect(io.roomEmits.slice(stanzaPrima)).toEqual([]);
    expect(di(alice, "kicked")).toEqual([]);
    // La partita è ancora in sala d'attesa, con Alice e l'opzione spenta
    const bruno = new FakeSocket(`bruno-${counter}`);
    io.fireConnection(bruno);
    bruno.emit("joinSession", { pin, playerName: "Bruno" });
    await ticks(2);
    expect(di(bruno, "gameState")[0].payload).toMatchObject({ schermoIntero: false });
    expect(di(bruno, "gameState")[0].payload.currentQuestion).toBeUndefined();
    const foto = di(obs, "statoOsservatore").at(-1)!.payload;
    expect(foto.fase).toBe("lobby");
    expect(foto.giocatori.map((g: any) => g.nome).sort()).toEqual(["Alice", "Bruno"]);
  });

  it("endGame: l'osservatore riceve fineOsservazione", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    host.emit("startGame");
    await ticks();
    host.emit("endGame");
    await ticks();
    expect(di(obs, "fineOsservazione")).toHaveLength(1);
    nessunaFuga(host, alice);
  });
  it("fuori, poi risponde: l'osservatore riceve il rientro e la riga salvata ha count e totalMs", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    host.emit("startGame");
    await ticks();
    alice.emit("ps", { on: false, m: "scheda" });
    now += 3_000;
    alice.emit("submitAnswer", { value: { selected: [0] } });
    await ticks();

    expect(eventi(obs).map((e) => e.tipo)).toEqual(["uscita", "rientro", "risposta"]);
    expect(eventi(obs)[1]).toMatchObject({ nome: "Alice", at: now });

    host.emit("showResults");
    await ticks();
    const righe = (prisma.playerPresence.createMany as any).mock.calls.flatMap((c: any[]) => c[0].data);
    expect(righe).toEqual([
      { sessionId, questionId: "q1", playerName: "Alice", count: 1, totalMs: 3_000 },
    ]);
    nessunaFuga(host, alice);
  });

  it("si scollega mentre è fuori: nella fotografia dopo è non connesso e non fuori", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    host.emit("startGame");
    await ticks();
    alice.emit("ps", { on: false, m: "focus" });
    await ticks(1);
    const prima = di(obs, "statoOsservatore").length;

    alice.connected = false;
    alice.emit("disconnect");
    await ticks(1);

    const foto = di(obs, "statoOsservatore");
    expect(foto.length).toBeGreaterThan(prima);
    const aliceFoto = foto.at(-1)!.payload.giocatori.find((g: any) => g.nome === "Alice");
    expect(aliceFoto).toMatchObject({ connesso: false, fuori: null });
    nessunaFuga(host, alice);
    expect(
      io.roomEmits.filter((e) => RISERVATI.includes(e.event) && e.room !== `osservatori:${sessionId}`),
    ).toEqual([]);
  });

  it("domanda dopo senza showResults: un'uscita nuova si conta di nuovo", async () => {
    prepara();
    await entrano();
    const obs = await osservatore();
    host.emit("startGame");
    await ticks();
    alice.emit("ps", { on: false, m: "scheda" });
    await ticks(1);
    // Il docente passa alla domanda dopo senza mostrare i risultati
    host.emit("nextQuestion");
    await ticks();
    alice.emit("ps", { on: false, m: "scheda" });
    now += 2_000;
    host.emit("showResults");
    await ticks();

    expect(eventi(obs).filter((e) => e.tipo === "uscita")).toHaveLength(2);
    const righe = (prisma.playerPresence.createMany as any).mock.calls.flatMap((c: any[]) => c[0].data);
    expect(righe).toEqual([
      { sessionId, questionId: "q2", playerName: "Alice", count: 1, totalMs: 2_000 },
    ]);
    nessunaFuga(host, alice);
  });
});
