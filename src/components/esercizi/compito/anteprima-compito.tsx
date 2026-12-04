"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlayerEsercizioLazy } from "@/components/esercizi/player/player-esercizio-lazy";
import { semeNumeriUguali } from "@/lib/esercizi/seme-numeri";

/** Un sorteggio per i numeri dell'anteprima — stessa tecnica di
 * `nuovoSorteggio` in anteprima-docente-client.tsx: non un identificatore
 * univoco, solo un seme qualunque (lo studente avrà i suoi: i semi per
 * studente sono per tentativo). */
function nuovoSorteggio(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** `versioneId`: la `EsercizioVersione` mostrata, la stessa che il compito
 * terrà in `drawnVersionIds` — serve a dare all'anteprima i numeri di una
 * verifica con numeri uguali (`semeComune`). */
export type EsercizioInAnteprima = { esercizioId: string; versioneId?: string; titolo: string; content: unknown };

/** L'anteprima di un compito intero "come la vedono i ragazzi" (spec,
 * "Anteprima del compito"): gli esercizi uno dopo l'altro, "Esercizio 2 di
 * 7", avanti e indietro, nello STESSO player dello studente in modalità
 * locale (`soloLocale`: nessuna chiamata di rete, nessun `Tentativo` —
 * come `AnteprimaDocenteClient`, un docente che prova il compito non deve
 * comparire fra le consegne).
 *
 * Usata prima di assegnare (pagina Nuovo compito, sull'estrazione del
 * riepilogo) e dopo (pagina "anteprima" del compito assegnato). `avviso`
 * è la scritta del modo "diverse per studente" prima di assegnare
 * ("Esempio: ogni studente avrà la sua estrazione"): chi la usa decide se
 * serve, qui si mostra soltanto. Possono essere più d'uno (esercizi diversi
 * E numeri diversi per studente): ognuno sulla sua riga, nessuno si perde.
 *
 * `semeComune`: in una verifica con numeri uguali per tutti, il seme del
 * compito (quello che la pagina manda alla rotta). Allora ogni esercizio con
 * `versioneId` usa `semeNumeriUguali(semeComune, versioneId)`, cioè proprio
 * il seme che avranno gli studenti: i numeri visti sono i loro.
 *
 * Un solo seme per tutta l'anteprima, scelto al montaggio: chi cambia
 * l'estrazione rimonta il componente (`key`), e un esercizio rivisto con
 * "Indietro" ha gli stessi numeri di prima. */
export function AnteprimaCompito({
  esercizi,
  locale,
  avviso,
  semeComune,
}: {
  esercizi: EsercizioInAnteprima[];
  locale: "it" | "en";
  avviso?: string | string[];
  semeComune?: string;
}) {
  const t = useTranslations("esercizi.nuovoCompito.anteprimaCompito");
  const [indice, setIndice] = useState(0);
  const [sorteggio] = useState(nuovoSorteggio);

  if (esercizi.length === 0) return <p className="text-sm text-muted-foreground">{t("vuota")}</p>;

  // Un elenco più corto di prima (non dovrebbe capitare: chi cambia gli
  // esercizi rimonta il componente) non deve lasciare l'indice fuori.
  const i = Math.min(indice, esercizi.length - 1);
  const corrente = esercizi[i]!;
  const seed =
    semeComune !== undefined && corrente.versioneId
      ? semeNumeriUguali(semeComune, corrente.versioneId)
      : `${sorteggio}-${i}`;
  const avvisi = (Array.isArray(avviso) ? avviso : [avviso]).filter((a): a is string => !!a);

  return (
    <section className="space-y-3">
      {avvisi.length > 0 && (
        <div className="space-y-1 rounded-lg bg-brand-orange-50 px-3 py-2 text-sm font-medium text-brand-ink">
          {avvisi.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground" aria-live="polite">
            {t("posizione", { i: i + 1, n: esercizi.length })}
          </p>
          <h3 className="text-lg font-semibold">{corrente.titolo}</h3>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setIndice(i - 1)} disabled={i === 0}>
            <ChevronLeft aria-hidden="true" />
            {t("precedente")}
          </Button>
          <Button type="button" variant="outline" onClick={() => setIndice(i + 1)} disabled={i === esercizi.length - 1}>
            {t("successivo")}
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>
      {/* `key`: il player carica la domanda una volta sola al montaggio
          (vedi player-esercizio.tsx), quindi un esercizio diverso — o un
          seme diverso, se il docente passa da numeri diversi a uguali con
          l'anteprima aperta — deve rimontarlo da capo. */}
      <div key={`${i}-${corrente.esercizioId}-${seed}`} className="rounded-lg border bg-background p-2 sm:p-3">
        <PlayerEsercizioLazy
          tentativoId={`anteprima-compito-${i}-${corrente.esercizioId}-${sorteggio}`}
          esercizioId={corrente.esercizioId}
          seed={seed}
          content={corrente.content}
          statoIniziale={null}
          lastActivityAt={new Date()}
          locale={locale}
          soloLocale
        />
      </div>
    </section>
  );
}
