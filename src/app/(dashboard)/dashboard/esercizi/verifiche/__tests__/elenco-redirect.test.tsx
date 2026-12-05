import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

import Page from "../page";

describe("/dashboard/esercizi/verifiche", () => {
  it("porta all'elenco unico, filtrato sulle verifiche", () => {
    expect(() => Page()).toThrow("NEXT_REDIRECT:/dashboard/esercizi/compiti?tipo=verifiche");
  });
});
