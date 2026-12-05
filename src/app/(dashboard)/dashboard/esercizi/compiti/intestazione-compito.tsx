import type { ReactNode } from "react";
import { ClipboardCheck, NotebookPen } from "lucide-react";
import { EtichettaStato, IntestazionePagina, type Tono } from "@/components/esercizi/registro/registro";

/**
 * L'intestazione comune della pagina di un compito e di quella di una
 * verifica, così le due si somigliano: il ritorno all'elenco, il titolo
 * grande con accanto che cos'è (compito o verifica), la classe e a che
 * punto è; sotto, i dati della pagina e i link al contenuto (anteprima,
 * stampa, prova). Senza hook: la usa la pagina del compito (server) e
 * quella della verifica (client).
 */
export function IntestazioneCompito({ tornaTesto, verifica, tipo, stato, tonoStato, titolo, classe, collegamenti, dettagli }: {
  tornaTesto: string;
  verifica: boolean;
  tipo: string;
  stato: string;
  tonoStato: Tono;
  titolo: string;
  classe: string;
  collegamenti?: ReactNode;
  dettagli?: ReactNode;
}) {
  return (
    <IntestazionePagina
      ritorno={{ href: "/dashboard/esercizi/compiti", testo: tornaTesto }}
      icona={verifica ? ClipboardCheck : NotebookPen}
      tinta={verifica ? "bg-brand-magenta-50 text-brand-magenta-text" : "bg-brand-green-50 text-brand-green-text"}
      titolo={titolo}
      etichette={
        <span className="flex flex-wrap items-center gap-2">
          <EtichettaStato tono={verifica ? "magenta" : "verde"}>{tipo}</EtichettaStato>
          <EtichettaStato tono="neutro">{classe}</EtichettaStato>
          <EtichettaStato tono={tonoStato}>{stato}</EtichettaStato>
        </span>
      }
      dettagli={
        (dettagli || collegamenti) && (
          <div className="space-y-3">
            {dettagli}
            {collegamenti && <div className="flex flex-wrap items-center gap-x-5 gap-y-2">{collegamenti}</div>}
          </div>
        )
      }
    />
  );
}

/** Un link al contenuto nell'intestazione (anteprima, stampa, prova):
 * icona e testo blu in grassetto, bersaglio comodo. */
export const CLASSE_COLLEGAMENTO =
  "inline-flex min-h-9 items-center gap-1.5 rounded-md text-[15px] font-bold text-brand-blue-text hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
