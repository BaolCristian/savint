import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, PencilLine, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FASCE, STILE_FASCIA, STILE_NEUTRO, fasciaPunteggio, type Fascia } from "./fasce";

// I pezzi del «registro a colori», gli stessi in tutta l'area Esercizi, dal
// docente e dallo studente: intestazione di pagina, etichetta di stato,
// casella del punteggio, riquadro di sintesi, percorso a tappe, barre,
// legenda, pannello e stato vuoto. Senza hook e senza traduzioni proprie:
// i testi arrivano già pronti, così li usano le pagine del server (anche
// nei test, dove next-intl è finto) e i componenti del browser.

/* ── Toni ─────────────────────────────────────────────────────────────── */

export type Tono = "blu" | "arancio" | "verde" | "magenta" | "viola" | "verdeacqua" | "neutro";

/** Tinta tenue e testo scuro abbastanza (AA) dello stesso colore. */
export const TONO_TENUE: Record<Tono, string> = {
  blu: "bg-brand-blue-50 text-brand-blue-text",
  arancio: "bg-brand-orange-50 text-brand-orange-text",
  verde: "bg-brand-green-50 text-brand-green-text",
  magenta: "bg-brand-magenta-50 text-brand-magenta-text",
  viola: "bg-brand-violet/10 text-brand-violet-text",
  verdeacqua: "bg-brand-teal/10 text-brand-teal-text",
  neutro: "bg-muted text-foreground",
};

/** Il colore pieno (bordi, anelli, barre). */
export const TONO_PIENO: Record<Tono, { bordo: string; fondo: string }> = {
  blu: { bordo: "border-brand-blue", fondo: "bg-brand-blue" },
  arancio: { bordo: "border-brand-orange", fondo: "bg-brand-orange" },
  verde: { bordo: "border-brand-green", fondo: "bg-brand-green" },
  magenta: { bordo: "border-brand-magenta", fondo: "bg-brand-magenta" },
  viola: { bordo: "border-brand-violet", fondo: "bg-brand-violet" },
  verdeacqua: { bordo: "border-brand-teal", fondo: "bg-brand-teal" },
  neutro: { bordo: "border-muted-foreground", fondo: "bg-muted-foreground" },
};

/* ── Intestazione di pagina ───────────────────────────────────────────── */

/**
 * Il titolo di una pagina: il riquadro con l'icona (colore della zona), il
 * titolo grande, le etichette accanto (tipo, classe, stato), una riga che
 * dice a cosa serve la pagina, i dati sotto e, a destra, UNA azione
 * principale con, se serve, una nota sotto. Sopra, il ritorno all'elenco.
 */
