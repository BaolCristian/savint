import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messaggiIt from "@/messages/it.json";
import { RisultatiVerifica, type RisultatiJson } from "../[id]/risultati-verifica";

// Un basePath vero: ogni chiamata a /api deve passare da withBasePath.
vi.mock("@/lib/base-path", () => ({
  BASE_PATH: "/demo",
  withBasePath: (percorso: string) => `/demo${percorso}`,
}));
// La revisione vera carica il motore: qui basta sapere che riceve la risposta.
vi.mock("@/components/esercizi/verifica/revisione-esercizio", () => ({
  RevisioneEsercizio: ({ seed, vistaDocente }: { seed: string; vistaDocente?: boolean }) => (
    <div data-testid="revisione" data-vista-docente={String(vistaDocente === true)}>{seed}</div>
  ),
}));

const API = "/demo/api/esercizi/verifiche/v1";
const r = messaggiIt.esercizi.verifica.risultati.docente;

type Riga = RisultatiJson["righe"][number];
type Cella = NonNullable<Riga["celle"][number]>;
const cella = (posizione: number, o: Partial<Cella> = {}): Cella => ({
  posizione, tentativoId: `t${posizione}`, esercizioId: `e${posizione}`, titolo: `E${posizione}`, punti: 2, puntiMax: 2, manuale: false, ...o,
});
const riga = (o: Partial<Riga> & { studentId: string; nome: string }): Riga => ({
  stato: "consegnato", recupero: false, menoEsercizi: false, celle: [cella(0), cella(1)],
  ottenuto: 4, totaleStudente: 4, finale: 4, percentuale: 100, uscite: 0, secondiFuori: 0, esercizioUscite: [], eventi: [], pubblicata: false, ...o,
});

