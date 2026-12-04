import type { RigaPresenza } from "@/lib/live-presenza";

type DatiPresenza = { sessionId: string; questionId: string; playerName: string; count: number; totalMs: number };

/** Scrive le righe con createMany + skipDuplicates. Non lancia mai: un errore va in console.error. */
export async function salvaPresenze(
  db: { playerPresence: { createMany(args: { data: DatiPresenza[]; skipDuplicates: boolean }): Promise<unknown> } },
  sessionId: string,
  questionId: string,
  rows: RigaPresenza[],
): Promise<void> {
  if (rows.length === 0) return;
  try {
    await db.playerPresence.createMany({
      data: rows.map((r) => ({
        sessionId,
        questionId,
        playerName: r.playerName,
        count: r.count,
        totalMs: r.totalMs,
      })),
      skipDuplicates: true,
    });
  } catch (err) {
    console.error("salvaPresenze error:", err);
  }
}
