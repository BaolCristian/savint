"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { Copy, FileSearch, FileUp, Shuffle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { PlayerEsercizioLazy } from "@/components/esercizi/player/player-esercizio-lazy";
import { withBasePath } from "@/lib/base-path";
import { estraiEsercizi, MAX_ESERCIZI_IMPORT } from "@/lib/esercizi/importa/estrai";
import { testoErrorePerIA, type EsitoControllo, type EsitoImport } from "@/lib/esercizi/importa/tipi";

/** Gli errori delle rotte che hanno un testo dedicato; il resto è "generico". */
type ErroreServer = "invalid_body" | "troppo_grande" | "rate_limited" | "non_autorizzato" | "generico";

/** L'errore mostrato sopra l'elenco: o del testo (prima di chiamare il
 * server, da `estraiEsercizi`) o della risposta di una rotta. */
type Errore =
  | { tipo: "testo"; motivo: "vuoto" | "troppi" }
  | { tipo: "testo"; motivo: "non_json"; dettaglio: string; virgolette: boolean }
  | { tipo: "file" }
  | { tipo: "server"; codice: ErroreServer };

/** Status e corpo di una risposta non 200 → la chiave del testo. Il corpo
 * delle rotte è `{ error: "..." }`; 401/403 non hanno un codice nostro. */
async function erroreDaRisposta(res: Response): Promise<ErroreServer> {
  if (res.status === 401 || res.status === 403) return "non_autorizzato";
  if (res.status === 413) return "troppo_grande";
  if (res.status === 429) return "rate_limited";
  try {
    const corpo = (await res.json()) as { error?: unknown };
    if (corpo.error === "invalid_body" || corpo.error === "troppo_grande" || corpo.error === "rate_limited") {
      return corpo.error;
    }
  } catch {
    // Corpo non JSON: resta l'errore generico.
  }
  return "generico";
}

/** Stessa tecnica di `nuovoSorteggio` in anteprima-docente-client.tsx. */
function nuovoSorteggio(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Argomento, anno e difficoltà letti dall'elemento grezzo del file: la
 * verifica restituisce solo titolo e `content`, e per un esercizio `ok`
 * questi campi hanno già passato lo schema, ma qui si legge con prudenza. */
function metaGrezza(elemento: unknown): { argomento?: string; anno?: number; difficolta?: number } {
  if (typeof elemento !== "object" || elemento === null) return {};
  const meta = (elemento as { meta?: unknown }).meta;
  if (typeof meta !== "object" || meta === null) return {};
  const m = meta as Record<string, unknown>;
  return {
    argomento: typeof m.argomento === "string" ? m.argomento : undefined,
    anno: typeof m.anno === "number" ? m.anno : undefined,
    difficolta: typeof m.difficolta === "number" ? m.difficolta : undefined,
  };
}

/** L'anteprima di un esercizio `ok`: un sorteggio alla volta e "Altri
 * numeri", come `AnteprimaDocenteClient`. `soloLocale`: il player non
 * chiama la rete e non crea nessun tentativo. */
function AnteprimaImport({ indice, content, locale }: { indice: number; content: unknown; locale: "it" | "en" }) {
  const t = useTranslations("esercizi.redazione.importa");
  const [sorteggio, setSorteggio] = useState<string>(nuovoSorteggio);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">{t("seme", { seme: sorteggio })}</p>
        <Button type="button" variant="outline" size="azione" onClick={() => setSorteggio(nuovoSorteggio())}>
          <Shuffle aria-hidden className="size-[18px]" />
          {t("altriNumeri")}
        </Button>
      </div>
      {/* `key`: un sorteggio nuovo rimonta il player da capo (vedi
          anteprima-docente-client.tsx). */}
      <div key={sorteggio} className="rounded-xl border border-border p-4">
        <PlayerEsercizioLazy
          tentativoId={`anteprima-importa-${indice}-${sorteggio}`}
          esercizioId={`importa-${indice}`}
          seed={sorteggio}
          content={content}
          statoIniziale={null}
          lastActivityAt={new Date()}
          locale={locale}
          soloLocale
        />
      </div>
    </div>
  );
}

/** Una scheda per esito: del controllo (prima dell'import) o dell'import
 * (`creato` ed `errore` esistono solo lì, quando qualcosa non è andato e la
 * pagina resta aperta per dirlo). */
