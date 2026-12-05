import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Barra } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth/config";
import { percorsoCompitoStudente } from "@/lib/esercizi/percorso-compito";

export default async function Page({ params }: { params: Promise<{ compitoId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/studente");
  if (session.user.role !== "STUDENT") redirect("/dashboard");

  const { compitoId } = await params;
  const percorso = await percorsoCompitoStudente(compitoId, session.user.id);
  if (!percorso) notFound();
  if (percorso.prossimo) {
    redirect(`/studente/esercizio/${percorso.prossimo.esercizioId}?compitoId=${compitoId}&percorso=1`);
  }

  const t = await getTranslations("studentExercisesUi");
  // Il traguardo del compito: la spunta grande, il titolo, la barra piena
  // e l'elenco degli esercizi fatti, poi UN pulsante per tornare.
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-border bg-card">
        <div className="space-y-4 rounded-t-2xl bg-brand-green-50 p-5 sm:p-8">
          <span aria-hidden className="flex size-14 items-center justify-center rounded-2xl bg-card text-brand-green-text">
            <Check className="size-8" strokeWidth={3} />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.01em] md:text-[2.125rem]">{t("assignmentCompleted")}</h1>
            <p className="text-lg font-bold text-foreground/85 break-words">{percorso.titolo}</p>
          </div>
          <div className="max-w-sm space-y-1.5">
            <p className="text-base font-bold text-brand-green-text">
              {t("assignmentSummary", { completed: percorso.totale, total: percorso.totale })}
            </p>
            <Barra valore={percorso.totale} massimo={percorso.totale} colore="bg-brand-green" className="h-3 bg-card" />
          </div>
        </div>
        {percorso.esercizi.length > 0 && (
          <ul className="divide-y divide-border px-5 sm:px-8">
            {percorso.esercizi.map((esercizio) => (
              <li key={esercizio.esercizioId} className="flex items-center gap-3 py-3.5 text-base">
                <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-green-50 text-brand-green-text">
                  <Check className="size-4" strokeWidth={3} />
                </span>
                <span className="font-bold">{esercizio.titolo}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Link href="/studente" className={cn(buttonVariants({ variant: "brand", size: "cta" }), "w-full sm:w-auto")}>
        <ArrowLeft aria-hidden className="size-5" />
        {t("backToExercises")}
      </Link>
    </section>
  );
}
