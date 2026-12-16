/* eslint-disable @typescript-eslint/no-explicit-any -- mock del socket e di Prisma, come negli altri test di questa cartella */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { EventEmitter } from "node:events";

// Opzione «risposte a schermo intero»: solo il docente, solo in sala
// d'attesa, salvata nella sessione; il segnale "sf" dei giocatori arriva
// all'osservatore.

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

let counter = 0;

describe("schermo intero: regole del server", () => {
  let io: FakeIO;
  let sessionId: string;
  let pin: string;
  let host: FakeSocket;
  let alice: FakeSocket;

  async function avvia() {
    counter += 1;
    sessionId = `schermo-${counter}`;
    pin = `pin-schermo-${counter}`;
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
      quiz: { questions: [QUESTION] },
    });
    (prisma.session.update as any).mockResolvedValue({});
    for (const [s, name] of [[host, "__host__"], [alice, "Alice"]] as const) {
      s.emit("joinSession", { pin, playerName: name, hostToken: createHostToken(sessionId) });
      await ticks(2);
    }
    (prisma.session.update as any).mockClear();
  }

  /** Un nuovo giocatore entra: il suo gameState dice com'è l'opzione */
  async function gameStateDiUnNuovo(nome: string) {
    const s = new FakeSocket(`${nome}-${counter}`);
    io.fireConnection(s);
    s.emit("joinSession", { pin, playerName: nome });
    await ticks(2);
    return s.emitted.find((e) => e.event === "gameState")!.payload;
  }

  async function osservatore() {
    const obs = new FakeSocket(`obs-${counter}`);
    io.fireConnection(obs);
    obs.emit("osserva", { sessionId, token: createObserverToken(sessionId) });
    await ticks(1);
    return obs;
  }

  const ultimaFotografia = (obs: FakeSocket) =>
    obs.emitted.filter((e) => e.event === "statoOsservatore").at(-1)?.payload;

  const annunci = () => io.roomEmits.filter((e) => e.event === "schermoIntero");

  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.answer.findMany as any).mockResolvedValue([]);
    (prisma.answer.findUnique as any).mockResolvedValue(null);
  });

  it("dal socket di un giocatore non cambia nulla e non annuncia nulla", async () => {
    await avvia();
    alice.emit("impostaSchermoIntero", { on: true });
    await ticks();
    expect(prisma.session.update).not.toHaveBeenCalled();
    expect(annunci()).toHaveLength(0);
    expect((await gameStateDiUnNuovo("Bruno")).schermoIntero).toBe(false);
  });

  it("ignorato dopo l'avvio della partita", async () => {
    await avvia();
    host.emit("startGame");
    await ticks();
    (prisma.session.update as any).mockClear();
    host.emit("impostaSchermoIntero", { on: true });
    await ticks();
    expect(prisma.session.update).not.toHaveBeenCalled();
    expect(annunci()).toHaveLength(0);
  });

  it("valori non booleani, null e non oggetti: ignorati senza errori", async () => {
    await avvia();
    expect(() => {
      host.emit("impostaSchermoIntero", { on: "true" });
      host.emit("impostaSchermoIntero", { on: 1 });
      host.emit("impostaSchermoIntero", null);
      host.emit("impostaSchermoIntero", undefined);
      host.emit("impostaSchermoIntero", "on");
      host.emit("impostaSchermoIntero", 42);
      host.emit("impostaSchermoIntero");
    }).not.toThrow();
    await ticks();
    expect(prisma.session.update).not.toHaveBeenCalled();
    expect(annunci()).toHaveLength(0);
  });

  it("riuscito: salvato, annunciato alla stanza dei giocatori, visto da chi entra dopo", async () => {
    await avvia();
    host.emit("impostaSchermoIntero", { on: true });
    await ticks();
    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: sessionId },
      data: { schermoIntero: true },
    });
    expect(annunci()).toEqual([
      { room: `session:${sessionId}`, event: "schermoIntero", payload: { on: true } },
    ]);
    expect(alice.emitted).toContainEqual({ event: "schermoIntero", payload: { on: true } });
    expect((await gameStateDiUnNuovo("Bruno")).schermoIntero).toBe(true);
  });

  it("salvataggio fallito: niente annunci, il valore resta quello di prima", async () => {
    await avvia();
    const errore = vi.spyOn(console, "error").mockImplementation(() => {});
    (prisma.session.update as any).mockRejectedValueOnce(new Error("db giù"));
    host.emit("impostaSchermoIntero", { on: true });
    await ticks();
    expect(errore).toHaveBeenCalled();
    errore.mockRestore();
    expect(annunci()).toHaveLength(0);
    expect((await gameStateDiUnNuovo("Bruno")).schermoIntero).toBe(false);
  });

  it("avvio durante il salvataggio: memoria invariata, niente annunci, database rimesso a posto", async () => {
    await avvia();
    let finisci!: (v: unknown) => void;
    (prisma.session.update as any).mockImplementationOnce(
      () => new Promise((r) => { finisci = r; }),
    );
    host.emit("impostaSchermoIntero", { on: true });
    await ticks(1);
    host.emit("startGame");
    await ticks();
    expect(host.emitted.some((e) => e.event === "sessionError")).toBe(false);
    // La partita è partita, poi il salvataggio dell'opzione finisce
    finisci({});
    await ticks();

    expect(annunci()).toHaveLength(0);
    const scritture = (prisma.session.update as any).mock.calls
      .map((c: any[]) => c[0].data)
      .filter((d: any) => "schermoIntero" in d);
    expect(scritture).toEqual([{ schermoIntero: true }, { schermoIntero: false }]);
    // Chi rientra vede ancora il valore di prima
    expect((await gameStateDiUnNuovo("Bruno")).schermoIntero).toBe(false);
  });

  it("sf { ok: false } dal giocatore sul suo socket: l'osservatore lo vede", async () => {
    await avvia();
    const obs = await osservatore();
    expect(ultimaFotografia(obs).giocatori.find((g: any) => g.nome === "Alice").senzaSchermoIntero).toBe(false);
    alice.emit("sf", { ok: false });
    await ticks(1);
    expect(ultimaFotografia(obs).giocatori.find((g: any) => g.nome === "Alice").senzaSchermoIntero).toBe(true);
  });

  it("sf dal docente, dall'osservatore, non booleano o nullo: nulla cambia, nessun errore", async () => {
    await avvia();
    const obs = await osservatore();
    const prima = obs.emitted.length;
    expect(() => {
      host.emit("sf", { ok: false });
      obs.emit("sf", { ok: false });
      alice.emit("sf", { ok: "no" });
      alice.emit("sf", { ok: 0 });
      alice.emit("sf", null);
      alice.emit("sf", undefined);
      alice.emit("sf", "x");
      alice.emit("sf");
    }).not.toThrow();
    await ticks();
    // Nessuna nuova fotografia: nulla è cambiato
    expect(obs.emitted.length).toBe(prima);
    const fotografia = ultimaFotografia(obs);
    expect(fotografia.giocatori.every((g: any) => g.senzaSchermoIntero === false)).toBe(true);
    expect(fotografia.giocatori.map((g: any) => g.nome)).not.toContain("__host__");
  });

  it("sf da un socket non più corrente del giocatore: ignorato", async () => {
    await avvia();
    const token = alice.emitted.find((e) => e.event === "gameState")!.payload.playerToken;
    const nuovo = new FakeSocket(`alice-nuovo-${counter}`);
    io.fireConnection(nuovo);
    nuovo.emit("rejoinSession", { sessionId, playerName: "Alice", playerToken: token });
    await ticks();
    const obs = await osservatore();
    alice.emit("sf", { ok: false });
    await ticks(1);
    expect(ultimaFotografia(obs).giocatori.find((g: any) => g.nome === "Alice").senzaSchermoIntero).toBe(false);
  });
});
