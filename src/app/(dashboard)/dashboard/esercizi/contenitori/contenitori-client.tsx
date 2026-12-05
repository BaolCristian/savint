"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FolderOpen, Plus, Trash2 } from "lucide-react";
import { withBasePath } from "@/lib/base-path";

interface Contenitore {
  id: string;
  name: string;
  description: string | null;
  // Già formattata dal server ("N esercizi"): un client component non può
  // ricevere una funzione di formattazione come prop.
  eserciziLabel: string;
  /** Solo il proprietario elimina una raccolta: per gli altri il pulsante
   * non c'è. */
  eliminabile: boolean;
}

/** Elenco dei contenitori con eliminazione per riga, e il modulo per crearne
 * uno nuovo. Un unico client component: la lista deve aggiornarsi dopo ogni
 * azione (`router.refresh()`), quindi crea/elimina condividono lo stesso
 * ciclo di vita invece di due componenti scollegati. */
export function ContenitoriClient({
  contenitori,
  testi,
}: {
  contenitori: Contenitore[];
  testi: {
    nome: string;
    descrizioneCampo: string;
    crea: string;
    elimina: string;
    erroreInUso: string;
    erroreGenerico: string;
  };
}) {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const [creando, setCreando] = useState(false);
  const [erroreCrea, setErroreCrea] = useState<string | null>(null);
  const [erroreElimina, setErroreElimina] = useState<Record<string, string>>({});
  const [eliminando, setEliminando] = useState<string | null>(null);

  async function crea(e: React.FormEvent) {
    e.preventDefault();
    setCreando(true);
    setErroreCrea(null);
    const res = await fetch(withBasePath("/api/esercizi/contenitori"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: nome, description: descrizione || undefined }),
    });
    setCreando(false);
    if (!res.ok) {
      setErroreCrea(testi.erroreGenerico);
      return;
    }
    setNome("");
    setDescrizione("");
    router.refresh();
  }

  async function elimina(id: string) {
    setEliminando(id);
    setErroreElimina((prev) => ({ ...prev, [id]: "" }));
    const res = await fetch(withBasePath(`/api/esercizi/contenitori/${id}`), { method: "DELETE" });
    setEliminando(null);
    if (!res.ok) {
      const corpo = await res.json().catch(() => ({}));
      setErroreElimina((prev) => ({
        ...prev,
        [id]: corpo.error === "in_uso" ? testi.erroreInUso : testi.erroreGenerico,
      }));
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Crearne una è l'azione della pagina: il modulo in un pannello, col
          pulsante pieno. */}
      <form onSubmit={crea} className="flex flex-wrap items-end gap-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex w-full flex-col gap-1.5 sm:w-64">
          <label htmlFor="contenitore-nome" className="text-base font-bold">
            {testi.nome}
          </label>
          <Input
            id="contenitore-nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
            className="h-11 rounded-xl text-[15px] md:text-[15px]"
          />
        </div>
        <div className="flex w-full flex-col gap-1.5 sm:w-80">
          <label htmlFor="contenitore-descrizione" className="text-base font-bold">
            {testi.descrizioneCampo}
          </label>
          <Input
            id="contenitore-descrizione"
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            className="h-11 rounded-xl text-[15px] md:text-[15px]"
          />
        </div>
        <Button type="submit" variant="brand" size="azione" disabled={creando} className="w-full sm:w-auto">
          <Plus aria-hidden className="size-[18px]" strokeWidth={2.5} />
          {testi.crea}
        </Button>
        {erroreCrea && (
          <p role="alert" className="w-full rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">
            {erroreCrea}
          </p>
        )}
      </form>

      {contenitori.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {contenitori.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-5">
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-green-50 text-brand-green-text">
                  <FolderOpen className="size-[22px]" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <Link
                    href={`/dashboard/esercizi/contenitori/${c.id}`}
                    className="block rounded-sm text-[17px] leading-snug font-bold break-words hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {c.name}
                  </Link>
                  {c.description && <p className="text-[15px] text-muted-foreground">{c.description}</p>}
                  <p className="text-[15px] text-muted-foreground tabular-nums">{c.eserciziLabel}</p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                {c.eliminabile && (
                  <Button
                    variant="destructive"
                    size="azione"
                    onClick={() => elimina(c.id)}
                    disabled={eliminando === c.id}
                  >
                    <Trash2 aria-hidden className="size-[18px]" />
                    {testi.elimina}
                  </Button>
                )}
                {erroreElimina[c.id] && (
                  <span className="max-w-xs text-right text-[15px] font-bold text-destructive">{erroreElimina[c.id]}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
