"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { QuestionState } from "@savint/engine";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formattaOra, formattaPunti } from "@/components/esercizi/verifica/data-verifica";
import { formattaResiduo } from "@/components/esercizi/verifica/orologio-server";
import { RevisioneEsercizio } from "@/components/esercizi/verifica/revisione-esercizio";
import { EserciziUscite } from "@/components/esercizi/verifica/uscite-esercizi";
import {
  FASCE_VOTO,
  controlliPrimaDiPubblicare,
  esercizioPeggiore,
  fraseSintesi,
  nomiInBreve,
  sintesiRisultati,
  studentiPerFasciaDiVoto,
  SCALA_VOTI_PREDEFINITA,
  VOTI_MASSIMI,
  VOTI_MINIMI,
  votoInDecimi,
  type ScalaVoti,
  votoPiuAlto,
  type Controllo,
  type SintesiEsercizio,
  type SintesiRisultati,
} from "@/lib/esercizi/sintesi-risultati";
import { CasellaPunteggio, LegendaFasce, RiquadroSintesi, TotalePunteggio } from "@/components/esercizi/registro/registro";
import { AlertTriangle, Check, CheckCircle2, DoorOpen, FileSpreadsheet, Hourglass, PencilLine, Send, UserX } from "lucide-react";
import { withBasePath } from "@/lib/base-path";
// Solo i tipi: risultati-verifica.ts legge il database e non entra nel bundle.
import type { CellaRisultato, RigaRisultato, Risultati } from "@/lib/esercizi/risultati-verifica";

type EventoJson = Omit<RigaRisultato["eventi"][number], "at"> & { at: string };
type RigaJson = Omit<RigaRisultato, "eventi"> & { eventi: EventoJson[] };
/** I risultati come li restituisce `GET .../risultati`: le date in ISO. */
export type RisultatiJson = Omit<Risultati, "righe"> & { righe: RigaJson[] };

type Dettaglio = { seed: string; content: unknown; state: QuestionState | null; punti: number; puntiMax: number; manuale: boolean };
type CellaAperta = { riga: RigaJson; cella: CellaRisultato; numero: number };

const COLORE_STATO: Record<RigaJson["stato"], string> = {
  assente: "bg-muted text-foreground",
  in_corso: "bg-brand-orange-50 text-brand-orange-text",
  consegnato: "",
  consegnato_auto: "bg-muted text-foreground",
};

/** Un valore di punti scritto dal docente (con la virgola o il punto), o
 * null se non è un numero da 0 a `massimo` a passi di 0,25. */
function leggiPunti(testo: string, massimo: number): number | null {
  const pulito = testo.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(pulito)) return null;
  const n = Number(pulito);
  if (!(n >= 0 && n <= massimo) || Math.abs(n * 4 - Math.round(n * 4)) > 1e-9) return null;
  return n;
}

/** Dove il browser ricorda l'intervallo dei voti scelto dal docente. */
const CHIAVE_SCALA_VOTI = "savint:scala-voti";

/**
 * I risultati di una verifica chiusa o pubblicata, per il docente: in alto
 * la classe in sintesi (consegne, media, come è andato ogni esercizio), poi
 * la tabella studenti × esercizi (una colonna per posizione, le celle date a
 * mano evidenziate), totale, percentuale e uscite con l'esercizio in cui
 * sono avvenute. Un clic su una cella apre
 * la risposta dello studente in sola lettura e il campo dei punti; un clic
 * sulle uscite il loro dettaglio orario. «Pubblica i risultati» (in
 * PUBBLICATA «Pubblica i nuovi», se ci sono prove consegnate dopo) passa dal
 * genitore, che rilegge anche il monitoraggio.
 *
 * Si rilegge al montaggio, quando `aggiornamento` cambia (il monitoraggio è
 * cambiato: un recupero consegnato) e dopo ogni modifica.
 */
