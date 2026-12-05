import type { QuestionState } from "@savint/engine";
// Solo il tipo: prova-verifica.ts legge il database e non entra nel bundle.
import type { EventoInput } from "@/lib/esercizi/prova-verifica";
import { GRAZIA_MS } from "@/lib/esercizi/verifica-regole";
import type { RegistroEventi, RispostaProva, StorageCoda, TrasportoProva } from "./trasporto-prova";

// Il trasporto della prova di esempio del docente («Prova come studente»):
// tutto resta nella memoria del browser. Risponde come le rotte della prova
// (stessi codici, stessi corpi), così la pagina dello studente funziona
// uguale; ma non chiama mai `fetch` e non scrive niente, neanche nel
// localStorage: chiusa o ricaricata la pagina, la prova sparisce.

/** Un esercizio della prova di esempio: il contenuto è quello ripulito
 * (`contenutoPerVerifica`), come lo riceve lo studente. */
export type EsercizioLocale = { tentativoId: string; numero: number; seed: string; content: unknown };

export interface OpzioniTrasportoLocale {
  esercizi: EsercizioLocale[];
  durataMinuti: number;
  calcolatrice: boolean;
  formulario: boolean;
  formularioTipo: "immagine" | "pdf" | null;
  indirizzoFormulario: string;
  /** L'ora (ms): di default quella del PC. */
  ora?: () => number;
}

/** Quanti eventi al massimo, come il server (`MAX_EVENTI_PROVA`). */
const MAX_EVENTI = 500;

const risposta = (status: number, corpo: unknown): RispostaProva => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => corpo,
});

/** Uno storage che non conserva niente: la coda dei salvataggi non lascia
 * tracce, e un refresh non trova nulla da riprendere. */
const NESSUNO_STORAGE: StorageCoda = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export class TrasportoLocale implements TrasportoProva {
  readonly storageCoda = NESSUNO_STORAGE;
  readonly indirizzoFormulario: string;
  private readonly salvati = new Map<string, QuestionState>();
  private readonly registrati: EventoInput[] = [];
  private readonly ora: () => number;
  private scadenza: number | null = null;
  private consegnataAt: number | null = null;

  constructor(private readonly o: OpzioniTrasportoLocale) {
    this.indirizzoFormulario = o.indirizzoFormulario;
    this.ora = o.ora ?? Date.now;
  }

  get consegnata(): boolean {
    return this.consegnataAt !== null;
  }

  /** L'ultimo stato salvato di ogni esercizio (tentativoId → stato). */
  stati(): Map<string, QuestionState> {
    return new Map(this.salvati);
  }

  /** Le uscite e i rientri registrati durante la prova, in ordine. */
  eventi(): EventoInput[] {
    return [...this.registrati];
  }

  /** Quante volte si è usciti dalla prova. */
  uscite(): number {
    return this.registrati.filter((e) => e.tipo === "USCITA").length;
  }

  /** Per ogni uscita l'esercizio in cui è avvenuta (il numero, da 1; null se
   * l'evento non lo dice). La prova di esempio non ha «meno esercizi»: il
   * numero è anche la colonna della tabella dei risultati. */
  esercizioUscite(): (number | null)[] {
    return this.registrati.filter((e) => e.tipo === "USCITA").map((e) => e.esercizio ?? null);
  }

  private tempo(): { scadenza: string; oraServer: string } {
    return { scadenza: new Date(this.scadenza!).toISOString(), oraServer: new Date(this.ora()).toISOString() };
  }

  async entra(): Promise<RispostaProva> {
    if (this.consegnata) return risposta(409, { error: "consegnata" });
    // La scadenza si fissa al primo ingresso; il tempo parte da qui (per lo
    // studente parte dall'avvio della verifica).
    this.scadenza ??= this.ora() + this.o.durataMinuti * 60_000;
    return risposta(200, {
      esercizi: this.o.esercizi.map((e) => ({ ...e, state: this.salvati.get(e.tentativoId) ?? null })),
      ...this.tempo(),
      calcolatrice: this.o.calcolatrice,
      formulario: this.o.formulario,
      formularioTipo: this.o.formularioTipo,
    });
  }

  async rileggi(): Promise<RispostaProva> {
    if (this.scadenza === null) return risposta(404, { error: "non_trovata" });
    return risposta(200, { ...this.tempo(), consegnata: this.consegnata });
  }

  // Accetta qualunque stato. Il server vero lo convalida contro il contenuto
  // originale (400 `invalid_state`, e tiene l'ultimo stato valido); qui il
  // contenuto originale non c'è (la prova riceve quello ripulito, come lo
  // studente), quindi non si può convalidare: lo stato si tiene com'è.
  async salvaRisposta(tentativoId: string, state: QuestionState): Promise<RispostaProva> {
    if (this.scadenza === null || !this.o.esercizi.some((e) => e.tentativoId === tentativoId)) {
      return risposta(404, { error: "non_trovata" });
    }
    if (this.ora() > this.scadenza + GRAZIA_MS) return risposta(409, { error: "tempo_scaduto", oraServer: this.tempo().oraServer });
    if (this.consegnata) return risposta(409, { error: "consegnata", oraServer: this.tempo().oraServer });
    this.salvati.set(tentativoId, state);
    return risposta(200, { salvatoAt: this.tempo().oraServer, ...this.tempo() });
  }

  async consegna(automatica: boolean): Promise<RispostaProva> {
    if (this.scadenza === null) return risposta(404, { error: "non_trovata" });
    if (this.consegnata) return risposta(200, { ok: true });
    if (automatica && this.ora() < this.scadenza) return risposta(409, { error: "non_scaduta", ...this.tempo() });
    this.consegnataAt = this.ora();
    return risposta(200, { ok: true });
  }

  creaRegistroEventi(): RegistroEventi {
    return {
      aggiungi: (evento) => {
        if (this.registrati.length < MAX_EVENTI) this.registrati.push(evento);
      },
      ferma: () => {},
    };
  }
}
