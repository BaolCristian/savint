import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/auth/require-role", () => ({ redirectUnlessTeacher: vi.fn() }));
vi.mock("@/lib/esercizi/classi", () => ({ classiDelDocente: vi.fn() }));
vi.mock("@/lib/esercizi/elenco-compiti", () => ({ elencoCompitiEVerifiche: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard/esercizi" }));
// getTranslations restituisce la CHIAVE (con il namespace davanti quando non
// e' quello di base), cosi' le asserzioni parlano di chiavi e non di frasi.
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "it"),
  getTranslations: vi.fn(async (namespace: string) => (chiave: string, valori?: Record<string, unknown>) => {
    const piena = namespace === "esercizi" ? chiave : `${namespace.replace(/^esercizi\./, "")}.${chiave}`;
    return valori ? `${piena}:${JSON.stringify(valori)}` : piena;
  }),
}));

import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { classiDelDocente } from "@/lib/esercizi/classi";
import { elencoCompitiEVerifiche, type RigaElenco } from "@/lib/esercizi/elenco-compiti";
import Page from "../page";

const classe = { id: "c1", name: "2A", yearLevel: 2, studenti: 20, codice: null };

beforeEach(() => {
  vi.mocked(redirectUnlessTeacher).mockReset().mockResolvedValue({ user: { id: "doc1" } } as never);
  vi.mocked(classiDelDocente).mockReset().mockResolvedValue([classe]);
  vi.mocked(elencoCompitiEVerifiche).mockReset().mockResolvedValue([]);
});

async function rendi() {
  return render(await Page());
}

function posizioni(testo: string, chiavi: string[]) {
  return chiavi.map((k) => testo.indexOf(k));
}

// Task 4: la pagina d'ingresso smette di essere cinque riquadri pari.
// L'azione di assegnare viene prima, sola e più grande. Poi (onda della
// gerarchia del pannello) quello che si e' gia' assegnato, come elenco; in
// fondo, piu' piccoli, i tre posti dove si prepara il materiale.
// "Batterie" sparisce del tutto dalla navigazione del docente (resta
// raggiungibile solo per chi ne conosce già l'indirizzo — non è questa
// pagina a doverlo dire).
describe("hub della sezione esercizi del docente", () => {
  it("chiama redirectUnlessTeacher", async () => {
    await rendi();
    expect(redirectUnlessTeacher).toHaveBeenCalled();
  });

  // Nuovo compito, Task 7: la carta "Assegna esercizi" col suo modulo
  // (AssegnaForm) lascia il posto a un solo grande link verso la pagina
  // Nuovo compito, con la riga che ne spiega le tre zone. Nessun modulo
  // resta sulla Panoramica: c'e' un solo posto dove si da' un compito.
  it("al posto del modulo c'e' un grande link a Nuovo compito, con la riga che spiega le tre zone", async () => {
    const { container } = await rendi();
    const link = screen.getByRole("link", { name: /nuovoCompito\.titolo/ });
    expect(link).toHaveAttribute("href", "/dashboard/esercizi/compiti/nuovo");
    expect(screen.getByText("nuovoCompito.descrizione")).toBeInTheDocument();
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText("assegnaTitolo")).toBeNull();
  });

  // Un solo menu, quello laterale: le azioni che ne sono uscite restano qui.
  it("niente secondo menu nella pagina; le azioni Crea con l'IA, Importa e Nuovo esercizio sì", async () => {
    await rendi();
    expect(screen.queryByRole("link", { name: "teacherExercisesUi.nav.models" })).toBeNull();
    expect(screen.getByRole("link", { name: "teacherExercisesUi.hub.createWithAi" })).toHaveAttribute("href", "/dashboard/esercizi/prompt-ia");
    expect(screen.getByRole("link", { name: "teacherExercisesUi.hub.importExercises" })).toHaveAttribute(
      "href", "/dashboard/esercizi/redazione/importa",
    );
    expect(screen.getByRole("link", { name: "teacherExercisesUi.hub.newExercise" })).toHaveAttribute(
      "href", "/dashboard/esercizi/redazione/nuovo",
    );
  });

  it("collega classi, raccolte (contenitori), compiti assegnati e i miei esercizi (redazione)", async () => {
    await rendi();
    expect(screen.getByRole("link", { name: "navClassi" })).toHaveAttribute(
      "href", "/dashboard/esercizi/classi",
    );
    expect(screen.getByRole("link", { name: "navContenitori" })).toHaveAttribute(
      "href", "/dashboard/esercizi/contenitori",
    );
    expect(screen.getByRole("link", { name: "elenco.titolo" })).toHaveAttribute(
      "href", "/dashboard/esercizi/compiti",
    );
    expect(screen.getByRole("link", { name: "navRedazione" })).toHaveAttribute(
      "href", "/dashboard/esercizi/redazione",
    );
  });

  it("non collega più batterie da questa pagina", async () => {
    await rendi();
    expect(screen.queryByRole("link", { name: /batterie/i })).toBeNull();
    expect(screen.queryByText("navBatterie")).toBeNull();
    expect(screen.queryByRole("link", { name: "navBatterie" })).toBeNull();
  });

  // In fondo le tappe per arrivare a un compito, nell'ordine in cui si
  // fanno: classi, esercizi, raccolte.
  it("l'ordine della pagina: prima si assegna, poi si legge cosa si e' gia' assegnato, in fondo le tappe per preparare il materiale", async () => {
    const { container } = await rendi();
    const testo = container.textContent ?? "";
    const ordine = posizioni(testo, ["nuovoCompito.titolo", "elenco.titolo", "navClassi", "navRedazione", "navContenitori"]);

    expect(ordine.every((p) => p >= 0)).toBe(true);
    expect(ordine).toEqual([...ordine].sort((a, b) => a - b));
  });
});