function risultati(o: Partial<RisultatiJson> = {}): RisultatiJson {
  return {
    stato: "CHIUSA",
    totalePieno: 4,
    colonne: [{ posizione: 0, punti: 2 }, { posizione: 1, punti: 2 }],
    righe: [
      riga({ studentId: "s1", nome: "Anna Bianchi" }),
      riga({
        studentId: "s2", nome: "Carlo Rossi", celle: [cella(0), cella(1, { punti: 1.25, manuale: true })],
        ottenuto: 3.25, finale: 3.25, percentuale: 81.25, uscite: 2, secondiFuori: 75, esercizioUscite: [2, null],
        eventi: [
          { tipo: "USCITA", motivo: "SCHEDA", at: "2026-10-23T08:10:00.000Z", durataMs: null, esercizio: 2 },
          { tipo: "RIENTRO", motivo: null, at: "2026-10-23T08:11:15.000Z", durataMs: 75_000 },
        ],
      }),
      riga({ studentId: "s3", nome: "Dario Verdi", stato: "assente", celle: [null, null], ottenuto: 0, totaleStudente: 0, finale: 0, percentuale: 0 }),
    ],
    ...o,
  };
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
let attuali: RisultatiJson;

beforeEach(() => {
  attuali = risultati();
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    if (metodo === "GET" && url === `${API}/risultati`) return json(attuali);
    if (metodo === "GET" && url.startsWith(`${API}/risultati?tentativo=`)) {
      return json({ seed: "seme-dettaglio", content: {}, state: null, punti: 1.25, puntiMax: 2, manuale: true });
    }
    if (metodo === "PUT" && url === `${API}/punti`) return json({ ok: true });
    throw new Error(`rotta non prevista: ${metodo} ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});

function monta(onPubblica = vi.fn(async () => true)) {
  render(
    <NextIntlClientProvider locale="it" messages={messaggiIt} timeZone="Europe/Rome">
      <RisultatiVerifica compitoId="v1" aggiornamento="x" onPubblica={onPubblica} />
    </NextIntlClientProvider>,
  );
  return { onPubblica };
}

const chiamate = (metodo: string, url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => u === url && ((init as RequestInit | undefined)?.method ?? "GET") === metodo);

describe("RisultatiVerifica", () => {
  it("la colonna Voto: il voto in decimi di chi ha consegnato (percentuale / 10, un decimale), niente per l'assente, la media in fondo", async () => {
    monta();
    const tabella = await screen.findByRole("table");
    expect(within(tabella).getByRole("columnheader", { name: r.voto })).toBeInTheDocument();
    expect(within(tabella).getByLabelText("Voto di Anna Bianchi: 10")).toHaveTextContent("10");
    expect(within(tabella).getByLabelText("Voto di Carlo Rossi: 8,1")).toHaveTextContent("8,1");
    expect(within(tabella).queryByLabelText(/Voto di Dario Verdi/)).toBeNull();
    const media = within(tabella).getByRole("rowheader", { name: r.mediaClasse }).closest("tr")!;
    expect(within(media).getByText("9,1")).toBeInTheDocument();
  });

  it("la scala dei voti: da 2 a 8 riporta voti, media e fasce sul nuovo intervallo, e il browser la ricorda", async () => {
    localStorage.clear();
    monta();
    const tabella = await screen.findByRole("table");
    const scala = screen.getByRole("group", { name: r.scalaVoti });
    fireEvent.change(within(scala).getByLabelText(r.scalaDa), { target: { value: "2" } });
    fireEvent.change(within(scala).getByLabelText(r.scalaA), { target: { value: "8" } });
    // Anna 100% → 8; Carlo 81,25% → 2 + 6 × 0,8125 = 6,875 → 6,9.
    expect(within(tabella).getByLabelText("Voto di Anna Bianchi: 8")).toBeInTheDocument();
    expect(within(tabella).getByLabelText("Voto di Carlo Rossi: 6,9")).toBeInTheDocument();
    const sintesi = screen.getByRole("region", { name: r.sintesi.titolo });
    expect(within(sintesi).getByLabelText("voto da 7 a 8: 1 studente")).toBeInTheDocument();
    expect(within(sintesi).getByLabelText("voto da 5 a 6: 1 studente")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("savint:scala-voti")!)).toEqual({ min: 2, max: 8 });
    // Il foglio Excel si scarica con la scala scelta.
    expect(screen.getByRole("link", { name: r.esportaExcel }).getAttribute("href")).toBe(`${API}/risultati/excel?min=2&max=8&lingua=it`);
    localStorage.clear();
  });

  it("in alto la classe in sintesi: la frase, consegne, media e voto più alto; la media di ogni esercizio in fondo alla tabella", async () => {
    monta();
    const sintesi = await screen.findByRole("region", { name: r.sintesi.titolo });
    expect(within(sintesi).getByText("2 studenti su 3 hanno consegnato. La media della classe è 3,63 su 4.")).toBeInTheDocument();
    expect(within(sintesi).getByText("manca Dario Verdi")).toBeInTheDocument();
    expect(within(sintesi).getByText("il 90,63% dei punti")).toBeInTheDocument();
    expect(within(sintesi).getByText("Anna Bianchi")).toBeInTheDocument();
    // Nessun esercizio sotto la metà: nessun avviso.
    expect(within(sintesi).queryByText(/è andato male/)).toBeNull();
    // Le fasce di voto in decimi: Anna 10, Carlo 8,125.
    expect(within(sintesi).getByLabelText("voto da 9 a 10: 1 studente")).toBeInTheDocument();
    expect(within(sintesi).getByLabelText("voto da 7 a 8: 1 studente")).toBeInTheDocument();
    const tabella = screen.getByRole("table");
    const media = within(tabella).getByRole("rowheader", { name: r.mediaClasse }).closest("tr")!;
    expect(within(media).getByLabelText("Esercizio 1, media 2 su 2 (100%) · 2 studenti")).toHaveTextContent("2");
    expect(within(media).getByLabelText("Esercizio 2, media 1,63 su 2 (81,25%) · 2 studenti")).toHaveTextContent("1,63");
  });

  it("«Prima di pubblicare»: che cosa controllare, dai dati, e un solo pulsante grande", async () => {
    monta();
    const prima = await screen.findByRole("complementary", { name: r.prima.titolo });
    expect(within(prima).getByText("Le 2 consegne sono già corrette. Puoi cambiare un punteggio cliccandoci sopra.")).toBeInTheDocument();
    expect(within(prima).getByText(/^Hai cambiato a mano 1 punteggio/)).toBeInTheDocument();
    expect(within(prima).getByText(/^Carlo Rossi è uscito dalla verifica/)).toBeInTheDocument();
    expect(within(prima).getByText(/^Dario Verdi non ha consegnato/)).toBeInTheDocument();
    expect(within(prima).getByRole("button", { name: r.pubblica })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: r.pubblica })).toHaveLength(1);
  });

  it("l'esercizio andato male: l'avviso sopra la tabella e la sua colonna segnalata", async () => {
    attuali = risultati({
      righe: [
        riga({ studentId: "s1", nome: "Anna Bianchi", celle: [cella(0), cella(1, { punti: 0, titolo: "La ricetta per 8" })], ottenuto: 2, finale: 2, percentuale: 50 }),
        riga({ studentId: "s2", nome: "Carlo Rossi", celle: [cella(0), cella(1, { punti: 0.5, titolo: "La ricetta per 8" })], ottenuto: 2.5, finale: 2.5, percentuale: 62.5 }),
      ],
    });
    monta();
    const sintesi = await screen.findByRole("region", { name: r.sintesi.titolo });
    expect(within(sintesi).getByText(
      "L'esercizio 2, «La ricetta per 8», è andato male: in media 0,25 punti su 2. Forse conviene riprenderlo in classe.",
    )).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Esercizio 2.*andato peggio/ })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Esercizio 1/ })).not.toHaveAccessibleName(/andato peggio/);
  });

  it("accanto alle uscite, l'esercizio in cui sono avvenute; nel dettaglio orario anche", async () => {
    monta();
    const carlo = within(await screen.findByRole("table")).getByText("Carlo Rossi").closest("tr")!;
    expect(within(carlo).getByText("esercizio 2, 1 senza esercizio")).toBeInTheDocument();
    fireEvent.click(within(carlo).getByRole("button", { name: "2 uscite" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText(/uscita \(.*\), nell'esercizio 2/)).toBeInTheDocument();
  });

  it("tabella studenti × esercizi con totale, % e uscite; la cella manuale è evidenziata", async () => {
    monta();
    const tabella = await screen.findByRole("table");
    expect(chiamate("GET", `${API}/risultati`)).toHaveLength(1);
    expect(within(tabella).getByRole("columnheader", { name: /Esercizio 1/ })).toBeInTheDocument();
    const carlo = within(tabella).getByText("Carlo Rossi").closest("tr")!;
    const manuale = within(carlo).getByRole("button", { name: "Esercizio 2 di Carlo Rossi: 1,25 su 2" });
    expect(manuale.className).toContain("border-brand-blue-strong");
    expect(within(manuale).getByText(r.modificato)).toBeInTheDocument();
    const auto = within(carlo).getByRole("button", { name: "Esercizio 1 di Carlo Rossi: 2 su 2" });
    expect(auto.className).not.toContain("border-brand-blue-strong");
    expect(within(carlo).getByText("3,25")).toBeInTheDocument();
    expect(within(carlo).getByText("81,25%")).toBeInTheDocument();
    const dario = within(tabella).getByText("Dario Verdi").closest("tr")!;
    expect(within(dario).getByText(r.assente)).toBeInTheDocument();
  });

  it("clic su una cella: la revisione e il salvataggio dei punti con PUT .../punti", async () => {
    monta();
    fireEvent.click(await screen.findByRole("button", { name: "Esercizio 2 di Carlo Rossi: 1,25 su 2" }));
    const dialogo = await screen.findByRole("dialog");
    expect(await within(dialogo).findByTestId("revisione")).toHaveTextContent("seme-dettaglio");
    // Il feedback del motore, qui, si legge in terza persona.
    expect(within(dialogo).getByTestId("revisione")).toHaveAttribute("data-vista-docente", "true");
    expect(chiamate("GET", `${API}/risultati?tentativo=t1`)).toHaveLength(1);

    const campo = within(dialogo).getByLabelText("Punti (da 0 a 2, a passi di 0,25)");
    fireEvent.change(campo, { target: { value: "1,3" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: r.salva }));
    expect(await within(dialogo).findByRole("alert")).toBeInTheDocument();
    expect(chiamate("PUT", `${API}/punti`)).toHaveLength(0);

    fireEvent.change(campo, { target: { value: "1,25" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: r.salva }));
    await waitFor(() => expect(chiamate("PUT", `${API}/punti`)).toHaveLength(1));
    const [, init] = chiamate("PUT", `${API}/punti`)[0]!;
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ tentativoId: "t1", punti: 1.25 });
    await waitFor(() => expect(chiamate("GET", `${API}/risultati`)).toHaveLength(2));
  });

  it("«Torna al calcolo automatico» manda punti null", async () => {
    monta();
    fireEvent.click(await screen.findByRole("button", { name: "Esercizio 2 di Carlo Rossi: 1,25 su 2" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.click(await within(dialogo).findByRole("button", { name: r.automatico }));
    await waitFor(() => expect(chiamate("PUT", `${API}/punti`)).toHaveLength(1));
    expect(JSON.parse((chiamate("PUT", `${API}/punti`)[0]![1] as RequestInit).body as string)).toEqual({ tentativoId: "t1", punti: null });
  });

  it("clic sulle uscite: il dettaglio orario", async () => {
    monta();
    fireEvent.click(await screen.findByRole("button", { name: "2 uscite" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("10:10:00 — uscita (scheda), nell'esercizio 2")).toBeInTheDocument();
    expect(within(dialogo).getByText("10:11:15 — rientro dopo 01:15")).toBeInTheDocument();
  });

  it("«Pubblica i risultati» in CHIUSA; in PUBBLICATA «Pubblica i nuovi» solo con prove non pubblicate", async () => {
    const { onPubblica } = monta();
    fireEvent.click(await screen.findByRole("button", { name: r.pubblica }));
    await waitFor(() => expect(onPubblica).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(chiamate("GET", `${API}/risultati`)).toHaveLength(2));
  });

  it("una pubblicazione che fallisce riabilita il pulsante", async () => {
    monta(vi.fn(async () => { throw new Error("rete assente"); }));
    const pulsante = await screen.findByRole("button", { name: r.pubblica });
    fireEvent.click(pulsante);
    await waitFor(() => expect(pulsante).toBeEnabled());
  });

  it("in PUBBLICATA con tutto pubblicato nessun pulsante; con un recupero consegnato «Pubblica i nuovi»", async () => {
    attuali = risultati({ stato: "PUBBLICATA", righe: [riga({ studentId: "s1", nome: "Anna Bianchi", pubblicata: true })] });
    monta();
    expect(await screen.findByText(r.pubblicati)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: r.pubblica })).toBeNull();
    expect(screen.queryByRole("button", { name: r.pubblicaNuovi })).toBeNull();
  });

  it("in PUBBLICATA con una prova consegnata non pubblicata ⇒ «Pubblica i nuovi»", async () => {
    attuali = risultati({
      stato: "PUBBLICATA",
      righe: [riga({ studentId: "s1", nome: "Anna Bianchi", pubblicata: true }), riga({ studentId: "s2", nome: "Carlo Rossi", recupero: true })],
    });
    monta();
    expect(await screen.findByRole("button", { name: r.pubblicaNuovi })).toBeInTheDocument();
    expect(screen.getByText(r.nonPubblicato)).toBeInTheDocument();
  });
});
