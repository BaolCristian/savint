"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { withBasePath } from "@/lib/base-path";

export interface DuplicaButtonTesti {
  duplica: string;
  duplicaInCorso: string;
  duplicaErrore: string;
}

/** Il pulsante "duplica": ricreato dopo che l'onda finale di correzioni lo
 * aveva tolto ovunque (item I4) invece di restringerlo alle sole righe già
 * modificabili, che era la correzione richiesta — la duplicazione resta il
 * percorso più battuto per un docente che parte da un esercizio che
 * funziona già, invece che da un modulo vuoto (vedi la specifica).
 *
 * Compare SOLO sulle righe già modificabili dell'elenco
 * (`redazione-elenco-client.tsx`): `duplicaEsercizio` (redazione.ts) copia
 * il contenuto GREZZO dell'ultima versione senza guardare `daNumbas`, quindi
 * duplicare una riga di sola lettura produrrebbe un'altra riga di sola
 * lettura, identica nel verdetto — un vicolo cieco travestito da via
 * d'uscita, e la ragione per cui I4 lo aveva tolto da lì resta valida. Non
 * compare più nella pagina di modifica raggiunta per URL diretto su un
 * esercizio non rappresentabile (`[id]/page.tsx`): stessa ragione. */
export function DuplicaButton({ esercizioId, testi }: { esercizioId: string; testi: DuplicaButtonTesti }) {
  const router = useRouter();
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState(false);

  async function duplica() {
    setInCorso(true);
    setErrore(false);
    try {
      const res = await fetch(withBasePath(`/api/esercizi/redazione/${esercizioId}/duplica`), { method: "POST" });
      if (!res.ok) {
        setErrore(true);
        return;
      }
      const corpo = (await res.json()) as { esercizioId: string };
      router.push(`/dashboard/esercizi/redazione/${corpo.esercizioId}`);
    } finally {
      setInCorso(false);
    }
  }

  return (
    <div className="space-y-1">
      {/* Un'azione leggera della riga, come i link accanto (Anteprima,
          Assegna): testo in grassetto, non un secondo pulsante pieno. */}
      <button
        type="button"
        onClick={duplica}
        disabled={inCorso}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-sm text-[15px] font-bold text-brand-blue-text hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
      >
        <Copy aria-hidden className="size-4" />
        {inCorso ? testi.duplicaInCorso : testi.duplica}
      </button>
      {errore && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-[15px] font-bold text-destructive">
          {testi.duplicaErrore}
        </p>
      )}
    </div>
  );
}
