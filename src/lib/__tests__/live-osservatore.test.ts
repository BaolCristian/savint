import { describe, it, expect } from "vitest";
import {
  accumula,
  accumulaDomanda,
  fotografia,
  applica,
  totale,
  motivoDa,
  type Cumulato,
  type GiocatoreOsservato,
  type StatoOsservatore,
} from "../live-osservatore";
import type { RegistroPresenze } from "../live-presenza";

function profondoCongelato<T>(o: T): T {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) profondoCongelato(v);
    Object.freeze(o);
  }
  return o;
}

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

function stato(...giocatori: GiocatoreOsservato[]): StatoOsservatore {
  return {
    fase: "in-question",
    domanda: 1,
    totaleDomande: 5,
    schermoIntero: false,
    oraServer: 0,
    giocatori,
  };
}

const base = {
  fase: "in-question" as const,
  indiceDomanda: 0,
  totaleDomande: 5,
  schermoIntero: false,
  ora: 5000,
  giocatori: [] as { nome: string; connesso: boolean; senzaSchermoIntero: boolean }[],
  risposte: new Set<string>(),
  registro: new Map() as RegistroPresenze,
  fuori: new Map(),
  precedenti: new Map<string, Cumulato>(),
};

describe("accumula", () => {
  it("somma due domande dello stesso nome e ignora le righe con count 0", () => {
    const prec = new Map<string, Cumulato>();
    accumula(prec, [
      { playerName: "Ada", count: 2, totalMs: 3000 },
      { playerName: "Bruno", count: 0, totalMs: 0 },
    ]);
    accumula(prec, [{ playerName: "Ada", count: 1, totalMs: 500 }]);
    expect(prec.get("Ada")).toEqual({ count: 3, totalMs: 3500, domande: 2 });
    expect(prec.has("Bruno")).toBe(false);
  });
});

describe("accumulaDomanda", () => {
  it("somma una domanda una volta sola anche se chiusa due volte", () => {
    const prec = new Map<string, Cumulato>();
    const righe = [{ playerName: "Ada", count: 2, totalMs: 3000 }];
    let ultima = accumulaDomanda(prec, righe, 0, -1);
    expect(ultima).toBe(0);
    ultima = accumulaDomanda(prec, righe, 0, ultima);
    expect(ultima).toBe(0);
    expect(prec.get("Ada")).toEqual({ count: 2, totalMs: 3000, domande: 1 });
    ultima = accumulaDomanda(prec, [{ playerName: "Ada", count: 1, totalMs: 500 }], 1, ultima);
    expect(ultima).toBe(1);
    expect(prec.get("Ada")).toEqual({ count: 3, totalMs: 3500, domande: 2 });
  });
});

describe("fotografia", () => {
  it("esclude __host__, numera la domanda, zeri per gli assenti, ordine alfabetico", () => {
    const f = fotografia({
      ...base,
      giocatori: [
        { nome: "Zoe", connesso: true, senzaSchermoIntero: false },
        { nome: "__host__", connesso: true, senzaSchermoIntero: false },
        { nome: "Ada", connesso: true, senzaSchermoIntero: true },
      ],
      indiceDomanda: 2,
    });
    expect(f.giocatori.map((g) => g.nome)).toEqual(["Ada", "Zoe"]);
    expect(f.domanda).toBe(3);
    expect(f.oraServer).toBe(5000);
    expect(f.giocatori[0]).toEqual({
      nome: "Ada",
      connesso: true,
      haRisposto: false,
      fuori: null,
      domanda: { count: 0, totalMs: 0 },
      precedenti: { count: 0, totalMs: 0, domande: 0 },
      senzaSchermoIntero: true,
    });
    expect(fotografia({ ...base, fase: "lobby", indiceDomanda: 4 }).domanda).toBe(0);
  });

  it("un giocatore non connesso ha sempre fuori null", () => {
    const f = fotografia({
      ...base,
      giocatori: [{ nome: "Ada", connesso: false, senzaSchermoIntero: false }],
      fuori: new Map([["Ada", { da: 100, motivo: "scheda" as const, contata: true }]]),
    });
    expect(f.giocatori[0].fuori).toBeNull();
  });

  it("riporta registro, risposte, fuori e precedenti", () => {
    const f = fotografia({
      ...base,
      giocatori: [{ nome: "Ada", connesso: true, senzaSchermoIntero: false }],
      risposte: new Set(["Ada"]),
      registro: new Map([["Ada", { count: 2, totalMs: 900, awaySince: 100 }]]),
      fuori: new Map([["Ada", { da: 100, motivo: "focus" as const, contata: true }]]),
      precedenti: new Map([["Ada", { count: 1, totalMs: 10, domande: 1 }]]),
    });
    expect(f.giocatori[0]).toMatchObject({
      haRisposto: true,
      fuori: { da: 100, motivo: "focus", contata: true },
      domanda: { count: 2, totalMs: 900 },
      precedenti: { count: 1, totalMs: 10, domande: 1 },
    });
  });

  it("fuori dalla domanda ignora il registro (già sommato nei precedenti)", () => {
    for (const fase of ["lobby", "between-questions", "ended"] as const) {
      const f = fotografia({
        ...base,
        fase,
        giocatori: [{ nome: "Ada", connesso: true, senzaSchermoIntero: false }],
        registro: new Map([["Ada", { count: 2, totalMs: 900, awaySince: null }]]),
        precedenti: new Map([["Ada", { count: 2, totalMs: 900, domande: 1 }]]),
      });
      expect(f.giocatori[0].domanda).toEqual({ count: 0, totalMs: 0 });
      expect(f.giocatori[0].precedenti).toEqual({ count: 2, totalMs: 900, domande: 1 });
    }
  });
});

