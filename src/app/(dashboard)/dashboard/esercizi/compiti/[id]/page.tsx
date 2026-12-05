import Link from "next/link";
import { BarChart3, CalendarClock, Eye, FileText, Printer, Users } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { consegneDelCompito, haTitoloSulCompito } from "@/lib/esercizi/compiti";
import { statisticheDelCompito } from "@/lib/esercizi/statistiche";
import { prisma } from "@/lib/db/client";
import { statoDelCompito, type SchedaCompito } from "@/lib/esercizi/stato-compiti";
import { TONO_FASE } from "../elenco-compiti";
import { CLASSE_COLLEGAMENTO, IntestazioneCompito } from "../intestazione-compito";
import { Barra, CasellaPunteggio, Pannello, StatoVuoto } from "@/components/esercizi/registro/registro";
import { SchedeConStato } from "../schede-pagina";
import { GestioneCompito } from "./gestione-compito";

// La data nel formato del campo `type="date"`, in UTC: il modulo di
// assegnazione la manda come `new Date("AAAA-MM-GG")`, cioè mezzanotte UTC,
// e leggerla in un altro fuso la sposterebbe di un giorno nel campo.
const perCampoData = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

const SCHEDE: SchedaCompito[] = ["contenuto", "risultati"];

/** La pagina di un compito, a schede come quella di una verifica (stessa
 * intestazione): Contenuto (le date e il ritiro; anteprima e stampa sono
 * nell'intestazione) e Risultati (le consegne di ogni studente e come è
 * andato ogni esercizio). Si apre la scheda dell'indirizzo (`?scheda=`) o
 * quella dello stato: Contenuto prima dell'apertura, Risultati dopo. */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ scheda?: string }>;
}) {
  const session = await redirectUnlessTeacher();
  const t = await getTranslations("esercizi.compiti");

  const { id } = await params;

  // `consegneDelCompito` è anche il controllo di autorizzazione (Fix round
  // 1: prima leggeva le consegne di QUALUNQUE compito, per QUALUNQUE docente
  // autenticato — lo stesso controllo che `assegna` fa già sulla scrittura,
  // qui mancava sulla lettura). Va chiamato PRIMA di toccare i metadati del
  // compito: un rifiuto deve fermare la pagina prima ancora di interrogare
  // nome della batteria/classe, non solo prima di mostrarli — altrimenti
  // un docente che sonda un id altrui imparerebbe comunque qualcosa dai
  // tempi/errori di una query in più. Il rifiuto si traduce in 404, non
  // 403: un 403 confermerebbe che quel compito esiste.
  const esito = await consegneDelCompito(id, session.user.id);
  if (!esito.ok) notFound();

  // `consegneDelCompito` non porta il nome della batteria o della classe
  // (non è nel suo contratto, guarda solo le consegne): li si legge qui,
  // solo per l'intestazione della pagina — e solo ora che l'autorizzazione
  // è già confermata.
  const compito = await prisma.compito.findUnique({
    where: { id },
    include: { classe: true, batteria: true },
  });
  // Un compito ritirato (soft delete) esiste ancora come riga: questa
  // lettura per id lo troverebbe, quindi lo si esclude qui esplicitamente —
  // `consegneDelCompito` lo tratta già come inesistente.
  if (!compito || compito.ritiratoAt != null) notFound();

  // Una verifica ha la sua pagina (monitoraggio e risultati): ci si va
  // prima di ogni altra lettura. `consegneDelCompito` la tratta come
  // inesistente, quindi non ha controllato il titolo: lo si controlla qui,
  // e chi non ne ha riceve lo stesso 404 di un compito altrui.
  // La scheda chiesta passa anche alla verifica: un vecchio link ai
  // risultati di un compito-verifica arriva ai Risultati della verifica.
  const chiesta = (await searchParams)?.scheda;
  if (compito.tipo === "VERIFICA") {
    if (!(await haTitoloSulCompito(compito, session.user.id))) notFound();
    redirect(`/dashboard/esercizi/verifiche/${id}${chiesta === "risultati" ? "?scheda=risultati" : ""}`);
  }

  // Le statistiche per esercizio riverificano da sé il titolo del docente
  // (stessa regola delle consegne): un compito ritirato fra le due letture
  // risponde "non trovato", e la pagina si comporta come per un id che non
  // c'è.
  const statistiche = await statisticheDelCompito(id, session.user.id);
  if (!statistiche.ok) notFound();

  const consegne = esito.righe;
  const tUi = await getTranslations("teacherExercisesUi");
  const tE = await getTranslations("esercizi");
  const tStampa = await getTranslations("esercizi.stampa");
  const tNc = await getTranslations("esercizi.nuovoCompito");
  const tDett = await getTranslations("esercizi.nuovoCompito.dettaglio");
  // Nel modo "diverse per studente" ognuno ha la sua estrazione: la colonna
  // dice quanti esercizi ha ciascuno (`totali` delle consegne, sulle SUE
  // versioni). Nel modo "stesse domande" sarebbe lo stesso numero ripetuto.
  const perStudente = compito.modo === "STUDENTE";

  const tSchede = await getTranslations("esercizi.schede");
  const tElenco = await getTranslations("esercizi.elenco");
  const locale = (await getLocale()) === "en" ? "en" : "it";

  // Lo stato in parole, con la stessa regola dell'elenco: consegnato chi ha
  // fatto tutti i suoi esercizi.
  const consegnati = consegne.filter((r) => r.totali > 0 && r.fatti >= r.totali).length;
  const stato = statoDelCompito({ opensAt: compito.opensAt, dueAt: compito.dueAt, consegnati, iscritti: consegne.length }, new Date());
  const data = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "it-IT", { timeZone: "UTC" });
  const testoStato = stato.fase === "non_aperto" && compito.opensAt
    ? tElenco("fase.non_aperto", { data: data(compito.opensAt) })
    : tElenco(`fase.${stato.fase}`);
  const chiestaValida = SCHEDE.find((x) => x === chiesta);

  const contenuto = (
    <Pannello as="div">
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-base">
        <div>
          <dt className="text-sm text-muted-foreground">{tSchede("scadenza")}</dt>
          <dd className="inline-flex items-center gap-1.5 font-bold">
            <CalendarClock aria-hidden className="size-[18px] text-muted-foreground" />
            {compito.dueAt ? data(compito.dueAt) : t("nessunaScadenza")}
          </dd>
        </div>
      </dl>
      <GestioneCompito compitoId={compito.id} opensAt={perCampoData(compito.opensAt)} dueAt={perCampoData(compito.dueAt)} />
    </Pannello>
  );

  const risultati = (
    <>
      {consegne.length === 0 ? (
        <StatoVuoto icona={Users}>{t("nessunoIscritto")}</StatoVuoto>
      ) : (
        <section aria-labelledby="consegne-titolo" className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <h2 id="consegne-titolo" className="text-xl font-bold">
              {tSchede("consegneTitolo", { n: consegnati, m: consegne.length })}
            </h2>
            <Barra valore={consegnati} massimo={consegne.length} className="h-3 w-full sm:w-48" />
          </div>
          <div className="relative overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[32rem] text-base [&_td]:px-4 [&_td]:py-2 [&_th]:px-4">
              <thead>
                <tr className="border-b text-left text-sm text-muted-foreground">
                  <th className="py-3 font-bold">{t("nomeCol")}</th>
                  {perStudente && <th className="py-3 font-bold">{tDett("eserciziCol")}</th>}
                  <th className="py-3 font-bold">{t("fattiCol")}</th>
                  <th className="w-36 py-3 text-center font-bold">{t("punteggioCol")}</th>
                </tr>
              </thead>
              <tbody>
                {consegne.map((r) => (
                  <tr key={r.studentId} className="border-b last:border-b-0">
                    <td className="font-bold">{r.nome}</td>
                    {perStudente && <td>{tDett("haEsercizi", { n: r.totali })}</td>}
                    <td className="tabular-nums">
                      {r.totali === 0 ? (
                        <span className="text-muted-foreground">{tUi("tasks.progressToDo")}</span>
                      ) : (
                        <span className="flex items-center gap-3">
                          <span className="w-10">{`${r.fatti}/${r.totali}`}</span>
                          <Barra valore={r.fatti} massimo={r.totali} colore={r.fatti >= r.totali ? "bg-brand-green" : "bg-brand-blue"} className="w-24" />
                        </span>
                      )}
                    </td>
                    <td className="text-center">
                      {r.massimo === 0 ? (
                        <span className="text-muted-foreground">{tUi("tasks.noScore")}</span>
                      ) : (
                        <CasellaPunteggio punti={r.punteggio} massimo={r.massimo} testo={`${r.punteggio}/${r.massimo}`} dimensione="piccola" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {/* Senza iscritti ogni riga direbbe "0 su 0": niente da leggere. */}
      {statistiche.iscritti > 0 && statistiche.righe.length > 0 && (
        <section className="space-y-3">
          <div className="space-y-1">
            <h2 id="per-esercizio" className="text-xl font-bold">{tE("statistiche.perEsercizioTitolo")}</h2>
            <p className="text-[15px] text-muted-foreground">{tE("statistiche.perEsercizioDescrizione")}</p>
          </div>
          <div className="relative overflow-x-auto rounded-2xl border border-border bg-card">
          <table aria-labelledby="per-esercizio" className="w-full min-w-[40rem] text-base [&_td]:px-4 [&_td]:py-2 [&_th]:px-4">
            <thead>
              <tr className="border-b text-left text-sm text-muted-foreground">
                <th className="py-3 font-bold">{tE("statistiche.esercizioCol")}</th>
                <th className="py-3 font-bold">{tE("statistiche.argomentoCol")}</th>
                <th className="py-3 font-bold">{tE("statistiche.completatiCol")}</th>
                <th className="py-3 font-bold">{tE("statistiche.iniziatiCol")}</th>
                <th className="w-40 py-3 text-center font-bold">{tE("statistiche.mediaCol")}</th>
              </tr>
            </thead>
            <tbody>
              {statistiche.righe.map((r, i) => {
                // "Meno della metà" in senso stretto: 2 su 4 non è segnalato.
                // Il segnale è un testo (non solo il colore della riga): si
                // legge anche senza distinguere i colori e da uno screen reader.
                // Su quanti l'hanno ricevuto (`assegnatoA`): nel modo
                // STUDENTE non tutti gli iscritti hanno ogni esercizio.
                const sottoMeta = r.completati * 2 < r.assegnatoA;
                return (
                  <tr key={`${r.esercizioId}-${i}`} className={`border-b last:border-b-0 ${sottoMeta ? "bg-brand-orange-50" : ""}`}>
                    <td className="font-bold">{r.titolo}</td>
                    <td>{r.argomento}</td>
                    <td>
                      {/* Nel modo STUDENTE ogni esercizio ha i suoi destinatari:
                          "3 su 4" farebbe pensare a 4 iscritti, quindi si dice
                          a quanti è stato assegnato. */}
                      <span>
                        {perStudente
                          ? tE("statistiche.completatiValoreAssegnato", { completati: r.completati, assegnatoA: r.assegnatoA })
                          : tE("statistiche.completatiValore", { completati: r.completati, iscritti: r.assegnatoA })}
                      </span>
                      {sottoMeta && (
                        <span className="ml-2 inline-block rounded-full bg-brand-orange/20 px-2 py-0.5 text-sm font-bold text-brand-orange-text">
                          {tE("statistiche.sottoMeta")}
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums">{r.iniziati}</td>
                    <td className="text-center">
                      {r.mediaPercentuale == null ? (
                        <span className="text-muted-foreground">{tE("statistiche.nessunaMedia")}</span>
                      ) : (
                        <CasellaPunteggio
                          punti={r.mediaPercentuale}
                          massimo={100}
                          testo={tE("statistiche.percentuale", { valore: r.mediaPercentuale })}
                          dimensione="piccola"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </section>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <IntestazioneCompito
        tornaTesto={tSchede("torna")}
        verifica={false}
        tipo={tElenco("tipo.COMPITO")}
        stato={testoStato}
        tonoStato={TONO_FASE[stato.fase]}
        titolo={compito.batteria.name}
        classe={tSchede("classe", { classe: compito.classe.name })}
        collegamenti={
          <>
            <Link href={`/dashboard/esercizi/compiti/${compito.id}/anteprima`} className={CLASSE_COLLEGAMENTO}>
              <Eye aria-hidden="true" className="size-[18px]" />
              {tDett("anteprimaLink")}
            </Link>
            <Link href={`/stampa/compito/${compito.id}`} className={CLASSE_COLLEGAMENTO}>
              <Printer aria-hidden="true" className="size-[18px]" />
              {tStampa("link")}
            </Link>
            <p className="text-[15px] text-muted-foreground">
              {tDett("modo", { modo: perStudente ? tNc("modoStudente") : tNc("modoClasse") })}
            </p>
          </>
        }
      />

      <SchedeConStato<SchedaCompito>
        etichetta={tSchede("etichettaCompito")}
        iniziale={chiestaValida ?? stato.scheda}
        schede={[
          { id: "contenuto", etichetta: tSchede("contenuto"), contenuto, icona: <FileText /> },
          { id: "risultati", etichetta: tSchede("risultati"), contenuto: risultati, icona: <BarChart3 /> },
        ]}
      />
    </div>
  );
}
