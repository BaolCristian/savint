"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formattaOra } from "@/components/esercizi/verifica/data-verifica";
import { formattaResiduo } from "@/components/esercizi/verifica/orologio-server";
import { EserciziUscite } from "@/components/esercizi/verifica/uscite-esercizi";
import { Barra, RiquadroSintesi, StatoVuoto } from "@/components/esercizi/registro/registro";
import { DoorOpen, Users } from "lucide-react";
import type { CorpoAzione, MonitoraggioJson } from "./verifica-docente-client";

type Riga = MonitoraggioJson["righe"][number];

const SCELTE_MINUTI = [5, 10, 15] as const;
const MINUTI_MAX = 120;

/** I minuti in più, a uno studente o a tutti: 5, 10, 15 con un clic, o un
 * valore scritto (1–120, come il server). */
export function MinutiDialog({ titolo, descrizione, testo, accessibile, disabled, onScegli }: {
  titolo: string;
  descrizione: string;
  testo: string;
  accessibile?: string;
  disabled?: boolean;
  onScegli: (minuti: number) => void;
}) {
  const t = useTranslations("esercizi.verifica.docente");
  const id = useId();
  const [aperta, setAperta] = useState(false);
  const [altro, setAltro] = useState("");
  const [errore, setErrore] = useState(false);

  function cambiaApertura(nuova: boolean) {
    if (nuova) {
      setAltro("");
      setErrore(false);
    }
    setAperta(nuova);
  }

  function scegli(minuti: number) {
    setAperta(false);
    onScegli(minuti);
  }

  function aggiungiAltro(e: React.FormEvent) {
    e.preventDefault();
    const minuti = /^\d+$/.test(altro.trim()) ? Number(altro) : NaN;
    if (!(minuti >= 1 && minuti <= MINUTI_MAX)) {
      setErrore(true);
      return;
    }
    scegli(minuti);
  }

  return (
    <Dialog open={aperta} onOpenChange={cambiaApertura}>
      <DialogTrigger render={<Button type="button" variant="outline" size={accessibile ? "sm" : "azione"} disabled={disabled} />} aria-label={accessibile}>
        {testo}
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg leading-snug break-words">{titolo}</DialogTitle>
          <DialogDescription>{descrizione}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {SCELTE_MINUTI.map((n) => (
            <Button key={n} type="button" variant="secondary" size="azione" className="min-w-20" onClick={() => scegli(n)}>
              {t("minuti.scelta", { n })}
            </Button>
          ))}
        </div>
        <form onSubmit={aggiungiAltro} noValidate className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-altro`} className="text-sm">{t("minuti.altro")}</label>
            <Input
              id={`${id}-altro`}
              type="number"
              inputMode="numeric"
              min={1}
              max={MINUTI_MAX}
              step={1}
              value={altro}
              onChange={(e) => {
                setAltro(e.target.value);
                setErrore(false);
              }}
              aria-invalid={errore || undefined}
              className="w-28"
            />
          </div>
          <Button type="submit" variant="outline">{t("minuti.aggiungi")}</Button>
        </form>
        {errore && <p role="alert" className="text-sm text-destructive">{t("minuti.erroreValore")}</p>}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t("annulla")}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const COLORE_STATO: Record<Riga["stato"], string> = {
  non_entrato: "bg-muted text-muted-foreground",
  in_corso: "bg-brand-orange-50 text-brand-orange-text",
  consegnato: "bg-brand-green-50 text-brand-green-text",
  consegnato_auto: "bg-brand-green-50 text-brand-green-text",
};

/** La tabella del monitoraggio: una riga per iscritto, nessun punteggio
 * (durante la prova nemmeno il docente lo vede). Il tempo residuo scorre
 * in locale (`trascorsiMs` dall'ultima lettura) fra un aggiornamento e
 * l'altro; tempo extra PDP e minuti dati si vedono solo qui, dal docente.
 * Le righe recuperabili hanno una casella per il recupero, quelle in
 * recupero ancora aperto «Chiudi recupero».
 *
 * `inCorso`: a verifica in corso chi non è entrato può ancora entrare da
 * sé, e all'avvio lo sono tutti: la fascia «Avvia recupero» con la sua
 * spiegazione compare solo quando il docente sceglie qualcuno (chi arriva in
 * ritardo, chi ha consegnato in bianco). A verifica chiusa c'è sempre. */
export function MonitoraggioVerifica({ righe, oraServer, trascorsiMs, occupato, inCorso = false, onAzione }: {
  righe: Riga[];
  oraServer: string;
  trascorsiMs: number;
  occupato: boolean;
  inCorso?: boolean;
  onAzione: (corpo: CorpoAzione) => Promise<boolean>;
}) {
  const t = useTranslations("esercizi.verifica.docente");
  const tM = useTranslations("esercizi.verifica.docente.monitoraggio");
  const locale = useLocale() === "en" ? "en" : "it";
  const [scelti, setScelti] = useState<Set<string>>(new Set());

  // Solo chi è ancora recuperabile: una scelta fatta prima di un
  // aggiornamento (lo studente nel frattempo è entrato) non vale più.
  const daRecuperare = righe.filter((r) => r.recuperabile && scelti.has(r.studentId)).map((r) => r.studentId);
  const conRecupero = righe.some((r) => r.recuperabile);
  const conFascia = conRecupero && (!inCorso || daRecuperare.length > 0);

  function cambiaScelta(studentId: string, scelto: boolean) {
    setScelti((prima) => {
      const dopo = new Set(prima);
      if (scelto) dopo.add(studentId);
      else dopo.delete(studentId);
      return dopo;
    });
  }

  async function avviaRecupero() {
    if (await onAzione({ azione: "recupero", studentIds: daRecuperare })) setScelti(new Set());
  }

  if (righe.length === 0) return <StatoVuoto icona={Users}>{tM("nessunoIscritto")}</StatoVuoto>;

  // La classe in quattro numeri, contati dalle righe che la pagina ha già.
  const lavorano = righe.filter((r) => r.stato === "in_corso").length;
  const consegnati = righe.filter((r) => r.stato === "consegnato" || r.stato === "consegnato_auto").length;
  const nonEntrati = righe.filter((r) => r.stato === "non_entrato").length;
  const usciti = righe.filter((r) => r.uscite > 0).length;

  return (
    <section aria-labelledby="monitoraggio-titolo" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="monitoraggio-titolo" className="text-xl font-bold">{tM("titolo")}</h2>
        <p className="text-sm text-muted-foreground">{tM("aggiornato", { ora: formattaOra(new Date(oraServer), locale) })}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <RiquadroSintesi etichetta={tM("sintesi.lavorano")} valore={lavorano} unita={tM("sintesi.su", { m: righe.length })} />
        <RiquadroSintesi etichetta={tM("sintesi.consegnati")} valore={consegnati} unita={tM("sintesi.su", { m: righe.length })}>
          <Barra valore={consegnati} massimo={righe.length} className="mt-2" />
        </RiquadroSintesi>
        <RiquadroSintesi etichetta={tM("sintesi.nonEntrati")} valore={nonEntrati} />
        <RiquadroSintesi
          etichetta={tM("sintesi.usciti")}
          valore={usciti}
          className={usciti > 0 ? "border-brand-orange/50 bg-brand-orange-50" : undefined}
        />
      </div>

      {conFascia && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand-orange/40 bg-brand-orange-50 px-4 py-3 text-base text-foreground">
          <Button type="button" variant="brand" size="azione" disabled={occupato || daRecuperare.length === 0} onClick={avviaRecupero}>
            {tM("avviaRecupero", { n: daRecuperare.length })}
          </Button>
          <span className="min-w-0 flex-1 basis-60">{tM("recuperoAiuto")}</span>
        </div>
      )}

      {/* `relative`: le intestazioni sr-only (assolute) restano dentro la
          scatola che scorre, invece di allargare la pagina sul telefono. */}
      <div className="relative overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[52rem] text-[15px] [&_td]:px-3 [&_td]:py-3 [&_th]:px-3">
          <thead>
            <tr className="border-b text-left text-sm text-muted-foreground">
              {conRecupero && <th className="w-10 py-3 font-bold"><span className="sr-only">{tM("selezione")}</span></th>}
              <th className="py-3 font-bold">{tM("studente")}</th>
              <th className="py-3 font-bold">{tM("stato")}</th>
              <th className="py-3 font-bold">{tM("risposti")}</th>
              <th className="py-3 font-bold">{tM("tempo")}</th>
              <th className="py-3 font-bold">{tM("uscite")}</th>
              <th className="py-3 font-bold">{tM("salvataggio")}</th>
              <th className="py-3 font-bold"><span className="sr-only">{tM("azioni")}</span></th>
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => {
              const puoLavorare = r.secondiResidui != null;
              const recuperoAperto = r.recupero && (r.stato === "non_entrato" || r.stato === "in_corso");
              return (
                <tr key={r.studentId} className="border-b last:border-b-0 hover:bg-muted/40">
                  {conRecupero && (
                    <td>
                      {r.recuperabile && (
                        <input
                          type="checkbox"
                          checked={scelti.has(r.studentId)}
                          onChange={(e) => cambiaScelta(r.studentId, e.target.checked)}
                          aria-label={tM("seleziona", { nome: r.nome })}
                          className="size-5 accent-brand-orange"
                        />
                      )}
                    </td>
                  )}
                  <td className="font-bold">{r.nome}</td>
                  <td>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${COLORE_STATO[r.stato]}`}>{tM(r.stato)}</span>
                      {r.recupero && (
                        <span className="rounded-full bg-brand-orange-50 px-2.5 py-0.5 text-sm font-bold text-brand-orange-text">{tM("recupero")}</span>
                      )}
                    </span>
                  </td>
                  <td className="tabular-nums">
                    <span>{tM("rispostiValore", { risposti: r.risposti, totale: r.totale })}</span>
                    <Barra valore={r.risposti} massimo={r.totale} className="mt-1.5 h-2 w-20" />
                  </td>
                  <td>
                    <span className="flex flex-wrap items-center gap-1">
                      <span className="tabular-nums">
                        {puoLavorare ? formattaResiduo(r.secondiResidui! * 1000 - trascorsiMs) : tM("mai")}
                      </span>
                      {r.tempoExtraPct > 0 && (
                        <span className="rounded-full bg-brand-magenta-50 px-2 text-sm font-bold text-brand-magenta-text">{tM("tempoExtra", { pct: r.tempoExtraPct })}</span>
                      )}
                      {r.minutiExtra > 0 && (
                        <span className="rounded-full bg-brand-blue-50 px-2 text-sm font-bold text-brand-blue-text">{tM("minutiExtra", { n: r.minutiExtra })}</span>
                      )}
                    </span>
                  </td>
                  <td>
                    {r.uscite === 0 ? (
                      <span className="text-muted-foreground">{tM("nessunaUscita")}</span>
                    ) : (
                      <span className="flex flex-col items-start gap-0.5">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange-50 px-2.5 py-1 font-bold text-brand-orange-text">
                          <DoorOpen aria-hidden className="size-4" />
                          <span>{tM("usciteValore", { n: r.uscite })}</span>
                        </span>
                        {/* In quale esercizio: «esercizio 3, esercizio 5». */}
                        <EserciziUscite esercizi={r.esercizioUscite ?? []} className="text-sm text-brand-orange-text" />
                        {r.secondiFuori > 0 && (
                          <span className="text-sm text-muted-foreground tabular-nums">{tM("fuori", { tempo: formattaResiduo(r.secondiFuori * 1000) })}</span>
                        )}
                      </span>
                    )}
                  </td>
                  <td className="tabular-nums">
                    {r.ultimoSalvataggioAt ? formattaOra(new Date(r.ultimoSalvataggioAt), locale) : tM("mai")}
                  </td>
                  <td>
                    <span className="flex flex-wrap justify-end gap-2">
                      {puoLavorare && (
                        <MinutiDialog
                          titolo={t("minuti.titoloDi", { nome: r.nome })}
                          descrizione={t("minuti.descrizioneDi")}
                          testo={t("minuti.pulsante")}
                          accessibile={t("minuti.pulsanteDi", { nome: r.nome })}
                          disabled={occupato}
                          onScegli={(minuti) => void onAzione({ azione: "minuti", minuti, studentId: r.studentId })}
                        />
                      )}
                      {recuperoAperto && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={occupato}
                          aria-label={tM("chiudiRecuperoDi", { nome: r.nome })}
                          onClick={() => void onAzione({ azione: "chiudiRecupero", studentIds: [r.studentId] })}
                        >
                          {tM("chiudiRecupero")}
                        </Button>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
