"use client";

import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { withBasePath } from "@/lib/base-path";

export function StudentHeader({ name }: { name: string }) {
  const t = useTranslations("student");
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <img src={withBasePath("/logo_savint.png")} alt="SAVINT" className="size-10 shrink-0 object-contain" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-base font-bold text-foreground">{t("greeting", { name })}</p>
            <p className="text-sm text-muted-foreground">{t("areaTitle")}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => { window.location.href = withBasePath("/api/auth/logout"); }}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-4 text-[15px] font-bold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <LogOut aria-hidden className="size-[18px]" />
          {t("logout")}
        </button>
      </div>
      {/* La striscia dei quattro colori del gufo, come sotto il logo nella
       * barra del docente: la stessa casa, anche dal lato dello studente. */}
      <div aria-hidden className="grid h-1 grid-cols-4">
        <span className="bg-brand-blue" />
        <span className="bg-brand-orange" />
        <span className="bg-brand-green" />
        <span className="bg-brand-magenta" />
      </div>
    </header>
  );
}
