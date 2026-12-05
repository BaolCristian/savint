"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Lock, Maximize, Timer } from "lucide-react";
import type { QuestionState } from "@savint/engine";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { GRAZIA_MS, haRisposta } from "@/lib/esercizi/verifica-regole";
// Solo i tipi: prova-verifica.ts legge il database e non entra nel bundle.
import type { EsercizioProva, IntroProva, ProvaAperta } from "@/lib/esercizi/prova-verifica";
import { CalcolatricePannello } from "@/components/esercizi/verifica/calcolatrice-pannello";
import { CodaSalvataggi, type EsitoInvio, type StatoCoda } from "@/components/esercizi/verifica/coda-salvataggi";
import { formattaQuando } from "@/components/esercizi/verifica/data-verifica";
import { EsercizioVerifica } from "@/components/esercizi/verifica/esercizio-verifica";
import { FormularioPannello } from "@/components/esercizi/verifica/formulario-pannello";
import { formattaResiduo, millisecondiResidui, scarto as scartoDa } from "@/components/esercizi/verifica/orologio-server";
import { trasportoServer, type RegistroEventi, type RispostaProva, type TrasportoProva } from "@/components/esercizi/verifica/trasporto-prova";
import { useSorveglianza } from "@/components/esercizi/verifica/usa-sorveglianza";

/** La prova come arriva in JSON: le date sono stringhe ISO. */
type ProvaJson = Omit<ProvaAperta, "scadenza" | "oraServer"> & { scadenza: string; oraServer: string };
export type Finale = "consegnata" | "tempo_scaduto" | "chiusa";
type Fase =
  | { tipo: "intro"; nonIniziata?: boolean; errore?: boolean }
  | { tipo: "prova" }
  | { tipo: "finale"; motivo: Finale };
type CorpoRisposta = { error?: string; oraServer?: string; scadenza?: string; consegnata?: boolean } | null;

const POLLING_MS = 20_000;
/** Sotto questa soglia il conto alla rovescia diventa rosso. */
const ULTIMI_MINUTI_MS = 5 * 60_000;
const FINE_PROVA = new Set(["tempo_scaduto", "consegnata", "chiusa"]);
/** Allo scadere, ogni quanto si riprova a salvare e consegnare. */
const RITENTA_CONSEGNA_MS = 2000;

/**
 * Come la coda dei salvataggi legge la risposta di `PUT .../prova/risposte`:
 * 200 salvato; 400 (`invalid_state`, o un corpo che la rotta non accetta)
 * quello stato non passerà mai e si scarta; 409 tempo scaduto, consegnata o
 * chiusa e 404 chiudono la coda; il resto (409 `non_iniziata`, 429, 5xx) si
 * ritenta. Gli errori di rete li ritenta la coda da sé.
 */
export function esitoDaRisposta(status: number, corpo: CorpoRisposta): EsitoInvio {
  const motivo = corpo?.error;
  const oraServer = corpo?.oraServer;
  if (status >= 200 && status < 300) return { ok: true, oraServer: oraServer ?? "", scadenza: corpo?.scadenza ?? "" };
  if (status === 400) return { ok: false, definitivo: false, scarta: true, motivo };
  if (status === 404) return { ok: false, definitivo: true, motivo: motivo ?? "non_trovata", oraServer };
  if (status === 409 && motivo && FINE_PROVA.has(motivo)) return { ok: false, definitivo: true, motivo, oraServer };
  return { ok: false, definitivo: false, motivo, oraServer };
}

const finaleDa = (motivo: string | undefined): Finale =>
  motivo === "tempo_scaduto" ? "tempo_scaduto" : motivo === "consegnata" ? "consegnata" : "chiusa";

const leggiCorpo = (r: RispostaProva): Promise<CorpoRisposta> => r.json().catch(() => null);

/** Le parti di un esercizio senza risposta: dallo stato del motore, o — per
 * un esercizio mai toccato — tutte le parti del contenuto. */
function partiVuote(e: Pick<EsercizioProva, "content" | "state">): number {
  if (e.state) return e.state.parts.filter((p) => !haRisposta({ ...e.state!, parts: [p] })).length;
  const parti = (e.content as { parts?: unknown[] } | null)?.parts;
  return Array.isArray(parti) ? parti.length : 0;
}

