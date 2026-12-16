import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import type { GiocatoreOsservato, StatoOsservatore } from "@/lib/live-osservatore";
import type { VoceRegistro } from "../usa-osservatore";

type Ritorno = {
  stato: StatoOsservatore | null;
  collegato: boolean;
  finita: boolean;
  scartoMs: number;
  registro: VoceRegistro[];
};

let simulato: Ritorno;
const refresh = vi.fn();

vi.mock("../usa-osservatore", () => ({
  useOsservatore: () => simulato,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { PannelloDalVivo } from "../pannello-dal-vivo";

const ORA = 1_000_000;

function giocatore(nome: string, extra: Partial<GiocatoreOsservato> = {}): GiocatoreOsservato {
  return {
    nome,
    connesso: true,
    haRisposto: false,
    fuori: null,
    domanda: { count: 0, totalMs: 0 },
    precedenti: { count: 0, totalMs: 0, domande: 0 },
    senzaSchermoIntero: false,
    ...extra,
  };
}

function con(giocatori: GiocatoreOsservato[], extra: Partial<StatoOsservatore> = {}) {
  simulato = {
    stato: {
      fase: "in-question",
      domanda: 4,
      totaleDomande: 12,
      schermoIntero: false,
      oraServer: ORA,
      giocatori,
      ...extra,
    },
    collegato: true,
    finita: false,
    // il browser è allineato all'orologio del server (ora finta: ORA)
    scartoMs: ORA - Date.now(),
    registro: [],
  };
}

function pannello() {
  return render(<PannelloDalVivo sessionId="s1" token="tok" locale="it" />);
}

function sezione(titolo: RegExp) {
  return screen.getByRole("region", { name: titolo });
}

afterEach(() => {
  vi.useRealTimers();
});
beforeEach(() => {
  // Ora ferma: il cronometro non dipende dal tempo che passa nel test
  vi.useFakeTimers();
  vi.setSystemTime(ORA);
  refresh.mockClear();
  simulato = { stato: null, collegato: true, finita: false, scartoMs: 0, registro: [] };
});

describe("PannelloDalVivo", () => {
  it("stato null → in attesa", () => {
    pannello();
    expect(screen.getByText("In attesa che il quiz venga aperto")).toBeTruthy();
  });

  it("intestazione: domanda e risposte", () => {
    con([giocatore("Anna", { haRisposto: true }), giocatore("Bruno")]);
    pannello();
    expect(screen.getByText(/In diretta/)).toBeTruthy();
    expect(screen.getByText(/Domanda 4 di 12/)).toBeTruthy();
    expect(screen.getByText(/hanno risposto 1\/2/)).toBeTruthy();
  });

  it("fuori contato → sotto «Fuori adesso (1)» col cronometro a 0:07", () => {
    con([
      giocatore("Rossi", {
        fuori: { da: ORA - 7000, motivo: "scheda", contata: true },
        domanda: { count: 1, totalMs: 0 },
      }),
      giocatore("Verdi"),
    ]);
    pannello();
    const fuori = sezione(/Fuori adesso \(1\)/);
    expect(within(fuori).getByText("Rossi")).toBeTruthy();
    const orologio = within(fuori).getByText("fuori da 0:07");
    // il cronometro non viene annunciato a ogni secondo: nessuna regione viva
    // lo contiene; quella che c'è dice solo numero e nomi
    expect(orologio.closest("[aria-live]")).toBeNull();
    const viva = document.querySelector("[aria-live='polite']")!;
    expect(viva.textContent).toBe("Fuori adesso (1): Rossi");
    expect(within(fuori).getByText(/ha cambiato scheda/)).toBeTruthy();
    expect(within(fuori).getByText("1ª volta · 1 dom.")).toBeTruthy();
    expect(within(fuori).queryByText("Verdi")).toBeNull();
    expect(within(sezione(/In classe \(1\)/)).getByText("Verdi")).toBeTruthy();
  });

  it("scheda rossa: volte e domande distinte dal totale", () => {
    con([
      giocatore("Rossi", {
        fuori: { da: ORA - 1000, motivo: "scheda", contata: true },
        domanda: { count: 1, totalMs: 0 },
        precedenti: { count: 2, totalMs: 5000, domande: 2 },
      }),
    ]);
    pannello();
    expect(within(sezione(/Fuori adesso/)).getByText("3ª volta · 3 dom.")).toBeTruthy();
  });

  it("cronometro giusto subito, anche se il pannello era montato da tempo senza nessuno fuori", () => {
    con([giocatore("Rossi")]);
    const { rerender } = pannello();
    vi.setSystemTime(ORA + 120_000);
    // nuova fotografia: Rossi è fuori da 90 s (orologio del server allineato)
    con([giocatore("Rossi", { fuori: { da: ORA + 30_000, motivo: "scheda", contata: true } })], {
      oraServer: ORA + 120_000,
    });
    simulato.scartoMs = 0;
    rerender(<PannelloDalVivo sessionId="s1" token="tok" locale="it" />);
    expect(within(sezione(/Fuori adesso/)).getByText("fuori da 1:30")).toBeTruthy();
  });

  it("il cronometro avanza ogni secondo; nessuno fuori: la regione viva lo dice", () => {
    con([giocatore("Rossi", { fuori: { da: ORA - 7000, motivo: "scheda", contata: true } })]);
    pannello();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(within(sezione(/Fuori adesso/)).getByText("fuori da 0:10")).toBeTruthy();

    con([giocatore("Rossi")]);
    cleanup();
    pannello();
    expect(document.querySelector("[aria-live='polite']")!.textContent).toBe("Nessuno è fuori");
  });

  it("orologi sfasati: da nel futuro → 0:00, mai negativo", () => {
    con([giocatore("Rossi", { fuori: { da: ORA + 5000, motivo: "focus", contata: true } })]);
    pannello();
    expect(within(sezione(/Fuori adesso/)).getByText("fuori da 0:00")).toBeTruthy();
  });

  it("due fuori: prima quello fuori da più tempo", () => {
    con([
      giocatore("Anna", { fuori: { da: ORA - 2000, motivo: "scheda", contata: true } }),
      giocatore("Bruno", { fuori: { da: ORA - 9000, motivo: "scheda", contata: true } }),
    ]);
    pannello();
    const testo = sezione(/Fuori adesso \(2\)/).textContent ?? "";
    expect(testo.indexOf("Bruno")).toBeLessThan(testo.indexOf("Anna"));
  });

  it("fuori non contato → in classe con «ha già risposto»", () => {
    con([giocatore("Anna", { haRisposto: true, fuori: { da: ORA - 3000, motivo: "scheda", contata: false } })]);
    pannello();
    expect(within(sezione(/Fuori adesso \(0\)/)).queryByText("Anna")).toBeNull();
    const classe = sezione(/In classe \(1\)/);
    expect(within(classe).getByText("Anna")).toBeTruthy();
    expect(within(classe).getByText(/ha già risposto/)).toBeTruthy();
  });

  it("totale oltre soglia → ⚠ accanto al nome", () => {
    con([
      giocatore("Anna", { precedenti: { count: 5, totalMs: 600_000, domande: 5 } }),
      giocatore("Bruno"),
    ]);
    pannello();
    const classe = sezione(/In classe/);
    expect(within(classe).getAllByText("⚠")).toHaveLength(1);
    const anna = within(classe).getByText("Anna").closest("li");
    expect(anna?.textContent).toContain("⚠");
  });

  it("scollegato e senza schermo intero", () => {
    con(
      [giocatore("Anna", { connesso: false }), giocatore("Bruno", { senzaSchermoIntero: true })],
      { schermoIntero: true },
    );
    pannello();
    const classe = sezione(/In classe/);
    expect(within(classe).getByText(/scollegato/)).toBeTruthy();
    expect(within(classe).getByText(/senza schermo intero/)).toBeTruthy();
  });

  it("senza schermo intero non mostrato se l'opzione è spenta", () => {
    con([giocatore("Bruno", { senzaSchermoIntero: true })], { schermoIntero: false });
    pannello();
    expect(screen.queryByText(/senza schermo intero/)).toBeNull();
  });

  it("collegamento perso → striscia", () => {
    con([giocatore("Anna")]);
    simulato.collegato = false;
    pannello();
    expect(screen.getByText("Collegamento perso, riprovo…")).toBeTruthy();
  });

  it("finita invariata tra i rendering → router.refresh() una volta", () => {
    simulato.finita = true;
    const { rerender } = pannello();
    rerender(<PannelloDalVivo sessionId="s1" token="tok" locale="it" />);
    rerender(<PannelloDalVivo sessionId="s1" token="tok" locale="it" />);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("finita falso→vero→falso→vero → router.refresh() due volte", () => {
    const { rerender } = pannello();
    const di_nuovo = () => rerender(<PannelloDalVivo sessionId="s1" token="tok" locale="it" />);
    simulato = { ...simulato, finita: true };
    di_nuovo();
    simulato = { ...simulato, finita: false };
    di_nuovo();
    simulato = { ...simulato, finita: true };
    di_nuovo();
    di_nuovo();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("un nome con markup compare come testo", () => {
    con([giocatore("<b>x</b>")]);
    pannello();
    expect(screen.getByText("<b>x</b>")).toBeTruthy();
    expect(document.querySelector("b")).toBeNull();
  });

  it("ultimi eventi", () => {
    con([giocatore("Anna")]);
    simulato.registro = [
      { at: ORA, nome: "Anna", tipo: "rientro", durataMs: 6000 },
      { at: ORA - 6000, nome: "Anna", tipo: "uscita", motivo: "scheda" },
    ];
    pannello();
    const eventi = sezione(/Ultimi eventi/);
    expect(within(eventi).getByText(/Anna è rientrato dopo 6 s/)).toBeTruthy();
    expect(within(eventi).getByText(/Anna è uscito/)).toBeTruthy();
    expect(within(eventi).getAllByText(/^\d\d:\d\d:\d\d$/)).toHaveLength(2);
  });
});
