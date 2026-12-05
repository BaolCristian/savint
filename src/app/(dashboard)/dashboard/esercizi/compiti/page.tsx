import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { classiDelDocente } from "@/lib/esercizi/classi";
import { elencoCompitiEVerifiche } from "@/lib/esercizi/elenco-compiti";
import { buttonVariants } from "@/components/ui/button-variants";
import { IntestazioneArea } from "../intestazione-area";
import { ElencoCompiti } from "./elenco-compiti";

type Filtro = "tutti" | "compiti" | "verifiche";
const FILTRI: Filtro[] = ["tutti", "compiti", "verifiche"];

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

  const chip = (attivo: boolean) =>
    `rounded-full border px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
      attivo ? "border-brand-orange bg-brand-orange/10 text-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
    }`;

  return (
    <div className="space-y-6">
      <IntestazioneArea
        area="compiti"
        titolo={t("titolo")}
        descrizione={t("descrizione")}
        azioni={
          <Link href="/dashboard/esercizi/compiti/nuovo" className={buttonVariants()}>
            {tCompiti("nuovo")}
          </Link>
        }
      />

      {classi.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tCompiti("nessunaClasseInsegnata")}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <nav aria-label={t("filtroTipo")} className="flex flex-wrap gap-1.5">
            {FILTRI.map((f) => (
              <Link key={f} href={indirizzo(f, classe)} aria-current={f === tipo ? "true" : undefined} className={chip(f === tipo)}>
                {t(`filtri.${f}`)}
              </Link>
            ))}
          </nav>
          {/* Il filtro per classe serve solo a chi ne insegna più d'una. */}
          {classi.length > 1 && (
            <nav aria-label={t("filtroClasse")} className="flex flex-wrap gap-1.5">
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
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {filtrato ? t("nessunoFiltro") : t("nessuno")}
          </p>
        ) : (
          <ElencoCompiti righe={righe} t={t} locale={locale === "en" ? "en" : "it"} />
        ))}
    </div>
  );
}
