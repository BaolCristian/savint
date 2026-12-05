"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Home, BookOpen, Play, BarChart3, Share2, Sparkles, Library, LogOut, Moon, Sun, ShieldCheck, Globe, Sigma, FolderOpen, Layers, ClipboardList, Users, type LucideIcon } from "lucide-react";
import { useTheme } from "@/components/dashboard/theme-provider";
import { withBasePath } from "@/lib/base-path";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { voceAttiva, type VoceConIndirizzo } from "./voce-attiva";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";

type VoceMenu = VoceConIndirizzo & { label: string; icon: LucideIcon };
/** Una sezione del menu: con `titolo` diventa un gruppo con intestazione. */
type SezioneMenu = { titolo?: string; voci: VoceMenu[] };

/** Chi è collegato: quanto serve al menu (nome, email, ruolo). */
type UtenteMenu = { name?: string | null; email?: string | null; role?: string | null } | null | undefined;

function SidebarContent({ user, onNavigate, hubEnabled }: { user: UtenteMenu; onNavigate?: () => void; hubEnabled?: boolean }) {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const t = useTranslations("sidebar");

  // Home in cima, poi due sezioni — quiz ed esercizi — ciascuna con il suo
  // prompt per l'IA; in fondo le voci che non appartengono a nessuna delle
  // due (repository del hub, amministrazione).
  const sezioni: SezioneMenu[] = [
    { voci: [{ href: "/dashboard", label: "Home", icon: Home, esatta: true }] },
    {
      titolo: t("sectionQuiz"),
      voci: [
        { href: "/dashboard/quiz", label: t("myQuizzes"), icon: BookOpen },
        { href: "/dashboard/sessions", label: t("sessions"), icon: Play },
        { href: "/dashboard/stats", label: t("statistics"), icon: BarChart3 },
        { href: "/dashboard/share", label: t("shares"), icon: Share2 },
        { href: "/dashboard/library", label: t("library"), icon: Library },
        { href: "/dashboard/ai-prompts", label: t("createQuizWithAI"), icon: Sparkles },
      ],
    },
    {
      // L'unico menu degli esercizi: elenca i LUOGHI, nell'ordine in cui si
      // lavora (preparare il materiale, poi assegnarlo). Le AZIONI (nuovo
      // compito, crea con l'IA, importa) sono pulsanti nelle pagine a cui
      // appartengono e nella Panoramica.
      titolo: t("sectionExercises"),
      voci: [
        { href: "/dashboard/esercizi", label: t("exercisesOverview"), icon: Sigma, esatta: true },
        {
          href: "/dashboard/esercizi/redazione",
          label: t("exercisesCatalog"),
          icon: BookOpen,
          anche: ["/dashboard/esercizi/prompt-ia", "/dashboard/esercizi/anteprima"],
        },
        { href: "/dashboard/esercizi/contenitori", label: t("collections"), icon: FolderOpen },
        { href: "/dashboard/esercizi/modelli", label: t("models"), icon: Layers, anche: ["/dashboard/esercizi/batterie"] },
        // Una verifica ha il suo indirizzo, ma sta fra i compiti.
        { href: "/dashboard/esercizi/compiti", label: t("assignmentsAndTests"), icon: ClipboardList, anche: ["/dashboard/esercizi/verifiche"] },
        { href: "/dashboard/esercizi/classi", label: t("classes"), icon: Users },
      ],
    },
    {
      voci: [
        ...(hubEnabled ? [{ href: "/dashboard/hub", label: t("browseRepository"), icon: Globe }] : []),
        ...(user?.role === "ADMIN" ? [{ href: "/dashboard/admin", label: "Admin", icon: ShieldCheck }] : []),
      ],
    },
  ];

  // Una voce sola accesa: quella del luogo che contiene la pagina aperta.
  const attiva = voceAttiva(pathname, sezioni.flatMap((s) => s.voci));

  return (
    <>
      {/* Logo */}
      <div className="flex items-center gap-3 mb-8 px-2">
        <img src={withBasePath("/logo_savint.png")} alt="SAVINT" className="w-10 h-10 object-contain" />
        <span className="text-xl font-extrabold bg-gradient-to-r from-brand-blue to-brand-magenta bg-clip-text text-transparent">
          SAVINT
        </span>
      </div>

      {/* Nav */}
      <nav className="space-y-4 flex-1 overflow-y-auto">
        {sezioni.filter((s) => s.voci.length > 0).map((s, i) => {
          const voci = s.voci.map((item) => {
            const Icon = item.icon;
            const isActive = attiva === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-brand-blue-50 dark:bg-brand-blue/10 text-brand-blue dark:text-blue-300 shadow-sm border border-brand-blue/15 dark:border-brand-blue/20"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? "text-brand-blue dark:text-blue-400" : "text-slate-400 dark:text-slate-500"}`} />
                {item.label}
              </Link>
            );
          });
          if (!s.titolo) return <div key={i} className="space-y-1">{voci}</div>;
          const idTitolo = `sezione-menu-${i}`;
          return (
            <div key={i} role="group" aria-labelledby={idTitolo} className="space-y-1">
              <p id={idTitolo} className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {s.titolo}
              </p>
              {voci}
            </div>
          );
        })}
      </nav>

      {/* Theme toggle + Locale + User */}
      <div className="border-t border-slate-200 dark:border-slate-700 pt-4 mt-4">
        <button
          onClick={toggle}
          className="flex items-center gap-3 px-3 py-2 w-full rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors mb-1"
        >
          {theme === "dark" ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-slate-400" />}
          {theme === "dark" ? t("lightMode") : t("darkMode")}
        </button>
        <div className="px-3 py-2 mb-2">
          <LocaleSwitcher />
        </div>
        <div className="flex items-center gap-3 px-2 mb-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white font-bold text-sm shadow-sm">
            {user?.name?.charAt(0)?.toUpperCase() || "?"}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{user?.name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</div>
          </div>
        </div>
        <button
          onClick={() => { window.location.href = withBasePath("/api/auth/logout"); }}
          className="flex items-center gap-2 px-3 py-2 w-full rounded-lg text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          {t("logout")}
        </button>
      </div>
    </>
  );
}

export function DashboardSidebar({ user, hubEnabled }: { user: UtenteMenu; hubEnabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const t = useTranslations("sidebar");

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 border-r border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex-col shadow-sm">
        <SidebarContent user={user} hubEnabled={hubEnabled} />
      </aside>

      {/* Mobile header with hamburger */}
      <div className="md:hidden flex items-center gap-3 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 shadow-sm">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            className="inline-flex items-center justify-center rounded-lg p-2 hover:bg-slate-100 transition-colors"
            aria-label={t("openMenu")}
          >
            <Menu className="h-5 w-5 text-slate-600" />
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-4 flex flex-col">
            <SheetTitle className="sr-only">{t("navigationMenu")}</SheetTitle>
            <SidebarContent user={user} onNavigate={() => setOpen(false)} hubEnabled={hubEnabled} />
          </SheetContent>
        </Sheet>
        <div className="flex items-center gap-2">
          <img src={withBasePath("/logo_savint.png")} alt="SAVINT" className="w-8 h-8 object-contain" />
          <span className="text-lg font-extrabold">SAVINT</span>
        </div>
      </div>
    </>
  );
}
