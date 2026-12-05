"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, BookOpen, Eye, FolderOpen, Plus, Search, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatoVuoto } from "@/components/esercizi/registro/registro";
import { withBasePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";

/** Un link leggero di una riga (l'anteprima): testo in grassetto, colore
 * dei collegamenti in AA, fuoco visibile. */
const LINK =
  "inline-flex min-h-9 items-center gap-1.5 rounded-sm text-[15px] font-bold text-brand-blue-text hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** I campi dei filtri, alti quanto un pulsante di riga. */
const CAMPO =
  "h-11 max-w-full min-w-0 rounded-xl border border-input bg-background px-3 text-[15px] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

interface EsercizioRiga {
  id: string;
  title: string;
  subtitle: string;
  anno: number;
  argomento: string;
  /** Solo fra quelli da aggiungere: esercizio proprio e oggi privato, in
   * una raccolta condivisa — aggiungerlo lo mostra ai membri (vedi la
   * conferma più sotto). */
  privato?: boolean;
}

/** Gestisce sia la rimozione degli esercizi già dentro il contenitore sia
 * l'aggiunta di quelli ancora fuori: le due liste condividono lo stesso
 * `router.refresh()` dopo ogni azione, quindi vivono nello stesso
 * componente invece che in due isolati fra loro.
 *
 * `modificabile` falso (chi ha sulla raccolta solo un ruolo di lettura o di
 * commento) toglie sia i pulsanti di rimozione sia la sezione di aggiunta:
 * la rotta li rifiuterebbe comunque con un 403. */
export function ContenitoreDetailClient({
  contenitoreId,
  dentro,
  fuori,
  modificabile = true,
  testi,
}: {
  contenitoreId: string;
  dentro: EsercizioRiga[];
  fuori: EsercizioRiga[];
  modificabile?: boolean;
  testi: {
    nessunoDentro: string;
    rimuovi: string;
    titoloAggiungi: string;
    nessunoFuori: string;
    aggiungi: string;
    erroreGenerico: string;
    /** Il link all'anteprima del docente (`/dashboard/esercizi/anteprima/[id]`),
     * su ciascun esercizio in entrambe le liste: qui è dove il docente
     * sceglie alla cieca oggi — dal solo titolo — sia per un esercizio già
     * dentro sia per uno ancora da aggiungere (vedi il brief del task). */
    anteprima: string;
    cerca: string;
    anno: string;
    argomento: string;
    tutti: string;
    nessunRisultato: string;
    /** L'avviso prima di mettere un esercizio proprio e privato in una
     * raccolta condivisa, e i suoi due pulsanti. */
    avvisoPrivato: string;
    confermaAggiunta: string;
    annulla: string;
  };
}) {
  const tUi = useTranslations("teacherExercisesUi");
  const router = useRouter();
  const [rimuovendo, setRimuovendo] = useState<string | null>(null);
  const [erroreRimozione, setErroreRimozione] = useState<string | null>(null);
  const [selezionati, setSelezionati] = useState<Set<string>>(new Set());
  const [aggiungendo, setAggiungendo] = useState(false);
  const [erroreAggiunta, setErroreAggiunta] = useState<string | null>(null);
  const [confermaPrivati, setConfermaPrivati] = useState(false);
  const [query, setQuery] = useState("");
  const [anno, setAnno] = useState("all");
  const [argomento, setArgomento] = useState("all");
  const anni = [...new Set(fuori.map((e) => e.anno))].sort((a, b) => a - b);
  const argomenti = [...new Set(fuori.map((e) => e.argomento))].sort((a, b) => a.localeCompare(b));
  const fuoriFiltrati = fuori.filter((e) =>
    (anno === "all" || e.anno === Number(anno)) &&
    (argomento === "all" || e.argomento === argomento) &&
    `${e.title} ${e.subtitle}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );

  async function rimuovi(esercizioId: string) {
    setRimuovendo(esercizioId);
    setErroreRimozione(null);
    const res = await fetch(withBasePath(`/api/esercizi/contenitori/${contenitoreId}/esercizi`), {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ esercizioId }),
    });
    setRimuovendo(null);
    if (!res.ok) {
      setErroreRimozione(testi.erroreGenerico);
      return;
    }
    router.refresh();
  }

  function toggle(id: string) {
    setSelezionati((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Se fra i selezionati c'è un esercizio proprio e privato, prima di
  // aggiungerlo si chiede conferma (spec "Regola delle raccolte": la
  // raccolta lo mostrerà ai suoi membri). Conferma inline, come per il
  // ritiro di un compito (gestione-compito.tsx), non `window.confirm`.
  function chiediAggiunta() {
    if (fuori.some((e) => e.privato && selezionati.has(e.id))) {
      setConfermaPrivati(true);
      return;
    }
    void aggiungi();
  }

  async function aggiungi() {
    setConfermaPrivati(false);
    setAggiungendo(true);
    setErroreAggiunta(null);
    const res = await fetch(withBasePath(`/api/esercizi/contenitori/${contenitoreId}/esercizi`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ esercizioIds: [...selezionati] }),
    });
    setAggiungendo(false);
    if (!res.ok) {
      setErroreAggiunta(testi.erroreGenerico);
      return;
    }
    setSelezionati(new Set());
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        {dentro.length === 0 ? (
          <StatoVuoto icona={FolderOpen}>{testi.nessunoDentro}</StatoVuoto>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {dentro.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue-50 text-brand-blue-text">
                    <BookOpen className="size-[22px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[17px] leading-snug font-bold break-words">{e.title}</p>
                    <p className="text-[15px] break-words text-muted-foreground">{e.subtitle}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <Link href={`/dashboard/esercizi/anteprima/${e.id}`} target="_blank" rel="noreferrer" className={LINK}>
                    <Eye aria-hidden className="size-4" />
                    {testi.anteprima}
                  </Link>
                  {modificabile && (
                    <Button
                      variant="destructive"
                      size="azione"
                      onClick={() => rimuovi(e.id)}
                      disabled={rimuovendo === e.id}
                    >
                      <X aria-hidden className="size-[18px]" />
                      {testi.rimuovi}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {erroreRimozione && <p className="rounded-xl bg-destructive/10 px-4 py-3 text-base font-bold text-destructive">{erroreRimozione}</p>}
      </section>

      {modificabile && <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <h2 className="text-xl font-bold">{testi.titoloAggiungi}</h2>
        {fuori.length === 0 ? (
          <StatoVuoto icona={BookOpen}>{testi.nessunoFuori}</StatoVuoto>
        ) : (
          <>
            <div className="flex flex-wrap gap-2.5">
              <div className="relative w-full basis-full sm:min-w-48 sm:flex-1 sm:basis-auto">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground" />
                <input type="search" aria-label={testi.cerca} placeholder={testi.cerca} value={query} onChange={(e) => setQuery(e.target.value)} className={cn(CAMPO, "w-full pl-10")} />
              </div>
              <select aria-label={testi.anno} value={anno} onChange={(e) => setAnno(e.target.value)} className={CAMPO}><option value="all">{testi.anno}: {testi.tutti}</option>{anni.map((value) => <option key={value} value={value}>{value}</option>)}</select>
              <select aria-label={testi.argomento} value={argomento} onChange={(e) => setArgomento(e.target.value)} className={CAMPO}><option value="all">{testi.argomento}: {testi.tutti}</option>{argomenti.map((value) => <option key={value} value={value}>{value}</option>)}</select>
            </div>
            {fuoriFiltrati.length === 0 ? <StatoVuoto icona={SearchX}>{testi.nessunRisultato}</StatoVuoto> : <ul className="divide-y divide-border rounded-2xl border border-border">
              {fuoriFiltrati.map((e) => (
                <li
                  key={e.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-base transition-colors hover:bg-muted/50",
                    selezionati.has(e.id) && "bg-brand-blue-50 hover:bg-brand-blue-50",
                  )}
                >
                  {/* Il link all'anteprima vive FUORI dal `label`: un `<a>`
                      annidato dentro un `label` sarebbe comunque un
                      bersaglio di clic valido, ma un clic lì rischierebbe di
                      spuntare anche la casella associata (il comportamento
                      di inoltro di `label` verso il proprio controllo) prima
                      ancora che la navigazione parta — un docente che vuole
                      solo guardare l'esercizio lo selezionerebbe per sbaglio
                      per l'aggiunta. */}
                  <label className="flex min-h-9 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selezionati.has(e.id)}
                      onChange={() => toggle(e.id)}
                      className="size-5 shrink-0 accent-brand-blue-strong"
                    />
                    <span className="min-w-0">
                      <span className="font-bold break-words">{e.title}</span>
                      <span className="ml-2 text-[15px] text-muted-foreground">{e.subtitle}</span>
                    </span>
                  </label>
                  <Link href={`/dashboard/esercizi/anteprima/${e.id}`} target="_blank" rel="noreferrer" className={LINK}>
                    <Eye aria-hidden className="size-4" />
                    {testi.anteprima}
                  </Link>
                </li>
              ))}
            </ul>}
            <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-md backdrop-blur sm:px-4">
              <span className="text-base font-bold tabular-nums">{tUi("collections.selected", { count: selezionati.size })}</span>
              <Button size="azione" onClick={chiediAggiunta} disabled={aggiungendo || confermaPrivati || selezionati.size === 0}>
                <Plus aria-hidden className="size-[18px]" strokeWidth={2.5} />
                {testi.aggiungi}
              </Button>
              {erroreAggiunta && <span className="text-[15px] font-bold text-destructive">{erroreAggiunta}</span>}
              {confermaPrivati && (
                <div
                  role="alertdialog"
                  aria-label={testi.avvisoPrivato}
                  className="basis-full space-y-3 rounded-xl border border-brand-orange/50 bg-brand-orange-50 p-4"
                >
                  <p className="flex gap-2.5 text-base">
                    <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-orange-text" />
                    {testi.avvisoPrivato}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="azione" onClick={() => setConfermaPrivati(false)}>
                      {testi.annulla}
                    </Button>
                    <Button type="button" size="azione" disabled={aggiungendo} onClick={aggiungi}>
                      {testi.confermaAggiunta}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </section>}
    </div>
  );
}
