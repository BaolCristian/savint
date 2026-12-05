import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { formattaQuando } from "@/components/esercizi/verifica/data-verifica";
// Solo i tipi: elenco-compiti.ts legge il database.
import type { RigaElenco } from "@/lib/esercizi/elenco-compiti";
import type { Azione } from "@/lib/esercizi/stato-compiti";

/** Le traduzioni del namespace `esercizi.elenco`, già pronte: il componente
 * resta sincrono e lo usano sia la pagina dei compiti sia la Panoramica. */
export type TestiElenco = (chiave: string, valori?: Record<string, string | number>) => string;

/** L'indirizzo della pagina di un compito o di una verifica, sulla scheda
 * del passo successivo. Una sola regola per l'elenco e la Panoramica. */
export function indirizzoRiga(r: Pick<RigaElenco, "id" | "tipo" | "stato">): string {
  const base = r.tipo === "VERIFICA" ? `/dashboard/esercizi/verifiche/${r.id}` : `/dashboard/esercizi/compiti/${r.id}`;
  return `${base}?scheda=${r.stato.scheda}`;
}

export const COLORE_FASE: Record<RigaElenco["stato"]["fase"], string> = {
  da_avviare: "bg-brand-blue-50 text-brand-blue",
  programmata: "bg-brand-blue-50 text-brand-blue",
  in_corso: "bg-brand-orange-50 text-brand-orange",
  da_pubblicare: "bg-brand-magenta-50 text-brand-magenta",
  nuovi_da_pubblicare: "bg-brand-magenta-50 text-brand-magenta",
  pubblicata: "bg-brand-green-50 text-brand-green",
  non_aperto: "bg-brand-blue-50 text-brand-blue",
  assegnato: "bg-muted text-foreground",
  scaduto: "bg-destructive/10 text-destructive",
  completato: "bg-brand-green-50 text-brand-green",
};

/** Il pulsante del passo successivo: pieno quando c'è qualcosa da fare
 * adesso (avviare, seguire, pubblicare), leggero altrimenti. */
const AZIONE_PIENA: Record<RigaElenco["stato"]["fase"], boolean> = {
  da_avviare: true,
  programmata: false,
  in_corso: true,
  da_pubblicare: true,
  nuovi_da_pubblicare: true,
  pubblicata: false,
  non_aperto: false,
  assegnato: false,
  scaduto: false,
  completato: false,
};

/** Lo stato di una riga in parole: la fase, e accanto le consegne. */
function statoInParole(r: RigaElenco, t: TestiElenco, locale: "it" | "en"): { fase: string; dettagli: string[] } {
  const data = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "it-IT", { timeZone: "UTC" });
  if (r.tipo === "VERIFICA") {
    const fase = r.stato.fase === "programmata" && r.avvioProgrammatoAt
      ? t("fase.programmata", { quando: formattaQuando(r.avvioProgrammatoAt, locale) })
      : t(`fase.${r.stato.fase}`);
    // Prima dell'avvio nessuno ha consegnato: il conto non dice niente.
    const dettagli = r.statoVerifica === "PREPARATA" ? [] : [t("consegnate", { n: r.consegnati, m: r.iscritti })];
    return { fase, dettagli };
  }
  const fase = r.stato.fase === "non_aperto" && r.opensAt ? t("fase.non_aperto", { data: data(r.opensAt) }) : t(`fase.${r.stato.fase}`);
  const dettagli = [
    ...(r.stato.fase === "non_aperto" ? [] : [t("consegnati", { n: r.consegnati, m: r.iscritti })]),
    r.dueAt ? t("scadenza", { data: data(r.dueAt) }) : t("nessunaScadenza"),
  ];
  return { fase, dettagli };
}

/**
 * L'elenco unico di compiti e verifiche: ogni riga dice che cos'è (compito o
 * verifica), per quale classe, lo stato in parole e ha UN pulsante per il
 * passo successivo, che apre la pagina sulla scheda giusta. Lo stesso
 * elenco, uguale, nella pagina «Compiti e verifiche» e nella Panoramica.
 */
export function ElencoCompiti({ righe, t, locale }: { righe: RigaElenco[]; t: TestiElenco; locale: "it" | "en" }) {
  return (
    <ul className="grid gap-2">
      {righe.map((r) => {
        const verifica = r.tipo === "VERIFICA";
        const { fase, dettagli } = statoInParole(r, t, locale);
        const href = indirizzoRiga(r);
        const azione: Azione = r.stato.azione;
        return (
          <li
            key={r.id}
            className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border border-l-4 bg-card px-4 py-3 text-sm shadow-sm ${
              verifica ? "border-l-brand-magenta" : "border-l-brand-orange"
            }`}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    verifica ? "bg-brand-magenta/10 text-brand-magenta" : "bg-brand-orange/10 text-brand-orange"
                  }`}
                >
                  {t(`tipo.${r.tipo}`)}
                </span>
                <Link href={href} className="font-medium break-words hover:underline">
                  {r.titolo}
                </Link>
                <span className="text-muted-foreground">· {r.classe}</span>
              </div>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${COLORE_FASE[r.stato.fase]}`}>{fase}</span>
                {dettagli.map((d, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    {i === dettagli.length - 1 && !verifica && <CalendarClock className="h-3.5 w-3.5" aria-hidden />}
                    {d}
                  </span>
                ))}
                <span>· {t("esercizi", { n: r.esercizi })}</span>
              </p>
            </div>
            <Link
              href={href}
              aria-label={t("azioneDi", { azione: t(`azione.${azione}`), titolo: r.titolo, classe: r.classe })}
              className={buttonVariants({ variant: AZIONE_PIENA[r.stato.fase] ? "default" : "outline", size: "sm" })}
            >
              {t(`azione.${azione}`)}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
