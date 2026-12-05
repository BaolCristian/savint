"use client";

import { useId, useMemo } from "react";
import { useTranslations } from "next-intl";
import { renderLatex } from "@savint/engine";
import { Input } from "@/components/ui/input";
import { TastieraSimboli, useTastieraSimboli } from "@/components/esercizi/tastiera-simboli";
import { Formula } from "../formula";
import type { InputParteProps } from "./index";

/** `jme`: la risposta è un'espressione matematica in sintassi JME, testo
 * libero (lettere, operatori, parentesi: non un `inputMode` numerico).
 *
 * Solo la variante non in linea ha la tastiera di simboli e l'anteprima:
 * quella in linea sta in mezzo alla frase di un gapfill, dove una riga di
 * tasti romperebbe l'impaginazione (vedi `numero.tsx` per lo stesso
 * ragionamento sul contenitore `span`). */
export function InputEspressione({ parte, valore, onChange, disabilitato, inLinea }: InputParteProps) {
  const t = useTranslations("esercizi");
  // Unico per ogni campo montato, non solo per parte: nella verifica tutti
  // gli esercizi sono nella pagina insieme e ognuno ha una parte «p0».
  const id = `${useId()}-campo-${parte.path}`;
  const testo = typeof valore === "string" ? valore : "";
  const { campoRef, inserisciSimbolo } = useTastieraSimboli(testo, onChange);

  // Il motore lancia sulla maggior parte dei prefissi non validi ("12*x^" lo
  // è, come ogni suo prefisso), ma non su tutti: `sqrt()` (l'argomento
  // mancante appena premuto il tasto radice, prima che lo studente scriva
  // qualcosa) non lancia e produce invece "\sqrt{ undefined }" — un buco
  // del motore che non si può chiudere da qui (non si tocca
  // `packages/engine`). Si scarta anche questo caso, non solo quello che
  // lancia: mostrare la parola "undefined" dentro una radice sarebbe un
  // errore del motore travestito da anteprima.
  const anteprimaLatex = useMemo(() => {
    const espressione = testo.trim();
    if (!espressione) return null;
    try {
      const latex = renderLatex(espressione);
      return /\bundefined\b/.test(latex) ? null : latex;
    } catch {
      return null;
    }
  }, [testo]);

  const contenuto = (
    <>
      <label htmlFor={id} className="sr-only">
        {t("rispostaEspressione")}
      </label>
      <Input
        id={id}
        ref={campoRef}
        inputMode="text"
        autoComplete="off"
        placeholder={inLinea ? undefined : t("segnapostoEspressione")}
        className={inLinea ? "h-11 rounded-lg bg-card px-3 text-base md:text-base w-40" : "h-11 max-w-md rounded-xl bg-card px-3.5 text-lg md:text-lg"}
        value={testo}
        disabled={disabilitato}
        onChange={(e) => onChange(e.target.value)}
      />
    </>
  );

  if (inLinea) {
    // Vedi `numero.tsx`: in linea il contenitore è uno `span`, perché il
    // campo sta dentro la frase del prompt di un gapfill.
    return <span className="inline-flex items-center gap-2 align-middle">{contenuto}</span>;
  }

  return (
    <div className="flex flex-col gap-2.5">
      <TastieraSimboli onInserisci={inserisciSimbolo} disabilitato={disabilitato} />
      <div className="flex items-center gap-2">{contenuto}</div>
      {anteprimaLatex !== null && (
        <div className="flex items-center gap-2 text-[15px] text-muted-foreground">
          <span>{t("anteprimaEspressione")}</span>
          <Formula tex={anteprimaLatex} />
        </div>
      )}
    </div>
  );
}
