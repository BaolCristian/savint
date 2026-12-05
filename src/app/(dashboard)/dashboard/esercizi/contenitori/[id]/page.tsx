import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { contenutoContenitore } from "@/lib/esercizi/contenitori";
import { puo, ruoliEsercizi, utenteDaSessione } from "@/lib/esercizi/accesso";
import { accessoEsercizi } from "@/lib/esercizi/redazione";
import { prisma } from "@/lib/db/client";
import { CondividiDialog } from "@/components/esercizi/condivisione/condividi-dialog";
import { testiCondivisione } from "@/components/esercizi/condivisione/testi-condivisione";
import { buttonVariants } from "@/components/ui/button-variants";
import { LinkRitorno } from "@/components/esercizi/registro/registro";
import { ClipboardPlus, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { ContenitoreDetailClient } from "./contenitore-detail-client";
import { ModificaRaccolta } from "./modifica-raccolta";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const session = await redirectUnlessTeacher();
  const chi = utenteDaSessione(session);
  const t = await getTranslations("esercizi.contenitori");
  const tBase = await getTranslations("esercizi");
  const tUi = await getTranslations("teacherExercisesUi");

  const { id } = await params;
  // Gli esercizi che il docente vede, una volta sola per la richiesta
  // (`ruoliEsercizi` li carica tutti): servono sia al contenuto della
  // raccolta sia all'elenco di quelli da aggiungere.
  const visibili = await ruoliEsercizi(chi);
  // Una raccolta che non vede è un 404, come una che non esiste.
  const contenitore = await contenutoContenitore(id, chi, visibili);
  if (!contenitore) notFound();
  const modificabile = puo(contenitore.ruolo, "modificare");

  const dentroIds = new Set(contenitore.esercizi.map((e) => e.id));
  // Chi può ancora entrare: gli esercizi che il docente vede, tranne chi
  // c'è già. Nessuno, se la raccolta per lui è in sola lettura.
  const disponibili = modificabile
    ? await prisma.esercizio.findMany({
        where: { id: { in: [...visibili.keys()].filter((e) => !dentroIds.has(e)) } },
        orderBy: [{ yearLevel: "asc" }, { title: "asc" }],
      })
    : [];

  // Regola delle raccolte: un esercizio proprio messo in una raccolta di cui
  // si è contributori (proprietario o editor nominato) e che è aperta a
  // qualcuno diventa visibile ai suoi membri. Se oggi è privato, il client
  // chiede conferma prima di aggiungerlo. Solo per gli esercizi propri (un
  // amministratore è PROPRIETARIO di tutto, ma non è l'autore: la raccolta
  // non trasmette ciò che non ha messo l'autore) e solo se la raccolta li
  // trasmetterebbe davvero (`contenitore.trasmette`, la stessa regola di
  // accesso.ts: un editor di scuola non contribuisce, quindi niente avviso).
  const propri = contenitore.trasmette
    ? disponibili.filter((e) => e.authorId === chi.id && visibili.get(e.id) === "PROPRIETARIO")
    : [];
  const accessi = await accessoEsercizi(propri);
  const privati = new Set(propri.filter((e) => accessi.get(e.id) === "privato").map((e) => e.id));

  const sottotitolo = (e: { yearLevel: number; topic: string; difficulty: number }) =>
    `${tBase("annoArgomento", { anno: e.yearLevel, argomento: e.topic })} · ${tBase("difficolta", { livello: e.difficulty })}`;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <LinkRitorno href="/dashboard/esercizi/contenitori">{t("torna")}</LinkRitorno>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <ModificaRaccolta
            contenitoreId={id}
            nome={contenitore.name}
            descrizione={contenitore.description}
            modificabile={modificabile}
            testi={{
              modifica: t("modifica"),
              nome: t("nome"),
              descrizioneCampo: t("descrizioneCampo"),
              salva: t("salva"),
              annulla: t("annulla"),
              erroreGenerico: t("erroreGenerico"),
            }}
          />
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
            {/* L'esercitazione da stampare: tutti gli esercizi della raccolta. */}
            {contenitore.esercizi.length > 0 && (
              <Link href={`/stampa/esercizi?raccolta=${encodeURIComponent(id)}`} className={buttonVariants({ variant: "outline", size: "cta" })}>
                <Printer aria-hidden />
                {t("stampa")}
              </Link>
            )}
            {/* "Condividi" solo al proprietario della raccolta (o all'ADMIN). */}
            {puo(contenitore.ruolo, "condividere") && (
              <CondividiDialog risorsa={{ tipo: "contenitore", id }} titolo={contenitore.name} testi={await testiCondivisione()} admin={chi.admin} />
            )}
            {/* Nuovo compito, Task 7: dalla raccolta si assegna direttamente
                — apre il Nuovo compito con un blocco su questa raccolta. A
                chiunque la veda (assegnare non la modifica), ma non se è
                vuota: non ci sarebbe niente da pescare. È l'azione
                principale della pagina: il pulsante pieno, per ultimo. */}
            {contenitore.esercizi.length > 0 && (
              <Link
                href={`/dashboard/esercizi/compiti/nuovo?raccolta=${encodeURIComponent(id)}`}
                className={cn(buttonVariants({ variant: "brand", size: "cta" }), "w-full sm:w-auto")}
              >
                <ClipboardPlus aria-hidden />
                {t("assegna")}
              </Link>
            )}
          </div>
        </div>
      </header>

      <h2 className="text-xl font-bold">{t("eserciziNelContenitore")}</h2>

      <ContenitoreDetailClient
        contenitoreId={id}
        dentro={contenitore.esercizi.map((e) => ({ id: e.id, title: e.title, subtitle: sottotitolo(e), anno: e.yearLevel, argomento: e.topic }))}
        fuori={disponibili.map((e) => ({ id: e.id, title: e.title, subtitle: sottotitolo(e), anno: e.yearLevel, argomento: e.topic, privato: privati.has(e.id) }))}
        modificabile={modificabile}
        testi={{
          nessunoDentro: t("nessunEsercizioNelContenitore"),
          rimuovi: t("rimuovi"),
          titoloAggiungi: t("aggiungiEsercizi"),
          nessunoFuori: t("nessunEsercizioDaAggiungere"),
          aggiungi: t("aggiungi"),
          erroreGenerico: t("erroreGenerico"),
          anteprima: t("anteprima"),
          cerca: tUi("collections.search"),
          anno: tUi("collections.year"),
          argomento: tUi("collections.topic"),
          tutti: tUi("collections.all"),
          nessunRisultato: tUi("collections.noResults"),
          avvisoPrivato: t("avvisoPrivato"),
          confermaAggiunta: t("confermaAggiunta"),
          annulla: t("annulla"),
        }}
      />
    </div>
  );
}
