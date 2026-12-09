import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: vi.fn(() => (chiave: string, valori?: Record<string, unknown>) =>
    valori ? `${chiave}:${JSON.stringify(valori)}` : chiave),
  useLocale: () => "it",
}));

import { loadQuestion, type NumbasQuestionJSON } from "@savint/engine";
import { VerificaStampabile } from "../verifica-stampabile";
import { ContenutoHtml } from "@/components/esercizi/player/contenuto-html";
import { costruisciParte } from "@/components/esercizi/player/risposta-attesa";
import { opzioniMotore } from "@/lib/esercizi/opzioni-motore";
import { contenutoPerVerifica } from "@/lib/esercizi/verifica-regole";

// "Sconti successivi": una scelta singola e una risposta numerica.
const { question } = JSON.parse(
  readFileSync(path.join(process.cwd(), "content/esercizi/16-sconti-successivi.json"), "utf8"),
) as { question: unknown };
const esercizi = [{ titolo: "Sconti successivi", content: question }];
const fogli = [
  { etichetta: "A", nominativo: false, seme: "c1:A" },
  { etichetta: "B", nominativo: false, seme: "c1:B" },
];

function testoDelFoglio(contenitore: HTMLElement, indice: number) {
  const foglio = contenitore.querySelectorAll("section.foglio")[indice] as HTMLElement;
  return foglio.textContent ?? "";
}

