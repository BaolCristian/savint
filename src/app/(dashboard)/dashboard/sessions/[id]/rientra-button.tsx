"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Play } from "lucide-react";
import { withBasePath } from "@/lib/base-path";

/** «Rientra»: apre il quiz del docente in una nuova scheda, ma solo dopo una
 * conferma, perché il quiz può essere già aperto su un altro computer e
 * rientrare da qui ne prende il controllo. Usato nel dettaglio e, `compatto`,
 * nelle schede dell'elenco sessioni, che sono dentro un collegamento: i clic
 * sul pulsante e sul dialogo (che React fa risalire anche dal portale) si
 * fermano qui, senza aprire anche il dettaglio. */
export function RientraButton({ sessionId, compatto = false }: { sessionId: string; compatto?: boolean }) {
  const t = useTranslations("sessions");
  const tc = useTranslations("common");
  const [aperta, setAperta] = useState(false);

  function conferma() {
    setAperta(false);
    window.open(withBasePath(`/live/host/${sessionId}`), "_blank", "noopener,noreferrer");
  }

  return (
    // Ferma solo la risalita dei clic verso il collegamento della scheda
    <span
      className="contents"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <Button
        type="button"
        variant="outline"
        size={compatto ? "sm" : "default"}
        onClick={() => setAperta(true)}
        className={`border-indigo-600 text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800 dark:border-indigo-400 dark:text-indigo-300 dark:hover:bg-indigo-950/40 font-semibold ${compatto ? "" : "h-auto px-5 py-2"}`}
      >
        {compatto && <Play aria-hidden="true" className="size-3.5" />}
        {t("rejoin")}
      </Button>
      <Dialog open={aperta} onOpenChange={setAperta}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("rejoinConfirmTitle")}</DialogTitle>
            <DialogDescription>{t("rejoinConfirmBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAperta(false)}>{tc("cancel")}</Button>
            <Button onClick={conferma}>{tc("confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}
