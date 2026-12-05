import { describe, expect, it } from "vitest";
import {
  controlliPrimaDiPubblicare,
  esercizioPeggiore,
  fraseSintesi,
  nomiInBreve,
  sintesiRisultati,
  studentiPerFasciaDiVoto,
  votoPiuAlto,
  type RisultatiPerControlli,
  type RisultatiPerSintesi,
} from "../sintesi-risultati";

const cella = (posizione: number, punti: number, puntiMax: number, manuale = false) => ({ posizione, punti, puntiMax, manuale });
type Riga = RisultatiPerSintesi["righe"][number] & RisultatiPerControlli["righe"][number];
const riga = (nome: string, o: Partial<Riga> = {}): Riga => ({
  nome, stato: "consegnato", celle: [], finale: 0, percentuale: 0, uscite: 0, pubblicata: false, ...o,
});

// La classe della bozza: 6 iscritti, 5 consegne, quattro esercizi da 2, 2, 3, 3 punti.
const bozza = () => ({
  stato: "CHIUSA",
  totalePieno: 10,
  colonne: [{ posizione: 0, punti: 2 }, { posizione: 1, punti: 2 }, { posizione: 2, punti: 3 }, { posizione: 3, punti: 3 }],
  righe: [
    riga("Emma Colombo", { celle: [cella(0, 2, 2), cella(1, 2, 2), cella(2, 3, 3), cella(3, 1, 3)], finale: 8, percentuale: 80 }),
    riga("Marco Ferrari", { celle: [cella(0, 2, 2), cella(1, 2, 2), cella(2, 2, 3), cella(3, 1, 3)], finale: 7, percentuale: 70 }),
    riga("Giulia Bianchi", { celle: [cella(0, 2, 2), cella(1, 1, 2), cella(2, 3, 3), cella(3, 0, 3)], finale: 6, percentuale: 60, uscite: 1 }),
    riga("Sofia Ricci", { celle: [cella(0, 2, 2), cella(1, 1, 2), cella(2, 2, 3), cella(3, 0, 3)], finale: 5, percentuale: 50 }),
    riga("Luca Romano", { celle: [cella(0, 1, 2), cella(1, 1, 2), cella(2, 2, 3), cella(3, 0, 3, true)], finale: 4, percentuale: 40, uscite: 2 }),
    riga("Andrea Esposito", { stato: "assente", celle: [null, null, null, null] }),
  ],
});

describe("fraseSintesi", () => {
  it("una parte ha consegnato: quanti su quanti e la media sulla scala della verifica", () => {
    expect(fraseSintesi(sintesiRisultati(bozza()))).toEqual({ chiave: "alcuni", consegnati: 5, iscritti: 6, media: 6, totalePieno: 10 });
  });

  it("tutti, o nessuno (senza media)", () => {
    const tutti = bozza();
    tutti.righe = tutti.righe.slice(0, 5);
    expect(fraseSintesi(sintesiRisultati(tutti)).chiave).toBe("tutti");
    const nessuno = bozza();
    nessuno.righe = [riga("A", { stato: "assente" }), riga("B", { stato: "in_corso" })];
    expect(fraseSintesi(sintesiRisultati(nessuno))).toMatchObject({ chiave: "nessuno", media: null });
  });
});

describe("esercizioPeggiore", () => {
  it("l'esercizio con la media più bassa, se è sotto la metà dei punti", () => {
    const e = esercizioPeggiore(sintesiRisultati(bozza()));
    expect(e).toMatchObject({ numero: 4, media: 0.4, puntiMax: 3 });
  });

  it("nessuno se il peggiore arriva alla metà (50% esatto non è «andato male»)", () => {
    const r = bozza();
    r.righe = [riga("A", { celle: [cella(0, 1, 2), cella(1, 2, 2), cella(2, 3, 3), cella(3, 3, 3)], finale: 9, percentuale: 90 })];
    expect(esercizioPeggiore(sintesiRisultati(r))).toBeNull();
  });

  it("nessuno senza consegne", () => {
    const r = bozza();
    r.righe = [riga("A", { stato: "assente" })];
    expect(esercizioPeggiore(sintesiRisultati(r))).toBeNull();
  });
});

describe("votoPiuAlto", () => {
  it("il finale più alto fra chi ha consegnato, con tutti quelli che l'hanno preso", () => {
    expect(votoPiuAlto(bozza().righe)).toEqual({ finale: 8, nomi: ["Emma Colombo"] });
    const pari = [riga("A", { finale: 7 }), riga("B", { finale: 7 }), riga("C", { stato: "assente", finale: 9 })];
    expect(votoPiuAlto(pari)).toEqual({ finale: 7, nomi: ["A", "B"] });
    expect(votoPiuAlto([riga("C", { stato: "assente" })])).toBeNull();
  });
});

describe("studentiPerFasciaDiVoto", () => {
  it("conta chi ha consegnato in 0–4, 5–6, 7–8, 9–10 (voto in decimi, troncato)", () => {
    expect(studentiPerFasciaDiVoto(bozza().righe)).toEqual([1, 2, 2, 0]);
    expect(studentiPerFasciaDiVoto([riga("A", { percentuale: 69.9 }), riga("B", { percentuale: 100 }), riga("C", { percentuale: 49.99 })]))
      .toEqual([1, 1, 0, 1]);
  });
});

describe("controlliPrimaDiPubblicare", () => {
  it("dai dati veri: consegne corrette, punteggi cambiati a mano, uscite, chi non ha consegnato", () => {
    expect(controlliPrimaDiPubblicare(bozza())).toEqual([
      { tipo: "corrette", n: 5 },
      { tipo: "modificate", n: 1 },
      { tipo: "uscite", nomi: ["Giulia Bianchi", "Luca Romano"] },
      { tipo: "assenti", nomi: ["Andrea Esposito"] },
    ]);
  });

  it("chi sta facendo il recupero; a risultati pubblicati, le prove arrivate dopo", () => {
    const r: RisultatiPerControlli = {
      stato: "PUBBLICATA",
      righe: [riga("A", { pubblicata: true }), riga("B", { pubblicata: false }), riga("C", { stato: "in_corso" })],
    };
    expect(controlliPrimaDiPubblicare(r)).toEqual([
      { tipo: "corrette", n: 2 },
      { tipo: "recupero", nomi: ["C"] },
      { tipo: "nuove", n: 1 },
    ]);
  });

  it("senza consegne non dice «corrette»; in CHIUSA non parla di prove nuove", () => {
    expect(controlliPrimaDiPubblicare({ stato: "CHIUSA", righe: [riga("A", { stato: "assente" })] })).toEqual([
      { tipo: "assenti", nomi: ["A"] },
    ]);
  });
});

describe("nomiInBreve", () => {
  it("fino a tre nomi (quattro se resterebbe «altri 1»), poi quanti altri", () => {
    expect(nomiInBreve(["A", "B"])).toEqual({ visibili: ["A", "B"], altri: 0 });
    expect(nomiInBreve(["A", "B", "C", "D"])).toEqual({ visibili: ["A", "B", "C", "D"], altri: 0 });
    expect(nomiInBreve(["A", "B", "C", "D", "E", "F"])).toEqual({ visibili: ["A", "B", "C"], altri: 3 });
  });
});
