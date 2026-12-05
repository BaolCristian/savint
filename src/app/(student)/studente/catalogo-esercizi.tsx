"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button-variants";
import { StatoVuoto } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";

export type StatoCatalogo = "notStarted" | "inProgress" | "completed";

export type EsercizioCatalogo = {
  id: string;
  title: string;
  yearLevel: number;
  topic: string;
  difficulty: number;
  status: StatoCatalogo;
  dettaglioTentativo?: string;
};

function chiaveTesto(value: string) {
  return value.toLocaleLowerCase();
}

export function CatalogoEsercizi({ esercizi }: { esercizi: EsercizioCatalogo[] }) {
  const t = useTranslations("studentExercisesUi");
  const [ricerca, setRicerca] = useState("");
  const [argomento, setArgomento] = useState("");
  const [anno, setAnno] = useState("");
  const argomenti = useMemo(
    () => [...new Set(esercizi.map((e) => e.topic))].sort((a, b) => a.localeCompare(b)),
    [esercizi],
  );
  const anni = useMemo(() => [...new Set(esercizi.map((e) => e.yearLevel))].sort((a, b) => a - b), [esercizi]);
  const filtrati = useMemo(() => {
    const testo = chiaveTesto(ricerca.trim());
    return esercizi.filter((e) =>
      (!testo || chiaveTesto(`${e.title} ${e.topic}`).includes(testo)) &&
      (!argomento || e.topic === argomento) &&
      (!anno || e.yearLevel === Number(anno)),
    );
  }, [anno, argomento, esercizi, ricerca]);

  const azzera = () => {
    setRicerca("");
    setArgomento("");
    setAnno("");
  };

  // I campi alti 44 px e le righe intere cliccabili: sul telefono si
  // tocca con il pollice.
  const campo = "h-11 w-full min-w-0 rounded-xl border border-border bg-card text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
  return (
    <div className="space-y-4">
      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="relative block">
          <span className="sr-only">{t("catalogSearch")}</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={ricerca}
            onChange={(event) => setRicerca(event.target.value)}
            placeholder={t("catalogSearch")}
            className={cn(campo, "pl-10 pr-3 placeholder:text-muted-foreground")}
          />
        </label>
        <label className="sr-only" htmlFor="catalogo-argomento">{t("catalogTopic")}</label>
        <select
          id="catalogo-argomento"
          value={argomento}
          onChange={(event) => setArgomento(event.target.value)}
          className={cn(campo, "px-3")}
        >
          <option value="">{t("catalogAllTopics")}</option>
          {argomenti.map((voce) => <option key={voce} value={voce}>{voce}</option>)}
        </select>
        <label className="sr-only" htmlFor="catalogo-anno">{t("catalogYear")}</label>
        <select
          id="catalogo-anno"
          value={anno}
          onChange={(event) => setAnno(event.target.value)}
          className={cn(campo, "px-3")}
        >
          <option value="">{t("catalogAllYears")}</option>
          {anni.map((voce) => <option key={voce} value={voce}>{t("catalogYearValue", { year: voce })}</option>)}
        </select>
      </div>

      {filtrati.length === 0 ? (
        <StatoVuoto
          icona={Search}
          azione={
            <button type="button" onClick={azzera} className={buttonVariants({ variant: "outline", size: "azione" })}>
              {t("catalogReset")}
            </button>
          }
        >
          <p className="font-bold text-foreground">{t("catalogNoMatches")}</p>
        </StatoVuoto>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {filtrati.map((e) => (
            <li key={e.id}>
              <Link href={`/studente/esercizio/${e.id}`} className="flex min-h-16 min-w-0 items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-5">
                <span className="min-w-0">
                  <span className="block line-clamp-2 text-[17px] font-bold">{e.title}</span>
                  <span className="block text-[15px] text-muted-foreground">{t("catalogMetadata", { year: e.yearLevel, topic: e.topic, difficulty: e.difficulty })}</span>
                  {e.dettaglioTentativo && <span className={cn("block text-[15px] font-bold", e.status === "completed" ? "text-brand-green-text" : "text-brand-blue-text")}>{e.dettaglioTentativo}</span>}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[15px] font-bold text-brand-blue-text">
                  {t(e.status === "inProgress" ? "continue" : e.status === "completed" ? "practiceAgain" : "start")}
                  <ChevronRight aria-hidden className="size-[18px]" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
