import { beforeEach, describe, expect, it, vi } from "vitest";

// Il controllo del ruolo è quello vero (requireTeacher): si finge solo la
// sessione. Il dominio è finto; la sincronizzazione della verifica e i
// limiti di richieste sono spie, per dire che la rotta non li tocca.
vi.mock("@/lib/auth/config", () => ({ auth: vi.fn() }));
vi.mock("@/lib/esercizi/prova-esempio", () => ({ formularioDiEsempio: vi.fn() }));
vi.mock("@/lib/esercizi/formulari", () => ({ leggiFormulario: vi.fn() }));
vi.mock("@/lib/esercizi/verifiche", () => ({ sincronizzaVerifica: vi.fn() }));
vi.mock("@/lib/rate-limit/db-rate-limit", () => ({ checkRateLimit: vi.fn() }));

import { auth } from "@/lib/auth/config";
import { formularioDiEsempio } from "@/lib/esercizi/prova-esempio";
import { leggiFormulario } from "@/lib/esercizi/formulari";
import { sincronizzaVerifica } from "@/lib/esercizi/verifiche";
import { checkRateLimit } from "@/lib/rate-limit/db-rate-limit";
import { GET } from "@/app/api/esercizi/verifiche/[id]/esempio/formulario/route";

const params = Promise.resolve({ id: "v1" });
const chiedi = () => GET(new Request("http://x/api/esercizi/verifiche/v1/esempio/formulario"), { params });
const sessione = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role } } as never);

beforeEach(() => {
  vi.clearAllMocks();
  sessione("TEACHER");
  vi.mocked(formularioDiEsempio).mockResolvedValue("f.pdf");
  vi.mocked(leggiFormulario).mockResolvedValue({ byte: new Uint8Array([1, 2, 3]), tipo: "application/pdf" } as never);
});

describe("GET /api/esercizi/verifiche/[id]/esempio/formulario", () => {
  it("401 senza sessione, 403 a uno studente: nessuna lettura", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    expect((await chiedi()).status).toBe(401);
    sessione("STUDENT");
    expect((await chiedi()).status).toBe(403);
    expect(formularioDiEsempio).not.toHaveBeenCalled();
  });

  it("il file per il docente con titolo, senza sincronizzare la verifica", async () => {
    const r = await chiedi();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(formularioDiEsempio).toHaveBeenCalledWith("v1", "u1");
    expect(leggiFormulario).toHaveBeenCalledWith("f.pdf");
    expect(sincronizzaVerifica).not.toHaveBeenCalled();
    expect(checkRateLimit).not.toHaveBeenCalled();
  });

  it("404 per chi non può vedere la verifica, o se il file manca", async () => {
    vi.mocked(formularioDiEsempio).mockResolvedValue(null);
    expect((await chiedi()).status).toBe(404);
    expect(leggiFormulario).not.toHaveBeenCalled();
    vi.mocked(formularioDiEsempio).mockResolvedValue("f.pdf");
    vi.mocked(leggiFormulario).mockResolvedValue(null);
    expect((await chiedi()).status).toBe(404);
  });
});
