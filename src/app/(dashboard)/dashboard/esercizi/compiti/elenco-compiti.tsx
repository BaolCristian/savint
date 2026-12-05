import Link from "next/link";
import { ChevronRight, ClipboardCheck, NotebookPen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { formattaQuando } from "@/components/esercizi/verifica/data-verifica";
import { BarraConsegne, PercorsoTappe, TONO_TENUE, type Tono } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";
// Solo i tipi: elenco-compiti.ts legge il database.
import type { RigaElenco } from "@/lib/esercizi/elenco-compiti";
import type { Azione } from "@/lib/esercizi/stato-compiti";

/** Le traduzioni del namespace `esercizi.elenco`, già pronte: il componente
 * resta sincrono e lo usano sia la pagina dei compiti sia la Panoramica. */
export type TestiElenco = (chiave: string, valori?: Record<string, string | number>) => string;

type Fase = RigaElenco["stato"]["fase"];

/** L'indirizzo della pagina di un compito o di una verifica, sulla scheda
 * del passo successivo. Una sola regola per l'elenco e la Panoramica. */
export function indirizzoRiga(r: Pick<RigaElenco, "id" | "tipo" | "stato">): string {
  const base = r.tipo === "VERIFICA" ? `/dashboard/esercizi/verifiche/${r.id}` : `/dashboard/esercizi/compiti/${r.id}`;
  return `${base}?scheda=${r.stato.scheda}`;
}

/** Il colore di ogni fase: blu da preparare, arancio mentre si svolge,
 * magenta quando aspetta il docente (pubblicare), verde a cose fatte. */
export const TONO_FASE: Record<Fase, Tono> = {
  da_avviare: "blu",
  programmata: "blu",
  in_corso: "arancio",
  da_pubblicare: "magenta",
  nuovi_da_pubblicare: "magenta",
  pubblicata: "verde",
  non_aperto: "blu",
  assegnato: "arancio",
  scaduto: "neutro",
  completato: "verde",
};

/** L'etichetta di stato di una fase (tinta tenue e testo in AA). */
export const COLORE_FASE: Record<Fase, string> = Object.fromEntries(
  Object.entries(TONO_FASE).map(([f, tono]) => [f, TONO_TENUE[tono]]),
) as Record<Fase, string>;

/** A che punto del percorso Prepara → Svolgimento → Risultati è una fase:
 * l'indice della tappa attuale e se anche quella è fatta. */
export const TAPPA_FASE: Record<Fase, { attuale: number; completo: boolean }> = {
  da_avviare: { attuale: 0, completo: false },
  programmata: { attuale: 0, completo: false },
  non_aperto: { attuale: 0, completo: false },
  in_corso: { attuale: 1, completo: false },
  assegnato: { attuale: 1, completo: false },
  da_pubblicare: { attuale: 2, completo: false },
  nuovi_da_pubblicare: { attuale: 2, completo: false },
  pubblicata: { attuale: 2, completo: true },
  scaduto: { attuale: 2, completo: true },
  completato: { attuale: 2, completo: true },
};

/** Le fasi in cui il passo successivo tocca al docente e chiede attenzione:
 * il pulsante della riga è colorato. */
const AZIONE_CALDA: Partial<Record<Fase, true>> = { da_pubblicare: true, nuovi_da_pubblicare: true };

const data = (d: Date, locale: "it" | "en") =>
  d.toLocaleDateString(locale === "en" ? "en-GB" : "it-IT", { day: "numeric", month: "short", timeZone: "UTC" });

/** Il nome breve della tappa attuale, nel percorso. */
export function etichettaTappa(r: RigaElenco, t: TestiElenco, locale: "it" | "en"): string {
  if (r.tipo === "COMPITO") {
    if (r.stato.fase === "non_aperto" && r.opensAt) return t("tappa.non_aperto", { data: data(r.opensAt, locale) });
    if (r.stato.fase === "assegnato" && r.dueAt) return t("tappa.assegnatoScadenza", { data: data(r.dueAt, locale) });
  }
  return t(`tappa.${r.stato.fase}`);
}

/** Che cos'è, in una riga sotto il titolo: «Verifica, 4 esercizi» e, se
 * c'è, il dettaglio dello stato (avvio programmato, apertura, scadenza). */
function sottotitolo(r: RigaElenco, t: TestiElenco, locale: "it" | "en"): string | null {
  const giorno = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "it-IT", { timeZone: "UTC" });
  if (r.tipo === "VERIFICA") {
    return r.stato.fase === "programmata" && r.avvioProgrammatoAt
      ? t("fase.programmata", { quando: formattaQuando(r.avvioProgrammatoAt, locale) })
      : null;
  }
  if (r.stato.fase === "non_aperto" && r.opensAt) return t("fase.non_aperto", { data: giorno(r.opensAt) });
  return r.dueAt ? t("scadenza", { data: giorno(r.dueAt) }) : t("nessunaScadenza");
}

