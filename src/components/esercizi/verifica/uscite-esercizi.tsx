"use client";

import { useTranslations } from "next-intl";
import { raggruppaUscite } from "@/lib/esercizi/uscite-esercizi";

/** In quali esercizi sono avvenute le uscite di uno studente, in una riga:
 * «esercizio 3, esercizio 5 (2 volte)». Monitoraggio, risultati e prova di
 * esempio del docente. Niente se nessuna uscita dice l'esercizio. */
export function EserciziUscite({ esercizi, className }: { esercizi: (number | null)[]; className?: string }) {
  const t = useTranslations("esercizi.verifica.uscite");
  const { perEsercizio, senzaEsercizio } = raggruppaUscite(esercizi);
  if (perEsercizio.length === 0) return null;
  const parti = perEsercizio.map(({ esercizio, volte }) =>
    volte > 1 ? t("esercizioVolte", { n: esercizio, volte }) : t("esercizio", { n: esercizio }),
  );
  if (senzaEsercizio > 0) parti.push(t("senzaEsercizio", { n: senzaEsercizio }));
  return <span className={className}>{parti.join(", ")}</span>;
}