/** Lo schermo intero si chiede SUBITO, dentro il clic (fuori dal gesto il
 * browser lo rifiuta); un rifiuto non ferma la prova. */
function chiediSchermoIntero(): Promise<void> {
  try {
    return Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

function esciDaSchermoIntero() {
  try {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  } catch {
    // Niente schermo intero da lasciare.
  }
}

export interface ProvaVerificaClientProps {
  compitoId: string;
  studentId: string;
  intro: IntroProva;
  locale: "it" | "en";
  /** Con chi parla la prova: di default le rotte del server. La prova di
   * esempio del docente passa un trasporto che resta nel browser. */
  trasporto?: TrasportoProva;
  /** Una fascia sopra l'introduzione e sopra la prova (la prova di esempio). */
  fascia?: ReactNode;
  /** Al posto della schermata finale dello studente. */
  finale?: (motivo: Finale) => ReactNode;
}

/**
 * La pagina della verifica per lo studente: introduzione, prova a schermo
 * intero e schermata finale. Il server decide tempi, chiusura e consegna; il
 * client conta il tempo sull'ora del server, salva ogni risposta con la coda
 * e registra le uscite. Niente di quello che mostra dice se una risposta è
 * giusta: solo «risposto» o «non risposto».
 */
export function ProvaVerificaClient({ compitoId, studentId, intro, locale, trasporto: trasportoDato, fascia, finale }: ProvaVerificaClientProps) {
  const t = useTranslations("esercizi.provaStudente");
  // Un trasporto solo per tutta la vita della pagina: `useMemo` è solo un
  // suggerimento (React può scartarne il valore), e un trasporto nuovo
  // rifarebbe l'effetto di montaggio, la cui pulizia ferma la coda dei
  // salvataggi: le risposte si perderebbero in silenzio. `useState` invece
  // tiene il primo.
  const [trasporto] = useState(() => trasportoDato ?? trasportoServer(compitoId, locale));

  const [fase, setFase] = useState<Fase>(() =>
    intro.stato === "consegnata" || intro.stato === "risultati"
      ? { tipo: "finale", motivo: "consegnata" }
      : intro.stato === "chiusa"
        ? { tipo: "finale", motivo: "chiusa" }
        : { tipo: "intro", nonIniziata: intro.stato === "non_iniziata" },
  );
  const [entrando, setEntrando] = useState(false);
  const [prova, setProva] = useState<ProvaJson | null>(null);
  const [risposti, setRisposti] = useState<Record<string, boolean>>({});
  const [vuote, setVuote] = useState<Record<string, number>>({});
  const [corrente, setCorrente] = useState(0);
  const [statoCoda, setStatoCoda] = useState<StatoCoda>({ fase: "salvato" });
  const [scarto, setScarto] = useState(0);
  const [scadenza, setScadenza] = useState<string | null>(null);
  const [adesso, setAdesso] = useState(() => Date.now());
  const [dialogo, setDialogo] = useState(false);
  const [consegnando, setConsegnando] = useState(false);
  const [erroreConsegna, setErroreConsegna] = useState<"erroreConsegna" | "erroreNonSalvate" | null>(null);
  const [calcolatrice, setCalcolatrice] = useState(false);
  const [formulario, setFormulario] = useState(false);

  const codaRef = useRef<CodaSalvataggi | null>(null);
  const eventiRef = useRef<RegistroEventi | null>(null);
  const finitaRef = useRef(false);
  // La coda chiusa dal server (prova finita per lui) e la pagina smontata:
  // fermano i tentativi di consegna allo scadere.
  const codaChiusaRef = useRef(false);
  const smontataRef = useRef(false);
  const consegnaAvviataRef = useRef(false);
  // L'ultima ora del server già usata per lo scarto: la coda ripete quella
  // vecchia negli stati di errore, e ricalcolarla adesso sposterebbe l'orologio.
  const ultimaOraServerRef = useRef<string | null>(null);
  // Scadenza e scarto anche fuori dal render: il limite dei tentativi di
  // consegna allo scadere segue la scadenza più recente.
  const scadenzaRef = useRef<string | null>(null);
  const scartoRef = useRef(0);

  const inProva = fase.tipo === "prova";

  useEffect(() => {
    const eventi = trasporto.creaRegistroEventi();
    eventiRef.current = eventi;
    smontataRef.current = false;
    return () => {
      smontataRef.current = true;
      eventi.ferma();
      codaRef.current?.ferma();
    };
  }, [trasporto]);

  // L'esercizio aperto, anche fuori dal render: ogni uscita dice dove si
  // trovava lo studente (il numero che vede lui; il server lo traduce).
  const esercizioApertoRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    esercizioApertoRef.current = prova?.esercizi[corrente]?.numero;
  }, [prova, corrente]);

  const { fuori, rientra } = useSorveglianza({
    attiva: inProva,
    scartoMs: scarto,
    // Finita la prova non si registra più niente: l'uscita dallo schermo
    // intero alla consegna non è un'uscita.
    onEvento: (e) => {
      if (finitaRef.current) return;
      const esercizio = esercizioApertoRef.current;
      eventiRef.current?.aggiungi(esercizio === undefined ? e : { ...e, esercizio });
    },
  });

  const aggiornaTempo = useCallback((oraServer: string | undefined, nuovaScadenza: string | undefined) => {
    if (oraServer && oraServer !== ultimaOraServerRef.current) {
      ultimaOraServerRef.current = oraServer;
      scartoRef.current = scartoDa(oraServer, Date.now());
      setScarto(scartoRef.current);
    }
    if (nuovaScadenza) {
      scadenzaRef.current = nuovaScadenza;
      setScadenza(nuovaScadenza);
    }
  }, []);

  /** La schermata finale. `mantieniCoda`: allo scadere la coda continua a
   * salvare nella grazia, finché `consegnaAllaScadenza` non la ferma. */
  const concludi = useCallback((motivo: Finale, mantieniCoda = false) => {
    if (finitaRef.current) return;
    // Prima di lasciare lo schermo intero: la sorveglianza guarda questo.
    finitaRef.current = true;
    if (!mantieniCoda) codaRef.current?.ferma();
    esciDaSchermoIntero();
    setDialogo(false);
    setFase({ tipo: "finale", motivo });
  }, []);

  const suCambioCoda = useCallback((s: StatoCoda) => {
    setStatoCoda(s);
    aggiornaTempo(s.oraServer, s.scadenza);
    if (s.fase === "chiuso") {
      codaChiusaRef.current = true;
      concludi(finaleDa(s.motivo));
    }
  }, [aggiornaTempo, concludi]);

  function apriProva(p: ProvaJson) {
    codaRef.current?.ferma();
    const coda = new CodaSalvataggi({
      compitoId,
      studentId,
      onCambio: suCambioCoda,
      storage: trasporto.storageCoda,
      invia: async (tentativoId: string, state: QuestionState) => {
        const r = await trasporto.salvaRisposta(tentativoId, state);
        return esitoDaRisposta(r.status, await leggiCorpo(r));
      },
    });
    codaRef.current = coda;
    // Quello che un refresh aveva lasciato nella coda è più nuovo di quello
    // salvato sul server: lo sostituisce (e la coda lo sta già mandando).
    const pendenti = coda.pendenti();
    const esercizi = p.esercizi.map((e) => (pendenti.has(e.tentativoId) ? { ...e, state: pendenti.get(e.tentativoId)! } : e));
    setProva({ ...p, esercizi });
    setRisposti(Object.fromEntries(esercizi.map((e) => [e.tentativoId, haRisposta(e.state)])));
    setVuote(Object.fromEntries(esercizi.map((e) => [e.tentativoId, partiVuote(e)])));
    aggiornaTempo(p.oraServer, p.scadenza);
    setAdesso(Date.now());
    setFase({ tipo: "prova" });
  }

  async function entra() {
    setEntrando(true);
    const schermo = chiediSchermoIntero();
    let r: RispostaProva;
    try {
      r = await trasporto.entra();
    } catch {
      await schermo;
      esciDaSchermoIntero();
      setEntrando(false);
      setFase({ tipo: "intro", errore: true });
      return;
    }
    const corpo = await r.json().catch(() => null);
    // Prima di sorvegliare, lo schermo intero deve aver risposto.
    await schermo;
    setEntrando(false);
    if (r.ok && corpo) {
      apriProva(corpo as ProvaJson);
      return;
    }
    esciDaSchermoIntero();
    const motivo = (corpo as CorpoRisposta)?.error;
    if (motivo === "non_iniziata") setFase({ tipo: "intro", nonIniziata: true });
    else if (r.status === 404 || r.status === 409) concludi(finaleDa(motivo));
    else setFase({ tipo: "intro", errore: true });
  }

  /** La consegna dello studente. Se dopo lo svuotamento qualche risposta
   * non è ancora sul server, non si consegna: andrebbe persa. */
  const consegna = useCallback(async () => {
    if (consegnaAvviataRef.current || finitaRef.current) return;
    consegnaAvviataRef.current = true;
    setConsegnando(true);
    setErroreConsegna(null);
    const fallita = (errore: "erroreConsegna" | "erroreNonSalvate") => {
      consegnaAvviataRef.current = false;
      setConsegnando(false);
      setDialogo(false);
      setErroreConsegna(errore);
    };
    // Il campo ancora attivo passa al motore la sua ultima risposta (onBlur),
    // così entra nella coda prima dello svuotamento.
    (document.activeElement as HTMLElement | null)?.blur?.();
    const coda = codaRef.current;
    await coda?.svuota();
    if (finitaRef.current) return;
    if (coda && coda.pendenti().size > 0) return fallita("erroreNonSalvate");
    try {
      const r = await trasporto.consegna(false);
      if (r.ok) return concludi("consegnata");
      const corpo = await leggiCorpo(r);
      if (r.status === 404 || r.status === 409) return concludi(finaleDa(corpo?.error));
      throw new Error(`consegna: ${r.status}`);
    } catch {
      fallita("erroreConsegna");
    }
  }, [trasporto, concludi]);

  /** Si torna alla prova dalla schermata del tempo scaduto: il server ha
   * detto che la scadenza non è ancora passata (minuti aggiunti). La coda è
   * ancora viva; lo schermo intero, fuori da un gesto, il browser può
   * rifiutarlo: lo dirà la sorveglianza. */
  const riapri = useCallback(() => {
    finitaRef.current = false;
    consegnaAvviataRef.current = false;
    setAdesso(Date.now());
    setFase({ tipo: "prova" });
    void chiediSchermoIntero();
  }, []);

  /**
   * Allo zero dell'orologio: subito la schermata «Tempo scaduto», ma la coda
   * resta viva e si continua a svuotarla e poi a consegnare (come
   * automatica) finché il server non risponde in modo definitivo o non
   * passa la grazia. Il limite si ricalcola a ogni giro dalla scadenza più
   * recente, tradotta sull'ora del PC. Oltre la grazia la consegna la fa
   * comunque il server. Se il docente ha aggiunto minuti, il server rifiuta
   * (`non_scaduta`) con la scadenza nuova e si torna alla prova.
   */
  const consegnaAllaScadenza = useCallback(async () => {
    if (consegnaAvviataRef.current || finitaRef.current) return;
    consegnaAvviataRef.current = true;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const coda = codaRef.current;
    concludi("tempo_scaduto", true);
    const fermo = () => smontataRef.current || codaChiusaRef.current;
    const limitePc = () => Date.parse(scadenzaRef.current ?? "") - scartoRef.current + GRAZIA_MS;
    let riaperta = false;
    try {
      while (!fermo()) {
        await coda?.svuota();
        if (fermo()) break;
        if (!coda || coda.pendenti().size === 0) {
          try {
            const r = await trasporto.consegna(true);
            const corpo = r.status === 409 ? await leggiCorpo(r) : null;
            if (corpo?.error === "non_scaduta" && corpo.scadenza) {
              aggiornaTempo(corpo.oraServer, corpo.scadenza);
              riaperta = true;
              riapri();
              break;
            }
            if (r.ok || r.status === 404 || r.status === 409) break;
          } catch {
            // Rete assente: si riprova al prossimo giro.
          }
        }
        if (!(Date.now() < limitePc())) break;
        await new Promise((fatto) => setTimeout(fatto, RITENTA_CONSEGNA_MS));
      }
    } finally {
      if (!riaperta) coda?.ferma();
    }
  }, [trasporto, concludi, aggiornaTempo, riapri]);

  // Il conto alla rovescia.
  useEffect(() => {
    if (!inProva) return;
    const id = setInterval(() => setAdesso(Date.now()), 500);
    return () => clearInterval(id);
  }, [inProva]);

  const residuo = scadenza ? millisecondiResidui(scadenza, scarto, adesso) : null;
  const scaduto = inProva && residuo === 0;
  // Con una consegna manuale in volo si aspetta: se va a buon fine la prova è
  // finita, se fallisce `consegnando` torna falso e si passa da qui (altrimenti
  // lo studente resterebbe a 00:00 con l'errore).
  useEffect(() => {
    if (scaduto && scadenza && !consegnando) void consegnaAllaScadenza();
  }, [scaduto, scadenza, consegnando, consegnaAllaScadenza]);

  // Ogni 20 s il tempo dal server: minuti aggiunti dal docente, consegna
  // fatta da lui o allo scadere.
  useEffect(() => {
    if (!inProva) return;
    const id = setInterval(async () => {
      try {
        const r = await trasporto.rileggi();
        const corpo = await leggiCorpo(r);
        if (r.ok && corpo) {
          aggiornaTempo(corpo.oraServer, corpo.scadenza);
          if (corpo.consegnata) concludi("consegnata");
          return;
        }
        if (r.status === 404 || (r.status === 409 && corpo?.error && FINE_PROVA.has(corpo.error))) concludi(finaleDa(corpo?.error));
      } catch {
        // Rete assente: il prossimo giro riprova, l'orologio continua.
      }
    }, POLLING_MS);
    return () => clearInterval(id);
  }, [inProva, trasporto, aggiornaTempo, concludi]);

  function vai(i: number) {
    setCorrente(i);
    void codaRef.current?.svuota();
  }

  function suStato(tentativoId: string, state: QuestionState, risposto: boolean) {
    codaRef.current?.metti(tentativoId, state);
    setRisposti((r) => ({ ...r, [tentativoId]: risposto }));
    setVuote((v) => ({ ...v, [tentativoId]: partiVuote({ content: null, state }) }));
  }

  if (fase.tipo === "finale") {
    if (finale) return finale(fase.motivo);
    const titolo = fase.motivo === "tempo_scaduto" ? t("tempoScaduto") : fase.motivo === "consegnata" ? t("consegnata") : t("chiusa");
    const Icona = fase.motivo === "chiusa" ? Lock : CheckCircle2;
    return (
      <section className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
        <div className={`space-y-4 p-5 sm:p-8 ${fase.motivo === "chiusa" ? "bg-muted" : "bg-brand-green-50"}`}>
          <span aria-hidden="true" className={`flex size-14 items-center justify-center rounded-2xl ${fase.motivo === "chiusa" ? "bg-card text-foreground" : "bg-card text-brand-green-text"}`}>
            <Icona aria-hidden="true" className="size-8" />
          </span>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.01em] md:text-[2.125rem]">{titolo}</h1>
          {fase.motivo !== "chiusa" && <p className="max-w-2xl text-base text-foreground/85 md:text-[17px]">{t("finaleSpiegazione")}</p>}
        </div>
        <div className="border-t border-border p-5 sm:p-8">
          <Link href="/studente" className={`${buttonVariants({ variant: "brand", size: "cta" })} w-full sm:w-auto`}>
            {t("tornaHome")}
          </Link>
        </div>
      </section>
    );
  }

  if (fase.tipo === "intro" || !prova) {
    const introFase = fase.tipo === "intro" ? fase : { tipo: "intro" as const };
    return (
      <>
        {fascia}
        <section className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
          <div className="flex items-start gap-4 border-b border-border p-5 sm:p-8">
            <span aria-hidden="true" className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-magenta-50 text-brand-magenta-text sm:flex">
              <ClipboardCheck aria-hidden="true" className="size-6" />
            </span>
            <div className="min-w-0 flex-1 space-y-3">
              <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.01em] md:text-[2.125rem]">
                {t("introTitolo", { quando: formattaQuando(new Date(intro.quando), locale) })}
              </h1>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-base text-foreground/85 md:text-[17px]">
                <li className="flex items-center gap-2"><Clock aria-hidden="true" className="size-[18px] text-muted-foreground" />{t("introDurata", { minuti: intro.durataMinuti })}</li>
                <li className="flex items-center gap-2"><CheckCircle2 aria-hidden="true" className="size-[18px] text-muted-foreground" />{t("introEsercizi", { n: intro.esercizi })}</li>
              </ul>
            </div>
          </div>
          <div className="space-y-5 p-5 sm:p-8">
            <p className="flex items-start gap-3 rounded-xl border border-brand-orange/40 bg-brand-orange-50 px-4 py-3.5 text-base font-bold text-foreground">
              <Maximize aria-hidden="true" className="mt-0.5 size-[22px] shrink-0 text-brand-orange-text" />
              <span>{t("introRegola")}</span>
            </p>
            <p className="text-base text-foreground/85">{t("introSalvataggio")}</p>
            {introFase.nonIniziata && (
              <div role="status" className="rounded-xl bg-brand-blue-50 px-4 py-3.5">
                <p className="text-base font-bold text-brand-blue-text">{t("nonIniziata")}</p>
                <p className="text-[15px] text-foreground/85">{t("nonIniziataSpiegazione")}</p>
              </div>
            )}
            {introFase.errore && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">{t("erroreIngresso")}</p>}
            <Button type="button" className={`h-12 w-full gap-2.5 rounded-xl px-6 text-base font-bold bg-brand-blue-strong text-white hover:bg-brand-blue-strong/90 sm:w-auto`} disabled={entrando} onClick={() => void entra()}>
              {introFase.nonIniziata ? t("riprova") : intro.giaEntrato ? t("riprendi") : t("inizia")}
            </Button>
          </div>
        </section>
      </>
    );
  }

  const totale = prova.esercizi.length;
  const quanteVuote = Object.values(vuote).reduce((s, n) => s + n, 0);
  const statoTesto =
    statoCoda.fase === "in_salvataggio" ? t("inSalvataggio") : statoCoda.fase === "non_salvato" ? t("nonSalvato") : t("salvato");
  const ultimi = residuo !== null && residuo < ULTIMI_MINUTI_MS;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-background text-foreground">
      {fascia}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-3 py-2.5 sm:px-6">
        <p
          role="timer"
          aria-label={t("tempoResiduo")}
          className={`flex min-h-11 items-center gap-2 rounded-xl px-3 font-mono text-xl font-bold tabular-nums ${ultimi ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground"}`}
        >
          <Timer aria-hidden="true" className="size-5" />
          <span>{residuo === null ? "--:--" : formattaResiduo(residuo)}</span>
        </p>
        <p
          aria-live="polite"
          className={`text-[15px] ${statoCoda.fase === "non_salvato" ? "font-bold text-destructive" : "text-muted-foreground"}`}
        >
          {statoTesto}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {prova.calcolatrice && (
            <Button type="button" variant="outline" className="h-11 rounded-xl px-4 text-[15px] font-bold" onClick={() => setCalcolatrice((a) => !a)}>
              {t("calcolatrice")}
            </Button>
          )}
          {prova.formulario && prova.formularioTipo && (
            <Button type="button" variant="outline" className="h-11 rounded-xl px-4 text-[15px] font-bold" onClick={() => setFormulario((a) => !a)}>
              {t("formulario")}
            </Button>
          )}
          <Button type="button" className="h-11 rounded-xl px-5 text-[15px] font-bold bg-brand-blue-strong text-white hover:bg-brand-blue-strong/90" disabled={consegnando} onClick={() => setDialogo(true)}>
            {t("consegna")}
          </Button>
        </div>
      </header>

      <nav aria-label={t("navigazione")} className="flex gap-2.5 overflow-x-auto border-b border-border bg-card px-3 py-3 sm:px-6">
        {prova.esercizi.map((e, i) => {
          const risposto = risposti[e.tentativoId] ?? false;
          return (
            <button
              key={e.tentativoId}
              type="button"
              aria-label={risposto ? t("esercizioRisposto", { n: e.numero }) : t("esercizioNonRisposto", { n: e.numero })}
              aria-current={i === corrente ? "step" : undefined}
              onClick={() => vai(i)}
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl border-2 text-base font-bold tabular-nums focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                risposto ? "border-brand-blue-strong bg-brand-blue-strong text-white" : "border-muted-foreground/50 bg-card text-foreground"
              } ${i === corrente ? "ring-3 ring-brand-orange ring-offset-2 ring-offset-card" : ""}`}
            >
              {e.numero}
            </button>
          );
        })}
      </nav>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6 md:py-8">
          <p className="text-base font-bold text-muted-foreground">{t("esercizioDi", { n: corrente + 1, totale })}</p>
          {/* Tutti montati, nascosti quelli non correnti: le risposte locali non si perdono. */}
          {prova.esercizi.map((e, i) => (
            <div key={e.tentativoId} hidden={i !== corrente}>
              <EsercizioVerifica
                esercizio={e}
                locale={locale}
                disabilitato={consegnando}
                onStato={suStato}
                onUscitaCampo={() => void codaRef.current?.svuota()}
              />
            </div>
          ))}
          <div className="flex justify-between gap-3 pt-3">
            <Button type="button" variant="outline" className="h-12 gap-2 rounded-xl px-5 text-base font-bold" disabled={corrente === 0} onClick={() => vai(corrente - 1)}>
              <ChevronLeft aria-hidden="true" className="size-5" />
              {t("precedente")}
            </Button>
            <Button type="button" variant="outline" className="h-12 gap-2 rounded-xl px-5 text-base font-bold" disabled={corrente >= totale - 1} onClick={() => vai(corrente + 1)}>
              {t("successivo")}
              <ChevronRight aria-hidden="true" className="size-5" />
            </Button>
          </div>
          {erroreConsegna && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">{t(erroreConsegna)}</p>}
        </div>
      </main>

      <CalcolatricePannello aperto={calcolatrice} onChiudi={() => setCalcolatrice(false)} />
      {prova.formularioTipo && (
        <FormularioPannello
          src={trasporto.indirizzoFormulario}
          tipo={prova.formularioTipo}
          aperto={formulario}
          onChiudi={() => setFormulario(false)}
        />
      )}

      {dialogo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="consegna-titolo"
            aria-describedby="consegna-testo"
            className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl"
          >
            <h2 id="consegna-titolo" className="text-xl font-bold">{t("consegnaTitolo")}</h2>
            <p id="consegna-testo" className="text-base text-foreground/85">
              {quanteVuote > 0 ? t("consegnaDomanda", { n: quanteVuote }) : t("consegnaTutteRisposte")}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="h-12 rounded-xl px-5 text-base font-bold" disabled={consegnando} onClick={() => setDialogo(false)}>
                {t("annulla")}
              </Button>
              <Button
                type="button"
                className="h-12 rounded-xl px-5 text-base font-bold bg-brand-blue-strong text-white hover:bg-brand-blue-strong/90"
                disabled={consegnando}
                onClick={() => void consegna()}
              >
                {consegnando ? t("consegnaInCorso") : t("consegnaConferma")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {fuori && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="fuori-titolo" className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-xl">
            <Maximize aria-hidden="true" className="mx-auto size-10 text-brand-orange-text" />
            <h2 id="fuori-titolo" className="text-xl font-bold">{t("fuoriTitolo")}</h2>
            <p className="text-base text-foreground/85">{t("fuoriSpiegazione")}</p>
            <Button type="button" className="h-12 w-full rounded-xl text-base font-bold bg-brand-blue-strong text-white hover:bg-brand-blue-strong/90" onClick={() => void rientra()}>
              {t("rientra")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
