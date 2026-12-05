import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { caricaPerEditor } from "@/lib/esercizi/redazione";
import { puo, utenteDaSessione } from "@/lib/esercizi/accesso";
import { CondividiDialog } from "@/components/esercizi/condivisione/condividi-dialog";
import { testiCondivisione } from "@/components/esercizi/condivisione/testi-condivisione";
import { SezioneCommenti } from "@/components/esercizi/commenti/sezione-commenti";
import { Lock } from "lucide-react";
import { LinkRitorno, Pannello } from "@/components/esercizi/registro/registro";
import { ModificaEsercizioClient } from "./modifica-esercizio-client";

/** La modifica di un esercizio esistente. Chi arriva dall'elenco (Task 8)
 * arriva qui solo per un esercizio già segnato modificabile — ma l'URL è
 * diretto, quindi questa pagina deve reggere anche una visita a un id non
 * modificabile o inesistente, non solo il caso comodo. `caricaPerEditor` è
 * anche il controllo: `non_trovato` è un 404 (mai una pagina che finge un
 * esercizio inesistente), `non_rappresentabile` mostra lo stesso motivo del
 * dominio invece dell'editor — mai "duplica" qui: duplicare non
 * cambierebbe il verdetto (vedi il commento su `duplicaEsercizio`,
 * redazione.ts), lasciando solo un'altra copia di sola lettura.
 *
 * L'accesso passa da qui per primo: chi non vede l'esercizio riceve lo
 * stesso 404 di un id inesistente; chi lo vede senza poterlo modificare
 * (visualizzatore, commentatore) viene portato all'anteprima, che è la
 * pagina dell'esercizio per lui — non un muro "non puoi". */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const session = await redirectUnlessTeacher();
  const t = await getTranslations("esercizi.redazione.elenco");
  const { id } = await params;

  const chi = utenteDaSessione(session);
  const esito = await caricaPerEditor(id, chi);

  if (!esito.ok) {
    if (esito.motivo === "non_trovato") notFound();
    if (esito.motivo === "sola_lettura") redirect(`/dashboard/esercizi/anteprima/${id}`);
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <LinkRitorno href="/dashboard/esercizi/redazione">{t("torna")}</LinkRitorno>
          <h1 className="flex items-center gap-4 text-[1.75rem] leading-tight font-bold tracking-[-0.01em] md:text-[2.125rem]">
            <span aria-hidden className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-muted sm:flex">
              <Lock className="size-6" />
            </span>
            {t("nonModificabileTitolo")}
          </h1>
        </div>
        {/* `esito.dettaglio` è il messaggio del dominio (`daNumbas`,
            SUGGERIMENTO_REPOSITORIO): chiude già da sé con "può essere
            modificato solo intervenendo direttamente nel repository dei
            contenuti". Questa pagina non lo ripete più in un secondo
            paragrafo — prima diceva la stessa frase due volte. */}
        <Pannello as="div">
          <p className="max-w-3xl text-base">{esito.dettaglio}</p>
        </Pannello>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LinkRitorno href="/dashboard/esercizi/redazione">{t("torna")}</LinkRitorno>
        {/* "Condividi" solo al proprietario (o all'ADMIN). */}
        {puo(esito.ruolo, "condividere") && (
          <CondividiDialog
            risorsa={{ tipo: "esercizio", id }}
            titolo={esito.editor.meta.titolo}
            testi={await testiCondivisione()}
            admin={chi.admin}
          />
        )}
      </div>
      {/* I commenti accanto all'editor sugli schermi molto larghi (l'editor
          ha già due colonne sue); sotto altrimenti, chiusi di partenza e in
          un riquadro che scorre, per non togliere spazio all'editor. */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 2xl:flex-row 2xl:gap-5">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ModificaEsercizioClient esercizioId={id} valoreIniziale={esito.editor} />
        </div>
        <aside className="max-h-[40vh] shrink-0 overflow-y-auto border-t pt-3 2xl:max-h-none 2xl:w-80 2xl:border-l 2xl:border-t-0 2xl:pl-5 2xl:pt-0">
          <SezioneCommenti esercizioId={id} chi={chi} ruolo={esito.ruolo} richiudibile />
        </aside>
      </div>
    </div>
  );
}
