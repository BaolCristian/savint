import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { classiDelDocente } from "@/lib/esercizi/classi";
import { elencoCompitiEVerifiche } from "@/lib/esercizi/elenco-compiti";
import { ClipboardCheck, ClipboardList, NotebookPen, Plus, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { StatoVuoto } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";
import { IntestazioneArea } from "../intestazione-area";
import { ElencoCompiti } from "./elenco-compiti";

type Filtro = "tutti" | "compiti" | "verifiche";
const FILTRI: Filtro[] = ["tutti", "compiti", "verifiche"];
// L'ordine delle schede, come nella bozza: prima le verifiche.
const ORDINE_SCHEDE: Filtro[] = ["tutti", "verifiche", "compiti"];

/** L'indirizzo dell'elenco con i filtri: solo quelli diversi dal default. */
function indirizzo(tipo: Filtro, classe: string | null) {
  const q = new URLSearchParams();
  if (tipo !== "tutti") q.set("tipo", tipo);
  if (classe) q.set("classe", classe);
  const s = q.toString();
  return s ? `/dashboard/esercizi/compiti?${s}` : "/dashboard/esercizi/compiti";
}

/**
 * «Compiti e verifiche»: l'elenco unico di quello che il docente ha dato
 * alle sue classi. Ogni riga dice che cos'è, per quale classe, a che punto è
 * e porta, con un pulsante, alla scheda del passo successivo. In alto la
 * sola strada per darne uno nuovo (la pagina Nuovo compito, che fa anche
 * le verifiche). Filtri nell'indirizzo (`?tipo=verifiche&classe=…`): un
 * link li conserva, e funzionano senza JavaScript.
 */
export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ tipo?: string; classe?: string }>;
} = {}) {
  const session = await redirectUnlessTeacher();
  const [t, tCompiti, locale] = await Promise.all([
    getTranslations("esercizi.elenco"),
    getTranslations("esercizi.compiti"),
    getLocale(),
  ]);
  const parametri = (await searchParams) ?? {};
  const tipo: Filtro = FILTRI.includes(parametri.tipo as Filtro) ? (parametri.tipo as Filtro) : "tutti";

  const classi = await classiDelDocente(session.user.id);
  // Una classe che il docente non insegna (o un id inventato) vale «tutte».
  const classe = classi.some((c) => c.id === parametri.classe) ? parametri.classe! : null;
  const righe = await elencoCompitiEVerifiche(session.user.id, {
    ...(classe ? { classeId: classe } : {}),
    ...(tipo === "compiti" ? { tipo: "COMPITO" as const } : tipo === "verifiche" ? { tipo: "VERIFICA" as const } : {}),
  });
  const filtrato = tipo !== "tutti" || classe !== null;

  // I filtri come schede sottolineate (che cosa) e come pulsantini (classe),
  // tutti link: un indirizzo per ogni combinazione.
  const scheda = (attivo: boolean) =>
    `-mb-px inline-flex min-h-11 items-center gap-2 rounded-t-md border-b-[3px] px-3.5 text-base transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
      attivo ? "border-brand-blue-strong font-bold text-foreground dark:border-brand-blue-text" : "border-transparent text-muted-foreground hover:text-foreground"
    }`;
  const chip = (attivo: boolean) =>
    `inline-grid min-h-9 min-w-11 place-items-center rounded-[10px] border px-3 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
      attivo ? "border-foreground bg-foreground font-bold text-background" : "border-border bg-card text-foreground hover:bg-muted"
    }`;
  const ICONA_FILTRO: Record<Filtro, typeof ClipboardCheck | null> = { tutti: null, verifiche: ClipboardCheck, compiti: NotebookPen };

  return (
    <div className="space-y-6">
      <IntestazioneArea
        area="compiti"
        titolo={t("titolo")}
        descrizione={t("descrizione")}
        azioni={
          <Link href="/dashboard/esercizi/compiti/nuovo" className={cn(buttonVariants({ variant: "brand", size: "cta" }), "w-full sm:w-auto")}>
            <Plus aria-hidden strokeWidth={2.5} />
            {tCompiti("nuovo")}
          </Link>
        }
      />

      {classi.length === 0 ? (
        <StatoVuoto icona={Users}>{tCompiti("nessunaClasseInsegnata")}</StatoVuoto>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border">
          <nav aria-label={t("filtroTipo")} className="flex flex-wrap gap-1">
            {ORDINE_SCHEDE.map((f) => {
              const Icona = ICONA_FILTRO[f];
              return (
                <Link key={f} href={indirizzo(f, classe)} aria-current={f === tipo ? "true" : undefined} className={scheda(f === tipo)}>
                  {Icona && <Icona aria-hidden className="size-[18px]" />}
                  {t(`filtri.${f}`)}
                </Link>
              );
            })}
          </nav>
          {/* Il filtro per classe serve solo a chi ne insegna più d'una. */}
          {classi.length > 1 && (
            <nav aria-label={t("filtroClasse")} className="flex flex-wrap gap-1.5 pb-2.5">
              <Link href={indirizzo(tipo, null)} aria-current={classe === null ? "true" : undefined} className={chip(classe === null)}>
                {t("tutteLeClassi")}
              </Link>
              {classi.map((c) => (
                <Link key={c.id} href={indirizzo(tipo, c.id)} aria-current={classe === c.id ? "true" : undefined} className={chip(classe === c.id)}>
                  {c.name}
                </Link>
              ))}
            </nav>
          )}
        </div>
      )}

      {classi.length > 0 &&
        (righe.length === 0 ? (
          <StatoVuoto icona={ClipboardList}>{filtrato ? t("nessunoFiltro") : t("nessuno")}</StatoVuoto>
        ) : (
          <ElencoCompiti righe={righe} t={t} locale={locale === "en" ? "en" : "it"} />
        ))}
    </div>
  );
}
