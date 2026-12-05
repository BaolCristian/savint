import type { ReactNode } from "react";
import Link from "next/link";

/**
 * L'intestazione comune della pagina di un compito e di quella di una
 * verifica, così le due si somigliano: il ritorno all'elenco, che cos'è
 * (compito o verifica) e a che punto è, il titolo, la classe; sotto, i link
 * al contenuto (anteprima, stampa, prova) e i dati della pagina. Senza hook:
 * la usa la pagina del compito (server) e quella della verifica (client).
 */
export function IntestazioneCompito({ tornaTesto, verifica, tipo, stato, coloreStato, titolo, classe, collegamenti, dettagli }: {
  tornaTesto: string;
  verifica: boolean;
  tipo: string;
  stato: string;
  coloreStato: string;
  titolo: string;
  classe: string;
  collegamenti?: ReactNode;
  dettagli?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      <Link href="/dashboard/esercizi/compiti" className="text-sm text-brand-blue hover:underline">
        {tornaTesto}
      </Link>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              verifica ? "bg-brand-magenta/10 text-brand-magenta" : "bg-brand-orange/10 text-brand-orange"
            }`}
          >
            {tipo}
          </span>
          <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${coloreStato}`}>{stato}</span>
        </div>
        <h1 className="text-2xl font-semibold break-words">{titolo}</h1>
        <p className="text-sm text-muted-foreground">{classe}</p>
        {collegamenti && <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-1">{collegamenti}</div>}
      </div>
      {dettagli}
    </header>
  );
}