function SchedaEsito({
  esito,
  elemento,
  locale,
}: {
  esito: EsitoControllo | EsitoImport;
  elemento: unknown;
  locale: "it" | "en";
}) {
  const t = useTranslations("esercizi.redazione.importa");
  const tBase = useTranslations("esercizi");
  const tMeta = useTranslations("esercizi.redazione.meta");
  const [copia, setCopia] = useState<"no" | "fatta" | "fallita">("no");

  const titolo = esito.titolo ?? t("esercizioNumero", { numero: esito.indice + 1 });
  const meta = metaGrezza(elemento);

  const stato = {
    // I colori del registro (testo in AA); un rifiuto nel rosso degli errori.
    ok: { testo: t("statoOk"), classe: "bg-brand-green-50 text-brand-green-text" },
    invalido: { testo: t("statoInvalido"), classe: "bg-destructive/10 text-destructive" },
    verifica_fallita: { testo: t("statoVerificaFallita"), classe: "bg-destructive/10 text-destructive" },
    gia_presente: { testo: t("statoGiaPresente"), classe: "bg-brand-orange-50 text-brand-orange-text" },
    creato: { testo: t("statoCreato"), classe: "bg-brand-green-50 text-brand-green-text" },
    errore: { testo: t("statoErrore"), classe: "bg-destructive/10 text-destructive" },
  }[esito.stato];

  // Da far correggere all'IA solo i rifiuti dell'esercizio: un `errore` è
  // un salvataggio fallito, non colpa del JSON (vedi tipi.ts).
  const daCorreggere =
    esito.stato === "invalido" || esito.stato === "verifica_fallita" || esito.stato === "gia_presente";

  async function copiaErrore() {
    if (!daCorreggere) return;
    try {
      await navigator.clipboard.writeText(testoErrorePerIA(esito));
      setCopia("fatta");
    } catch {
      // Appunti negati dal browser (permessi, pagina non sicura): lo si dice,
      // invece di lasciar credere che il testo sia stato copiato.
      setCopia("fallita");
    }
    setTimeout(() => setCopia("no"), 2000);
  }

  return (
    <article className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg leading-snug font-bold break-words">{titolo}</h2>
          {esito.stato === "ok" && meta.anno !== undefined && meta.argomento !== undefined && (
            <p className="text-[15px] text-muted-foreground">
              {tBase("annoArgomento", { anno: meta.anno, argomento: meta.argomento })}
              {meta.difficolta !== undefined && meta.difficolta >= 1 && meta.difficolta <= 3 && (
                <> · {tMeta(`difficolta${meta.difficolta as 1 | 2 | 3}`)}</>
              )}
            </p>
          )}
        </div>
        <span className={cn("inline-flex w-fit items-center rounded-full px-3 py-1 text-sm leading-tight font-bold", stato.classe)}>{stato.testo}</span>
      </header>

      {esito.stato === "ok" && <AnteprimaImport indice={esito.indice} content={esito.content} locale={locale} />}

      {esito.stato === "invalido" && (
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          {esito.problemi.map((p, i) => (
            <li key={i}>
              {p.percorso && <code className="font-mono text-[13px]">{p.percorso}</code>}
              {p.percorso && ": "}
              {p.messaggio}
            </li>
          ))}
        </ul>
      )}

      {esito.stato === "verifica_fallita" && (
        <p className="text-[15px]">
          {t("verificaFallita", {
            fase: esito.dettaglio.fase,
            seme: esito.dettaglio.seme,
            messaggio: esito.dettaglio.messaggio,
          })}
        </p>
      )}

      {esito.stato === "gia_presente" && (
        <p className="text-[15px]">
          {esito.nelFile
            ? t("giaNelFile", { titolo: esito.titoloEsistente })
            : t("giaImportato", { titolo: esito.titoloEsistente })}
        </p>
      )}

      {/* Il `messaggio` del server è in italiano: qui il testo tradotto. */}
      {esito.stato === "errore" && <p className="text-[15px]">{t("erroreSalvataggio")}</p>}

      {daCorreggere && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="azione" onClick={copiaErrore}>
            <Copy aria-hidden className="size-[18px]" />
            {copia === "fatta" ? t("copiato") : t("copiaErrore")}
          </Button>
          {copia === "fallita" && <p className="text-[15px] font-bold text-destructive">{t("copiaNonRiuscita")}</p>}
        </div>
      )}
    </article>
  );
}

