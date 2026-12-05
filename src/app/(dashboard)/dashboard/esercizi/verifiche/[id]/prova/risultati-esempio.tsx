"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ClipboardCheck, LogOut, RotateCcw } from "lucide-react";
import type { QuestionState } from "@savint/engine";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { formattaPunti } from "@/components/esercizi/verifica/data-verifica";
import { RevisioneEsercizio } from "@/components/esercizi/verifica/revisione-esercizio";
import { EserciziUscite } from "@/components/esercizi/verifica/uscite-esercizi";
import {
  CasellaPunteggio,
  IntestazionePagina,
  LegendaFasce,
  Pannello,
  RiquadroSintesi,
  TONO_TENUE,
  TotalePunteggio,
} from "@/components/esercizi/registro/registro";
import { withBasePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";
// Solo il tipo: prova-esempio.ts legge il database e non entra nel bundle.
import type { EsercizioEsempio } from "@/lib/esercizi/prova-esempio";
import { correggiProvaEsempio, type RisultatiEsempio as Dati } from "./correzione-esempio";

export interface RisultatiEsempioProps {
  compitoId: string;
  esercizi: Omit<EsercizioEsempio, "content">[];
  totalePieno: number;
  /** L'ultimo stato salvato di ogni esercizio (tentativoId → stato). Si
   * legge al momento della correzione: allo scadere la coda dei salvataggi
   * finisce di svuotarsi dopo che la schermata finale è già comparsa. */
  leggiStati: () => Map<string, QuestionState>;
  uscite: number;
  /** Per ogni uscita l'esercizio in cui è avvenuta (null se non si sa). */
  esercizioUscite?: (number | null)[];
  tempoScaduto: boolean;
  locale: "it" | "en";
  onRicomincia: () => void;
}

/**
 * Il risultato della prova di esempio, come lo vedrà lo studente dopo la
 * pubblicazione: totale sulla scala della verifica, punti di ogni esercizio
 * e la revisione con correzione, risposta attesa e svolgimento. In più le
 * uscite registrate durante la prova (lo studente non le vede: il docente
 * sì). I contenuti originali arrivano solo ora, dopo la consegna, dalla
 * rotta di sola lettura `.../esempio`; la correzione si fa qui.
 */
export function RisultatiEsempio({ compitoId, esercizi, totalePieno, leggiStati, uscite, esercizioUscite = [], tempoScaduto, locale, onRicomincia }: RisultatiEsempioProps) {
  const t = useTranslations("esercizi.verifica.risultati.studente");
  const tEsempio = useTranslations("esercizi.verifica.provaEsempio");
  const tDocente = useTranslations("esercizi.verifica.risultati.docente");
  const f = (n: number) => formattaPunti(n, locale);
  const [risultati, setRisultati] = useState<Dati | null>(null);
  const [errore, setErrore] = useState(false);

  const carica = useCallback(async () => {
    setErrore(false);
    try {
      const query = new URLSearchParams(esercizi.map((e) => ["versione", e.versioneId]));
      const r = await fetch(withBasePath(`/api/esercizi/verifiche/${compitoId}/esempio?${query}`), { cache: "no-store" });
      if (!r.ok) throw new Error(`esempio: ${r.status}`);
      const { contenuti } = (await r.json()) as { contenuti: Record<string, unknown> };
      setRisultati(correggiProvaEsempio(esercizi, leggiStati(), contenuti, totalePieno, locale));
    } catch {
      setErrore(true);
    }
  }, [compitoId, esercizi, leggiStati, totalePieno, locale]);

  useEffect(() => {
    // Una volta, alla consegna: chi ricomincia monta un'altra prova.
    void carica();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tStudente = (n: number, punti: number, max: number) => t("casella", { n, punti: f(punti), max: f(max) });

  return (
    <div className="space-y-8">
      {/* Come la pagina dei risultati dello studente: intestazione, il
          punteggio, le caselle colorate col numero di ogni esercizio, poi
          la correzione esercizio per esercizio. In più le uscite (le vede
          solo il docente) e, in alto, le due azioni della prova. */}
      <IntestazionePagina
        icona={ClipboardCheck}
        tinta={TONO_TENUE.magenta}
        titolo={t("titolo")}
        descrizione={tempoScaduto ? <p>{tEsempio("consegnataAllaScadenza")}</p> : undefined}
        azione={
          <>
            <Link
              href={`/dashboard/esercizi/verifiche/${compitoId}`}
              className={cn(buttonVariants({ variant: "outline", size: "cta" }), "w-full sm:w-auto")}
            >
              {tEsempio("tornaVerifica")}
            </Link>
            <Button type="button" variant="brand" size="cta" className="w-full sm:w-auto" onClick={onRicomincia}>
              <RotateCcw aria-hidden="true" />
              {tEsempio("ricomincia")}
            </Button>
          </>
        }
      />

      <section aria-label={t("punteggio")} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RiquadroSintesi etichetta={t("punteggio")} className="space-y-2 px-5 py-4">
          {risultati ? (
            <>
              <TotalePunteggio
                punti={risultati.finale}
                massimo={risultati.totalePieno}
                testo={f(risultati.finale)}
                testoMassimo={tDocente("suPieno", { pieno: f(risultati.totalePieno) })}
                className="[&>span:first-child]:text-[1.75rem]"
              />
              <p className="text-[15px] text-foreground/85 tabular-nums">
                {t("totale", { finale: f(risultati.finale), totalePieno: f(risultati.totalePieno), percentuale: f(risultati.percentuale) })}
              </p>
            </>
          ) : errore ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">{tEsempio("erroreCorrezione")}</p>
              <Button type="button" variant="outline" size="azione" onClick={() => void carica()}>{tEsempio("riprova")}</Button>
            </div>
          ) : (
            <p role="status" className="text-base text-muted-foreground">{tEsempio("caricamento")}</p>
          )}
        </RiquadroSintesi>
        <div className={cn("min-w-0 space-y-1.5 rounded-2xl border px-5 py-4", uscite > 0 ? "border-brand-orange/50 bg-brand-orange-50" : "border-border bg-card")}>
          <p className="flex items-center gap-2 text-base font-bold">
            <LogOut aria-hidden="true" className={cn("size-5 shrink-0", uscite > 0 ? "text-brand-orange-text" : "text-muted-foreground")} />
            {tEsempio("uscite", { n: uscite })}
          </p>
          {/* In quale esercizio («esercizio 3, esercizio 5»), come nel
              monitoraggio vero. */}
          <EserciziUscite esercizi={esercizioUscite} className="block pl-7 text-[15px] text-brand-orange-text" />
        </div>
      </section>

      {risultati && risultati.esercizi.length > 0 && (
        <Pannello id="per-esercizio" titolo={t("perEsercizio")} descrizione={t("perEsercizioAiuto")}>
          <ul className="grid grid-cols-3 gap-2.5 min-[420px]:grid-cols-4 sm:grid-cols-6">
            {risultati.esercizi.map((e) => (
              <li key={e.numero} className="flex flex-col items-center gap-1">
                <span aria-hidden className="text-sm font-bold text-muted-foreground">{t("casellaBreve", { n: e.numero })}</span>
                {/* La casella porta alla correzione dell'esercizio, più sotto. */}
                <a
                  href={`#esercizio-${e.numero}`}
                  aria-label={tStudente(e.numero, e.punti, e.puntiMax)}
                  className="block w-full rounded-[10px] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
                >
                  <CasellaPunteggio punti={e.punti} massimo={e.puntiMax} testo={f(e.punti)} />
                </a>
                <span aria-hidden className="text-[13px] text-muted-foreground tabular-nums">{t("casellaMax", { max: f(e.puntiMax) })}</span>
              </li>
            ))}
          </ul>
          <LegendaFasce testi={{ alto: t("fascia.alto"), medio: t("fascia.medio"), basso: t("fascia.basso") }} />
        </Pannello>
      )}

      {risultati?.esercizi.map((e) => (
        <section key={e.numero} aria-labelledby={`esercizio-${e.numero}`} className="scroll-mt-6 space-y-4">
          <div className="flex items-start gap-3 border-t border-border pt-6">
            {/* Il numero è già nel titolo: la casella è solo il colore. */}
            <span aria-hidden className="w-14 shrink-0">
              <CasellaPunteggio punti={e.punti} massimo={e.puntiMax} testo={f(e.punti)} dimensione="piccola" />
            </span>
            <h2 id={`esercizio-${e.numero}`} className="min-w-0 scroll-mt-6 pt-1.5 text-xl leading-snug font-bold">
              {t("esercizio", { numero: e.numero, punti: f(e.punti), puntiMax: f(e.puntiMax) })}
            </h2>
          </div>
          <RevisioneEsercizio seed={e.seed} content={e.content} state={e.state} locale={locale} />
        </section>
      ))}
    </div>
  );
}
