import { getLocale, getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { FileUp } from "lucide-react";
import { IntestazionePagina } from "@/components/esercizi/registro/registro";
import { ImportaClient } from "./importa-client";

/** L'import di esercizi generati da un'IA: il docente incolla (o carica) il
 * JSON, lo controlla, vede l'anteprima di ciascun esercizio e importa i soli
 * validi. Tutto il lavoro è nel client; il server rifà comunque ogni
 * controllo nelle rotte (`/api/esercizi/redazione/importa*`). */
export default async function Page() {
  await redirectUnlessTeacher();
  const t = await getTranslations("esercizi.redazione.importa");
  const tElenco = await getTranslations("esercizi.redazione.elenco");
  const locale = (await getLocale()) === "en" ? "en" : "it";

  return (
    <div className="space-y-6">
      {/* Il colore e l'icona della zona Esercizi: si importa nell'elenco
          degli esercizi, e lì si torna. */}
      <IntestazionePagina
        icona={FileUp}
        tinta="bg-brand-blue/10 text-brand-blue"
        titolo={t("titolo")}
        descrizione={t("spiegazione")}
        ritorno={{ href: "/dashboard/esercizi/redazione", testo: tElenco("torna") }}
      />
      <ImportaClient locale={locale} />
    </div>
  );
}
