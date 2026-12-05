"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { StatoVuoto } from "@/components/esercizi/registro/registro";
import { ChevronRight, Layers, Trash2 } from "lucide-react";
import { withBasePath } from "@/lib/base-path";

interface Modello {
  id: string;
  nome: string;
  mio: boolean;
  // Già formattate dal server: un client component non può ricevere una
  // funzione di formattazione come prop.
  autoreLabel: string | null;
  blocchiLabel: string[];
  usatoLabel: string;
  /** Chi l'ha creato, o un ADMIN: per gli altri il pulsante non c'è. */
  eliminabile: boolean;
}

/** L'elenco dei modelli, col filtro Miei/Tutti e l'eliminazione per riga.
 * Il filtro vive qui (nessun giro dal server: l'elenco è già tutto sulla
 * pagina); eliminare ricarica con `router.refresh()`, come le raccolte.
 * "Elimina" chiede prima conferma (Nuovo compito, Task 7), con la stessa
 * conferma inline del ritiro di un compito (gestione-compito.tsx). */
export function ModelliClient({
  modelli,
  testi,
}: {
  modelli: Modello[];
  testi: {
    filtro: string;
    filtroTutti: string;
    filtroMiei: string;
    usa: string;
    elimina: string;
    eliminaConfermaTitolo: string;
    eliminaConfermaTesto: string;
    eliminaConferma: string;
    annulla: string;
    nessunoMio: string;
    erroreGenerico: string;
  };
}) {
  const router = useRouter();
  const [soloMiei, setSoloMiei] = useState(false);
  const [errore, setErrore] = useState<Record<string, string>>({});
  const [eliminando, setEliminando] = useState<string | null>(null);
  // Il modello di cui si sta chiedendo conferma (uno alla volta).
  const [daConfermare, setDaConfermare] = useState<string | null>(null);

  const visibili = soloMiei ? modelli.filter((m) => m.mio) : modelli;

  async function elimina(id: string) {
    setDaConfermare(null);
    setEliminando(id);
    setErrore((prev) => ({ ...prev, [id]: "" }));
    // Anche un errore di rete (fetch che lancia) mostra l'errore generico:
    // il pulsante si riabilita comunque nel finally.
    try {
      const res = await fetch(withBasePath(`/api/esercizi/modelli/${id}`), { method: "DELETE" });
      if (!res.ok) {
        setErrore((prev) => ({ ...prev, [id]: testi.erroreGenerico }));
        return;
      }
      router.refresh();
    } catch {
      setErrore((prev) => ({ ...prev, [id]: testi.erroreGenerico }));
    } finally {
      setEliminando(null);
    }
  }

  // Il filtro come i pulsantini della classe nell'elenco dei compiti:
  // quello attivo pieno, gli altri col bordo.
  const voceFiltro = (attivo: boolean) =>
    `inline-grid min-h-9 min-w-11 place-items-center rounded-[10px] border px-3 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
      attivo ? "border-foreground bg-foreground font-bold text-background" : "border-border bg-card text-foreground hover:bg-muted"
    }`;

  return (
    <div className="space-y-4">
      <div role="group" aria-label={testi.filtro} className="flex flex-wrap items-center gap-1.5">
        <span className="mr-2 text-[15px] text-muted-foreground">{testi.filtro}</span>
        <button type="button" aria-pressed={!soloMiei} onClick={() => setSoloMiei(false)} className={voceFiltro(!soloMiei)}>
          {testi.filtroTutti}
        </button>
        <button type="button" aria-pressed={soloMiei} onClick={() => setSoloMiei(true)} className={voceFiltro(soloMiei)}>
          {testi.filtroMiei}
        </button>
      </div>

      {visibili.length === 0 ? (
        <StatoVuoto icona={Layers}>{testi.nessunoMio}</StatoVuoto>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {visibili.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-5">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-violet/10 text-brand-violet-text">
                  <Layers className="size-[22px]" />
                </span>
                <div className="min-w-0 space-y-1.5">
                  <p className="text-[17px] leading-snug font-bold break-words">
                    {m.nome}
                    {m.autoreLabel && <span className="ml-2 text-[15px] font-normal text-muted-foreground">{m.autoreLabel}</span>}
                  </p>
                  {/* I blocchi del modello, come le etichette del registro. */}
                  <ul className="flex flex-wrap gap-1.5">
                    {m.blocchiLabel.map((b, i) => (
                      <li key={i} className="inline-flex w-fit items-center rounded-full bg-muted px-3 py-1 text-sm leading-tight font-bold text-foreground">
                        {b}
                      </li>
                    ))}
                  </ul>
                  <p className="text-[15px] text-muted-foreground">{m.usatoLabel}</p>
                </div>
              </div>
              <div className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {m.eliminabile && (
                    <Button
                      variant="destructive"
                      size="azione"
                      onClick={() => setDaConfermare(m.id)}
                      disabled={eliminando === m.id || daConfermare === m.id}
                    >
                      <Trash2 aria-hidden className="size-[18px]" />
                      {testi.elimina}
                    </Button>
                  )}
                  {/* L'azione della riga: dare un compito da questo modello. */}
                  <Link
                    href={`/dashboard/esercizi/compiti/nuovo?modello=${encodeURIComponent(m.id)}`}
                    className={buttonVariants({ variant: "outline", size: "azione" })}
                  >
                    {testi.usa}
                    <ChevronRight aria-hidden className="size-[18px]" />
                  </Link>
                </div>
                {errore[m.id] && <span className="text-[15px] font-bold text-destructive sm:text-right">{errore[m.id]}</span>}
              </div>
              {daConfermare === m.id && (
                // Stessa conferma inline del ritiro di un compito
                // (role="alertdialog": un sì/no immediato). Il testo dice
                // che i compiti già dati non cambiano.
                <div
                  role="alertdialog"
                  aria-label={testi.eliminaConfermaTitolo}
                  className="basis-full space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
                >
                  <p className="text-base font-bold">{testi.eliminaConfermaTitolo}</p>
                  <p className="text-[15px] text-muted-foreground">{testi.eliminaConfermaTesto}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button type="button" variant="outline" size="azione" onClick={() => setDaConfermare(null)}>
                      {testi.annulla}
                    </Button>
                    <Button type="button" variant="destructive" size="azione" onClick={() => elimina(m.id)}>
                      {testi.eliminaConferma}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