export function IntestazionePagina({
  icona: Icona,
  tinta,
  titolo,
  descrizione,
  etichette,
  dettagli,
  azione,
  notaAzione,
  ritorno,
  className,
}: {
  icona?: LucideIcon;
  /** Le classi del riquadro dell'icona (fondo e colore). */
  tinta?: string;
  titolo: ReactNode;
  descrizione?: ReactNode;
  etichette?: ReactNode;
  dettagli?: ReactNode;
  azione?: ReactNode;
  notaAzione?: ReactNode;
  ritorno?: { href: string; testo: string };
  className?: string;
}) {
  return (
    <header className={cn("space-y-3", className)}>
      {ritorno && <LinkRitorno href={ritorno.href}>{ritorno.testo}</LinkRitorno>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {Icona && (
            <span
              aria-hidden
              className={cn("mt-0.5 hidden size-12 shrink-0 items-center justify-center rounded-2xl sm:flex", tinta ?? TONO_TENUE.neutro)}
            >
              <Icona className="size-6" />
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.01em] break-words md:text-[2.125rem]">{titolo}</h1>
              {etichette}
            </div>
            {descrizione && <div className="max-w-3xl space-y-1 text-base text-muted-foreground md:text-[17px]">{descrizione}</div>}
            {dettagli && <div className="pt-1">{dettagli}</div>}
          </div>
        </div>
        {azione && (
          <div className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
            <div className="flex flex-wrap gap-2 sm:justify-end">{azione}</div>
            {notaAzione && <p className="text-sm text-muted-foreground sm:text-right">{notaAzione}</p>}
          </div>
        )}
      </div>
    </header>
  );
}

/** Il ritorno all'elenco, sopra il titolo: freccia e testo in grassetto,
 * del colore dei collegamenti. Da solo serve alle pagine che hanno
 * un'intestazione propria (l'editor dell'esercizio, il Nuovo compito). */
export function LinkRitorno({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-8 w-fit items-center gap-1.5 rounded-md text-base font-bold text-brand-blue-text hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <ArrowLeft aria-hidden className="size-[18px]" />
      {children}
    </Link>
  );
}

/** Una riga di dati sotto il titolo: icona piccola e testo, affiancati. */
export function DatiPagina({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-2 text-base text-foreground/85", className)}>{children}</div>;
}

export function DatoPagina({ icona: Icona, children, className }: { icona?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {Icona && <Icona aria-hidden className="size-[17px] shrink-0 text-muted-foreground" />}
      {children}
    </span>
  );
}

/* ── Etichetta di stato ───────────────────────────────────────────────── */

/** Un'etichetta arrotondata (tipo, classe, stato): testo in grassetto su
 * tinta tenue. Il testo dice tutto; il colore aiuta a riconoscerla. */
export function EtichettaStato({
  tono = "neutro",
  icona: Icona,
  children,
  className,
}: {
  tono?: Tono;
  icona?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-sm leading-tight font-bold",
        TONO_TENUE[tono],
        className,
      )}
    >
      {Icona && <Icona aria-hidden className="size-4 shrink-0" />}
      {children}
    </span>
  );
}

/* ── Casella del punteggio ────────────────────────────────────────────── */

/**
 * Un punteggio nel registro a colori: il numero grande su fondo della sua
 * fascia (verde, arancio, magenta). Con `onClick` è un pulsante (apre la
 * risposta); `modificata` la segna come corretta a mano (bordo e matita,
 * più la nota scritta).
 */
export function CasellaPunteggio({
  punti,
  massimo,
  testo,
  etichetta,
  onClick,
  modificata = false,
  nota,
  dimensione = "normale",
  className,
}: {
  punti: number | null;
  massimo: number | null;
  /** Il numero come si legge (1,25). */
  testo: ReactNode;
  /** Il nome accessibile (per un pulsante). */
  etichetta?: string;
  onClick?: () => void;
  modificata?: boolean;
  /** Una parola sotto il numero (per esempio «modificato»). */
  nota?: ReactNode;
  dimensione?: "normale" | "grande" | "piccola";
  className?: string;
}) {
  const fascia = fasciaPunteggio(punti, massimo);
  const colori = fascia ? STILE_FASCIA[fascia].casella : STILE_NEUTRO.casella;
  const classi = cn(
    "relative flex w-full flex-col items-center justify-center rounded-[10px] border-2 leading-none font-bold tabular-nums",
    dimensione === "grande" ? "min-h-14 text-xl" : dimensione === "piccola" ? "min-h-10 text-base" : "min-h-12 text-lg",
    colori,
    modificata ? "border-brand-blue-strong dark:border-brand-blue-text" : "border-transparent",
    className,
  );
  const contenuto = (
    <>
      <span>{testo}</span>
      {nota && <span className="mt-0.5 text-[13px] leading-none font-normal">{nota}</span>}
      {modificata && <PencilLine aria-hidden className="absolute top-1 right-1 size-3.5" />}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        aria-label={etichetta}
        onClick={onClick}
        className={cn(
          classi,
          "cursor-pointer transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:brightness-125",
        )}
      >
        {contenuto}
      </button>
    );
  }
  return (
    <span className={classi} aria-label={etichetta}>
      {contenuto}
    </span>
  );
}

