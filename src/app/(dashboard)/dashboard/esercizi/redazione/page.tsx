import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { elencoRedazione } from "@/lib/esercizi/redazione";
import { puo, utenteDaSessione } from "@/lib/esercizi/accesso";
import { testiCondivisione } from "@/components/esercizi/condivisione/testi-condivisione";
import { BookOpen, CheckCircle2, FileUp, Plus, Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { StatoVuoto } from "@/components/esercizi/registro/registro";
import { IntestazioneArea } from "../intestazione-area";
import { RedazioneElencoClient, type VoceElenco } from "./redazione-elenco-client";

/** Un conteggio da `searchParams`: solo un intero non negativo, altrimenti
 * `null` (l'URL lo scrive chiunque, l'avviso non deve mostrare "NaN"). */
function conteggio(valore: string | undefined): number | null {
  if (valore === undefined || !/^\d+$/.test(valore)) return null;
  return Number(valore);
}

/** L'elenco della redazione: solo due degli otto esercizi seminati sono
 * modificabili con questo editor — gli altri usano costrutti che non sa
 * ricostruire fedelmente, e il rifiuto di `daNumbas` porta con sé il
 * perché (vedi il brief del Task 8). `elencoRedazione` (redazione.ts)
 * restituisce ora anche `motivo` insieme a `modificabile`: `daNumbas(...)`
 * viene chiamato UNA sola volta lì per calcolare entrambi, invece che una
 * volta qui (scartando il `dettaglio`) e una seconda in `caricaPerEditor`
 * per ogni riga non modificabile solo per riaverlo.
 *
 * Item I5 dell'onda di correzioni finale (interfaccia) aveva segnalato
 * esattamente il doppio giro che questo commento descriveva prima di
 * questa correzione — tre query in più per ogni riga non modificabile
 * (`caricaPerEditor` rilegge riga, versione e autore), ~68 query e 864 ms
 * misurati su 24 esercizi. Corretto qui, lato dominio (`VoceRedazione.motivo`,
 * redazione.ts) e qui, lato pagina (nessuna rilettura). Vedi il rapporto:
 * .superpowers/sdd/2026-09-07-esercizi-05-editor/onda-finale-interfaccia.md
 *
 * "Duplica" (`testi.duplica*`, sotto) è di nuovo offerto — solo sulle righe
 * già modificabili, non su quelle di sola lettura: vedi il commento in
 * `redazione-elenco-client.tsx`. */
export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ importati?: string; saltati?: string }>;
} = {}) {
  const session = await redirectUnlessTeacher();
  // `?importati=N&saltati=M`: ci torna la pagina di import quando tutti gli
  // esercizi mandati sono stati salvati (importa/importa-client.tsx); se
  // qualcuno non lo è, la pagina di import resta aperta e lo elenca.
  const parametri = (await searchParams) ?? {};
  const importati = conteggio(parametri.importati);
  const saltati = conteggio(parametri.saltati) ?? 0;
  const t = await getTranslations("esercizi.redazione.elenco");
  const tBase = await getTranslations("esercizi");
  const tUi = await getTranslations("teacherExercisesUi");
  const tCommenti = await getTranslations("esercizi.commenti");

  // Solo gli esercizi che il docente vede (suoi, condivisi, della scuola).
  const chi = utenteDaSessione(session);
  const elenco = await elencoRedazione(chi);

  // L'etichetta di proprietà della riga. Un ADMIN è PROPRIETARIO di tutto:
  // ciò che non ha scritto lui lo vede "di" qualcun altro, e da amministratore.
  const nomeRuolo = { EDITOR: tUi("catalog.roleEditor"), COMMENTATORE: tUi("catalog.roleCommenter"), VISUALIZZATORE: tUi("catalog.roleViewer") };
  const diChi = (v: (typeof elenco)[number]): VoceElenco["diChi"] =>
    v.ruolo !== "PROPRIETARIO" ? "condivisi" : v.proprietarioId === chi.id ? "miei" : "altri";
  const etichetta = (v: (typeof elenco)[number]) => {
    const proprietario = v.proprietarioNome ? tUi("catalog.ownedBy", { nome: v.proprietarioNome }) : tUi("catalog.noOwner");
    if (v.ruolo !== "PROPRIETARIO") return `${nomeRuolo[v.ruolo]} · ${proprietario}`;
    if (v.proprietarioId !== chi.id) return `${proprietario} · ${tUi("catalog.admin")}`;
    return tUi(v.accesso === "scuola" ? "catalog.yoursSchool" : v.accesso === "condiviso" ? "catalog.yoursShared" : "catalog.yoursPrivate");
  };

  const formattaData = (d: Date) => d.toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });

  const voci: VoceElenco[] = elenco.map((v) => ({
    id: v.id,
    titolo: v.titolo,
    sottotitolo: tBase("annoArgomento", { anno: v.anno, argomento: v.argomento }),
    classe: tUi("catalog.classe", { anno: v.anno }),
    anno: v.anno,
    argomento: v.argomento,
    modificabile: v.modificabile,
    puoModificare: puo(v.ruolo, "modificare"),
    puoCondividere: puo(v.ruolo, "condividere"),
    diChi: diChi(v),
    etichetta: etichetta(v),
    motivo: v.modificabile ? null : (v.motivo ?? t("motivoGenerico")),
    commentiAperti: v.commentiAperti,
    commentiApertiTesto: tCommenti("contatore", { n: v.commentiAperti }),
    assegnabile: v.ultimaVersione > 0,
    ultimaVersione: t("ultimaVersioneDa", {
      autore: v.autoreNome ?? t("autoreSconosciuto"),
      data: formattaData(v.aggiornatoIl),
    }),
  }));

  return (
    <div className="space-y-6">
      <IntestazioneArea
        area="esercizi"
        titolo={t("titolo")}
        descrizione={tUi("pages.exercises")}
        azioni={
          <>
            {/* Le azioni che creano esercizi stanno qui, dove gli esercizi
                vivono (non più nel menu laterale). Una sola in evidenza,
                scriverne uno nuovo; le altre due leggere accanto. */}
            <Link href="/dashboard/esercizi/prompt-ia" className={buttonVariants({ variant: "outline", size: "cta" })}>
              <Sparkles aria-hidden className="text-brand-violet-text" />
              {t("creaConIa")}
            </Link>
            <Link href="/dashboard/esercizi/redazione/importa" className={buttonVariants({ variant: "outline", size: "cta" })}>
              <FileUp aria-hidden />
              {t("importa")}
            </Link>
            <Link href="/dashboard/esercizi/redazione/nuovo" className={buttonVariants({ variant: "brand", size: "cta" })}>
              <Plus aria-hidden strokeWidth={2.5} />
              {t("nuovo")}
            </Link>
          </>
        }
      />

      {importati !== null && (
        <p role="status" className="flex items-start gap-3 rounded-xl bg-brand-green-50 px-4 py-3 text-base text-foreground">
          <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-green-text" />
          {t("importati", { importati, saltati })}
        </p>
      )}

      {voci.length === 0 ? (
        <StatoVuoto icona={BookOpen}>{t("nessunEsercizio")}</StatoVuoto>
      ) : (
        <RedazioneElencoClient
          voci={voci}
          admin={chi.admin}
          testi={{
            condivisione: await testiCondivisione(),
            diChi: tUi("catalog.owner"),
            miei: tUi("catalog.mine"),
            condivisiConMe: tUi("catalog.sharedWithMe"),
            diAltri: tUi("catalog.others"),
            modificabile: t("modificabile"),
            soloLettura: t("soloLettura"),
            apri: t("apri"),
            anteprima: t("anteprima"),
            assegna: t("assegna"),
            assegnaArgomento: t("assegnaArgomento"),
            stampaArgomento: t("stampaArgomento"),
            duplica: t("duplica"),
            duplicaInCorso: t("duplicaInCorso"),
            duplicaErrore: t("duplicaErrore"),
            cerca: tUi("catalog.search"),
            anno: tUi("catalog.year"),
            argomento: tUi("catalog.topic"),
            modificabilita: tUi("catalog.editability"),
            tutti: tUi("catalog.all"),
            modificabili: tUi("catalog.editable"),
            solaLettura: tUi("catalog.readOnly"),
            diagnostica: tUi("catalog.diagnostics"),
            nessunRisultato: tUi("catalog.noResults"),
          }}
        />
      )}
    </div>
  );
}
