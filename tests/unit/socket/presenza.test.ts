/* eslint-disable @typescript-eslint/no-explicit-any -- mock del socket e di Prisma, come negli altri test di questa cartella */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { EventEmitter } from "node:events";

// Collegamento del segnale "ps" lato server: registro per domanda, salvataggio
// a fine domanda, riconnessioni e fine partita durante una domanda aperta.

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
import { createHostToken } from "@/lib/socket/host-token";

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
  ].includes(event);
}

class FakeIO {
  sockets = { sockets: new Map<string, FakeSocket>() };
  roomEmits: { room: string; event: string; payload: any }[] = [];
  private connectionHandlers: any[] = [];
  to(room: string) {
    return {
      emit: (event: string, payload: any) => {
        this.roomEmits.push({ room, event, payload });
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
let now = 1_000_000;

describe("presenza: collegamento del segnale ps nel server", () => {
  let io: FakeIO;
  let sessionId: string;
  let pin: string;
  let host: FakeSocket;
  let alice: FakeSocket;
  let aliceToken: string;

  async function avvia(isTest = false) {
    counter += 1;
    sessionId = `presenza-${counter}`;
    pin = `pin-presenza-${counter}`;
    io = new FakeIO();
    host = new FakeSocket(`host-${counter}`);
    alice = new FakeSocket(`alice-${counter}`);
    setupSocketHandlers(io as any);
    io.fireConnection(host);
    io.fireConnection(alice);

    (prisma.session.findUnique as any).mockResolvedValue({
      id: sessionId,
      pin,
      status: "IN_PROGRESS",
      isTest,
      quiz: { questions: [QUESTION] },
    });
    for (const [s, name] of [[host, "__host__"], [alice, "Alice"]] as const) {
      s.emit("joinSession", { pin, playerName: name, hostToken: createHostToken(sessionId) });
      await ticks(2);
    }
    aliceToken = alice.emitted.find((e) => e.event === "gameState")!.payload.playerToken;
    (prisma.session.update as any).mockResolvedValue({});
    host.emit("startGame");
    await ticks(2);
  }

  function righeSalvate() {
    const calls = (prisma.playerPresence.createMany as any).mock.calls;
    return calls.flatMap((c: any[]) => c[0].data);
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

  it("1. ps off durante la domanda, poi showResults: una riga salvata", async () => {
    await avvia();
    alice.emit("ps", { on: false });
    now += 5_000;
    host.emit("showResults");
    await ticks();

    expect(prisma.playerPresence.createMany).toHaveBeenCalledTimes(1);
    const rows = righeSalvate();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ sessionId, questionId: "q1", playerName: "Alice", count: 1 });
    expect(rows[0].totalMs).toBeGreaterThan(0);
    expect(rows[0].totalMs).toBe(5_000);
  });

  it("2. in una sessione di prova non si salva nulla", async () => {
    await avvia(true);
    alice.emit("ps", { on: false });
    now += 5_000;
    host.emit("showResults");
    await ticks();
    expect(prisma.playerPresence.createMany).not.toHaveBeenCalled();
  });

  it("3. ps off dal socket del docente: nessuna riga", async () => {
    await avvia();
    host.emit("ps", { on: false });
    now += 5_000;
    host.emit("showResults");
    await ticks();
    expect(righeSalvate()).toHaveLength(0);
  });

  it("4. ps off dopo aver risposto: nessuna riga", async () => {
    await avvia();
    alice.emit("submitAnswer", { value: [0] });
    await ticks();
    alice.emit("ps", { on: false });
    now += 5_000;
    host.emit("showResults");
    await ticks();
    expect(righeSalvate()).toHaveLength(0);
  });

  it("5. rientro con rejoinSession: conta solo il tempo prima del rientro", async () => {
    await avvia();
    alice.emit("ps", { on: false });
    now += 3_000;
    const nuovo = new FakeSocket(`alice-nuovo-${counter}`);
    io.fireConnection(nuovo);
    nuovo.emit("rejoinSession", { sessionId, playerName: "Alice", playerToken: aliceToken });
    await ticks();
    expect(nuovo.emitted.map((e) => e.event)).toContain("rejoinSuccess");
    now += 15_000;
    host.emit("showResults");
    await ticks();

    const rows = righeSalvate();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ playerName: "Alice", count: 1, totalMs: 3_000 });
  });

  it("5b. rientro con joinSession e token: conta solo il tempo prima del rientro", async () => {
    await avvia();
    alice.emit("ps", { on: false });
    now += 4_000;
    const nuovo = new FakeSocket(`alice-join-${counter}`);
    io.fireConnection(nuovo);
    nuovo.emit("joinSession", { pin, playerName: "Alice", playerToken: aliceToken });
    await ticks();
    now += 15_000;
    host.emit("showResults");
    await ticks();

    const rows = righeSalvate();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ playerName: "Alice", count: 1, totalMs: 4_000 });
  });

  it("6. endGame durante la domanda: la riga si salva", async () => {
    await avvia();
    alice.emit("ps", { on: false });
    now += 6_000;
    host.emit("endGame");
    await ticks();

    const rows = righeSalvate();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ questionId: "q1", playerName: "Alice", count: 1, totalMs: 6_000 });
  });

  it("6b. endGame dopo showResults: nessun secondo salvataggio", async () => {
    await avvia();
    alice.emit("ps", { on: false });
    now += 6_000;
    host.emit("showResults");
    await ticks();
    host.emit("endGame");
    await ticks();
    expect(prisma.playerPresence.createMany).toHaveBeenCalledTimes(1);
  });

  it("7. payload malformati: nessun errore, nessuna riga", async () => {
    await avvia();
    expect(() => {
      alice.emit("ps", undefined);
      alice.emit("ps", null);
      alice.emit("ps", { on: "x" });
      alice.emit("ps");
    }).not.toThrow();
    now += 5_000;
    host.emit("showResults");
    await ticks();
    expect(righeSalvate()).toHaveLength(0);
  });

  it("M-1. un socket non più corrente del giocatore non apre intervalli", async () => {
    await avvia();
    const nuovo = new FakeSocket(`alice-nuovo-${counter}`);
    io.fireConnection(nuovo);
    nuovo.emit("rejoinSession", { sessionId, playerName: "Alice", playerToken: aliceToken });
    await ticks();
    // Il vecchio socket, ormai sostituito, manda ancora il segnale
    alice.emit("ps", { on: false });
    now += 5_000;
    host.emit("showResults");
    await ticks();
    expect(righeSalvate()).toHaveLength(0);
  });
});
