"use client";

import { useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** `icona`: un elemento già pronto (`<FileText />`), non il componente: la
 * pagina del compito è del server, e una funzione non passa al browser. */
export type Scheda<T extends string> = { id: T; etichetta: string; contenuto: ReactNode; icona?: ReactNode };

/** Scrive la scheda attiva nell'indirizzo (`?scheda=…`) senza ricaricare la
 * pagina: un link copiato, o un ricaricamento, riapre la stessa scheda.
 * Gli altri parametri restano. */
export function scriviSchedaNellIndirizzo(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("scheda", id);
  window.history.replaceState(window.history.state, "", url);
}

/**
 * Le schede fisse della pagina di una verifica (Prepara, Svolgimento,
 * Risultati) e di quella di un compito (Contenuto, Risultati): vere tab
 * (ruoli ARIA, frecce e Home/Fine da tastiera, dal componente `Tabs`), la
 * scheda attiva nell'indirizzo. Controllate dal genitore: è lui a sapere
 * quale si apre da sola (quella dello stato).
 */
export function SchedePagina<T extends string>({ etichetta, schede, attiva, onCambia }: {
  etichetta: string;
  schede: Scheda<T>[];
  attiva: T;
  onCambia: (id: T) => void;
}) {
  return (
    <Tabs
      value={attiva}
      onValueChange={(valore) => {
        const id = valore as T;
        onCambia(id);
        scriviSchedaNellIndirizzo(id);
      }}
      className="gap-5"
    >
      {/* Sul telefono le schede scorrono di lato invece di andare a capo. */}
      <TabsList
        variant="line"
        aria-label={etichetta}
        className="h-auto w-full justify-start gap-1 overflow-x-auto border-b border-border pb-0"
      >
        {schede.map((s) => {
          return (
            <TabsTrigger
              key={s.id}
              value={s.id}
              className="h-auto min-h-11 flex-none gap-2 rounded-b-none px-3.5 pt-1 pb-2.5 text-base font-normal text-muted-foreground data-active:font-bold data-active:text-foreground md:text-[17px] group-data-horizontal/tabs:after:bottom-[-1px] group-data-horizontal/tabs:after:h-[3px] after:bg-brand-blue-strong dark:after:bg-brand-blue-text [&_svg:not([class*='size-'])]:size-[18px]"
            >
              {s.icona && <span aria-hidden className="contents">{s.icona}</span>}
              {s.etichetta}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {schede.map((s) => (
        <TabsContent key={s.id} value={s.id} className="space-y-6 pt-2 text-base">
          {s.contenuto}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Le stesse schede, con lo stato dentro: per una pagina del server (il
 * compito) che sa solo quale scheda aprire all'inizio. */
export function SchedeConStato<T extends string>({ etichetta, schede, iniziale }: {
  etichetta: string;
  schede: Scheda<T>[];
  iniziale: T;
}) {
  const [attiva, setAttiva] = useState<T>(iniziale);
  return <SchedePagina etichetta={etichetta} schede={schede} attiva={attiva} onCambia={setAttiva} />;
}
