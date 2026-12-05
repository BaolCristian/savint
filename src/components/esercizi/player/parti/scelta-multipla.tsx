"use client";

import { useId } from "react";
import { ContenutoHtml } from "../contenuto-html";
import type { InputParteProps } from "./index";

/** `m_n_2`: più scelte indipendenti, la risposta è un vettore di booleani
 * (una voce per scelta, nessuna correzione applicata qui). */
export function InputSceltaMultipla({ parte, valore, onChange, disabilitato }: InputParteProps) {
  const scelte = parte.scelte ?? [];
  const stato: boolean[] = Array.isArray(valore) ? (valore as boolean[]) : scelte.map(() => false);

  function commuta(i: number) {
    const copia = [...stato];
    copia[i] = !copia[i];
    onChange(copia);
  }

  // Mostrate nell'ordine mescolato per questo studente; le spunte restano
  // nell'ordine originale, quello che il motore si aspetta.
  const ordine = parte.ordine ?? scelte.map((_, i) => i);
  // Unico per ogni campo montato, non solo per parte: nella verifica tutti
  // gli esercizi sono nella pagina insieme e ognuno ha una parte «p0».
  const base = `${useId()}-scelta-${parte.path}`;
  return (
    <div className="space-y-1">
      {ordine.map((i) => {
        const html = scelte[i] ?? "";
        const id = `${base}-${i}`;
        return (
          <div key={id} className="flex items-center gap-2">
            <input
              type="checkbox"
              id={id}
              checked={stato[i] ?? false}
              disabled={disabilitato}
              onChange={() => commuta(i)}
            />
            <label htmlFor={id}>
              <ContenutoHtml html={html} />
            </label>
          </div>
        );
      })}
    </div>
  );
}
