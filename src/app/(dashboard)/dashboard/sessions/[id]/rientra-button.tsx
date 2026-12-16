"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { withBasePath } from "@/lib/base-path";

/** «Rientra»: apre il quiz del docente in una nuova scheda, ma solo dopo una
 * conferma, perché il quiz può essere già aperto su un altro computer e
 * rientrare da qui ne prende il controllo. */
export function RientraButton({ sessionId }: { sessionId: string }) {
  const t = useTranslations("sessions");
  const tc = useTranslations("common");
  const [aperta, setAperta] = useState(false);

  function conferma() {
    setAperta(false);
    window.open(withBasePath(`/live/host/${sessionId}`), "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAperta(true)}
        className="inline-flex items-center gap-2 border border-indigo-600 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400 dark:text-indigo-300 dark:hover:bg-indigo-950/40 font-semibold px-5 py-2 rounded-lg transition-all text-sm"
      >
        {t("rejoin")}
      </button>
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
    </>
  );
}
