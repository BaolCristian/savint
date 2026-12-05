import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { provaDiEsempio } from "@/lib/esercizi/prova-esempio";
import { ProvaEsempioClient, type ProvaEsempioJson } from "./prova-esempio-client";

// «Prova come studente»: la verifica come la vive uno studente, per il
// docente. Chi può: come l'anteprima, chi ha titolo sul compito; per
// chiunque altro, e per una verifica ritirata o inesistente, 404. Uno
// studente non arriva qui (redirectUnlessTeacher lo manda a /studente).
// Niente si salva: la prova vive nel browser (trasporto-locale.ts), e la
// pagina legge soltanto. Ogni apertura è una prova nuova.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const session = await redirectUnlessTeacher();
  const { id } = await params;

  const prova = await provaDiEsempio(id, session.user.id);
  if (!prova) notFound();

  const t = await getTranslations("esercizi.verifica.provaEsempio");
  const locale = (await getLocale()) === "en" ? "en" : "it";
  const iniziale = JSON.parse(JSON.stringify(prova)) as ProvaEsempioJson;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="space-y-1">
        <Link href={`/dashboard/esercizi/verifiche/${id}`} className="text-sm text-brand-blue hover:underline">
          {t("tornaVerifica")}
        </Link>
        <p className="text-sm text-muted-foreground">{t("spiegazione")}</p>
      </div>
      <ProvaEsempioClient prova={iniziale} locale={locale} />
    </div>
  );
}
