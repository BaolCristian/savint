import { beforeEach, describe, expect, it, vi } from "vitest";

// Il controllo del ruolo è quello vero (requireTeacher): si finge solo la
// sessione. Il dominio è finto: qui ruolo, parametri ed esiti.
vi.mock("@/lib/auth/config", () => ({ auth: vi.fn() }));
vi.mock("@/lib/esercizi/prova-esempio", () => ({ contenutiOriginaliEsempio: vi.fn() }));

import { auth } from "@/lib/auth/config";
import { contenutiOriginaliEsempio } from "@/lib/esercizi/prova-esempio";
import { GET } from "@/app/api/esercizi/verifiche/[id]/esempio/route";

const params = Promise.resolve({ id: "v1" });
const URL_BASE = "http://x/api/esercizi/verifiche/v1/esempio";
const chiedi = (query: string) => GET(new Request(`${URL_BASE}${query}`), { params });
const sessione = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role } } as never);

beforeEach(() => {
  vi.clearAllMocks();
  sessione("TEACHER");
  vi.mocked(contenutiOriginaliEsempio).mockResolvedValue({ a: { name: "A" }, b: { name: "B" } });
});

describe("GET /api/esercizi/verifiche/[id]/esempio", () => {
  it("401 senza sessione, 403 a uno studente: nessuna lettura", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    expect((await chiedi("?versione=a")).status).toBe(401);
    sessione("STUDENT");
    expect((await chiedi("?versione=a")).status).toBe(403);
    expect(contenutiOriginaliEsempio).not.toHaveBeenCalled();
  });

  it("i contenuti originali delle versioni chieste, per il docente", async () => {
    const r = await chiedi("?versione=a&versione=b");
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await r.json()).toEqual({ contenuti: { a: { name: "A" }, b: { name: "B" } } });
    expect(contenutiOriginaliEsempio).toHaveBeenCalledWith("v1", "u1", ["a", "b"]);
  });

  it("404 per un docente che non può vedere la verifica (o versioni non sue)", async () => {
    vi.mocked(contenutiOriginaliEsempio).mockResolvedValue(null);
    const r = await chiedi("?versione=a");
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: "non_trovata" });
  });

  it("400 senza versioni o con troppe", async () => {
    expect((await chiedi("")).status).toBe(400);
    expect((await chiedi(`?${Array.from({ length: 201 }, (_, i) => `versione=x${i}`).join("&")}`)).status).toBe(400);
    expect(contenutiOriginaliEsempio).not.toHaveBeenCalled();
  });
});
