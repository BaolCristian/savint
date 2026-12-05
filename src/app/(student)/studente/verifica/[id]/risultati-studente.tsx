"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, ClipboardCheck, Clock, Dumbbell } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { formattaPunti } from "@/components/esercizi/verifica/data-verifica";
import { RevisioneEsercizio } from "@/components/esercizi/verifica/revisione-esercizio";
import {
  Barra,
  CasellaPunteggio,
  EtichettaStato,
  IntestazionePagina,
  LegendaFasce,
  Pannello,
  RiquadroSintesi,
  TONO_TENUE,
  type Tono,
} from "@/components/esercizi/registro/registro";
import { STILE_FASCIA, STILE_NEUTRO, fasciaPunteggio, type Fascia } from "@/components/esercizi/registro/fasce";
import { cn } from "@/lib/utils";
// Solo il tipo: risultati-verifica.ts legge il database e non entra nel bundle.
import type { RisultatiStudente as Dati } from "@/lib/esercizi/risultati-verifica";

/** Il tono dell'etichetta di una fascia: lo stesso colore delle caselle. */
const TONO_FASCIA: Record<Fascia, Tono> = { alto: "verde", medio: "arancio", basso: "magenta" };

/**
 * I risultati della verifica per lo studente, solo quando la SUA prova è
 * pubblicata (`risultati` null altrimenti: «Risultati non ancora
 * pubblicati»). Il totale è quello finale, sulla scala della verifica
 * completa; per ogni esercizio i punti, la revisione con correzione,
 * risposta attesa e svolgimento, e il link per allenarsi di nuovo (pratica
 * libera, senza effetti sulla verifica). Niente uscite, niente misure.
 *
 * Nel linguaggio del registro a colori, come la tabella del docente: in
 * cima il riquadro col punteggio, poi una casella colorata col numero per
 * ogni esercizio (porta alla sua correzione), la legenda delle fasce e, una
 * sotto l'altra, le correzioni.
 */
export function RisultatiStudente({ risultati, locale }: { risultati: Dati | null; locale: "it" | "en" }) {
  const t = useTranslations("esercizi.verifica.risultati.studente");
  const f = (n: number) => formattaPunti(n, locale);

  if (!risultati) {
    return (
      <section className="space-y-6">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
          <span aria-hidden className={cn("flex size-14 items-center justify-center rounded-2xl", TONO_TENUE.blu)}>
            <Clock className="size-7" />
          </span>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.01em] md:text-[2.125rem]">{t("nonPubblicati")}</h1>
          <p className="max-w-2xl text-base text-foreground/85 md:text-[17px]">{t("nonPubblicatiSpiegazione")}</p>
        </div>
        <Link href="/studente" className={cn(buttonVariants({ variant: "brand", size: "cta" }), "w-full sm:w-auto")}>
          <ArrowLeft aria-hidden className="size-5" />
          {t("tornaHome")}
        </Link>
      </section>
    );
  }

  const fascia = fasciaPunteggio(risultati.finale, risultati.totalePieno);
  const pieni = risultati.esercizi.filter((e) => e.puntiMax > 0 && e.punti >= e.puntiMax).length;

  return (
    <div className="space-y-8">
      <IntestazionePagina
        ritorno={{ href: "/studente", testo: t("tornaHome") }}
        icona={ClipboardCheck}
        tinta={TONO_TENUE.magenta}
        titolo={t("titolo")}
      />

      <section aria-label={t("punteggio")} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RiquadroSintesi etichetta={t("punteggio")} className="space-y-2 px-5 py-4">
          <p className="text-2xl leading-snug font-bold tabular-nums md:text-[1.75rem]">
            {t("totale", { finale: f(risultati.finale), totalePieno: f(risultati.totalePieno), percentuale: f(risultati.percentuale) })}
          </p>
          <Barra
            valore={risultati.finale}
            massimo={risultati.totalePieno}
            colore={fascia ? STILE_FASCIA[fascia].barra : STILE_NEUTRO.barra}
            className="h-3"
          />
          {fascia && <EtichettaStato tono={TONO_FASCIA[fascia]}>{t(`fascia.${fascia}`)}</EtichettaStato>}
        </RiquadroSintesi>
        <RiquadroSintesi
          etichetta={t("pieni")}
          valore={pieni}
          unita={t("su", { m: risultati.esercizi.length })}
          className="px-5 py-4"
        />
      </section>

      <Pannello id="per-esercizio" titolo={t("perEsercizio")} descrizione={t("perEsercizioAiuto")}>
        <ul className="grid grid-cols-3 gap-2.5 min-[420px]:grid-cols-4 sm:grid-cols-6">
          {risultati.esercizi.map((e) => (
            <li key={e.numero} className="flex flex-col items-center gap-1">
              <span aria-hidden className="text-sm font-bold text-muted-foreground">{t("casellaBreve", { n: e.numero })}</span>
              {/* La casella porta alla correzione dell'esercizio, più sotto. */}
              <a
                href={`#esercizio-${e.numero}`}
                aria-label={t("casella", { n: e.numero, punti: f(e.punti), max: f(e.puntiMax) })}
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

      {risultati.esercizi.map((e) => {
        const fasciaEsercizio = fasciaPunteggio(e.punti, e.puntiMax);
        return (
          <section key={e.numero} aria-labelledby={`esercizio-${e.numero}`} className="scroll-mt-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-6">
              <div className="flex min-w-0 items-start gap-3">
                {/* Il numero è già nel titolo: la casella è solo il colore. */}
                <span aria-hidden className="w-14 shrink-0">
                  <CasellaPunteggio punti={e.punti} massimo={e.puntiMax} testo={f(e.punti)} dimensione="piccola" />
                </span>
                <div className="min-w-0">
                  <h2 id={`esercizio-${e.numero}`} className="scroll-mt-6 text-xl leading-snug font-bold">
                    {t("esercizio", { numero: e.numero, punti: f(e.punti), puntiMax: f(e.puntiMax) })}
                  </h2>
                  <p className="text-[15px] break-words text-muted-foreground">
                    {e.titolo}
                    {fasciaEsercizio && <span className="sr-only">{`, ${t(`fascia.${fasciaEsercizio}`)}`}</span>}
                  </p>
                </div>
              </div>
              <Link
                href={`/studente/esercizio/${e.esercizioId}`}
                title={t("esercitatiAiuto")}
                className={cn(buttonVariants({ variant: "outline", size: "azione" }), "w-full sm:w-auto")}
              >
                <Dumbbell aria-hidden="true" className="size-[18px]" />
                {t("esercitati")}
              </Link>
            </div>
            <RevisioneEsercizio seed={e.seed} content={e.content} state={e.state} locale={locale} />
          </section>
        );
      })}
    </div>
  );
}
