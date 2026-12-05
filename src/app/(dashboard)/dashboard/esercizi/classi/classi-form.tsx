"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { withBasePath } from "@/lib/base-path";

interface Classe {
  id: string;
  name: string;
  yearLevel: number | null;
}

/** Casella per classe + salvataggio con `dichiaraInsegnamento` (via API).
 * Le etichette arrivano già tradotte dal componente server (che sa
 * `getTranslations`): un client component non può ricevere funzioni come
 * prop, quindi qui non si chiama `useTranslations`. */
export function ClassiForm({
  classi,
  selezionateIniziali,
  confermeRimozione,
  testi,
}: {
  classi: Classe[];
  selezionateIniziali: string[];
  // Solo le classi che hanno già dei compiti: togliere la spunta a una di
  // queste (Fix round finale, item 2) deve avvisare PRIMA, nominando quei
  // compiti, invece di farla sparire in silenzio con un salvataggio da una
  // scheda rimasta indietro. Titolo e descrizione arrivano già tradotti dal
  // server (vedi il commento nella pagina): questo componente non li
  // ricalcola, li mostra soltanto.
  confermeRimozione: Record<string, { titolo: string; descrizione: string }>;
  testi: { salva: string; salvato: string; errore: string; confermaRimozioneAzione: string; annulla: string };
}) {
  const router = useRouter();
  const [selezionate, setSelezionate] = useState<Set<string>>(new Set(selezionateIniziali));
  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState<"ok" | "errore" | null>(null);
  // Id della classe per cui è aperta la conferma di rimozione, o `null` se
  // nessuna. Un solo dialogo alla volta: la casella resta spuntata finché la
  // conferma non arriva.
  const [classeDaConfermare, setClasseDaConfermare] = useState<string | null>(null);

  function applicaToggle(id: string) {
    setSelezionate((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggle(id: string) {
    setEsito(null);
    const staDeselezionando = selezionate.has(id);
    // Solo togliere la spunta a una classe con compiti già assegnati chiede
    // conferma: rispuntarla, o cambiare una classe senza compiti, resta
    // immediato come prima.
    if (staDeselezionando && confermeRimozione[id]) {
      setClasseDaConfermare(id);
      return;
    }
    applicaToggle(id);
  }

  function confermaTogliSpunta() {
    if (classeDaConfermare) applicaToggle(classeDaConfermare);
    setClasseDaConfermare(null);
  }

  async function salva() {
    setBusy(true);
    setEsito(null);
    const res = await fetch(withBasePath("/api/esercizi/classi/insegnate"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ classeIds: [...selezionate] }),
    });
    setBusy(false);
    if (!res.ok) {
      setEsito("errore");
      return;
    }
    setEsito("ok");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {classi.map((c) => (
          <li key={c.id}>
            {/* Spuntata: bordo e tinta della zona Classi; la casella dice
                comunque lo stato, non solo il colore. */}
            <label
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-base transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${
                selezionate.has(c.id) ? "border-brand-teal bg-brand-teal/10" : "border-border hover:bg-muted/60"
              }`}
            >
              <input
                type="checkbox"
                checked={selezionate.has(c.id)}
                onChange={() => toggle(c.id)}
                className="size-5 shrink-0 accent-brand-teal"
              />
              <span className="font-bold">
                {c.name}
                {c.yearLevel != null && <span className="font-normal text-muted-foreground"> · {c.yearLevel}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {classeDaConfermare && confermeRimozione[classeDaConfermare] && (
        // Stesso pattern di conferma inline di "ricomincia" nel player
        // (role="alertdialog": interrompe per un sì/no immediato, non un
        // annuncio passivo). Nominare i compiti (già nel testo tradotto
        // server-side, vedi la pagina) è il punto: la spunta non deve
        // sparire senza che il docente sappia cosa c'è già assegnato lì.
        <div
          role="alertdialog"
          aria-label={confermeRimozione[classeDaConfermare]!.titolo}
          className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
        >
          <p className="text-base font-bold">{confermeRimozione[classeDaConfermare]!.titolo}</p>
          <p className="text-[15px] text-muted-foreground">{confermeRimozione[classeDaConfermare]!.descrizione}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" variant="outline" size="azione" onClick={() => setClasseDaConfermare(null)}>
              {testi.annulla}
            </Button>
            <Button type="button" variant="destructive" size="azione" onClick={confermaTogliSpunta}>
              {testi.confermaRimozioneAzione}
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {/* Salvare le classi che insegna è l'azione che conta della pagina:
            senza, nessun compito. */}
        <Button variant="brand" size="azione" onClick={salva} disabled={busy}>
          {testi.salva}
        </Button>
        {esito === "ok" && <span className="text-[15px] font-bold text-brand-green-text">{testi.salvato}</span>}
        {esito === "errore" && <span className="text-[15px] font-bold text-destructive">{testi.errore}</span>}
      </div>
    </div>
  );
}
