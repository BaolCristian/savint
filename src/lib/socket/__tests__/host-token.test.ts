import { beforeAll, describe, expect, it } from "vitest";
import {
  createHostToken,
  createObserverToken,
  verifyHostToken,
  verifyObserverToken,
} from "../host-token";

describe("gettone dell'osservatore", () => {
  beforeAll(() => {
    process.env.AUTH_SECRET = "x";
  });

  it("il gettone osservatore vale solo per la sua sessione", () => {
    const t = createObserverToken("s1");
    expect(verifyObserverToken("s1", t)).toBe(true);
    expect(verifyObserverToken("s2", t)).toBe(false);
  });

  it("non è intercambiabile con quello del docente", () => {
    expect(verifyObserverToken("s1", createHostToken("s1"))).toBe(false);
    expect(verifyHostToken("s1", createObserverToken("s1"))).toBe(false);
  });

  it.each([undefined, null, "", 42, {}])("rifiuta %p", (v) => {
    expect(verifyObserverToken("s1", v)).toBe(false);
  });
});
