"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { totale, type GiocatoreOsservato } from "@/lib/live-osservatore";
import { daSegnalare } from "@/lib/live-presenza";
import { testiPresenza, type TestiPresenza } from "@/lib/live-presenza-testi";
import { useOsservatore, type VoceRegistro } from "./usa-osservatore";

/** Ora locale HH:MM:SS. */
function orario(ms: number): string {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Pannello in sola lettura: chi è fuori dalla scheda adesso, durante il quiz live. */
export function PannelloDalVivo({ sessionId, token, locale }: { sessionId: string; token: string; locale: string }) {
  const { stato, collegato, finita, scartoMs, registro } = useOsservatore(sessionId, token);
  const t = testiPresenza(locale);
  const router = useRouter();
  const ricaricata = useRef(false);
  const [adesso, setAdesso] = useState(() => Date.now());

  // Una ricarica per ogni passaggio a finita; si riarma quando torna falso.
  useEffect(() => {
    if (!finita) {
      ricaricata.current = false;
    } else if (!ricaricata.current) {
      ricaricata.current = true;
      router.refresh();
    }
  }, [finita, router]);

  const giocatori = stato?.giocatori ?? [];
  const fuori = giocatori.filter((g) => g.fuori?.contata).sort((a, b) => a.fuori!.da - b.fuori!.da);
  const inClasse = giocatori.filter((g) => !g.fuori?.contata);
  const qualcunoFuori = fuori.length > 0;

  // Un solo cronometro, acceso solo se qualcuno è fuori. Riparte a ogni nuova
  // fotografia o evento e rilegge subito l'ora, così non mostra un'ora vecchia.
  useEffect(() => {
    if (!qualcunoFuori) return;
    const rileggi = () => setAdesso(Date.now());
    rileggi();
    const id = setInterval(rileggi, 1000);
    return () => clearInterval(id);
  }, [qualcunoFuori, stato]);

  const striscia = !collegato && (
    <p role="status" className="rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
      {t.collegamentoPerso}
    </p>
  );

  if (!stato) {
    return (
      <div className="space-y-2 rounded-xl border bg-card p-4">
        {striscia}
        <p className="text-sm text-muted-foreground">{t.inAttesa}</p>
      </div>
    );
  }

  const oraServer = adesso + scartoMs;
  const risposte = giocatori.filter((g) => g.haRisposto).length;

  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      {striscia}

      <p className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="font-semibold text-brand-magenta-text">● {t.inDiretta}</span>
        {stato.domanda > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>{t.domandaDi(stato.domanda, stato.totaleDomande)}</span>
            <span aria-hidden="true">·</span>
            <span>{t.hannoRisposto(risposte, giocatori.length)}</span>
          </>
        )}
        {stato.schermoIntero && (
          <>
            <span aria-hidden="true">·</span>
            <span>{t.schermoInteroSi}</span>
          </>
        )}
      </p>

      {/* Annunciati solo nomi e numero: il cronometro, che cambia ogni
          secondo, sta fuori da ogni regione viva (VoiceOver non sempre
          rispetta un aria-live="off" annidato) */}
      <p aria-live="polite" className="sr-only">
        {qualcunoFuori ? `${t.fuoriAdesso(fuori.length)}: ${fuori.map((g) => g.nome).join(", ")}` : t.nessunoFuori}
      </p>

      <section aria-labelledby="dal-vivo-fuori" className="space-y-2">
        <h3 id="dal-vivo-fuori" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t.fuoriAdesso(fuori.length)}
        </h3>
        {qualcunoFuori ? (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {fuori.map((g) => (
              <SchedaFuori key={g.nome} g={g} t={t} msFuori={oraServer - g.fuori!.da} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t.nessunoFuori}</p>
        )}
      </section>

      <section aria-labelledby="dal-vivo-classe" className="space-y-2">
        <h3 id="dal-vivo-classe" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t.inClasse(inClasse.length)}
        </h3>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {inClasse.map((g) => (
            <VoceInClasse key={g.nome} g={g} t={t} schermoIntero={stato.schermoIntero} />
          ))}
        </ul>
      </section>

      {registro.length > 0 && (
        <section aria-labelledby="dal-vivo-eventi" className="space-y-2">
          <h3 id="dal-vivo-eventi" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t.ultimiEventi}
          </h3>
          <ul className="space-y-0.5 text-sm">
            {registro.map((v, i) => (
              <VoceEvento key={`${v.at}-${v.nome}-${v.tipo}-${i}`} v={v} t={t} scartoMs={scartoMs} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Avviso({ g }: { g: GiocatoreOsservato }) {
  return daSegnalare(totale(g)) ? <span className="text-amber-600 dark:text-amber-400">⚠</span> : null;
}

function SchedaFuori({ g, t, msFuori }: { g: GiocatoreOsservato; t: TestiPresenza; msFuori: number }) {
  const c = totale(g);
  return (
    <li className="rounded-lg border border-brand-magenta bg-brand-magenta-50 p-3 text-sm">
      <p className="flex items-center gap-1 font-semibold">
        <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-brand-magenta" />
        <span>{g.nome}</span>
        <Avviso g={g} />
      </p>
      <p className="font-mono tabular-nums text-brand-magenta-text">
        {t.fuoriDa(Math.max(0, msFuori))}
      </p>
      <p className="text-xs text-muted-foreground">{t.motivo(g.fuori!.motivo)}</p>
      <p className="text-xs text-muted-foreground">{`${t.ennesimaVolta(c.count)} · ${t.domandeBreve(c.domande)}`}</p>
    </li>
  );
}

function VoceInClasse({ g, t, schermoIntero }: { g: GiocatoreOsservato; t: TestiPresenza; schermoIntero: boolean }) {
  const c = totale(g);
  const grigio = !g.connesso || g.fuori !== null;
  const colore = grigio ? "bg-gray-400 dark:bg-gray-500" : c.count > 0 ? "bg-amber-400" : "bg-brand-green";
  return (
    <li className="flex items-center gap-1">
      <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-full ${colore}`} />
      <span>{g.nome}</span>
      {g.haRisposto && <span className="text-brand-green-text">✓</span>}
      <Avviso g={g} />
      {c.count > 0 && (
        <span className="text-xs text-amber-700 dark:text-amber-400">
          ({t.volte(c.count)} · {t.durata(c.totalMs)})
        </span>
      )}
      {!g.connesso && <span className="text-xs text-muted-foreground">({t.scollegato})</span>}
      {g.fuori && <span className="text-xs text-muted-foreground">({t.giaRisposto})</span>}
      {schermoIntero && g.senzaSchermoIntero && (
        <span className="text-xs text-amber-700 dark:text-amber-400">({t.senzaSchermoIntero})</span>
      )}
    </li>
  );
}

function VoceEvento({ v, t, scartoMs }: { v: VoceRegistro; t: TestiPresenza; scartoMs: number }) {
  const testo =
    v.tipo === "uscita"
      ? `${t.eUscito(v.nome)}${v.motivo ? ` · ${t.motivo(v.motivo)}` : ""}`
      : t.eRientrato(v.nome, v.durataMs ?? 0);
  return (
    <li className="flex gap-3">
      <span className="font-mono tabular-nums text-muted-foreground">{orario(v.at - scartoMs)}</span>
      <span>{testo}</span>
    </li>
  );
}
