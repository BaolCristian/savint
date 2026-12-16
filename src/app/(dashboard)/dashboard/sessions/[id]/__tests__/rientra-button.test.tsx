import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messaggiIt from "@/messages/it.json";
import { withBasePath } from "@/lib/base-path";

import { RientraButton } from "../rientra-button";

// «Rientra» apre il quiz del docente su questo computer: prima chiede conferma,
// perché il quiz può essere già aperto sull'altro computer.

const apri = vi.fn();

beforeEach(() => {
  apri.mockReset();
  vi.spyOn(window, "open").mockImplementation(apri);
});

function monta() {
  render(
    <NextIntlClientProvider locale="it" messages={messaggiIt}>
      <RientraButton sessionId="s1" />
    </NextIntlClientProvider>,
  );
}

describe("RientraButton", () => {
  it("il clic non apre subito il quiz e chiede conferma", async () => {
    monta();
    await userEvent.click(screen.getByRole("button", { name: messaggiIt.sessions.rejoin }));

    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("Prenderai il controllo del quiz su questo computer")).toBeTruthy();
    expect(within(dialogo).getByText("Rientrare nel quiz?")).toBeTruthy();
    expect(apri).not.toHaveBeenCalled();
  });

  it("«Annulla» chiude senza aprire", async () => {
    monta();
    await userEvent.click(screen.getByRole("button", { name: messaggiIt.sessions.rejoin }));
    const dialogo = await screen.findByRole("dialog");

    await userEvent.click(within(dialogo).getByRole("button", { name: "Annulla" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(apri).not.toHaveBeenCalled();
  });

  it("«Conferma» apre il quiz in una nuova scheda, con il basePath", async () => {
    monta();
    await userEvent.click(screen.getByRole("button", { name: messaggiIt.sessions.rejoin }));
    const dialogo = await screen.findByRole("dialog");

    await userEvent.click(within(dialogo).getByRole("button", { name: "Conferma" }));

    expect(apri).toHaveBeenCalledTimes(1);
    const [url, destinazione] = apri.mock.calls[0];
    expect(url).toBe(withBasePath("/live/host/s1"));
    expect(destinazione).toBe("_blank");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("RientraButton compatto, dentro il collegamento di una scheda dell'elenco", () => {
  const vai = vi.fn();

  function montaInUnCollegamento() {
    vai.mockReset();
    render(
      <NextIntlClientProvider locale="it" messages={messaggiIt}>
        <a href="#scheda" onClick={vai}>
          <RientraButton sessionId="s1" compatto />
        </a>
      </NextIntlClientProvider>,
    );
  }

  it("il clic sul pulsante apre la conferma e non segue il collegamento", async () => {
    montaInUnCollegamento();
    const pulsante = screen.getByRole("button", { name: messaggiIt.sessions.rejoin });
    // fireEvent dice se qualcuno ha impedito l'azione predefinita (la navigazione)
    expect(fireEvent.click(pulsante)).toBe(false);
    expect(vai).not.toHaveBeenCalled();
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("«Annulla» e «Conferma» nel dialogo non raggiungono il collegamento", async () => {
    montaInUnCollegamento();
    await userEvent.click(screen.getByRole("button", { name: messaggiIt.sessions.rejoin }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Annulla" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await userEvent.click(screen.getByRole("button", { name: messaggiIt.sessions.rejoin }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Conferma" }));

    expect(apri).toHaveBeenCalledTimes(1);
    expect(vai).not.toHaveBeenCalled();
  });
});