describe("VerificaStampabile", () => {
  it("stampa un foglio per versione, con numeri diversi e lo spazio per le risposte", () => {
    const { container } = render(
      <VerificaStampabile titolo="Verifica" classe="1A" esercizi={esercizi} fogli={fogli} conSoluzioni={false} locale="it" />,
    );
    const a = testoDelFoglio(container, 0);
    const b = testoDelFoglio(container, 1);
    expect(a).toContain('versione:{"lettera":"A"}');
    expect(b).toContain('versione:{"lettera":"B"}');
    expect(a.replace('"A"', "")).not.toBe(b.replace('"B"', ""));
    expect(a).toContain("risposta");
    expect(a).toMatch(/A\).*B\)/);
    expect(screen.queryByText("soluzioniTitolo")).not.toBeInTheDocument();
  });

  it("ristampando dà gli stessi fogli", () => {
    const props = { titolo: "Verifica", classe: "1A", esercizi, fogli, conSoluzioni: true, locale: "it" as const };
    const primo = render(<VerificaStampabile {...props} />).container.innerHTML;
    const secondo = render(<VerificaStampabile {...props} />).container.innerHTML;
    expect(secondo).toBe(primo);
  });

  it("aggiunge le soluzioni di ogni versione, con lo svolgimento", () => {
    render(<VerificaStampabile titolo="Verifica" classe="1A" esercizi={esercizi} fogli={fogli} conSoluzioni locale="it" />);
    const soluzioni = screen.getByText("soluzioniTitolo").closest("section")!;
    expect(within(soluzioni).getAllByText(/svolgimento/)).toHaveLength(2);
  });

  it("segnala un esercizio che il motore non riesce a caricare, senza fermare gli altri", () => {
    render(
      <VerificaStampabile
        titolo="Verifica"
        classe="1A"
        esercizi={[{ titolo: "Rotto", content: { parts: "no" } }, ...esercizi]}
        fogli={[fogli[0]]}
        conSoluzioni={false}
        locale="it"
      />,
    );
    expect(screen.getByText("nonStampabile")).toBeInTheDocument();
    expect(screen.getByText(/Sconti successivi/)).toBeInTheDocument();
  });

  it("modo STUDENTE: ogni foglio stampa i SUOI esercizi, non quelli comuni", () => {
    const { container } = render(
      <VerificaStampabile
        titolo="Verifica"
        classe="1A"
        esercizi={[]}
        fogli={[
          { etichetta: "Anna", nominativo: true, seme: "c1:s1", esercizi },
          { etichetta: "Marco", nominativo: true, seme: "c1:s2", esercizi: [{ titolo: "Rotto", content: { parts: "no" } }] },
        ]}
        conSoluzioni={false}
        locale="it"
      />,
    );
    expect(testoDelFoglio(container, 0)).toContain("Sconti successivi");
    expect(testoDelFoglio(container, 0)).not.toContain("Rotto");
    expect(testoDelFoglio(container, 1)).toContain("Rotto");
    expect(testoDelFoglio(container, 1)).not.toContain("Sconti successivi");
  });

  it("esercitazione: un foglio senza versione, con la classe da scrivere a mano", () => {
    const { container } = render(
      <VerificaStampabile
        titolo="Numeri"
        classe=""
        esercizi={esercizi}
        fogli={[{ etichetta: "", nominativo: false, seme: "esercitazione:argomento:numeri:" }]}
        conSoluzioni
        locale="it"
      />,
    );
    expect(container.querySelectorAll("section.foglio")).toHaveLength(1);
    const foglio = testoDelFoglio(container, 0);
    expect(foglio).not.toContain("versione");
    expect(foglio).toContain('classe:{"classe":"________"}');
    const soluzioni = screen.getByText("soluzioniTitolo").closest("section")!;
    expect(within(soluzioni).queryByText(/versione/)).not.toBeInTheDocument();
  });

  it("solo le soluzioni: niente fogli per gli studenti, gli stessi numeri del foglio", () => {
    const foglio = { etichetta: "", nominativo: false, seme: "esercitazione:raccolta:r1" };
    const conFogli = render(<VerificaStampabile titolo="R" classe="" esercizi={esercizi} fogli={[foglio]} conSoluzioni locale="it" />);
    const attese = conFogli.getByText("soluzioniTitolo").closest("section")!.innerHTML;
    conFogli.unmount();
    const { container } = render(
      <VerificaStampabile titolo="R" classe="" esercizi={esercizi} fogli={[foglio]} conSoluzioni={false} soloSoluzioni locale="it" />,
    );
    expect(container.querySelectorAll("section.foglio")).toHaveLength(0);
    expect(screen.getByText("soluzioniTitolo").closest("section")!.innerHTML).toBe(attese);
  });

  it("verifica: col seme del tentativo stampa gli stessi numeri e lo stesso ordine delle risposte del player", () => {
    // Come la domanda arriva allo studente in `entraNellaProva`: contenuto
    // senza aiuti, caricato dal player col seme del tentativo così com'è.
    const comeNelPlayer = (seed: string) => {
      const q = loadQuestion(contenutoPerVerifica(question) as NumbasQuestionJSON, { seed, ...opzioniMotore("it") });
      const scelta = costruisciParte(q.parts[0]!);
      const html = (h: string) => render(<div><ContenutoHtml html={h} /></div>).container.firstElementChild!.innerHTML;
      return { testo: html(q.statementHtml), scelte: (scelta.ordine ?? []).map((i) => html(scelta.scelte![i]!)) };
    };
    const stampato = (seme: string, semeFoglio: string) => {
      const { container } = render(
        <VerificaStampabile
          titolo="Verifica"
          classe="1A"
          esercizi={[]}
          fogli={[{ etichetta: "Anna", nominativo: true, seme: semeFoglio, esercizi: [{ ...esercizi[0]!, seme }] }]}
          conSoluzioni={false}
          locale="it"
        />,
      );
      return container.querySelector("section.foglio")!.innerHTML;
    };

    const semi = ["9f1c2e4a-tentativo-uno", "4b7d0c3e-tentativo-due"];
    const attesi = semi.map(comeNelPlayer);
    expect(attesi[0]!.testo).not.toBe(attesi[1]!.testo);
    semi.forEach((seme, k) => {
      const foglio = stampato(seme, `c1:s${k}`);
      expect(foglio).toContain(attesi[k]!.testo);
      const posizioni = attesi[k]!.scelte.map((h) => foglio.indexOf(h));
      expect(posizioni.every((p) => p >= 0)).toBe(true);
      expect([...posizioni].sort((a, b) => a - b)).toEqual(posizioni);
      // Il seme del foglio non conta: vince quello dell'esercizio.
      expect(stampato(seme, "altro:foglio")).toBe(foglio);
    });
  });

  it("verifica: i punti dell'esercizio accanto al titolo, non quelli del motore accanto alle parti", () => {
    const { container } = render(
      <VerificaStampabile
        titolo="Verifica"
        classe="1A"
        esercizi={[]}
        fogli={[{ etichetta: "Anna", nominativo: true, seme: "c1:s1", esercizi: [{ ...esercizi[0]!, seme: "t1", punti: 2.5 }] }]}
        conSoluzioni
        locale="it"
      />,
    );
    const foglio = testoDelFoglio(container, 0);
    expect(foglio).toContain('puntiEsercizio:{"n":2.5,"punti":"2,5"}');
    expect(foglio).not.toContain("punti:");
    const soluzioni = screen.getByText("soluzioniTitolo").closest("section")!;
    expect(soluzioni.textContent).not.toMatch(/punti/i);
  });

  it("compito: senza punti dell'esercizio restano quelli del motore accanto alle parti", () => {
    const { container } = render(
      <VerificaStampabile titolo="Verifica" classe="1A" esercizi={esercizi} fogli={[fogli[0]!]} conSoluzioni={false} locale="it" />,
    );
    const foglio = testoDelFoglio(container, 0);
    expect(foglio).toContain('punti:{"n":2}');
    expect(foglio).not.toContain("puntiEsercizio");
  });
});