export function RisultatiVerifica({ compitoId, aggiornamento, onPubblica }: {
  compitoId: string;
  aggiornamento: string;
  onPubblica: () => Promise<boolean>;
}) {
  const t = useTranslations("esercizi.verifica.risultati.docente");
  const locale = useLocale() === "en" ? "en" : "it";
  const api = `/api/esercizi/verifiche/${compitoId}`;
  const [dati, setDati] = useState<RisultatiJson | null>(null);
  const [errore, setErrore] = useState(false);
  const [pubblicando, setPubblicando] = useState(false);
  const [aperta, setAperta] = useState<CellaAperta | null>(null);
  const [uscite, setUscite] = useState<RigaJson | null>(null);
  // Le risposte arrivano in un ordine qualsiasi: vale solo l'ultima chiesta.
  const ultimaRichiesta = useRef(0);

  const carica = useCallback(async () => {
    const numero = ++ultimaRichiesta.current;
    try {
      const res = await fetch(withBasePath(`${api}/risultati`));
      if (!res.ok) throw new Error(String(res.status));
      const corpo = (await res.json()) as RisultatiJson;
      if (numero !== ultimaRichiesta.current) return;
      setDati(corpo);
      setErrore(false);
    } catch {
      if (numero === ultimaRichiesta.current) setErrore(true);
    }
  }, [api]);

  useEffect(() => {
    void carica();
  }, [carica, aggiornamento]);

  async function pubblica() {
    setPubblicando(true);
    try {
      await onPubblica();
      await carica();
    } catch {
      // L'errore dell'azione lo mostra il genitore; qui basta non restare
      // col pulsante spento.
    } finally {
      setPubblicando(false);
    }
  }

  // L'intervallo dei voti è una preferenza del docente, ricordata in questo
  // browser: non cambia i punti e gli studenti non la vedono.
  const [scala, setScala] = useState<ScalaVoti>(SCALA_VOTI_PREDEFINITA);
  useEffect(() => {
    try {
      const salvata = JSON.parse(localStorage.getItem(CHIAVE_SCALA_VOTI) ?? "null") as Partial<ScalaVoti> | null;
      if (salvata && VOTI_MINIMI.includes(salvata.min as never) && VOTI_MASSIMI.includes(salvata.max as never)) {
        setScala({ min: salvata.min!, max: salvata.max! });
      }
    } catch {
      // Memoria del browser negata o valore illeggibile: resta 0–10.
    }
  }, []);
  function cambiaScala(nuova: ScalaVoti) {
    setScala(nuova);
    try {
      localStorage.setItem(CHIAVE_SCALA_VOTI, JSON.stringify(nuova));
    } catch {
      // Senza memoria la scelta vale finché la pagina resta aperta.
    }
  }

  const f = (n: number) => formattaPunti(n, locale);
  const voto = (percentuale: number) => f(votoInDecimi(percentuale, scala));
  const sintesi = dati ? sintesiRisultati(dati) : null;
  const daPubblicare = dati?.righe.some((r) => (r.stato === "consegnato" || r.stato === "consegnato_auto") && !r.pubblicata) ?? false;
  const peggiore = sintesi ? esercizioPeggiore(sintesi) : null;
  // Il nome di ogni colonna: il titolo del primo esercizio che la riempie
  // (la posizione è la stessa per tutti; con «meno esercizi» qualcuno non
  // l'ha avuto).
  const titoliColonne = dati ? dati.colonne.map((_, i) => dati.righe.find((r) => r.celle[i])?.celle[i]?.titolo ?? null) : [];
  const puoPubblicare = dati?.stato === "CHIUSA" || (dati?.stato === "PUBBLICATA" && daPubblicare);

  return (
    <section aria-labelledby="risultati-titolo" className="space-y-6">
      {/* Il nome della scheda dice già «Risultati»: il titolo resta per chi
          naviga per intestazioni. */}
      <h2 id="risultati-titolo" className="sr-only">{t("titolo")}</h2>
      {errore && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">{t("errore")}</p>}
      {!dati && !errore && <p className="text-base text-muted-foreground">{t("caricamento")}</p>}

      {dati && sintesi && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <SintesiClasse sintesi={sintesi} dati={dati} peggiore={peggiore} titoloPeggiore={peggiore ? titoliColonne[peggiore.numero - 1] : null} f={f} scala={scala} />
          <PrimaDiPubblicare
            dati={dati}
            locale={locale}
            puoPubblicare={puoPubblicare}
            pubblicando={pubblicando}
            onPubblica={() => void pubblica()}
          />
        </div>
      )}

      {dati && (
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-xl font-bold">{t("tabellaTitolo")}</h3>
            <p className="text-[15px] text-muted-foreground">{t("tabellaAiuto")}</p>
          </div>
          <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-2 text-base">
            <legend className="sr-only">{t("scalaVoti")}</legend>
            <span aria-hidden className="font-bold">{t("scalaVoti")}</span>
            <label className="flex items-center gap-2">
              {t("scalaDa")}
              <select
                value={scala.min}
                onChange={(e) => cambiaScala({ ...scala, min: Number(e.target.value) })}
                className="h-11 rounded-xl border border-input bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {VOTI_MINIMI.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">
              {t("scalaA")}
              <select
                value={scala.max}
                onChange={(e) => cambiaScala({ ...scala, max: Number(e.target.value) })}
                className="h-11 rounded-xl border border-input bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {VOTI_MASSIMI.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            <span className="text-[15px] text-muted-foreground">{t("scalaAiuto", { min: scala.min, max: scala.max })}</span>
          </fieldset>
          {/* Il foglio lo scrive il server, con la scala scelta qui sopra. */}
          <a
            href={withBasePath(`${api}/risultati/excel?min=${scala.min}&max=${scala.max}&lingua=${locale}`)}
            download
            className={buttonVariants({ variant: "outline", size: "azione" })}
          >
            <FileSpreadsheet aria-hidden className="size-[18px]" />
            {t("esportaExcel")}
          </a>
          {/* La mappa di calore: scorre di lato dentro il suo riquadro, con la
              colonna dei nomi ferma. `relative`: niente sborda dalla pagina. */}
          <div className="relative overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-max border-separate border-spacing-0 text-base">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-20 min-w-40 bg-card px-4 pt-4 pb-2.5 text-left align-bottom text-sm font-bold text-muted-foreground">
                    {t("studente")}
                  </th>
                  {dati.colonne.map((c, i) => {
                    const male = peggiore?.numero === i + 1;
                    const titolo = titoliColonne[i];
                    return (
                      <th
                        key={c.posizione}
                        scope="col"
                        className={`w-[6.75rem] min-w-[6.75rem] px-1.5 pt-3 pb-2.5 text-center align-bottom text-sm font-bold ${
                          male ? "rounded-t-xl bg-brand-magenta/8 text-brand-magenta-text" : "text-foreground/85"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {male && <AlertTriangle aria-hidden className="size-[15px] shrink-0" />}
                          <span>{t("esercizio", { n: i + 1 })}</span>
                        </span>
                        <span className="block font-normal">{t("puntiColonna", { punti: f(c.punti) })}</span>
                        {titolo && (
                          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-tight font-normal text-muted-foreground" title={titolo}>
                            {titolo}
                          </span>
                        )}
                        {male && <span className="sr-only">{` (${t("peggioreColonna")})`}</span>}
                      </th>
                    );
                  })}
                  <th scope="col" className="min-w-44 px-3 pt-4 pb-2.5 text-center align-bottom text-sm font-bold text-muted-foreground">{t("totale")}</th>
                  <th scope="col" className="min-w-20 px-3 pt-4 pb-2.5 text-center align-bottom text-sm font-bold text-muted-foreground">{t("voto")}</th>
                  <th scope="col" className="min-w-40 px-3 pt-4 pb-2.5 text-left align-bottom text-sm font-bold text-muted-foreground">{t("uscite")}</th>
                </tr>
              </thead>
              <tbody>
                {dati.righe.map((r) => {
                  const consegnata = r.stato === "consegnato" || r.stato === "consegnato_auto";
                  const assente = r.stato === "assente";
                  return (
                    <tr key={r.studentId} className="group/riga">
                      <th
                        scope="row"
                        className={`sticky left-0 z-10 border-t border-border bg-card px-4 py-1.5 text-left align-middle font-bold ${assente ? "text-muted-foreground" : ""}`}
                      >
                        <span className="block max-w-56 break-words">{r.nome}</span>
                        <span className="flex flex-wrap gap-1">
                          {r.stato !== "consegnato" && (
                            <span className={`mt-0.5 rounded-full px-2 py-0.5 text-[13px] font-bold ${COLORE_STATO[r.stato]}`}>{t(r.stato)}</span>
                          )}
                          {dati.stato === "PUBBLICATA" && consegnata && !r.pubblicata && (
                            <span className="mt-0.5 rounded-full bg-brand-orange-50 px-2 py-0.5 text-[13px] font-bold text-brand-orange-text">{t("nonPubblicato")}</span>
                          )}
                        </span>
                      </th>
                      {assente ? (
                        <td colSpan={dati.colonne.length + 2} className="border-t border-border px-1.5 py-1.5">
                          <span className="flex min-h-12 items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-border px-3 text-[15px] text-muted-foreground">
                            <UserX aria-hidden className="size-[18px] shrink-0" />
                            {t("nonConsegnato")}
                          </span>
                        </td>
                      ) : (
                        <>
                          {r.celle.map((c, i) => (
                            <td
                              key={i}
                              className={`border-t border-border px-1.5 py-1.5 text-center align-middle ${peggiore?.numero === i + 1 ? "bg-brand-magenta/8" : ""}`}
                            >
                              {c ? (
                                <CasellaPunteggio
                                  punti={c.punti}
                                  massimo={c.puntiMax}
                                  testo={f(c.punti)}
                                  etichetta={t("cella", { n: i + 1, nome: r.nome, punti: f(c.punti), max: f(c.puntiMax) })}
                                  onClick={() => setAperta({ riga: r, cella: c, numero: i + 1 })}
                                  modificata={c.manuale}
                                  nota={c.manuale ? t("modificato") : undefined}
                                />
                              ) : (
                                <span className="text-muted-foreground">
                                  <span aria-hidden>—</span>
                                  <span className="sr-only">{t("nonAssegnato")}</span>
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="border-t border-border px-3 py-1.5 align-middle">
                            <TotalePunteggio
                              punti={r.finale}
                              massimo={dati.totalePieno}
                              testo={f(r.finale)}
                              testoMassimo={t("suPieno", { pieno: f(dati.totalePieno) })}
                            />
                            <span className="mt-0.5 block text-sm text-muted-foreground tabular-nums">
                              <span>{`${f(r.percentuale)}%`}</span>
                              {r.menoEsercizi && consegnata && (
                                <span className="block">
                                  {t("menoEsercizi", { ottenuto: f(r.ottenuto), totale: f(r.totaleStudente), pieno: f(dati.totalePieno) })}
                                </span>
                              )}
                            </span>
                          </td>
                          {/* Il voto sulla scala scelta: solo a prova consegnata. */}
                          <td className="border-t border-border px-3 py-1.5 text-center align-middle text-lg font-bold tabular-nums">
                            {consegnata ? (
                              <span aria-label={t("votoDi", { nome: r.nome, voto: voto(r.percentuale) })}>{voto(r.percentuale)}</span>
                            ) : (
                              <span className="text-muted-foreground">–</span>
                            )}
                          </td>
                        </>
                      )}
                      <td className="border-t border-border px-3 py-1.5 align-middle">
                        {r.uscite > 0 ? (
                          <span className="flex flex-col items-start gap-0.5">
                            <button
                              type="button"
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-[10px] bg-brand-orange-50 px-3 text-[15px] font-bold whitespace-nowrap text-brand-orange-text hover:bg-brand-orange/20 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
                              onClick={() => setUscite(r)}
                            >
                              <DoorOpen aria-hidden className="size-4" />
                              {t("usciteValore", { n: r.uscite })}
                            </button>
                            <EserciziUscite esercizi={r.esercizioUscite ?? []} className="text-sm text-brand-orange-text" />
                            <span className="text-sm text-muted-foreground tabular-nums">
                              {t("fuori", { tempo: formattaResiduo(r.secondiFuori * 1000) })}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[15px] text-muted-foreground">{assente ? "–" : t("nessunaUscita")}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {sintesi && sintesi.consegnati > 0 && (
                <tfoot>
                  <tr>
                    <th scope="row" className="sticky left-0 z-10 rounded-l-xl border-t-2 border-border bg-muted px-4 py-1.5 text-left text-[15px] font-bold">
                      {t("mediaClasse")}
                    </th>
                    {sintesi.perEsercizio.map((e) => (
                      <td key={e.numero} className="border-t-2 border-border bg-muted px-1.5 py-1.5 text-center">
                        {e.media === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <CasellaPunteggio
                            punti={e.media}
                            massimo={e.puntiMax}
                            testo={f(e.media)}
                            etichetta={t("mediaEsercizio", {
                              n: e.numero,
                              valore: t("sintesi.esercizioValore", { media: f(e.media), max: f(e.puntiMax), pct: f(e.percentuale ?? 0), n: e.svolti }),
                            })}
                          />
                        )}
                      </td>
                    ))}
                    <td className="border-t-2 border-border bg-muted px-3 py-1.5">
                      {sintesi.mediaFinale !== null && (
                        <TotalePunteggio
                          punti={sintesi.mediaFinale}
                          massimo={sintesi.totalePieno}
                          testo={f(sintesi.mediaFinale)}
                          testoMassimo={t("suPieno", { pieno: f(sintesi.totalePieno) })}
                        />
                      )}
                    </td>
                    <td className="border-t-2 border-border bg-muted px-3 py-1.5 text-center text-lg font-bold tabular-nums">
                      {sintesi.mediaPercentuale !== null && voto(sintesi.mediaPercentuale)}
                    </td>
                    <td className="rounded-r-xl border-t-2 border-border bg-muted" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <LegendaFasce
            testi={{ alto: t("legenda.alto"), medio: t("legenda.medio"), basso: t("legenda.basso") }}
            nota={t("legenda.nota")}
          />
        </div>
      )}

      <Dialog open={aperta !== null} onOpenChange={(si) => !si && setAperta(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {aperta && (
            <PannelloCella
              key={aperta.cella.tentativoId}
              api={api}
              aperta={aperta}
              locale={locale}
              onSalvato={() => {
                setAperta(null);
                void carica();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={uscite !== null} onOpenChange={(si) => !si && setUscite(null)}>
        <DialogContent className="sm:max-w-md">
          {uscite && (
            <>
              <DialogHeader className="pr-8">
                <DialogTitle className="text-lg leading-snug break-words">{t("usciteDi", { nome: uscite.nome })}</DialogTitle>
                <DialogDescription>{t("usciteDescrizione")}</DialogDescription>
              </DialogHeader>
              <ul className="space-y-1 text-sm tabular-nums">
                {uscite.eventi.map((ev, i) => {
                  const ora = formattaOra(new Date(ev.at), locale);
                  return (
                    <li key={i}>
                      {ev.tipo === "USCITA"
                        ? ev.esercizio !== undefined
                          ? t("uscitaIn", { ora, motivo: t(`motivo.${ev.motivo ?? "altro"}`), n: ev.esercizio })
                          : t("uscita", { ora, motivo: t(`motivo.${ev.motivo ?? "altro"}`) })
                        : ev.durataMs !== null
                          ? t("rientro", { ora, durata: formattaResiduo(ev.durataMs) })
                          : t("rientroSenzaDurata", { ora })}
                    </li>
                  );
                })}
              </ul>
              <DialogFooter>
                <DialogClose render={<Button type="button" variant="outline" />}>{t("chiudi")}</DialogClose>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** La classe in sintesi, in cima: la frase che dice com'è andata, l'avviso
 * sull'esercizio andato peggio (se è andato male) e i riquadri con le
 * consegne, la media, il voto più alto e quanti studenti per fascia di
 * voto. Tutto dai risultati già letti. */
function SintesiClasse({ sintesi, dati, peggiore, titoloPeggiore, f, scala }: {
  scala: ScalaVoti;
  sintesi: SintesiRisultati;
  dati: RisultatiJson;
  peggiore: SintesiEsercizio | null;
  titoloPeggiore: string | null;
  f: (n: number) => string;
}) {
  const t = useTranslations("esercizi.verifica.risultati.docente");
  const frase = fraseSintesi(sintesi);
  const assenti = dati.righe.filter((r) => r.stato !== "consegnato" && r.stato !== "consegnato_auto");
  const alto = votoPiuAlto(dati.righe);
  const perFascia = studentiPerFasciaDiVoto(dati.righe, scala);
  const piuAlta = Math.max(1, ...perFascia);
  const valori = { n: frase.consegnati, m: frase.iscritti, media: frase.media === null ? "" : f(frase.media), pieno: f(frase.totalePieno) };
  return (
    <section aria-label={t("sintesi.titolo")} className="min-w-0 space-y-4">
      <p className="max-w-3xl text-2xl leading-snug font-bold text-balance md:text-[1.75rem]">{t(`frase.${frase.chiave}`, valori)}</p>
      {peggiore && peggiore.media !== null && (
        <p className="flex max-w-3xl gap-3 rounded-2xl bg-brand-magenta-50 px-4 py-3.5 text-base text-foreground">
          <AlertTriangle aria-hidden className="mt-0.5 size-[22px] shrink-0 text-brand-magenta-text" />
          <span>
            {t("peggiore", { n: peggiore.numero, titolo: titoloPeggiore ?? t("esercizio", { n: peggiore.numero }), media: f(peggiore.media), max: f(peggiore.puntiMax) })}
          </span>
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <RiquadroSintesi
          etichetta={t("riquadri.consegnati")}
          valore={sintesi.consegnati}
          unita={t("riquadri.su", { m: sintesi.iscritti })}
          nota={
            assenti.length === 0
              ? t("riquadri.tutti")
              : assenti.length === 1
                ? t("riquadri.manca", { nome: assenti[0]!.nome })
                : t("riquadri.mancano", { n: assenti.length })
          }
        />
        <RiquadroSintesi
          etichetta={t("riquadri.media")}
          valore={sintesi.mediaFinale === null ? t("riquadri.nessunaMedia") : f(sintesi.mediaFinale)}
          unita={sintesi.mediaFinale === null ? undefined : t("suPieno", { pieno: f(sintesi.totalePieno) })}
          nota={sintesi.mediaPercentuale === null ? undefined : t("riquadri.mediaNota", { pct: f(sintesi.mediaPercentuale) })}
        />
        <RiquadroSintesi
          etichetta={t("riquadri.votoAlto")}
          valore={alto ? f(alto.finale) : t("riquadri.nessunaMedia")}
          unita={alto ? t("suPieno", { pieno: f(sintesi.totalePieno) }) : undefined}
          nota={alto ? alto.nomi.join(", ") : undefined}
          className="col-span-2 md:col-span-1"
        />
        <RiquadroSintesi etichetta={t("riquadri.fasceVoto")} className="col-span-2 md:col-span-3">
          <ul className="mt-2 grid h-[4.5rem] grid-cols-4 items-end gap-3 sm:gap-5">
            {FASCE_VOTO.map((fascia, i) => (
              <li
                key={fascia.da}
                aria-label={t("riquadri.fasciaVotoAria", { da: fascia.da, a: fascia.a, n: perFascia[i]! })}
                className="flex h-full flex-col items-center justify-end gap-1"
              >
                <span aria-hidden className="text-sm font-bold tabular-nums">{perFascia[i]}</span>
                <span
                  aria-hidden
                  className={`block w-full rounded-t-md ${perFascia[i] ? "bg-brand-blue" : "bg-border"}`}
                  style={{ height: perFascia[i] ? `${Math.max(12, (perFascia[i]! / piuAlta) * 100)}%` : "3px" }}
                />
                <span aria-hidden className="text-[13px] text-muted-foreground tabular-nums">{t("riquadri.fasciaVoto", { da: fascia.da, a: fascia.a })}</span>
              </li>
            ))}
          </ul>
        </RiquadroSintesi>
      </div>
    </section>
  );
}

/** La colonna «Prima di pubblicare»: che cosa controllare, ricavato dai
 * risultati (consegne corrette, punteggi cambiati a mano, uscite, chi non
 * ha consegnato, recuperi in corso, prove arrivate dopo), e l'UNICO
 * pulsante grande per pubblicare. A risultati pubblicati, lo dice. */
function PrimaDiPubblicare({ dati, locale, puoPubblicare, pubblicando, onPubblica }: {
  dati: RisultatiJson;
  locale: "it" | "en";
  puoPubblicare: boolean;
  pubblicando: boolean;
  onPubblica: () => void;
}) {
  const t = useTranslations("esercizi.verifica.risultati.docente");
  const controlli = controlliPrimaDiPubblicare(dati);
  const elenco = new Intl.ListFormat(locale === "en" ? "en-GB" : "it-IT", { style: "long", type: "conjunction" });
  const nomi = (tutti: string[]) => {
    const { visibili, altri } = nomiInBreve(tutti);
    return elenco.format(altri > 0 ? [...visibili, t("prima.altri", { n: altri })] : visibili);
  };
  const ICONA: Record<Controllo["tipo"], { icona: typeof Check; tinta: string }> = {
    corrette: { icona: Check, tinta: "bg-brand-green-50 text-brand-green-text" },
    modificate: { icona: PencilLine, tinta: "bg-brand-blue-50 text-brand-blue-text" },
    uscite: { icona: DoorOpen, tinta: "bg-brand-orange-50 text-brand-orange-text" },
    assenti: { icona: UserX, tinta: "bg-muted text-foreground" },
    recupero: { icona: Hourglass, tinta: "bg-brand-orange-50 text-brand-orange-text" },
    nuove: { icona: Send, tinta: "bg-brand-magenta-50 text-brand-magenta-text" },
  };
  const testo = (c: Controllo) =>
    "nomi" in c ? t(`prima.${c.tipo}`, { nomi: nomi(c.nomi), n: c.nomi.length }) : t(`prima.${c.tipo}`, { n: c.n });

  if (!puoPubblicare) {
    if (dati.stato !== "PUBBLICATA") return null;
    return (
      <aside className="space-y-2 rounded-2xl border border-brand-green/50 bg-brand-green-50 p-5">
        <p className="flex items-center gap-2 text-lg font-bold">
          <CheckCircle2 aria-hidden className="size-6 text-brand-green-text" />
          {t("prima.pubblicatiTitolo")}
        </p>
        <p className="text-base">{t("pubblicati")}</p>
      </aside>
    );
  }

  return (
    <aside aria-labelledby="prima-titolo" className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h3 id="prima-titolo" className="text-xl font-bold">{t("prima.titolo")}</h3>
      {controlli.length > 0 && (
        <ul className="space-y-3">
          {controlli.map((c) => {
            const { icona: Icona, tinta } = ICONA[c.tipo];
            return (
              <li key={c.tipo} className="flex gap-3 text-base leading-snug">
                <span aria-hidden className={`flex size-8 shrink-0 items-center justify-center rounded-full ${tinta}`}>
                  <Icona className="size-[18px]" />
                </span>
                <span className="pt-1">{testo(c)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <Button type="button" variant="brand" size="cta" className="h-14 w-full text-lg" disabled={pubblicando} onClick={onPubblica}>
        <Send aria-hidden />
        {dati.stato === "PUBBLICATA" ? t("pubblicaNuovi") : t("pubblica")}
      </Button>
      <p className="text-[15px] text-muted-foreground">{t("pubblicaAiuto")}</p>
    </aside>
  );
}

/** Il pannello di una cella: la risposta in sola lettura e i punti. */
function PannelloCella({ api, aperta, locale, onSalvato }: {
  api: string;
  aperta: CellaAperta;
  locale: "it" | "en";
  onSalvato: () => void;
}) {
  const t = useTranslations("esercizi.verifica.risultati.docente");
  const id = useId();
  const { riga, cella, numero } = aperta;
  const [dettaglio, setDettaglio] = useState<Dettaglio | null>(null);
  const [erroreDettaglio, setErroreDettaglio] = useState(false);
  const [valore, setValore] = useState(() => formattaPunti(cella.punti, locale));
  const [errore, setErrore] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let attivo = true;
    fetch(withBasePath(`${api}/risultati?tentativo=${encodeURIComponent(cella.tentativoId)}`))
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const corpo = (await res.json()) as Dettaglio;
        if (attivo) setDettaglio(corpo);
      })
      .catch(() => {
        if (attivo) setErroreDettaglio(true);
      });
    return () => {
      attivo = false;
    };
  }, [api, cella.tentativoId]);

  async function salva(punti: number | null) {
    setSalvando(true);
    setErrore(null);
    try {
      const res = await fetch(withBasePath(`${api}/punti`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tentativoId: cella.tentativoId, punti }),
      });
      if (res.ok) {
        onSalvato();
        return;
      }
      setErrore(res.status === 400 ? t("erroreValore", { max: formattaPunti(cella.puntiMax, locale) }) : t("erroreSalvataggio"));
    } catch {
      setErrore(t("erroreSalvataggio"));
    }
    setSalvando(false);
  }

  function invia(e: React.FormEvent) {
    e.preventDefault();
    const punti = leggiPunti(valore, cella.puntiMax);
    if (punti === null) {
      setErrore(t("erroreValore", { max: formattaPunti(cella.puntiMax, locale) }));
      return;
    }
    void salva(punti);
  }

  const manuale = dettaglio?.manuale ?? cella.manuale;

  return (
    <>
      <DialogHeader className="pr-8">
        <DialogTitle className="text-lg leading-snug break-words">{t("pannelloTitolo", { nome: riga.nome, n: numero })}</DialogTitle>
        <DialogDescription>{t("pannelloDescrizione")}</DialogDescription>
      </DialogHeader>
      {erroreDettaglio && <p role="alert" className="text-sm text-destructive">{t("erroreDettaglio")}</p>}
      {dettaglio && <RevisioneEsercizio seed={dettaglio.seed} content={dettaglio.content} state={dettaglio.state} locale={locale} vistaDocente />}
      <form onSubmit={invia} noValidate className="flex flex-wrap items-end gap-2 border-t pt-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-punti`} className="text-[15px] font-bold">{t("punti", { max: formattaPunti(cella.puntiMax, locale) })}</label>
          <Input
            id={`${id}-punti`}
            inputMode="decimal"
            value={valore}
            onChange={(e) => {
              setValore(e.target.value);
              setErrore(null);
            }}
            aria-invalid={errore ? true : undefined}
            className="h-11 w-28 text-lg"
          />
        </div>
        <Button type="submit" variant="brand" size="azione" disabled={salvando}>{t("salva")}</Button>
        {manuale && (
          <Button type="button" variant="outline" size="azione" disabled={salvando} onClick={() => void salva(null)}>
            {t("automatico")}
          </Button>
        )}
      </form>
      {errore && <p role="alert" className="text-sm text-destructive">{errore}</p>}
    </>
  );
}
