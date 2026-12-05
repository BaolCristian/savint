import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpen, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, Dumbbell, KeyRound, NotebookPen } from "lucide-react";
import { auth } from "@/lib/auth/config";
import { prisma } from "@/lib/db/client";
import { compitiDelloStudente } from "@/lib/esercizi/compiti";
import { eserciziPraticaLibera } from "@/lib/esercizi/pratica";
import { verificheDelloStudente, type StatoProvaStudente } from "@/lib/esercizi/prova-verifica";
import { estrazioniDegliStudenti } from "@/lib/esercizi/versioni-compito";
import { buttonVariants } from "@/components/ui/button-variants";
import { Barra, EtichettaStato, IntestazionePagina, StatoVuoto, TONO_TENUE, type Tono } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";
import { formattaQuando } from "@/components/esercizi/verifica/data-verifica";
import { CatalogoEsercizi, type StatoCatalogo } from "./catalogo-esercizi";
import { IscrizioneClasseForm } from "./iscrizione-classe-form";

type Traduttore = (chiave: string, valori?: Record<string, string | number>) => string;
type StatoTentativo = { status: string; score: number; maxScore: number };
type StatoAssegnato = StatoCatalogo | "toComplete";

function dettaglioTentativo(t: Traduttore, tentativo: StatoTentativo): string | undefined {
  const punteggi = { score: tentativo.score, maxScore: tentativo.maxScore };
  if (tentativo.status === "COMPLETED") return t("ultimoTentativo", punteggi);
  if (tentativo.status !== "IN_PROGRESS") return undefined;
  return tentativo.maxScore <= 0 ? t("tentativoAperto") : t("tentativoInCorso", punteggi);
}

// Lo stato di una verifica come lo legge lo studente, e il link quando c'è
// qualcosa da aprire: la prova in corso o i risultati pubblicati.
const STATO_VERIFICA: Record<StatoProvaStudente, { chiave: string; link?: string }> = {
  non_iniziata: { chiave: "statoNonIniziata" },
  aperta: { chiave: "statoInCorso", link: "apri" },
  consegnata: { chiave: "statoConsegnata" },
  chiusa: { chiave: "statoChiusa" },
  risultati: { chiave: "statoRisultati", link: "vediRisultati" },
};

// Il colore dell'etichetta: arancio mentre si svolge (è adesso), verde
// quando i risultati ci sono, blu in attesa del docente, grigio altrimenti.
const TONO_VERIFICA: Record<StatoProvaStudente, Tono> = {
  non_iniziata: "neutro",
  aperta: "arancio",
  consegnata: "blu",
  chiusa: "neutro",
  risultati: "verde",
};

function statoCatalogo(tentativo: Pick<StatoTentativo, "status"> | undefined): StatoCatalogo {
  if (tentativo?.status === "COMPLETED") return "completed";
  if (tentativo?.status === "IN_PROGRESS") return "inProgress";
  return "notStarted";
}