/** La legenda delle tre fasce, con un campione di colore per ognuna. */
export function LegendaFasce({ testi, nota, className }: { testi: Record<Fascia, string>; nota?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-foreground/85", className)}>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {FASCE.map((f) => (
          <li key={f} className="inline-flex items-center gap-2">
            <span aria-hidden className={cn("inline-block size-4 rounded-[5px] border", STILE_FASCIA[f].campione)} />
            {testi[f]}
          </li>
        ))}
      </ul>
      {nota && <p className="text-muted-foreground sm:ml-auto">{nota}</p>}
    </div>
  );
}

/* ── Riquadro di sintesi ──────────────────────────────────────────────── */

/** Un numero che conta, con il nome sopra e una nota sotto: «Hanno
 * consegnato · 5 su 6 · manca Andrea». */
export function RiquadroSintesi({
  etichetta,
  valore,
  unita,
  nota,
  children,
  className,
}: {
  etichetta: ReactNode;
  valore?: ReactNode;
  unita?: ReactNode;
  nota?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-2xl border border-border bg-card px-4 py-3", className)}>
      <p className="text-sm text-muted-foreground">{etichetta}</p>
      {valore !== undefined && (
        <p className="text-[1.75rem] leading-tight font-bold tabular-nums">
          {valore}
          {unita && <span className="ml-1.5 text-base font-normal text-muted-foreground">{unita}</span>}
        </p>
      )}
      {nota && <p className="text-sm break-words text-foreground/85">{nota}</p>}
      {children}
    </div>
  );
}

/* ── Percorso a tappe ─────────────────────────────────────────────────── */

export type Tappa = { etichetta: string };

/**
 * Le tappe di un compito o di una verifica (Prepara → Svolgimento →
 * Risultati), con quella attuale evidenziata: le precedenti con la spunta
 * verde, l'attuale con un anello del suo colore e il nome in grassetto (lo
 * stato in parole), le successive grigie. `completo`: anche l'ultima è
 * fatta (risultati pubblicati, compito scaduto).
 */
