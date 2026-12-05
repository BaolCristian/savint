import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { classiDisponibili, classiDelDocente, iscrittiDellaClasse } from "@/lib/esercizi/classi";
import { compitiDellaClasse } from "@/lib/esercizi/compiti";
import { utenteDaSessione } from "@/lib/esercizi/accesso";
import { MISURE_VUOTE, haMisure, misureDellaClasse } from "@/lib/esercizi/misure-pdp";
import { BarChart3, ClipboardList, ClipboardPlus, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { EtichettaStato, Pannello, StatoVuoto } from "@/components/esercizi/registro/registro";
import { cn } from "@/lib/utils";
import { ClassiForm } from "./classi-form";
import { CreaClasseForm } from "./crea-classe-form";
import { ClasseCodice } from "./classe-codice";
import { MisurePdpDialog } from "./misure-pdp-dialog";
import { IntestazioneArea } from "../intestazione-area";

/** Un link leggero della scheda di una classe: testo in grassetto, colore
 * dei collegamenti in AA, fuoco visibile. */
const LINK =
  "inline-flex min-h-9 items-center gap-1.5 rounded-sm text-[15px] font-bold text-brand-blue-text hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** Il docente dichiara quali classi insegna, scegliendo fra TUTTE quelle
 * esistenti (`classiDisponibili`, senza rotta HTTP: qui si legge il dominio
 * direttamente, come da nota della spec). Solo le classi selezionate
 * potranno poi ricevere un compito da lui (`assegna` rifiuta altrimenti). */
export default async function Page() {
  const session = await redirectUnlessTeacher();
  const t = await getTranslations("esercizi.classi");
  const tUi = await getTranslations("teacherExercisesUi");
  const tE = await getTranslations("esercizi");
  const tPdp = await getTranslations("esercizi.misurePdp");

  const [disponibili, insegnate] = await Promise.all([
    classiDisponibili(),
    classiDelDocente(session.user.id),
  ]);
  const insegnateIds = insegnate.map((c) => c.id);

  // Per ciascuna classe già insegnata che ha già dei compiti, il testo di
  // conferma già tradotto per QUELLA classe: serve al form per avvisare
  // PRIMA di togliere la spunta a una classe che ne ha (Fix round finale,
  // item 2) — `dichiaraInsegnamento` è una sostituzione integrale
  // dell'elenco (dominio, classi.ts), e con due schede aperte salvare
  // quella vecchia fa sparire silenziosamente una classe dall'insegnamento
  // pur restando l'assegnazione (e gli studenti che ci lavorano) del tutto
  // intatta. Tradotto già qui, non nel client component: un client
  // component non può ricevere funzioni come prop (`useTranslations` è
  // l'unica via, e qui il nome della classe e l'elenco dei compiti sono già
  // noti server-side, senza bisogno del pattern usato da `gestione-compito.tsx`
  // per il motivo di un rifiuto, noto solo a runtime).
  // Nessun giro di rete in più: `compitiDellaClasse` è la stessa funzione
  // già usata dalla pagina dei compiti.
  const nomeClasse = new Map(disponibili.map((c) => [c.id, c.name]));
  const confermeRimozione: Record<string, { titolo: string; descrizione: string }> = {};
  for (const id of insegnateIds) {
    const nomiCompiti = (await compitiDellaClasse(id)).map((c) => c.batteria);
    if (nomiCompiti.length === 0) continue;
    confermeRimozione[id] = {
      titolo: t("confermaRimozioneTitolo", { classe: nomeClasse.get(id) ?? "" }),
      descrizione: t("confermaRimozioneDescrizione", { elenco: nomiCompiti.join(", ") }),
    };
  }

  // Il codice arriva da `classiDelDocente` insieme al resto: fa parte di
  // "una classe come la vede il suo docente", e tenerlo li' evita che la
  // forma della tabella Classe sia conosciuta anche qui. E' nullo per le
  // classi nate da un gruppo Google, che un codice non l'hanno mai avuto.
  //
  // `iscrittiDellaClasse` e' una lettura (nessuna rotta HTTP la espone,
  // stessa scelta di `classiDisponibili`/`classiDelDocente`) che riverifica
  // da se' che il docente insegni la classe: qui e' sempre vero, essendo
  // `insegnate` la stessa fonte, ma e' il contratto della funzione.
  //
  // Le misure PDP (modalità verifica) restano qui, sulla card della classe:
  // le vede solo il docente, accanto all'iscritto, e non arrivano mai a una
  // pagina dello studente.
  const utente = utenteDaSessione(session);
  const dettagli = await Promise.all(
    insegnate.map(async (c) => {
      const [esito, misure] = await Promise.all([
        iscrittiDellaClasse(c.id, session.user.id),
        misureDellaClasse(c.id, utente),
      ]);
      const righe = esito.ok ? esito.righe : [];
      return {
        id: c.id,
        nome: c.name,
        codice: c.codice,
        iscritti: righe.map((r) => ({
          studentId: r.studentId,
          nome: r.nome ?? t("iscrittoSenzaNome"),
          origine: r.origine === "GRUPPO" ? t("origineGruppo") : t("origineCodice"),
          misure: misure?.get(r.studentId) ?? MISURE_VUOTE,
        })),
      };
    }),
  );

  return (
    <div className="space-y-6">
      <IntestazioneArea
        area="classi"
        titolo={t("titolo")}
        descrizione={
          <>
            <p>{t("descrizione")}</p>
            <p>{t("significato")}</p>
          </>
        }
      />

      <Pannello id="crea-classe" titolo={tUi("classes.createSection")}>
        <CreaClasseForm />
      </Pannello>

      {dettagli.length > 0 && (
        <section className="space-y-4" aria-labelledby="codici-iscritti">
          <h2 id="codici-iscritti" className="text-xl font-bold">{tUi("classes.managementSection")}</h2>
          {/* Una classe per riga, larga: con 25–30 iscritti l'elenco si
              legge su più colonne invece di allungare la pagina. */}
          <div className="space-y-6">
            {dettagli.map((c) => (
              <section key={c.id} aria-label={c.nome} className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10 text-brand-teal-text">
                      <Users className="size-[22px]" />
                    </span>
                    <p className="text-xl leading-tight font-bold break-words">{c.nome}</p>
                    <EtichettaStato tono="verdeacqua">
                      {c.iscritti.length}
                      <span className="sr-only"> {t("iscrittiTitolo")}</span>
                    </EtichettaStato>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    {/* Compiti e verifiche della classe: l'elenco unico, filtrato. */}
                    <Link href={`/dashboard/esercizi/compiti?classe=${encodeURIComponent(c.id)}`} className={LINK}>
                      <ClipboardList aria-hidden className="size-4" />
                      {t("compitiDellaClasse")}
                    </Link>
                    <Link href={`/dashboard/esercizi/classi/${c.id}/andamento`} className={LINK}>
                      <BarChart3 aria-hidden className="size-4" />
                      {tE("statistiche.linkAndamento")}
                    </Link>
                    {/* Nuovo compito, Task 7: un compito a questa classe,
                        con la classe già scelta. L'azione della scheda. */}
                    <Link
                      href={`/dashboard/esercizi/compiti/nuovo?classe=${encodeURIComponent(c.id)}`}
                      className={cn(buttonVariants({ variant: "outline", size: "azione" }), "w-full sm:w-auto")}
                    >
                      <ClipboardPlus aria-hidden className="size-[18px]" />
                      {t("nuovoCompito")}
                    </Link>
                  </div>
                </div>
                <div className={cn("grid gap-6", c.codice && "lg:grid-cols-[17rem_minmax(0,1fr)]")}>
                  {c.codice && (
                    <div className="rounded-2xl bg-muted/60 p-4">
                      <ClasseCodice classeId={c.id} classeNome={c.nome} codiceIniziale={c.codice} />
                    </div>
                  )}
                  <div className="min-w-0 space-y-2">
                    <p className="text-base font-bold">{t("iscrittiTitolo")}</p>
                    {c.iscritti.length === 0 ? (
                      <p className="text-[15px] text-muted-foreground">{t("iscrittiVuoto")}</p>
                    ) : (
                      <ul className="grid gap-x-8 sm:grid-cols-2 2xl:grid-cols-3">
                        {c.iscritti.map((i) => (
                          <li key={i.studentId} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border py-2 text-base">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="font-bold break-words">{i.nome}</span>
                              {haMisure(i.misure) && (
                                <span title={tPdp("segnoTitolo")} className="inline-flex rounded-full bg-brand-violet/10 px-2.5 py-0.5 text-sm font-bold text-brand-violet-text">
                                  {tPdp("segno")}
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-3">
                              <MisurePdpDialog
                                studentId={i.studentId}
                                nome={i.nome}
                                iniziali={i.misure}
                                endpoint={`/api/esercizi/classi/${c.id}/misure-pdp`}
                              />
                              <span className="text-[13px] text-muted-foreground">{i.origine}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>
        </section>
      )}

      {disponibili.length === 0 ? (
        <StatoVuoto icona={Users}>{t("nessunaClasse")}</StatoVuoto>
      ) : (
        <Pannello id="classi-insegnate" titolo={tUi("classes.teachingSection")}>
          <ClassiForm
            classi={disponibili}
            selezionateIniziali={insegnateIds}
            confermeRimozione={confermeRimozione}
            testi={{
              salva: t("salva"),
              salvato: t("salvato"),
              errore: t("erroreSalvataggio"),
              confermaRimozioneAzione: t("confermaRimozioneAzione"),
              annulla: t("annulla"),
            }}
          />
        </Pannello>
      )}
    </div>
  );
}