export default async function StudentHomePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/studente");

  const t = await getTranslations("esercizi");
  const studentT = await getTranslations("studentExercisesUi");
  const provaT = await getTranslations("esercizi.provaStudente");
  const locale = (await getLocale()) === "en" ? "en" : "it";
  // L'elenco libero mostra solo gli esercizi che vede tutta la scuola: uno
  // privato o condiviso con pochi è lavoro in corso, non va agli studenti.
  const praticaLibera = await eserciziPraticaLibera();
  const [esercizi, compitiGrezzi, verifiche] = await Promise.all([
    prisma.esercizio.findMany({
      where: { id: { in: [...praticaLibera] }, versions: { some: {} } },
      orderBy: [{ yearLevel: "asc" }, { title: "asc" }],
      include: {
        versions: {
          orderBy: { version: "desc" }, take: 1,
          include: { tentativi: { where: { studentId: session.user.id, compitoId: null }, orderBy: { startedAt: "desc" }, take: 1 } },
        },
      },
    }),
    compitiDelloStudente(session.user.id),
    verificheDelloStudente(session.user.id),
  ]);

  // `ritiratoAt: null` anche qui, benché `compitiDelloStudente` escluda già
  // i compiti ritirati: questa rilettura decide cosa la pagina mostra, e non
  // deve fidarsi di chi le ha passato gli id. Per la stessa ragione solo
  // `tipo: COMPITO`: una verifica non è un compito da fare.
  const datiCompiti = await prisma.compito.findMany({
    where: { id: { in: compitiGrezzi.map((c) => c.id) }, ritiratoAt: null, tipo: "COMPITO" },
    select: { id: true, opensAt: true, modo: true, drawSeed: true, bacini: true, drawnVersionIds: true },
  });
  const ora = new Date();
  const compitiVisibili = new Map(datiCompiti.filter((c) => c.opensAt == null || c.opensAt <= ora).map((c) => [c.id, c]));
  const compiti = compitiGrezzi.filter((c) => compitiVisibili.has(c.id));
  // Le versioni di QUESTO studente: uguali per tutti nel modo CLASSE, le sue
  // nel modo STUDENTE (già memorizzate da `compitiDelloStudente` qui sopra,
  // che è passato dalle stesse estrazioni: questa è solo una rilettura).
  const estrazioni = await estrazioniDegliStudenti([...compitiVisibili.values()], [session.user.id]);
  const versioniPerCompito = new Map(
    [...compitiVisibili.keys()].map((id) => [id, new Set(estrazioni.get(id)!.get(session.user.id!) ?? [])]),
  );
  const versioniAssegnate = [...new Set([...versioniPerCompito.values()].flatMap((v) => [...v]))];
  const tentativiAssegnati = versioniAssegnate.length === 0 ? [] : await prisma.tentativo.findMany({
    where: {
      studentId: session.user.id,
      compitoId: { in: compiti.map((c) => c.id) },
      esercizioVersioneId: { in: versioniAssegnate },
    },
    orderBy: { startedAt: "desc" },
    include: { versione: { select: { esercizioId: true } } },
  });
  const statiAssegnati = new Map<string, StatoAssegnato>();
  for (const tentativo of tentativiAssegnati) {
    if (!tentativo.compitoId || !versioniPerCompito.get(tentativo.compitoId)?.has(tentativo.esercizioVersioneId)) continue;
    const chiave = `${tentativo.compitoId}:${tentativo.versione.esercizioId}`;
    if (tentativo.status === "COMPLETED" || !statiAssegnati.has(chiave)) {
      statiAssegnati.set(chiave, tentativo.status === "ABANDONED" ? "toComplete" : statoCatalogo(tentativo));
    }
  }

  const compitiAttivi = compiti.filter((c) => c.fatti < c.esercizi.length);
  const compitiCompletati = compiti.filter((c) => c.esercizi.length > 0 && c.fatti >= c.esercizi.length);
  const catalogo = esercizi.map((e) => {
    const tentativo = e.versions[0]?.tentativi[0];
    return { id: e.id, title: e.title, yearLevel: e.yearLevel, topic: e.topic, difficulty: e.difficulty, status: statoCatalogo(tentativo), dettaglioTentativo: tentativo ? dettaglioTentativo(t, tentativo) : undefined };
  });

  // Ogni voce dello studente è una riga del registro: l'icona del tipo (la
  // verifica magenta, il compito verde, come nell'elenco del docente), il
  // titolo, lo stato in un'etichetta e UN pulsante grande. Sul telefono la
  // riga si impila e il pulsante prende tutta la larghezza.
  const riga = "grid grid-cols-1 items-center gap-x-6 gap-y-4 px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5";
  const pulsanteRiga = (principale: boolean) =>
    cn(buttonVariants({ variant: principale ? "brand" : "outline", size: "azione" }), "w-full sm:w-auto");

  function elencoCompiti(elenco: typeof compiti) {
    return <ul className="divide-y divide-border rounded-2xl border border-border bg-card">{elenco.map((c) => {
      const completato = c.fatti >= c.esercizi.length;
      return <li key={c.id} className={riga}>
        <div className="flex min-w-0 items-start gap-3.5">
          <IconaTipo verifica={false} />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <p className="text-[19px] leading-tight font-bold break-words">{c.batteria}</p>
              {completato
                ? <EtichettaStato tono="verde" icona={CheckCircle2}>{studentT("assignmentCompleted")}</EtichettaStato>
                : <EtichettaStato tono={c.dueAt ? "arancio" : "neutro"}>{c.dueAt ? t("compitoScadenza", { quando: c.dueAt.toLocaleDateString("it-IT") }) : t("compitoSenzaScadenza")}</EtichettaStato>}
            </div>
            {completato && <p className="text-[15px] text-muted-foreground">{c.dueAt ? t("compitoScadenza", { quando: c.dueAt.toLocaleDateString("it-IT") }) : t("compitoSenzaScadenza")}</p>}
            <p className="text-[15px] text-foreground/85">{t("compitoProgresso", { fatti: c.fatti, totali: c.esercizi.length })}</p>
            {c.esercizi.length > 0 && <div role="progressbar" aria-label={t("compitoProgresso", { fatti: c.fatti, totali: c.esercizi.length })} aria-valuemin={0} aria-valuemax={c.esercizi.length} aria-valuenow={Math.min(c.fatti, c.esercizi.length)} className="max-w-xs">
              <Barra valore={Math.min(c.fatti, c.esercizi.length)} massimo={c.esercizi.length} colore={completato ? "bg-brand-green" : "bg-brand-blue"} />
            </div>}
          </div>
        </div>
        {!completato && <Link href={`/studente/compito/${c.id}`} prefetch={false} className={pulsanteRiga(false)}>
          {studentT(c.fatti > 0 || c.esercizi.some((e) => statiAssegnati.get(`${c.id}:${e.esercizioId}`) === "inProgress") ? "continueAssignment" : "startAssignment")}
          <ChevronRight aria-hidden className="size-[18px]" />
        </Link>}
        <details className="group sm:col-span-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-[15px] font-bold text-brand-blue-text focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <ChevronRight aria-hidden className="size-[18px] transition-transform group-open:rotate-90" />
            {studentT("assignmentExercises")}
          </summary>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">{c.esercizi.map((e) => {
            const stato = statiAssegnati.get(`${c.id}:${e.esercizioId}`) ?? "notStarted";
            const statoTesto = studentT(stato === "completed" ? "assignedCompleted" : stato === "inProgress" ? "assignedInProgress" : stato === "toComplete" ? "assignedToComplete" : "assignedNotStarted");
            return <li key={e.esercizioId} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
              <div className="min-w-0"><p className="line-clamp-2 font-bold">{e.title}</p><p className={cn("text-[15px]", stato === "completed" ? "text-brand-green-text" : "text-muted-foreground")}>{statoTesto}</p></div>
              {stato === "completed" && <Link href={`/studente/esercizio/${e.esercizioId}`} aria-label={`${e.title}: ${studentT("practiceAgain")}`} className="inline-flex min-h-11 shrink-0 items-center rounded-lg text-[15px] font-bold text-brand-blue-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{studentT("practiceAgain")}</Link>}
            </li>;
          })}</ul>
        </details>
      </li>;
    })}</ul>;
  }

  return <section className="space-y-8">
    <IntestazionePagina icona={BookOpen} tinta={TONO_TENUE.blu} titolo={t("titoloStudente")} descrizione={studentT("homeDescription")} />
    {verifiche.length > 0 && <div className="space-y-3">
      <TitoloSezione icona={<ClipboardCheck className="size-5" />} tinta="bg-brand-magenta-50 text-brand-magenta-text">{provaT("verificheTitolo")}</TitoloSezione>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">{verifiche.map((v) => {
        const stato = STATO_VERIFICA[v.stato];
        return <li key={v.id} className={riga}>
          <div className="flex min-w-0 items-start gap-3.5">
            <IconaTipo verifica />
            <div className="min-w-0 space-y-2">
              <p className="text-[19px] leading-tight font-bold break-words">{provaT("rigaTitolo", { quando: formattaQuando(v.quando, locale) })}</p>
              <EtichettaStato tono={TONO_VERIFICA[v.stato]}>{provaT(stato.chiave)}</EtichettaStato>
            </div>
          </div>
          {stato.link && <Link href={`/studente/verifica/${v.id}`} prefetch={false} className={pulsanteRiga(v.stato === "aperta")}>
            {provaT(stato.link)}
            <ChevronRight aria-hidden className="size-[18px]" />
          </Link>}
        </li>;
      })}</ul>
    </div>}
    {compiti.length > 0 && <div className="space-y-3">
      <TitoloSezione icona={<NotebookPen className="size-5" />} tinta="bg-brand-green-50 text-brand-green-text">{t("compitiTitolo")}</TitoloSezione>
      {compitiAttivi.length > 0 && <><h3 className="pt-1 text-base font-bold text-foreground/85">{studentT("assignedActiveTitle")}</h3>{elencoCompiti(compitiAttivi)}</>}
      {compitiCompletati.length > 0 && <><h3 className="pt-3 text-base font-bold text-foreground/85">{studentT("assignedCompletedTitle")}</h3>{elencoCompiti(compitiCompletati)}</>}
    </div>}
    <details className="group rounded-2xl border border-border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 text-base font-bold focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-5">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-50 text-brand-blue-text"><KeyRound className="size-[18px]" /></span>
        <span className="flex-1">{studentT("signupDisclosure")}</span>
        <ChevronDown aria-hidden className="size-5 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border px-4 pt-4 pb-5 sm:px-5"><IscrizioneClasseForm /></div>
    </details>
    <div className="space-y-3">
      <TitoloSezione icona={<Dumbbell className="size-5" />} tinta="bg-brand-blue-50 text-brand-blue-text">{t("liberiTitolo")}</TitoloSezione>
      {catalogo.length === 0 ? <StatoVuoto icona={BookOpen}>{t("nessunEsercizio")}</StatoVuoto> : <CatalogoEsercizi esercizi={catalogo} />}
    </div>
  </section>;
}

/** Il titolo di una sezione della home: l'icona nel suo riquadro colorato e
 * il nome, come le icone di zona del docente. */
function TitoloSezione({ icona, tinta, children }: { icona: ReactNode; tinta: string; children: ReactNode }) {
  return <h2 className="flex items-center gap-3 text-xl font-bold">
    <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", tinta)}>{icona}</span>
    {children}
  </h2>;
}

/** L'icona del tipo di una riga, come nell'elenco del docente. */
function IconaTipo({ verifica }: { verifica: boolean }) {
  const Icona = verifica ? ClipboardCheck : NotebookPen;
  return <span
    aria-hidden
    className={cn(
      "flex size-11 shrink-0 items-center justify-center rounded-xl",
      verifica ? "bg-brand-magenta-50 text-brand-magenta-text" : "bg-brand-green-50 text-brand-green-text",
    )}
  >
    <Icona className="size-[22px]" />
  </span>;
}
