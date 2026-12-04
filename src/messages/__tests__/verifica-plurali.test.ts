import { describe, it, expect } from "vitest";
import { createTranslator } from "next-intl";
import itMessages from "@/messages/it.json";
import enMessages from "@/messages/en.json";

/** La domanda alla consegna della verifica: con una sola parte vuota il
 * singolare («C'è 1 parte»), non «Ci sono 1 parti». */
describe("esercizi.provaStudente.consegnaDomanda", () => {
  const it_ = createTranslator({ locale: "it", messages: itMessages, namespace: "esercizi.provaStudente" });
  const en = createTranslator({ locale: "en", messages: enMessages, namespace: "esercizi.provaStudente" });

  it("in italiano usa il singolare per una parte e il plurale per più parti", () => {
    expect(it_("consegnaDomanda", { n: 1 })).toBe("C'è 1 parte senza risposta. Consegnare?");
    expect(it_("consegnaDomanda", { n: 3 })).toBe("Ci sono 3 parti senza risposta. Consegnare?");
  });

  it("in inglese lo stesso", () => {
    expect(en("consegnaDomanda", { n: 1 })).toBe("There is 1 part without an answer. Hand in?");
    expect(en("consegnaDomanda", { n: 3 })).toBe("There are 3 parts without an answer. Hand in?");
  });
});
