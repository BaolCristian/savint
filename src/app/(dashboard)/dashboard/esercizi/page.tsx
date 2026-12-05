import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Check, ChevronRight, ClipboardList, ClipboardPlus, Sparkles, FileUp, FilePlus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { EtichettaStato, Pannello, StatoVuoto, type Tono } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { classiDelDocente } from "@/lib/esercizi/classi";
import { elencoCompitiEVerifiche } from "@/lib/esercizi/elenco-compiti";
import { AREE, type Area } from "./aree";
import { ElencoCompiti } from "./compiti/elenco-compiti";
import { IntestazioneArea } from "./intestazione-area";

// Quanti compiti e verifiche mostrare qui: gli ultimi dati, quelli che il
// docente sta seguendo. L'elenco intero è nella pagina «Compiti e
// verifiche»; qui è lo STESSO elenco (stesse righe, stesso stato, stesso
// pulsante), solo più corto: prima c'era una seconda versione con un altro
// aspetto, che non diceva lo stato.
const RECENTI = 5;

// Task 4 (docente-via-veloce): la pagina non è più cinque riquadri di pari
// peso. Erano una sequenza obbligata travestita da scelta — dichiarare le
// classi, scrivere o raccogliere esercizi, metterli in un contenitore,
// comporre una batteria, e solo allora assegnare — e "Compiti", la cosa che
// il docente viene davvero a fare, era in mezzo agli altri quattro senza
// dire che non si poteva ancora usare.
//
// Qui la pagina ha tre piani, in ordine di quanto servono:
//  1. ASSEGNARE — l'unica azione in evidenza dell'intestazione (il
//     pulsante principale, come in ogni pagina dell'area): un link alla
//     pagina Nuovo compito, l'unico posto dove si da' un compito;
//  2. quello che si e' GIA' assegnato — un elenco, con la scadenza in
//     evidenza quando e' passata;
//  3. COME FUNZIONA: le tappe per arrivare a un compito (classi, esercizi,
//     raccolte, assegnare), ciascuna nel colore della sua zona e col link
//     alla sua pagina. Dice l'ordine invece di lasciarlo indovinare, e
//     segnala la prima tappa quando non e' ancora fatta.
// "Batterie" non compare: resta raggiungibile dal suo indirizzo per chi lo
// conosce già, ma il docente non deve più saperla nominare per assegnare.
export default async function Page() {
  const session = await redirectUnlessTeacher();
  const [t, tCompiti, tNuovo, tUi, tElenco, locale] = await Promise.all([
    getTranslations("esercizi"),
    getTranslations("esercizi.compiti"),
    getTranslations("esercizi.nuovoCompito"),
    getTranslations("teacherExercisesUi"),
    getTranslations("esercizi.elenco"),
    getLocale(),
  ]);

  // Le classi che il docente ha dichiarato di insegnare: senza, nessun
  // compito da mostrare.
  const insegnate = await classiDelDocente(session.user.id);
  const recenti = insegnate.length > 0 ? await elencoCompitiEVerifiche(session.user.id, { limite: RECENTI }) : [];

  // Le tappe, nell'ordine in cui si fanno. La raccolta e' facoltativa: un
  // compito si puo' comporre anche pescando per argomento.
  const tappe: { area: Area; href: string; titolo: string; testo: string; facoltativa?: boolean; stato?: string }[] = [
    {
      area: "classi",
      href: AREE.classi.href,
      titolo: t("navClassi"),
      testo: tUi("hub.stepClasses"),
      stato: insegnate.length > 0 ? tUi("hub.classesCount", { n: insegnate.length }) : undefined,
    },
    { area: "esercizi", href: AREE.esercizi.href, titolo: t("navRedazione"), testo: tUi("hub.stepExercises") },
    { area: "raccolte", href: AREE.raccolte.href, titolo: t("navContenitori"), testo: tUi("hub.stepCollections"), facoltativa: true },
    { area: "compiti", href: "/dashboard/esercizi/compiti/nuovo", titolo: tUi("hub.stepAssignTitle"), testo: tUi("hub.stepAssign") },
  ];
  const senzaClassi = insegnate.length === 0;
  // Il tono di ogni zona, per le etichette delle tappe (stessi colori della
  // barra laterale).
  const TONO_AREA: Record<Area, Tono> = {
    panoramica: "neutro",
    esercizi: "blu",
    raccolte: "verde",
    modelli: "viola",
    compiti: "arancio",
    classi: "verdeacqua",
  };

  return (
    // `text-foreground` esplicito: la modalita' scura di questa area e' un
    // `div.dark` dentro il layout, non una classe su <html>, quindi il colore
    // ereditato dal body resta quello chiaro; dichiararlo qui lo fa
    // risolvere dentro lo scope scuro, e tutto il resto lo eredita.
    <div className="space-y-6 text-foreground">
      {/* Come ogni pagina dell'area: icona della zona, titolo e UNA azione
          in evidenza, dare un compito (la cosa che il docente viene a fare).
          La riga sotto il pulsante dice che cosa c'è dietro. */}
      <IntestazioneArea
        area="panoramica"
        titolo={t("titoloDocente")}
        azioni={
          <Link href="/dashboard/esercizi/compiti/nuovo" className={cn(buttonVariants({ variant: "brand", size: "cta" }), "w-full sm:w-auto")}>
            <ClipboardPlus aria-hidden />
            {tNuovo("titolo")}
          </Link>
        }
        notaAzione={tNuovo("descrizione")}
      />

      {/* Le azioni che nel menu laterale non ci sono più (il menu elenca
          solo i luoghi): qui, leggere, sotto quella principale, e nelle
          pagine a cui appartengono. */}
      <nav aria-label={tUi("hub.actionsLabel")} className="flex flex-wrap gap-2">
        <Link href="/dashboard/esercizi/prompt-ia" className={buttonVariants({ variant: "outline", size: "azione" })}>
          <Sparkles className="size-[18px] text-brand-violet-text" aria-hidden />
          {tUi("hub.createWithAi")}
        </Link>
        <Link href="/dashboard/esercizi/redazione/importa" className={buttonVariants({ variant: "outline", size: "azione" })}>
          <FileUp className="size-[18px] text-brand-blue-text" aria-hidden />
          {tUi("hub.importExercises")}
        </Link>
        <Link href="/dashboard/esercizi/redazione/nuovo" className={buttonVariants({ variant: "outline", size: "azione" })}>
          <FilePlus className="size-[18px] text-brand-blue-text" aria-hidden />
          {tUi("hub.newExercise")}
        </Link>
      </nav>

      {/* Senza classi non puo' esserci nessun compito, e la pagina dei
          compiti direbbe solo "dichiara prima le classi": niente elenco e
          niente link verso il vuoto. */}
      {insegnate.length > 0 && (
        <section aria-labelledby="compiti-titolo" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 id="compiti-titolo" className="flex items-center gap-3 text-xl font-bold">
              <span className={cn("flex size-9 items-center justify-center rounded-xl", AREE.compiti.tenue, AREE.compiti.testo)} aria-hidden>
                <AREE.compiti.icona className="size-5" />
              </span>
              <Link
                href={AREE.compiti.href}
                className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {tElenco("titolo")}
              </Link>
            </h2>
            {recenti.length > 0 && (
              <Link
                href={AREE.compiti.href}
                className="inline-flex min-h-8 items-center gap-1 rounded-sm text-base font-bold text-brand-blue-text hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {tElenco("vediTutti")}
                <ChevronRight className="size-[18px]" aria-hidden />
              </Link>
            )}
          </div>
          {recenti.length === 0 ? (
            <StatoVuoto icona={ClipboardList}>{tCompiti("nessunCompito")}</StatoVuoto>
          ) : (
            <ElencoCompiti righe={recenti} t={tElenco} locale={locale === "en" ? "en" : "it"} />
          )}
        </section>
      )}

      <Pannello id="come-funziona" titolo={tUi("hub.howTitle")}>
        {/* Le tappe sono davvero una sequenza: il numero dice l'ordine. */}
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tappe.map((tappa, i) => {
            const stile = AREE[tappa.area];
            const Icona = stile.icona;
            // Senza classi la prima tappa e' quella da fare: la si dice.
            const evidenziata = senzaClassi && i === 0;
            return (
              <li
                key={tappa.area}
                className={cn(
                  "relative flex flex-col gap-2.5 rounded-2xl border-2 p-4 transition-colors",
                  evidenziata ? cn(stile.bordo, stile.tenue) : cn("border-border bg-card hover:border-current", stile.testo),
                )}
              >
                <div className="flex items-center gap-3">
                  <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", stile.tenue, stile.testo)} aria-hidden>
                    <Icona className="size-[22px]" />
                  </span>
                  <span className="text-sm font-bold text-muted-foreground tabular-nums" aria-hidden>
                    {i + 1}
                  </span>
                </div>
                {/* Il link copre tutta la carta (after:inset-0) ma il suo
                    nome resta il solo titolo. */}
                <Link
                  href={tappa.href}
                  className="text-lg leading-snug font-bold text-foreground after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                >
                  {tappa.titolo}
                </Link>
                <p className="text-[15px] text-muted-foreground">{tappa.testo}</p>
                {(evidenziata || tappa.stato || tappa.facoltativa) && (
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                    {evidenziata && <EtichettaStato tono={TONO_AREA[tappa.area]}>{tUi("hub.startHere")}</EtichettaStato>}
                    {tappa.stato && (
                      <EtichettaStato tono="verde" icona={Check}>
                        {tappa.stato}
                      </EtichettaStato>
                    )}
                    {tappa.facoltativa && <EtichettaStato>{tUi("hub.optional")}</EtichettaStato>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted-foreground">
          <AREE.modelli.icona className={cn("size-[18px]", AREE.modelli.testo)} aria-hidden />
          {tUi("hub.modelsHint")}
          <Link
            href={AREE.modelli.href}
            className="rounded-sm font-bold text-brand-violet-text underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {tUi("hub.modelsLink")}
          </Link>
        </p>
      </Pannello>
    </div>
  );
}
