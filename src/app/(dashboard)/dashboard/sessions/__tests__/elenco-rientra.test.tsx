import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Elenco delle sessioni: «Rientra» chiede la stessa conferma del dettaglio
// e il clic non apre anche il dettaglio della scheda.

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (k: string) => k,
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (k: string) => k,
}));
vi.mock("@/lib/auth/config", () => ({ auth: async () => ({ user: { id: "docente" } }) }));
vi.mock("@/components/session/terminate-button", () => ({ TerminateButton: () => null }));
vi.mock("@/components/session/delete-session-button", () => ({ DeleteSessionButton: () => null }));

const vai = vi.fn();
// Il collegamento della scheda: segue l'href solo se nessuno l'ha impedito
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a
      href={href}
      onClick={(e) => {
        if (!e.defaultPrevented) vai(href);
        e.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/db/client", () => ({
  prisma: {
    session: {
      findMany: async () => [
        {
          id: "s1",
          pin: "123456",
          status: "IN_PROGRESS",
          createdAt: new Date("2026-12-16T09:00:00Z"),
          quiz: { title: "Quiz in corso" },
          _count: { answers: 0 },
        },
        {
          id: "s2",
          pin: "654321",
          status: "FINISHED",
          createdAt: new Date("2026-12-15T09:00:00Z"),
          quiz: { title: "Quiz finito" },
          _count: { answers: 3 },
        },
      ],
    },
  },
}));

import SessionsListPage from "../page";

const apri = vi.fn();

beforeEach(() => {
  vai.mockReset();
  apri.mockReset();
  vi.spyOn(window, "open").mockImplementation(apri);
});

describe("elenco sessioni: «Rientra»", () => {
  it("solo per la sessione aperta, come pulsante e non come collegamento al quiz", async () => {
    render(await SessionsListPage());

    expect(screen.getAllByRole("button", { name: "rejoin" })).toHaveLength(1);
    expect(document.querySelector('a[href*="/live/host/"]')).toBeNull();
  });

  it("chiede conferma; né il clic né il dialogo aprono il dettaglio", async () => {
    render(await SessionsListPage());

    await userEvent.click(screen.getByRole("button", { name: "rejoin" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("rejoinConfirmTitle")).toBeTruthy();
    expect(apri).not.toHaveBeenCalled();
    expect(vai).not.toHaveBeenCalled();

    await userEvent.click(within(dialogo).getByRole("button", { name: "confirm" }));
    expect(apri).toHaveBeenCalledTimes(1);
    expect(apri.mock.calls[0][0]).toContain("/live/host/s1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(vai).not.toHaveBeenCalled();
  });

  it("il resto della scheda porta ancora al dettaglio", async () => {
    render(await SessionsListPage());

    await userEvent.click(screen.getByText("Quiz in corso"));
    expect(vai).toHaveBeenCalledWith("/dashboard/sessions/s1");
  });
});
