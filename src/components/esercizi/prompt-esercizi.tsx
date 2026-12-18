"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Check, Copy, FileUp, Sparkles } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { promptEsercizi } from "@/lib/esercizi/importa/prompt";

/** Le classi della secondaria di secondo grado: diventano `meta.anno`. */
const CLASSI = [1, 2, 3, 4, 5] as const;

const QUANTI_MIN = 1;
const QUANTI_MAX = 30;
const QUANTI_DI_PARTENZA = 5;

/** `promptEsercizi` non controlla i limiti: lo fa questo modulo. Un campo vuoto
 * o illeggibile vale il minimo, così il prompt mostrato è sempre sensato. */
function quantiNeiLimiti(valore: string): number {
  const n = Math.trunc(Number(valore));
  if (valore.trim() === "" || !Number.isFinite(n)) return QUANTI_MIN;
  return Math.min(QUANTI_MAX, Math.max(QUANTI_MIN, n));
}

// Registro a colori: token del tema (reggono il tema scuro), campi alti
// quanto un pulsante di riga, fuoco visibile.
const CLASSE_CAMPO =
  "h-11 w-full rounded-xl border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** Il modulo della pagina "Crea esercizi con l'IA": il docente sceglie
 * materia, argomento, classe e quanti esercizi, copia il prompt per un'IA esterna e
 * poi importa il JSON che ne esce dalla pagina di import della redazione. */
export function PromptEsercizi() {
  const t = useTranslations("ai.esercizi");
  const locale = useLocale() === "en" ? "en" : "it";

  const [materia, setMateria] = useState("");
  const [argomento, setArgomento] = useState("");
  const [classe, setClasse] = useState(1);
  // Il campo tiene il testo scritto (si può svuotarlo per riscriverlo);
  // il prompt usa sempre il numero riportato fra 1 e 30.
  const [quantiTesto, setQuantiTesto] = useState(String(QUANTI_DI_PARTENZA));
  const [copia, setCopia] = useState<"no" | "fatta" | "fallita">("no");

  const quanti = quantiNeiLimiti(quantiTesto);
  const testoPrompt = useMemo(
    () =>
      promptEsercizi(
        {
          // Vuota vale la materia di partenza: il prompt resta una frase sensata.
          materia: materia.trim() || t("materiaPredefinita"),
          argomento: argomento.trim() || t("argomentoSegnaposto"),
          classe,
          quanti,
        },
        locale,
      ),
    [materia, argomento, classe, quanti, locale, t],
  );

  async function copiaPrompt() {
    try {
      await navigator.clipboard.writeText(testoPrompt);
      setCopia("fatta");
    } catch {
      // Appunti negati dal browser (permessi, pagina non sicura): lo si dice,
      // come nella pagina di import, invece di far credere di aver copiato.
      setCopia("fallita");
    }
    setTimeout(() => setCopia("no"), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Sparkles aria-hidden className="size-5 text-brand-violet-text" />
            {t("titolo")}
          </h2>
          <p className="text-[15px] text-muted-foreground">{t("istruzioni")}</p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="esercizi-materia"
            className="block text-base font-bold"
          >
            {t("materia")}
          </label>
          <input
            id="esercizi-materia"
            type="text"
            value={materia}
            onChange={(e) => setMateria(e.target.value)}
            placeholder={t("materiaPlaceholder")}
            className={CLASSE_CAMPO}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="esercizi-argomento"
            className="block text-base font-bold"
          >
            {t("argomento")}
          </label>
          <input
            id="esercizi-argomento"
            type="text"
            value={argomento}
            onChange={(e) => setArgomento(e.target.value)}
            placeholder={t("argomentoPlaceholder")}
            className={CLASSE_CAMPO}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="esercizi-classe"
              className="block text-base font-bold"
            >
              {t("classe")}
            </label>
            <select
              id="esercizi-classe"
              value={classe}
              onChange={(e) => setClasse(Number(e.target.value))}
              className={CLASSE_CAMPO}
            >
              {CLASSI.map((anno) => (
                <option key={anno} value={anno}>
                  {t("classeOpzione", { anno })}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="esercizi-quanti"
              className="block text-base font-bold"
            >
              {t("quanti")}
            </label>
            <input
              id="esercizi-quanti"
              type="number"
              inputMode="numeric"
              min={QUANTI_MIN}
              max={QUANTI_MAX}
              step={1}
              value={quantiTesto}
              onChange={(e) => setQuantiTesto(e.target.value)}
              onBlur={() => setQuantiTesto(String(quanti))}
              aria-describedby="esercizi-quanti-aiuto"
              className={CLASSE_CAMPO}
            />
            <p id="esercizi-quanti-aiuto" className="text-[13px] text-muted-foreground">
              {t("quantiAiuto")}
            </p>
          </div>
        </div>
      </div>

      <div className="relative">
        {/* Copiare il prompt è l'azione principale della pagina: il pulsante
            pieno, sopra il testo che copia. */}
        <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1">
          <Button variant="brand" size="azione" onClick={copiaPrompt}>
            {copia === "fatta" ? (
              <>
                <Check aria-hidden className="size-[18px]" />
                {t("copiato")}
              </>
            ) : (
              <>
                <Copy aria-hidden className="size-[18px]" />
                {t("copia")}
              </>
            )}
          </Button>
          {copia === "fallita" && (
            <p className="rounded-lg bg-card px-2 py-1 text-[15px] font-bold text-destructive">{t("copiaNonRiuscita")}</p>
          )}
        </div>
        <pre
          data-testid="prompt-esercizi"
          className="max-h-[60vh] overflow-x-auto overflow-y-auto rounded-2xl border border-border bg-muted/50 p-5 pt-16 text-[15px] leading-relaxed whitespace-pre-wrap text-foreground/85 sm:pt-5 sm:pr-40"
        >
          {testoPrompt}
        </pre>
      </div>

      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <Link href="/dashboard/esercizi/redazione/importa" className={buttonVariants({ variant: "outline", size: "azione" })}>
          <FileUp aria-hidden className="size-[18px]" />
          {t("importa")}
        </Link>
        <p className="text-[15px] text-muted-foreground">{t("importaSuggerimento")}</p>
      </div>
    </div>
  );
}
