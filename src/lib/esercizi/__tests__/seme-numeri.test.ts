import { describe, it, expect } from "vitest";
import { semeNumeriUguali } from "../seme-numeri";

describe("semeNumeriUguali", () => {
  it("unisce il seme del compito e la versione: stessa versione ⇒ stessi numeri per tutti", () => {
    expect(semeNumeriUguali("abc", "v1")).toBe("abc:numeri:v1");
    expect(semeNumeriUguali("abc", "v2")).not.toBe(semeNumeriUguali("abc", "v1"));
  });
});