const riga = (id: string, tipo: "COMPITO" | "VERIFICA", titolo: string): RigaElenco =>
  tipo === "VERIFICA"
    ? {
        id, tipo, titolo, classeId: "c1", classe: "2A", esercizi: 5, createdAt: new Date(), iscritti: 20, consegnati: 0,
        statoVerifica: "PREPARATA", avvioProgrammatoAt: null, stato: { fase: "da_avviare", azione: "avvia", scheda: "prepara" },
      }
    : {
        id, tipo, titolo, classeId: "c1", classe: "2A", esercizi: 6, createdAt: new Date(), iscritti: 20, consegnati: 3,
        opensAt: null, dueAt: null, stato: { fase: "assegnato", azione: "risultati", scheda: "risultati" },
      };

// «Le stesse cose in più parti»: qui c'era un secondo elenco dei compiti,
// con un altro aspetto e senza stato. Ora è lo stesso elenco della pagina
// «Compiti e verifiche», solo più corto.
describe("i compiti gia' assegnati, sulla pagina invece che dietro un clic", () => {
  it("gli ultimi cinque, con lo stesso elenco della pagina «Compiti e verifiche» e un link a tutti", async () => {
    vi.mocked(elencoCompitiEVerifiche).mockResolvedValue([riga("v1", "VERIFICA", "Equazioni"), riga("k1", "COMPITO", "Ripasso")]);
    await rendi();
    expect(elencoCompitiEVerifiche).toHaveBeenCalledWith("doc1", { limite: 5 });
    expect(screen.getByText("elenco.tipo.VERIFICA")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Equazioni" })).toHaveAttribute("href", "/dashboard/esercizi/verifiche/v1?scheda=prepara");
    expect(screen.getByRole("link", { name: "Ripasso" })).toHaveAttribute("href", "/dashboard/esercizi/compiti/k1?scheda=risultati");
    expect(screen.getByRole("link", { name: /elenco\.vediTutti/ })).toHaveAttribute("href", "/dashboard/esercizi/compiti");
  });

  it("con classi ma senza compiti dice che non ce ne sono ancora", async () => {
    await rendi();
    expect(screen.getByText("compiti.nessunCompito")).toBeInTheDocument();
  });

  it("senza classi dichiarate non c'e' ne' l'elenco ne' il link ai compiti — restano i tre posti dove si prepara", async () => {
    vi.mocked(classiDelDocente).mockResolvedValue([]);
    await rendi();

    expect(elencoCompitiEVerifiche).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "elenco.titolo" })).toBeNull();
    expect(screen.queryByText("compiti.nessunCompito")).toBeNull();
    expect(screen.getByRole("link", { name: "navClassi" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "navRedazione" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "navContenitori" })).toBeInTheDocument();
  });
});

describe("le tappe per arrivare a un compito", () => {
  it("senza classi la prima tappa dice «Inizia da qui»", async () => {
    vi.mocked(classiDelDocente).mockResolvedValue([]);
    await rendi();
    expect(screen.getByText("teacherExercisesUi.hub.startHere")).toBeInTheDocument();
  });

  it("con le classi gia' scelte la prima tappa dice quante sono, e non c'e' «Inizia da qui»", async () => {
    await rendi();
    expect(screen.queryByText("teacherExercisesUi.hub.startHere")).toBeNull();
    expect(screen.getByText(/teacherExercisesUi\.hub\.classesCount:\{"n":1\}/)).toBeInTheDocument();
  });

  it("la tappa Assegna porta al Nuovo compito", async () => {
    await rendi();
    expect(screen.getByRole("link", { name: "teacherExercisesUi.hub.stepAssignTitle" })).toHaveAttribute(
      "href", "/dashboard/esercizi/compiti/nuovo",
    );
  });
});
