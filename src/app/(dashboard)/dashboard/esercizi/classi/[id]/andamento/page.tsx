import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { andamentoDellaClasse } from "@/lib/esercizi/statistiche";
import { BarChart3, ClipboardList } from "lucide-react";
import {
  Barra,
  CasellaPunteggio,
  DatiPagina,
  DatoPagina,
  IntestazionePagina,
  LegendaFasce,
  StatoVuoto,
} from "@/components/esercizi/registro/registro";

/** L'andamento di una classe per argomento, su tutti i suoi compiti non
 * ritirati: dove la classe è debole, prima di decidere cosa riassegnare.
 * Vive sotto "Classi" (la voce resta evidenziata nella navigazione) perché
 * è una vista sulla classe, non su un singolo compito. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const session = await redirectUnlessTeacher();
  const { id } = await params;

  // Il dominio è anche il controllo di autorizzazione (solo chi insegna la
  // classe): un rifiuto diventa 404, non 403, che confermerebbe a chi
  // sonda un id altrui che quella classe esiste.
  const esito = await andamentoDellaClasse(id, session.user.id);
  if (!esito.ok) notFound();

  const t = await getTranslations("esercizi");

  const legenda = {
    alto: t("verifica.risultati.docente.legenda.alto"),
    medio: t("verifica.risultati.docente.legenda.medio"),
    basso: t("verifica.risultati.docente.legenda.basso"),
  };

  return (
    <div className="space-y-6">
      <IntestazionePagina
        icona={BarChart3}
        tinta="bg-brand-teal/10 text-brand-teal"
        ritorno={{ href: "/dashboard/esercizi/classi", testo: t("statistiche.tornaClassi") }}
        titolo={t("statistiche.andamentoTitolo", { classe: esito.classe.nome })}
        descrizione={<p>{t("statistiche.andamentoDescrizione")}</p>}
        dettagli={
          <DatiPagina>
            <DatoPagina icona={ClipboardList}>
              {t("statistiche.andamentoRiepilogo", { compiti: esito.compiti, iscritti: esito.iscritti })}
            </DatoPagina>
          </DatiPagina>
        }
      />

      {esito.righe.length === 0 ? (
        <StatoVuoto icona={BarChart3}>{t("statistiche.nessunCompito")}</StatoVuoto>
      ) : (
        <div className="space-y-3">
          <div className="relative overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[40rem] text-base [&_td]:px-4 [&_td]:py-3 [&_th]:px-4">
              <thead>
                <tr className="border-b border-border text-left text-sm text-muted-foreground">
                  <th className="py-3 font-bold">{t("statistiche.argomentoCol")}</th>
                  <th className="w-28 py-3 font-bold">{t("statistiche.eserciziCol")}</th>
                  <th className="py-3 font-bold">{t("statistiche.completamentoCol")}</th>
                  <th className="w-36 py-3 text-center font-bold">{t("statistiche.mediaCol")}</th>
                </tr>
              </thead>
              <tbody>
                {esito.righe.map((r) => {
                  // Stessa soglia del dettaglio di un compito: meno della metà
                  // delle consegne attese, detta a parole e non solo col colore.
                  const sottoMeta = r.attese > 0 && r.completate * 2 < r.attese;
                  return (
                    <tr key={r.argomento} className={`border-b border-border last:border-b-0 ${sottoMeta ? "bg-brand-orange-50" : ""}`}>
                      <td className="font-bold first-letter:uppercase">{r.argomento}</td>
                      <td className="tabular-nums">{r.esercizi}</td>
                      <td>
                        {r.percentualeCompletamento == null ? (
                          <span className="text-muted-foreground">{t("statistiche.nessunaMedia")}</span>
                        ) : (
                          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <span className="tabular-nums">
                              {t("statistiche.completamentoValore", {
                                percentuale: r.percentualeCompletamento,
                                completate: r.completate,
                                attese: r.attese,
                              })}
                            </span>
                            <Barra
                              valore={r.percentualeCompletamento}
                              massimo={100}
                              colore={sottoMeta ? "bg-brand-orange" : "bg-brand-blue"}
                              className="w-28"
                            />
                          </span>
                        )}
                        {sottoMeta && (
                          <span className="mt-1.5 inline-block rounded-full bg-brand-orange/20 px-2.5 py-0.5 text-sm font-bold text-brand-orange-text">
                            {t("statistiche.sottoMeta")}
                          </span>
                        )}
                      </td>
                      <td className="text-center">
                        {r.mediaPercentuale == null ? (
                          <span className="text-muted-foreground">{t("statistiche.nessunaMedia")}</span>
                        ) : (
                          <CasellaPunteggio
                            punti={r.mediaPercentuale}
                            massimo={100}
                            testo={t("statistiche.percentuale", { valore: r.mediaPercentuale })}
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
          <LegendaFasce testi={legenda} />
        </div>
      )}
    </div>
  );
}
