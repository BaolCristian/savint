"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { withBasePath } from "@/lib/base-path";
import { AREE } from "../../aree";

export type TestiModificaRaccolta = {
  modifica: string;
  nome: string;
  descrizioneCampo: string;
  salva: string;
  annulla: string;
  erroreGenerico: string;
};

/** Il titolo della raccolta, con nome e descrizione modificabili sul posto
 * da chi puo' modificarla («Modifica» apre i due campi, «Salva» li manda e
 * ricarica la pagina). Per chi la vede soltanto e' un titolo e basta. */
export function ModificaRaccolta({
  contenitoreId,
  nome,
  descrizione,
  modificabile,
  testi,
}: {
  contenitoreId: string;
  nome: string;
  descrizione: string | null;
  modificabile: boolean;
  testi: TestiModificaRaccolta;
}) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [nuovoNome, setNuovoNome] = useState(nome);
  const [nuovaDescrizione, setNuovaDescrizione] = useState(descrizione ?? "");
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const Icona = AREE.raccolte.icona;

  function apri() {
    setNuovoNome(nome);
    setNuovaDescrizione(descrizione ?? "");
    setErrore(null);
    setAperto(true);
  }

  async function salva(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErrore(null);
    const res = await fetch(withBasePath(`/api/esercizi/contenitori/${contenitoreId}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nuovoNome, description: nuovaDescrizione }),
    }).catch(() => null);
    setSalvando(false);
    if (!res?.ok) {
      setErrore(testi.erroreGenerico);
      return;
    }
    setAperto(false);
    router.refresh();
  }

  if (aperto) {
    return (
      <form onSubmit={salva} className="w-full max-w-xl space-y-4 rounded-2xl border-2 border-brand-green/50 bg-brand-green-50 p-4 sm:p-5">
        <div className="space-y-1.5">
          <label htmlFor="raccolta-nome" className="text-base font-bold">{testi.nome}</label>
          <input
            id="raccolta-nome"
            value={nuovoNome}
            onChange={(e) => setNuovoNome(e.target.value)}
            maxLength={200}
            required
            autoFocus
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="raccolta-descrizione" className="text-base font-bold">{testi.descrizioneCampo}</label>
          <textarea
            id="raccolta-descrizione"
            value={nuovaDescrizione}
            onChange={(e) => setNuovaDescrizione(e.target.value)}
            maxLength={2000}
            rows={2}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="azione" disabled={salvando || nuovoNome.trim() === ""}>{testi.salva}</Button>
          <Button type="button" variant="outline" size="azione" onClick={() => setAperto(false)}>{testi.annulla}</Button>
          {errore && <span role="alert" className="w-full rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">{errore}</span>}
        </div>
      </form>
    );
  }

  return (
    // Come l'intestazione di ogni pagina dell'area (IntestazionePagina): il
    // riquadro col colore della zona Raccolte, il titolo grande.
    <div className="flex min-w-0 flex-1 items-start gap-4">
      <span className={`mt-0.5 hidden size-12 shrink-0 items-center justify-center rounded-2xl sm:flex ${AREE.raccolte.tenue} ${AREE.raccolte.testo}`} aria-hidden>
        <Icona className="size-6" />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.01em] break-words md:text-[2.125rem]">{nome}</h1>
          {modificabile && (
            <Button type="button" variant="ghost" size="azione" onClick={apri} className="text-muted-foreground">
              <Pencil className="size-[18px]" aria-hidden />
              {testi.modifica}
            </Button>
          )}
        </div>
        {descrizione && <p className="max-w-3xl text-base text-muted-foreground md:text-[17px]">{descrizione}</p>}
      </div>
    </div>
  );
}