/**
 * L'elenco unico di compiti e verifiche, come un registro: ogni riga dice
 * che cos'è (icona e tipo), per quale classe, a che punto è del percorso
 * Prepara → Svolgimento → Risultati, quanti hanno consegnato (con la
 * barra) e ha UN pulsante per il passo successivo, che apre la pagina sulla
 * scheda giusta. Su schermi larghi le colonne si allineano sotto
 * un'intestazione; sul telefono ogni riga si impila. Lo stesso elenco nella
 * pagina «Compiti e verifiche» e nella Panoramica.
 */
export function ElencoCompiti({ righe, t, locale }: { righe: RigaElenco[]; t: TestiElenco; locale: "it" | "en" }) {
  // Le colonne del registro solo su uno schermo davvero largo; sotto, due
  // righe per voce (titolo e pulsante, poi percorso e consegne); sul
  // telefono tutto in colonna.
  const colonne = "min-[1360px]:grid-cols-[minmax(0,1fr)_4rem_17.5rem_10rem_13.5rem]";
  return (
    <div className="rounded-2xl border border-border bg-card">
      <div
        aria-hidden
        className={cn("hidden gap-x-4 border-b border-border px-5 pt-4 pb-2.5 text-sm font-bold text-muted-foreground min-[1360px]:grid", colonne)}
      >
        <span>{t("colonne.cosa")}</span>
        <span>{t("colonne.classe")}</span>
        <span>{t("colonne.percorso")}</span>
        <span>{t("colonne.consegne")}</span>
        <span />
      </div>
      <ul className="divide-y divide-border">
        {righe.map((r) => {
          const verifica = r.tipo === "VERIFICA";
          const href = indirizzoRiga(r);
          const azione: Azione = r.stato.azione;
          const calda = AZIONE_CALDA[r.stato.fase] === true;
          const testoAzione = calda ? t("azione.pubblica") : t(`azione.${azione}`);
          const tappa = TAPPA_FASE[r.stato.fase];
          const dettaglio = sottotitolo(r, t, locale);
          // Prima che si possa consegnare il conto non dice niente.
          const primaDelleConsegne = verifica ? r.statoVerifica === "PREPARATA" : r.stato.fase === "non_aperto";
          const Icona = verifica ? ClipboardCheck : NotebookPen;
          return (
            <li key={r.id} className={cn("grid grid-cols-1 items-center gap-x-6 gap-y-4 px-4 py-5 sm:px-5 md:grid-cols-[minmax(0,1fr)_auto] min-[1360px]:min-h-[6.25rem] min-[1360px]:gap-x-4 min-[1360px]:py-4", colonne)}>
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  aria-hidden
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-xl",
                    verifica ? "bg-brand-magenta-50 text-brand-magenta-text" : "bg-brand-green-50 text-brand-green-text",
                  )}
                >
                  <Icona className="size-[22px]" />
                </span>
                <div className="min-w-0">
                  <Link
                    href={href}
                    className="block rounded-sm text-[19px] leading-tight font-bold break-words hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {r.titolo}
                  </Link>
                  <p className="mt-0.5 text-[15px] text-muted-foreground">
                    <span>{t(`tipo.${r.tipo}`)}</span>, <span>{t("esercizi", { n: r.esercizi })}</span>
                    {/* La classe qui finché non ha la sua colonna (schermo largo). */}
                    <span className="min-[1360px]:hidden">{" · "}{r.classe}</span>
                  </p>
                  {dettaglio && <p className="text-[15px] text-muted-foreground">{dettaglio}</p>}
                </div>
              </div>
              <div className="hidden min-[1360px]:block">
                <span className="inline-grid h-[34px] min-w-[46px] place-items-center rounded-[10px] bg-muted px-2 text-base font-bold">{r.classe}</span>
              </div>
              <PercorsoTappe
                etichetta={t("colonne.percorso")}
                testoFatto={t("tappaFatta")}
                tappe={[{ etichetta: t("tappe.prepara") }, { etichetta: t("tappe.svolgimento") }, { etichetta: t("tappe.risultati") }]}
                attuale={tappa.attuale}
                completo={tappa.completo}
                tono={TONO_FASE[r.stato.fase]}
                etichettaAttuale={etichettaTappa(r, t, locale)}
              />
              <BarraConsegne
                n={r.consegnati}
                m={r.iscritti}
                testo={t(verifica ? "consegnate" : "consegnati", { n: r.consegnati, m: r.iscritti })}
                vuoto={primaDelleConsegne ? t("nessunaConsegna") : undefined}
              />
              <div className="md:order-first md:col-start-2 md:row-start-1 md:text-right min-[1360px]:order-none min-[1360px]:col-start-auto min-[1360px]:row-start-auto">
                <Link
                  href={href}
                  aria-label={t("azioneDi", { azione: testoAzione, titolo: r.titolo, classe: r.classe })}
                  className={cn(buttonVariants({ variant: calda ? "attenzione" : "outline", size: "azione" }), "w-full sm:w-auto")}
                >
                  {testoAzione}
                  <ChevronRight className="size-[18px]" aria-hidden />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