/** La pagina di import: testo (o file) → controllo → una scheda per
 * esercizio → import dei soli `ok`. Gli elementi grezzi si tengono per
 * indice: l'import manda proprio quelli (il server rifà tutto), e la scheda
 * ne legge argomento/anno/difficoltà. */
export function ImportaClient({ locale }: { locale: "it" | "en" }) {
  const t = useTranslations("esercizi.redazione.importa");
  const router = useRouter();

  const [testo, setTesto] = useState("");
  const [errore, setErrore] = useState<Errore | null>(null);
  const [controlloInCorso, setControlloInCorso] = useState(false);
  const [controllo, setControllo] = useState<{ elementi: unknown[]; esiti: EsitoControllo[] } | null>(null);
  const [importInCorso, setImportInCorso] = useState(false);
  // Gli esiti dell'import quando non tutti sono `creato`: la pagina resta
  // aperta per elencarli, invece di tornare all'elenco con un conteggio.
  const [risultato, setRisultato] = useState<{ elementi: unknown[]; esiti: EsitoImport[] } | null>(null);
  // Il guardiano vero contro il doppio clic: lo stato `importInCorso`
  // disabilita il pulsante solo al rendering successivo.
  const importAvviato = useRef(false);

  function cambiaTesto(nuovo: string) {
    setTesto(nuovo);
    // Gli esiti valgono per il testo controllato: se cambia, vanno rifatti,
    // altrimenti "Importa" manderebbe gli elementi del testo di prima.
    setControllo(null);
    setRisultato(null);
    setErrore(null);
  }

  async function caricaFile(file: File | undefined) {
    if (!file) return;
    try {
      cambiaTesto(await file.text());
    } catch {
      setErrore({ tipo: "file" });
    }
  }

  async function controlla() {
    setErrore(null);
    setControllo(null);
    setRisultato(null);
    const estratto = estraiEsercizi(testo);
    if (!estratto.ok) {
      // `messaggio` di estrai è in italiano: qui si traduce, prendendo da
      // estrai solo il dettaglio tecnico e il segnale delle virgolette.
      setErrore(
        estratto.motivo === "non_json"
          ? { tipo: "testo", motivo: "non_json", dettaglio: estratto.dettaglio, virgolette: estratto.virgolette }
          : { tipo: "testo", motivo: estratto.motivo },
      );
      return;
    }
    setControlloInCorso(true);
    try {
      const res = await fetch(withBasePath("/api/esercizi/redazione/importa/verifica"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ esercizi: estratto.elementi }),
      });
      if (!res.ok) {
        setErrore({ tipo: "server", codice: await erroreDaRisposta(res) });
        return;
      }
      const corpo = (await res.json()) as { esiti: EsitoControllo[] };
      setControllo({ elementi: estratto.elementi, esiti: corpo.esiti });
    } catch {
      setErrore({ tipo: "server", codice: "generico" });
    } finally {
      setControlloInCorso(false);
    }
  }

  const daImportare = controllo ? controllo.esiti.filter((e) => e.stato === "ok") : [];
  const nSaltati = controllo ? controllo.esiti.length - daImportare.length : 0;

  async function importa() {
    if (!controllo || daImportare.length === 0 || importAvviato.current) return;
    importAvviato.current = true;
    setImportInCorso(true);
    setErrore(null);
    let finito = false;
    try {
      const esercizi = daImportare.map((e) => controllo.elementi[e.indice]);
      const res = await fetch(withBasePath("/api/esercizi/redazione/importa"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ esercizi }),
      });
      if (!res.ok) {
        setErrore({ tipo: "server", codice: await erroreDaRisposta(res) });
        return;
      }
      const corpo = (await res.json()) as { esiti: EsitoImport[] };
      // Il server numera gli esiti sull'array mandato (i soli `ok`): si
      // riportano agli indici del testo, perché le schede leggano l'elemento
      // giusto e un esercizio senza titolo abbia il numero che ha nel file.
      const esiti = corpo.esiti.map((e) => ({ ...e, indice: daImportare[e.indice]?.indice ?? e.indice }));
      const creati = esiti.filter((e) => e.stato === "creato").length;
      if (creati < daImportare.length) {
        // Qualcuno non è stato salvato (errore, doppione nel frattempo,
        // verifica fallita): si resta qui a dirlo. Il testo resta com'è, e
        // "Controlla" di nuovo è il modo di riprovare.
        setControllo(null);
        setRisultato({ elementi: controllo.elementi, esiti });
        return;
      }
      // Saltati: quelli scartati al controllo.
      const saltati = controllo.esiti.length - creati;
      finito = true;
      router.push(`/dashboard/esercizi/redazione?importati=${creati}&saltati=${saltati}`);
    } catch {
      setErrore({ tipo: "server", codice: "generico" });
    } finally {
      // A import riuscito il pulsante resta disabilitato fino al cambio di
      // pagina: un clic in quell'attimo rifarebbe l'import.
      if (!finito) {
        importAvviato.current = false;
        setImportInCorso(false);
      }
    }
  }

  const testoErrore =
    errore === null
      ? null
      : errore.tipo === "testo"
        ? errore.motivo === "troppi"
          ? t("erroreTesto.troppi", { max: MAX_ESERCIZI_IMPORT })
          : errore.motivo === "non_json"
            ? [
                t("erroreTesto.non_json", { dettaglio: errore.dettaglio }),
                errore.virgolette ? t("erroreTesto.virgolette") : null,
              ].filter(Boolean).join(" ")
            : t("erroreTesto.vuoto")
        : errore.tipo === "file"
          ? t("erroreFile")
          : t(`erroreServer.${errore.codice}`);

  return (
    <div className="space-y-6">
      <section className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="space-y-1.5">
          <label htmlFor="importa-file" className="text-base font-bold">{t("file")}</label>
          <input
            id="importa-file"
            type="file"
            accept=".json,application/json"
            // Durante il controllo il testo resta quello mandato al server:
            // così le schede corrispondono sempre al testo che si vede.
            disabled={controlloInCorso}
            className="block text-[15px] file:mr-3 file:h-10 file:rounded-xl file:border file:border-border file:bg-background file:px-4 file:text-[15px] file:font-bold file:text-foreground hover:file:bg-muted"
            onChange={(e) => void caricaFile(e.target.files?.[0])}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="importa-testo" className="text-base font-bold">{t("incolla")}</label>
          <Textarea
            id="importa-testo"
            value={testo}
            onChange={(e) => cambiaTesto(e.target.value)}
            spellCheck={false}
            readOnly={controlloInCorso}
            className="max-h-96 min-h-48 rounded-xl font-mono text-[13px] md:text-[13px]"
          />
        </div>
        {/* L'azione principale finché non c'è niente da importare; poi il
            pulsante pieno passa a «Importa». */}
        <Button type="button" variant={controllo ? "outline" : "brand"} size="cta" onClick={controlla} disabled={controlloInCorso || importInCorso}>
          <FileSearch aria-hidden />
          {controlloInCorso ? t("controlloInCorso") : t("controlla")}
        </Button>
      </section>

      {testoErrore && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">
          {testoErrore}
        </p>
      )}

      {risultato && (
        <>
          <div className="space-y-1 rounded-2xl border border-border bg-card px-4 py-3.5 sm:px-5" role="status">
            <p className="text-lg font-bold">
              {t("risultato", {
                importati: risultato.esiti.filter((e) => e.stato === "creato").length,
                nonImportati: risultato.esiti.filter((e) => e.stato !== "creato").length,
              })}
            </p>
            <p className="text-[15px] text-muted-foreground">{t("riprova")}</p>
          </div>
          <div className="space-y-4">
            {risultato.esiti.map((esito) => (
              <SchedaEsito
                key={esito.indice}
                esito={esito}
                elemento={risultato.elementi[esito.indice]}
                locale={locale}
              />
            ))}
          </div>
          <Link href="/dashboard/esercizi/redazione" className={buttonVariants({ variant: "outline", size: "azione" })}>
            {t("tornaElenco")}
          </Link>
        </>
      )}

      {controllo && (
        <>
          <div className="space-y-4">
            {controllo.esiti.map((esito) => (
              <SchedaEsito
                key={esito.indice}
                esito={esito}
                elemento={controllo.elementi[esito.indice]}
                locale={locale}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="brand" size="cta" onClick={importa} disabled={daImportare.length === 0 || importInCorso}>
              <FileUp aria-hidden />
              {importInCorso ? t("importaInCorso") : t("importa", { n: daImportare.length })}
            </Button>
            {nSaltati > 0 && <p className="text-[15px] text-muted-foreground">{t("saltati", { n: nSaltati })}</p>}
          </div>
        </>
      )}
    </div>
  );
}