describe("applica", () => {
  it("uscita contata: fuori valorizzato e count +1", () => {
    const s = applica(stato(giocatore("Ada")), { tipo: "uscita", nome: "Ada", at: 1000, motivo: "scheda", contata: true });
    expect(s.giocatori[0].fuori).toEqual({ da: 1000, motivo: "scheda", contata: true });
    expect(s.giocatori[0].domanda.count).toBe(1);
  });

  it("uscita non contata: fuori valorizzato, count invariato", () => {
    const s = applica(stato(giocatore("Ada")), { tipo: "uscita", nome: "Ada", at: 1000, motivo: "schermo", contata: false });
    expect(s.giocatori[0].fuori).toEqual({ da: 1000, motivo: "schermo", contata: false });
    expect(s.giocatori[0].domanda.count).toBe(0);
  });

  it("rientro dopo uscita contata: fuori null e totalMs aumenta", () => {
    const fuori = stato(giocatore("Ada", { fuori: { da: 1000, motivo: "scheda", contata: true }, domanda: { count: 1, totalMs: 500 } }));
    const s = applica(fuori, { tipo: "rientro", nome: "Ada", at: 7000 });
    expect(s.giocatori[0].fuori).toBeNull();
    expect(s.giocatori[0].domanda).toEqual({ count: 1, totalMs: 6500 });
  });

  it("rientro dopo uscita non contata: totalMs invariato", () => {
    const fuori = stato(giocatore("Ada", { fuori: { da: 1000, motivo: "scheda", contata: false } }));
    const s = applica(fuori, { tipo: "rientro", nome: "Ada", at: 7000 });
    expect(s.giocatori[0].fuori).toBeNull();
    expect(s.giocatori[0].domanda.totalMs).toBe(0);
  });

  it("rientro senza uscita o con at precedente a da: mai totalMs negativo", () => {
    const senza = applica(stato(giocatore("Ada")), { tipo: "rientro", nome: "Ada", at: 7000 });
    expect(senza).toEqual(stato(giocatore("Ada")));
    const prima = stato(giocatore("Ada", { fuori: { da: 5000, motivo: "scheda", contata: true }, domanda: { count: 1, totalMs: 100 } }));
    const s = applica(prima, { tipo: "rientro", nome: "Ada", at: 4000 });
    expect(s.giocatori[0].fuori).toBeNull();
    expect(s.giocatori[0].domanda.totalMs).toBe(100);
  });

  it("risposta: haRisposto true e l'uscita contata resta", () => {
    const fuori = stato(giocatore("Ada", { fuori: { da: 1000, motivo: "scheda", contata: true } }));
    const s = applica(fuori, { tipo: "risposta", nome: "Ada" });
    expect(s.giocatori[0].haRisposto).toBe(true);
    expect(s.giocatori[0].fuori).toEqual({ da: 1000, motivo: "scheda", contata: true });
  });

  it("nome sconosciuto: stesso stato", () => {
    const s = stato(giocatore("Ada"));
    expect(applica(s, { tipo: "risposta", nome: "Zeno" })).toBe(s);
    expect(applica(s, { tipo: "rientro", nome: "Zeno", at: 1 })).toBe(s);
  });

  it("non muta l'ingresso", () => {
    const s = profondoCongelato(stato(giocatore("Ada"), giocatore("Bruno", { fuori: { da: 10, motivo: "focus", contata: true } })));
    expect(() => {
      applica(s, { tipo: "uscita", nome: "Ada", at: 1, motivo: "scheda", contata: true });
      applica(s, { tipo: "rientro", nome: "Bruno", at: 100 });
      applica(s, { tipo: "risposta", nome: "Ada" });
    }).not.toThrow();
  });
});

describe("totale", () => {
  it("somma precedenti e domanda in corso", () => {
    const g = giocatore("Ada", { precedenti: { count: 2, totalMs: 9000, domande: 2 }, domanda: { count: 1, totalMs: 500 } });
    expect(totale(g)).toEqual({ count: 3, totalMs: 9500, domande: 3 });
    expect(totale({ ...g, domanda: { count: 0, totalMs: 0 } }).domande).toBe(2);
  });
});

describe("motivoDa", () => {
  it("accetta i motivi noti, il resto diventa scheda", () => {
    expect(motivoDa("schermo")).toBe("schermo");
    expect(motivoDa(undefined)).toBe("scheda");
    expect(motivoDa("x")).toBe("scheda");
    expect(motivoDa(3)).toBe("scheda");
  });
});
