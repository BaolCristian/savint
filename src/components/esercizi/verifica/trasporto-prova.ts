import type { QuestionState } from "@savint/engine";
import { withBasePath } from "@/lib/base-path";
// Solo il tipo: prova-verifica.ts legge il database e non entra nel bundle.
import type { EventoInput } from "@/lib/esercizi/prova-verifica";
import type { CodaSalvataggi } from "./coda-salvataggi";
import { InvioEventi } from "./usa-sorveglianza";

// Il trasporto della prova: le poche cose che la pagina della verifica
// chiede al server (entrare, rileggere il tempo, salvare una risposta,
// consegnare, registrare le uscite, l'indirizzo del formulario), dietro
// un'interfaccia. Lo studente usa `trasportoServer`, cioè le rotte di
// sempre; la prova di esempio del docente un trasporto che tiene tutto nel
// browser e non chiama mai il server.

/** Una risposta come la legge la pagina: la parte di `Response` che le
 * serve. Un errore di rete è un `throw`, come per `fetch`. */
export type RispostaProva = Pick<Response, "ok" | "status" | "json">;

/** Dove sono gli eventi di uscita: `InvioEventi` per lo studente. */
export type RegistroEventi = { aggiungi(evento: EventoInput): void; ferma(): void };

/** Dove la coda dei salvataggi tiene il sospeso fra un refresh e l'altro. */
export type StorageCoda = NonNullable<ConstructorParameters<typeof CodaSalvataggi>[0]["storage"]>;

export interface TrasportoProva {
  /** Entra nella prova, o ci torna (`POST .../prova`). */
  entra(): Promise<RispostaProva>;
  /** Il tempo della prova per il conto alla rovescia (`GET .../prova`). */
  rileggi(): Promise<RispostaProva>;
  /** Salva lo stato di un esercizio (`PUT .../prova/risposte`). */
  salvaRisposta(tentativoId: string, state: QuestionState): Promise<RispostaProva>;
  /** Consegna (`POST .../prova/consegna`); `automatica` allo zero dell'orologio. */
  consegna(automatica: boolean): Promise<RispostaProva>;
  /** Un registro nuovo per le uscite e i rientri della pagina montata. */
  creaRegistroEventi(): RegistroEventi;
  /** Dove la coda dei salvataggi tiene il sospeso: assente, il localStorage. */
  readonly storageCoda?: StorageCoda;
  /** L'indirizzo del formulario, già con il basePath. */
  readonly indirizzoFormulario: string;
}

/** Il trasporto dello studente: le rotte della prova sul server. */
export function trasportoServer(compitoId: string, locale: "it" | "en"): TrasportoProva {
  const base = `/api/esercizi/verifiche/${compitoId}`;
  return {
    entra: () => fetch(withBasePath(`${base}/prova`), { method: "POST" }),
    rileggi: () => fetch(withBasePath(`${base}/prova`), { cache: "no-store" }),
    salvaRisposta: (tentativoId, state) =>
      fetch(withBasePath(`${base}/prova/risposte`), {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-savint-locale": locale },
        body: JSON.stringify({ tentativoId, state }),
      }),
    consegna: (automatica) =>
      automatica
        ? fetch(withBasePath(`${base}/prova/consegna`), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ automatica: true }),
          })
        : fetch(withBasePath(`${base}/prova/consegna`), { method: "POST" }),
    creaRegistroEventi: () => new InvioEventi({ compitoId }),
    indirizzoFormulario: withBasePath(`${base}/formulario`),
  };
}
