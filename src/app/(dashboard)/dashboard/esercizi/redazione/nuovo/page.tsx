import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { LinkRitorno } from "@/components/esercizi/registro/registro";
import { NuovoEsercizioClient } from "./nuovo-esercizio-client";

export default async function Page() {
  await redirectUnlessTeacher();
  const t = await getTranslations("esercizi.redazione.elenco");

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <LinkRitorno href="/dashboard/esercizi/redazione">{t("torna")}</LinkRitorno>
      <NuovoEsercizioClient />
    </div>
  );
}