export function PercorsoTappe({
  tappe,
  attuale,
  etichettaAttuale,
  tono,
  completo = false,
  etichetta,
  testoFatto,
  className,
}: {
  tappe: Tappa[];
  /** L'indice della tappa attuale (da 0). */
  attuale: number;
  /** Il nome dell'attuale, al posto di quello generico («In corso»). */
  etichettaAttuale: string;
  tono: Tono;
  completo?: boolean;
  /** Il nome accessibile dell'elenco («A che punto è»). */
  etichetta: string;
  /** Per chi non vede la spunta: «fatto». */
  testoFatto: string;
  className?: string;
}) {
  return (
    <ol aria-label={etichetta} className={cn("grid w-full max-w-[20rem] grid-cols-3", className)}>
      {tappe.map((tappa, i) => {
        const fatta = i < attuale || (i === attuale && completo);
        const adesso = i === attuale;
        return (
          <li
            key={i}
            aria-current={adesso ? "step" : undefined}
            className="relative flex flex-col items-center gap-1.5 px-1 text-center text-[13px] leading-tight text-muted-foreground"
          >
            {i > 0 && (
              <span
                aria-hidden
                className={cn("absolute top-[10px] right-1/2 h-[3px] w-full", i <= attuale ? "bg-brand-green" : "bg-muted-foreground/30")}
              />
            )}
            {adesso ? (
              <span
                aria-hidden
                className={cn(
                  "relative z-10 -mt-1 flex size-[30px] items-center justify-center rounded-full border-4 bg-card",
                  completo ? "border-brand-green text-brand-green-text" : TONO_PIENO[tono].bordo,
                )}
              >
                {completo && <Check className="size-3.5" strokeWidth={3.5} />}
              </span>
            ) : (
              <span
                aria-hidden
                className={cn(
                  "relative z-10 flex size-[22px] items-center justify-center rounded-full border-2",
                  fatta ? "border-brand-green bg-brand-green text-white" : "border-muted-foreground/40 bg-card",
                )}
              >
                {fatta && <Check className="size-3.5" strokeWidth={3.5} />}
              </span>
            )}
            <span className={adesso ? "text-sm font-bold text-foreground" : undefined}>
              {adesso ? etichettaAttuale : tappa.etichetta}
              {fatta && !adesso && <span className="sr-only">{` (${testoFatto})`}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ── Barre ────────────────────────────────────────────────────────────── */

/** Una barra orizzontale (consegne, punteggio): decorativa, il numero è
 * sempre scritto accanto. */
export function Barra({ valore, massimo, colore = "bg-brand-blue", className }: {
  valore: number;
  massimo: number;
  colore?: string;
  className?: string;
}) {
  const pct = massimo > 0 ? Math.max(0, Math.min(100, (valore / massimo) * 100)) : 0;
  return (
    <span aria-hidden className={cn("block h-2.5 overflow-hidden rounded-full bg-muted", className)}>
      <span className={cn("block h-full rounded-full", colore)} style={{ width: `${pct}%` }} />
    </span>
  );
}

/** «5 su 6 consegnati» con la barra sotto. Prima che qualcuno possa
 * consegnare, solo il testo (`vuoto`). */
export function BarraConsegne({ n, m, testo, vuoto, className }: {
  n: number;
  m: number;
  testo: ReactNode;
  vuoto?: ReactNode;
  className?: string;
}) {
  if (vuoto) return <p className={cn("text-base text-muted-foreground", className)}>{vuoto}</p>;
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <p className="text-base text-foreground/85">{testo}</p>
      <Barra valore={n} massimo={m} className="w-full max-w-[9rem]" />
    </div>
  );
}

/** Il totale di uno studente: «8 /10» e la barra del colore della fascia. */
export function TotalePunteggio({ punti, massimo, testo, testoMassimo, className }: {
  punti: number;
  massimo: number;
  testo: ReactNode;
  testoMassimo: ReactNode;
  className?: string;
}) {
  const fascia = fasciaPunteggio(punti, massimo);
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="shrink-0 text-right text-xl font-bold whitespace-nowrap tabular-nums">
        {testo}
        <span className="ml-1 text-[13px] font-normal text-muted-foreground">{testoMassimo}</span>
      </span>
      <Barra valore={punti} massimo={massimo} colore={fascia ? STILE_FASCIA[fascia].barra : STILE_NEUTRO.barra} className="h-3 min-w-12 flex-1" />
    </div>
  );
}

/* ── Pannello e stato vuoto ───────────────────────────────────────────── */

/** Una sezione della pagina: bordo, angoli ampi, titolo con gerarchia. */
export function Pannello({
  titolo,
  descrizione,
  azione,
  children,
  id,
  className,
  as: Tag = "section",
}: {
  titolo?: ReactNode;
  descrizione?: ReactNode;
  azione?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
  as?: "section" | "div";
}) {
  const idTitolo = id ? `${id}-titolo` : undefined;
  return (
    <Tag
      aria-labelledby={Tag === "section" && titolo && idTitolo ? idTitolo : undefined}
      className={cn("space-y-4 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-6", className)}
    >
      {(titolo || azione) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {titolo && <h2 id={idTitolo} className="text-lg leading-snug font-bold">{titolo}</h2>}
            {descrizione && <p className="text-[15px] text-muted-foreground">{descrizione}</p>}
          </div>
          {azione}
        </div>
      )}
      {children}
    </Tag>
  );
}

/** Uno spazio vuoto che invita a fare: icona, testo, azione. */
export function StatoVuoto({ icona: Icona, children, azione, className }: {
  icona?: LucideIcon;
  children: ReactNode;
  azione?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-2xl border-2 border-dashed border-border px-5 py-6 text-base text-muted-foreground sm:flex-row sm:items-center", className)}>
      {Icona && <Icona aria-hidden className="size-6 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
      {azione}
    </div>
  );
}
