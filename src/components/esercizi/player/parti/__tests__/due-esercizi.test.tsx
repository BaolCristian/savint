import { useState } from "react";
import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { Answer } from "@savint/engine";
import it_ from "@/messages/it.json";
import type { PartePubblica } from "../index";
import { InputSceltaSingola } from "../scelta-singola";
import { InputSceltaMultipla } from "../scelta-multipla";
import { InputGriglia } from "../griglia";

/* Nella prova di verifica tutti gli esercizi sono montati insieme (quelli non
 * correnti sono solo nascosti) e ognuno ha una parte «p0». Se nome e id dei
 * campi dipendono solo dal percorso della parte, due esercizi li hanno
 * uguali: un clic sul testo di una risposta sceglie quella dell'ALTRO
 * esercizio, e i pallini dei due esercizi fanno un gruppo solo. */

const SIMBOLI = ["∈", "∉", "⊂"];

function Singola({ nome, valoreIniziale = null }: { nome: string; valoreIniziale?: Answer | null }) {
  const [valore, setValore] = useState<Answer | null>(valoreIniziale);
  const parte = { path: "p0", type: "1_n_2", promptHtml: "", marks: 1, scelte: SIMBOLI } as PartePubblica;
  return (
    <section aria-label={nome}>
      <InputSceltaSingola parte={parte} valore={valore as Answer} onChange={setValore} disabilitato={false} />
      <output>{String(valore)}</output>
    </section>
  );
}

function Multipla({ nome }: { nome: string }) {
  const [valore, setValore] = useState<Answer>([false, false, false]);
  const parte = { path: "p0", type: "m_n_2", promptHtml: "", marks: 1, scelte: SIMBOLI } as PartePubblica;
  return (
    <section aria-label={nome}>
      <InputSceltaMultipla parte={parte} valore={valore} onChange={setValore} disabilitato={false} />
      <output>{JSON.stringify(valore)}</output>
    </section>
  );
}

describe("due esercizi montati insieme, con la stessa parte p0", () => {
  it("scelta singola: il clic sul testo sceglie nell'esercizio cliccato, non nell'altro", async () => {
    render(<><Singola nome="uno" /><Singola nome="due" /></>);
    const due = within(screen.getByRole("region", { name: "due" }));
    await userEvent.click(due.getByText("∉"));
    expect(due.getByRole("status")).toHaveTextContent("1");
    expect(within(screen.getByRole("region", { name: "uno" })).getByRole("status")).toHaveTextContent("null");
  });

  it("scelta singola: scegliere in un esercizio non toglie il pallino all'altro", async () => {
    render(<><Singola nome="uno" valoreIniziale={0} /><Singola nome="due" /></>);
    const uno = within(screen.getByRole("region", { name: "uno" }));
    const due = within(screen.getByRole("region", { name: "due" }));
    await userEvent.click(due.getAllByRole("radio")[2]);
    expect(uno.getAllByRole("radio")[0]).toBeChecked();
    expect(due.getAllByRole("radio")[2]).toBeChecked();
  });

  it("scelta multipla: il clic sul testo spunta nell'esercizio cliccato", async () => {
    render(<><Multipla nome="uno" /><Multipla nome="due" /></>);
    const due = within(screen.getByRole("region", { name: "due" }));
    await userEvent.click(due.getByText("⊂"));
    expect(due.getByRole("status")).toHaveTextContent("[false,false,true]");
    expect(within(screen.getByRole("region", { name: "uno" })).getByRole("status")).toHaveTextContent("[false,false,false]");
  });

  it("griglia a una risposta per riga: i pallini di due esercizi non fanno un gruppo solo", () => {
    const parte = { path: "p0", type: "m_n_x", promptHtml: "", marks: 1, righe: ["a"], colonne: ["V", "F"], unaPerRiga: true } as PartePubblica;
    render(
      <NextIntlClientProvider locale="it" messages={it_}>
        <InputGriglia parte={parte} valore={[[true, false]]} onChange={() => {}} disabilitato={false} />
        <InputGriglia parte={parte} valore={[[false, true]]} onChange={() => {}} disabilitato={false} />
      </NextIntlClientProvider>,
    );
    const nomi = screen.getAllByRole("radio").map((r) => r.getAttribute("name"));
    expect(nomi[0]).toBe(nomi[1]);
    expect(nomi[2]).toBe(nomi[3]);
    expect(nomi[0]).not.toBe(nomi[2]);
  });
});
