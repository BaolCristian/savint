"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LogOut, RotateCcw, Trophy } from "lucide-react";
import type { QuestionState } from "@savint/engine";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { formattaPunti } from "@/components/esercizi/verifica/data-verifica";
import { RevisioneEsercizio } from "@/components/esercizi/verifica/revisione-esercizio";
import { EserciziUscite } from "@/components/esercizi/verifica/uscite-esercizi";
import { withBasePath } from "@/lib/base-path";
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

  const azioni = (
    <div className="flex flex-wrap gap-2">
      <Button type="button" className="min-h-11 rounded-xl" onClick={onRicomincia}>
        <RotateCcw aria-hidden="true" className="size-4" />
        {tEsempio("ricomincia")}
      </Button>
      <Link href={`/dashboard/esercizi/verifiche/${compitoId}`} className={`${buttonVariants({ variant: "outline" })} min-h-11 rounded-xl`}>
        {tEsempio("tornaVerifica")}
      </Link>
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="space-y-2 border-b border-brand-green/20 bg-brand-green/5 p-6 sm:p-8">
          <Trophy aria-hidden="true" className="mb-3 size-10 text-brand-green" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("titolo")}</h1>
          {tempoScaduto && <p className="text-slate-700">{tEsempio("consegnataAllaScadenza")}</p>}
          {risultati && (
            <p className="text-xl font-semibold text-slate-900">
              {t("totale", { finale: f(risultati.finale), totalePieno: f(risultati.totalePieno), percentuale: f(risultati.percentuale) })}
            </p>
          )}
          <p className="flex items-center gap-2 text-slate-700">
            <LogOut aria-hidden="true" className="size-4 text-brand-orange" />
            {tEsempio("uscite", { n: uscite })}
          </p>
          {/* In quale esercizio («esercizio 3, esercizio 5»), come nel
              monitoraggio vero. */}
          <EserciziUscite esercizi={esercizioUscite} className="block pl-6 text-sm text-brand-orange" />
        </div>
        <div className="space-y-3 p-6 sm:p-8">
          {!risultati && !errore && <p role="status" className="text-sm text-slate-600">{tEsempio("caricamento")}</p>}
          {errore && (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm font-medium text-red-700">{tEsempio("erroreCorrezione")}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void carica()}>{tEsempio("riprova")}</Button>
            </div>
          )}
          {azioni}
        </div>
      </header>

      {risultati?.esercizi.map((e) => (
        <section key={e.numero} aria-labelledby={`esercizio-${e.numero}`} className="space-y-4">
          <h2 id={`esercizio-${e.numero}`} className="text-lg font-semibold text-slate-900">
            {t("esercizio", { numero: e.numero, punti: f(e.punti), puntiMax: f(e.puntiMax) })}
          </h2>
          <RevisioneEsercizio seed={e.seed} content={e.content} state={e.state} locale={locale} />
        </section>
      ))}
    </div>
  );
}
