import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiChiave } from "@/lib/auth/google-groups";

const cartella = mkdtempSync(path.join(tmpdir(), "savint-sa-"));
function file(nome: string, contenuto: unknown): string {
  const p = path.join(cartella, nome);
  writeFileSync(p, JSON.stringify(contenuto));
  return p;
}

describe("leggiChiave", () => {
  it("dà email e chiave del service account, che il client usa come emittente", () => {
    const p = file("ok.json", { type: "service_account", client_email: "sa@p.iam.gserviceaccount.com", private_key: "PEM" });
    expect(leggiChiave(p)).toEqual({ email: "sa@p.iam.gserviceaccount.com", key: "PEM" });
  });

  it("rifiuta un JSON che non è una chiave di account di servizio", () => {
    // Es. il google-services.json di Firebase, che sta spesso nella stessa cartella.
    expect(() => leggiChiave(file("no.json", { project_info: {} }))).toThrow(/client_email e private_key/);
  });
});
