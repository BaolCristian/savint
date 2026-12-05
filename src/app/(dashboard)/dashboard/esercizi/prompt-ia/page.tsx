import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { Sparkles } from "lucide-react";
import { PromptEsercizi } from "@/components/esercizi/prompt-esercizi";
import { IntestazionePagina } from "@/components/esercizi/registro/registro";

/** Il generatore del prompt per creare esercizi con un'IA esterna: la
 * gemella, per gli esercizi, della pagina "Crea quiz con l'IA". Il JSON che
 * l'IA restituisce si importa da `/dashboard/esercizi/redazione/importa`. */
export default async function Page() {
  await redirectUnlessTeacher();
  const t = await getTranslations("ai.esercizi");

  return (
    <div className="space-y-6">
      {/* L'icona e il colore dell'IA (viola), come «Crea esercizi con l'IA»
          nella Panoramica. */}
      <IntestazionePagina icona={Sparkles} tinta="bg-brand-violet/10 text-brand-violet" titolo={t("titoloPagina")} />
      <div className="max-w-4xl">
        <PromptEsercizi />
      </div>
    </div>
  );
}
