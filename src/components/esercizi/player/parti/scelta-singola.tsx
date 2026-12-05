"use client";

import { useId } from "react";
import { ContenutoHtml } from "../contenuto-html";
import type { InputParteProps } from "./index";

/** `1_n_2`: una sola scelta ammessa, la risposta è l'indice scelto. */
export function InputSceltaSingola({ parte, valore, onChange, disabilitato }: InputParteProps) {
  const scelte = parte.scelte ?? [];
  // Unico per ogni campo montato, non solo per parte: nella verifica tutti
  // gli esercizi sono nella pagina insieme e ognuno ha una parte «p0».
  const nome = `${useId()}-scelta-${parte.path}`;
  // Mostrate nell'ordine mescolato per questo studente, ma ogni scelta tiene
  // il suo indice originale: è quello che il motore si aspetta.
  const ordine = parte.ordine ?? scelte.map((_, i) => i);
  return (
    <div className="space-y-2" role="radiogroup">
      {ordine.map((i) => {
        const html = scelte[i] ?? "";
        const id = `${nome}-${i}`;
        return (
          <div key={id} className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-card px-3.5 has-[:checked]:border-brand-blue has-[:checked]:bg-brand-blue-50 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
            <input
              type="radio"
              className="size-5 shrink-0 accent-brand-blue-strong"
              id={id}
              name={nome}
              checked={valore === i}
              disabled={disabilitato}
              onChange={() => onChange(i)}
            />
            <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-2.5 text-base md:text-[17px]">
              <ContenutoHtml html={html} />
            </label>
          </div>
        );
      })}
    </div>
  );
}
