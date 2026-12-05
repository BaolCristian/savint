import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { haTitoloSulCompito } from "@/lib/esercizi/compiti";
import { versioniDelloStudente } from "@/lib/esercizi/versioni-compito";
import { versioniConContenuto } from "@/lib/esercizi/estrazione";
import { prisma } from "@/lib/db/client";
import { AnteprimaCompito } from "@/components/esercizi/compito/anteprima-compito";
import { Button } from "@/components/ui/button";
import { Eye, Users } from "lucide-react";
import { DatiPagina, DatoPagina, IntestazionePagina, StatoVuoto } from "@/components/esercizi/registro/registro";

/** L'anteprima di un compito GIÀ assegnato, "come la vedono i ragazzi"
 * (spec, "Anteprima del compito"): gli esercizi del compito uno dopo
 * l'altro nel player dello studente, senza salvare nulla.
 *
 * Chi può: chi può leggere le consegne del compito (`haTitoloSulCompito`,
 * la stessa regola della pagina del compito); per chiunque altro, e per un
 * compito ritirato o inesistente, 404 — mai un 403 che confermi che il
 * compito esiste.
 *
 * Modo "stesse domande": le versioni del compito (`drawnVersionIds`), nel
 * loro ordine. Modo "diverse per studente": quelle di UNO studente,
 * scelto dal menu "Anteprima di" (`?studente=`, solo fra gli iscritti di
 * adesso; di default il primo). `versioniDelloStudente` memorizza
 * l'estrazione se lo studente non l'aveva ancora — è voluto (spec: "il
 * docente che apre l'anteprima di quello studente"), ed è la stessa che lo
 * studente troverà. Senza iscritti non c'è nessuno di cui mostrare
 * l'estrazione, e lo si dice. */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ studente?: string | string[] }>;
}) {
  const session = await redirectUnlessTeacher();
  const { id } = await params;
  const richiesto = (await searchParams)?.studente;
  const studenteRichiesto = Array.isArray(richiesto) ? richiesto[0] : richiesto;

  const compito = await prisma.compito.findUnique({
    where: { id },
    select: {
      id: true,
      classeId: true,
      assignedById: true,
      ritiratoAt: true,
      modo: true,
      drawnVersionIds: true,
      tipo: true,
      drawSeed: true,
      verifica: { select: { numeriUguali: true } },
      batteria: { select: { name: true } },
      classe: { select: { name: true } },
    },
  });
  if (!compito || compito.ritiratoAt != null) notFound();
  if (!(await haTitoloSulCompito(compito, session.user.id))) notFound();

  const t = await getTranslations("esercizi.nuovoCompito.dettaglio");
  const tNc = await getTranslations("esercizi.nuovoCompito");
  const tCreazione = await getTranslations("esercizi.verifica.creazione");

  let iscritti: { id: string; nome: string }[] = [];
  let studenteId: string | null = null;
  let versionIds: string[] = compito.drawnVersionIds;
  if (compito.modo === "STUDENTE") {
    iscritti = (
      await prisma.classeStudente.findMany({
        where: { classeId: compito.classeId },
        select: { studentId: true, studente: { select: { name: true, email: true } } },
        orderBy: { studente: { name: "asc" } },
      })
    ).map((i) => ({ id: i.studentId, nome: i.studente.name ?? i.studente.email }));
    studenteId = iscritti.find((i) => i.id === studenteRichiesto)?.id ?? iscritti[0]?.id ?? null;
    versionIds = studenteId ? ((await versioniDelloStudente(compito.id, studenteId)) ?? []) : [];
  }

  // Nell'ordine del compito; una versione sparita non si mostra (come
  // `compitiDelloStudente`, che non la elenca allo studente).
  const righe = await versioniConContenuto(versionIds);
  const esercizi = versionIds.flatMap((v) => {
    const r = righe.get(v);
    // La versione serve al player per il seme dei numeri uguali: è la
    // stessa che userà ogni studente.
    return r ? [{ esercizioId: r.esercizioId, versioneId: v, titolo: r.titolo, content: r.content }] : [];
  });

  // Solo una verifica con «numeri uguali» ha un seme comune: l'anteprima
  // mostra allora i numeri veri che avranno gli studenti. Altrimenti ogni
  // studente ha i suoi, e l'anteprima resta un esempio.
  const semeComune = compito.tipo === "VERIFICA" && compito.verifica?.numeriUguali ? compito.drawSeed : undefined;
  // Una verifica «diversi» si raggiunge da qui (link nella pagina della
  // verifica): senza questo avviso il docente prenderebbe i numeri
  // dell'esempio per quelli che vedranno gli studenti. Un compito resta
  // com'era: nessun avviso.
  const avviso = compito.tipo === "VERIFICA" && semeComune === undefined ? tCreazione("numeriAnteprima") : undefined;

  // La frase sotto il titolo. Un compito tiene quella di sempre (i numeri
  // dello studente sono davvero diversi). Una verifica «uguali» mostra i
  // numeri veri, e lo dice; una «diversi» ha già l'avviso dell'esempio, che
  // la frase non deve ripetere con altre parole.
  const spiegazione =
    compito.tipo !== "VERIFICA"
      ? t("anteprimaSpiegazione")
      : semeComune !== undefined
        ? t("anteprimaSpiegazioneUguali")
        : t("anteprimaSpiegazioneVerifica");

  const locale = (await getLocale()) === "en" ? "en" : "it";

  return (
    <div className="space-y-6">
      {/* Il colore dello studente (verde): è il compito come lo vedono i
          ragazzi, lo stesso bordo che incornicia il player qui sotto. */}
      <IntestazionePagina
        icona={Eye}
        tinta="bg-brand-green-50 text-brand-green-text"
        ritorno={{ href: `/dashboard/esercizi/compiti/${compito.id}`, testo: t("tornaCompito") }}
        titolo={t("anteprimaTitolo", { titolo: compito.batteria.name, classe: compito.classe.name })}
        descrizione={<p>{spiegazione}</p>}
        dettagli={
          <DatiPagina>
            <DatoPagina icona={Users}>
              {t("modo", { modo: compito.modo === "STUDENTE" ? tNc("modoStudente") : tNc("modoClasse") })}
            </DatoPagina>
          </DatiPagina>
        }
      />

      {compito.modo === "STUDENTE" &&
        (iscritti.length === 0 ? (
          <StatoVuoto icona={Users}>{t("nessunIscritto")}</StatoVuoto>
        ) : (
          // Un modulo GET: cambiare studente è cambiare indirizzo, e
          // funziona anche prima che il JavaScript della pagina sia pronto.
          <form method="get" className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="anteprima-studente" className="text-base font-bold">{t("anteprimaDi")}</label>
              <select
                id="anteprima-studente"
                name="studente"
                defaultValue={studenteId ?? undefined}
                className="h-11 min-w-56 rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {iscritti.map((i) => (
                  <option key={i.id} value={i.id}>{i.nome}</option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="outline" size="azione">{t("mostra")}</Button>
          </form>
        ))}

      {(compito.modo !== "STUDENTE" || studenteId) && (
        <div className="max-w-4xl rounded-2xl border-2 border-brand-green bg-card p-4 sm:p-6">
          <AnteprimaCompito key={studenteId ?? "classe"} esercizi={esercizi} locale={locale} avviso={avviso} semeComune={semeComune} verifica={compito.tipo === "VERIFICA"} />
        </div>
      )}
    </div>
  );
}
