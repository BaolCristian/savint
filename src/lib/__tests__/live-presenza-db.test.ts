import { describe, it, expect, vi } from "vitest";
import { salvaPresenze } from "../live-presenza-db";

function dbFinto(createMany: (args: { data: unknown[]; skipDuplicates: boolean }) => Promise<unknown>) {
  return { playerPresence: { createMany: vi.fn(createMany) } };
}

describe("salvaPresenze", () => {
  it("scrive tutte le righe in una sola chiamata, con sessione e domanda", async () => {
    const db = dbFinto(async () => ({ count: 2 }));
    await salvaPresenze(db, "s1", "q1", [
      { playerName: "Anna", count: 2, totalMs: 1500 },
      { playerName: "Bruno", count: 1, totalMs: 400 },
    ]);
    expect(db.playerPresence.createMany).toHaveBeenCalledTimes(1);
    expect(db.playerPresence.createMany).toHaveBeenCalledWith({
      data: [
        { sessionId: "s1", questionId: "q1", playerName: "Anna", count: 2, totalMs: 1500 },
        { sessionId: "s1", questionId: "q1", playerName: "Bruno", count: 1, totalMs: 400 },
      ],
      skipDuplicates: true,
    });
  });

  it("senza righe non scrive nulla", async () => {
    const db = dbFinto(async () => ({ count: 0 }));
    await salvaPresenze(db, "s1", "q1", []);
    expect(db.playerPresence.createMany).not.toHaveBeenCalled();
  });

  it("se la scrittura fallisce si risolve comunque", async () => {
    const errore = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = dbFinto(async () => {
      throw new Error("db giù");
    });
    await expect(
      salvaPresenze(db, "s1", "q1", [{ playerName: "Anna", count: 1, totalMs: 10 }]),
    ).resolves.toBeUndefined();
    expect(errore).toHaveBeenCalled();
    errore.mockRestore();
  });
});
