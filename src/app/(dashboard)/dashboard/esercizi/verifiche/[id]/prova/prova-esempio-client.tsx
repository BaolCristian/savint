"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { FlaskConical } from "lucide-react";
import { ProvaVerificaClient } from "@/app/(student)/studente/verifica/[id]/prova-verifica-client";
import { TrasportoLocale } from "@/components/esercizi/verifica/trasporto-locale";
import { withBasePath } from "@/lib/base-path";
// Solo i tipi: prova-esempio.ts legge il database e non entra nel bundle.
import type { ProvaEsempio } from "@/lib/esercizi/prova-esempio";
import { RisultatiEsempio } from "./risultati-esempio";

/** La prova di esempio come arriva in JSON: le date sono stringhe ISO. */
export type ProvaEsempioJson = Omit<ProvaEsempio, "quando"> & { quando: string };

/** Lo studente finto della prova di esempio: serve solo a dare un nome
 * alla coda dei salvataggi, che non conserva niente. */
const STUDENTE_ESEMPIO = "esempio";

/**
 * «Prova come studente»: la pagina dello studente vera (introduzione,
 * schermo intero e sorveglianza, timer, navigazione, consegna) con il
 * trasporto locale, sotto una fascia «niente viene salvato». Alla consegna
 * il risultato come lo vedrà lo studente, con le uscite registrate.
 * «Ricomincia» monta una prova nuova; ricaricare la pagina ne apre una
 * nuova dal server (nuovi semi, se i numeri sono diversi per studente).
 */
export function ProvaEsempioClient({ prova, locale }: { prova: ProvaEsempioJson; locale: "it" | "en" }) {
  const t = useTranslations("esercizi.verifica.provaEsempio");
  const [giro, setGiro] = useState(0);

  // Una prova nuova a ogni giro: risposte, tempo e uscite ripartono da zero.
  const trasporto = useMemo(
    () =>
      new TrasportoLocale({
        esercizi: prova.esercizi.map(({ tentativoId, numero, seed, content }) => ({ tentativoId, numero, seed, content })),
        durataMinuti: prova.durataMinuti,
        calcolatrice: prova.calcolatrice,
        formulario: prova.formulario,
        formularioTipo: prova.formularioTipo,
        // La rotta di sola lettura della prova di esempio: quella dello
        // studente sincronizza la verifica e conta le richieste nel database.
        indirizzoFormulario: withBasePath(`/api/esercizi/verifiche/${prova.compitoId}/esempio/formulario`),
      }),
    // `giro` è il motivo stesso del ricalcolo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prova, giro],
  );
  // Per la correzione basta sapere quale versione, che seme e quanti punti.
  const esercizi = useMemo(
    () => prova.esercizi.map(({ tentativoId, numero, versioneId, seed, punti }) => ({ tentativoId, numero, versioneId, seed, punti })),
    [prova],
  );

  const fascia = (
    <p
      role="note"
      className="flex items-center justify-center gap-2 bg-brand-magenta px-4 py-2.5 text-center text-[15px] font-bold text-white"
    >
      <FlaskConical aria-hidden="true" className="size-[18px] shrink-0" />
      {t("fascia")}
    </p>
  );

  return (
    <ProvaVerificaClient
      key={giro}
      compitoId={prova.compitoId}
      studentId={STUDENTE_ESEMPIO}
      intro={{
        compitoId: prova.compitoId,
        quando: new Date(prova.quando),
        durataMinuti: prova.durataMinuti,
        esercizi: prova.esercizi.length,
        stato: "aperta",
        giaEntrato: false,
      }}
      locale={locale}
      trasporto={trasporto}
      fascia={fascia}
      finale={(motivo) => (
        <div className="space-y-6">
          {fascia}
          <RisultatiEsempio
            compitoId={prova.compitoId}
            esercizi={esercizi}
            totalePieno={prova.totalePieno}
            leggiStati={() => trasporto.stati()}
            uscite={trasporto.uscite()}
            esercizioUscite={trasporto.esercizioUscite()}
            tempoScaduto={motivo === "tempo_scaduto"}
            locale={locale}
            onRicomincia={() => setGiro((g) => g + 1)}
          />
        </div>
      )}
    />
  );
}
