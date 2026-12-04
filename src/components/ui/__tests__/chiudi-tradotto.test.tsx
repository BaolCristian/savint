import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messaggiIt from "@/messages/it.json";
import messaggiEn from "@/messages/en.json";
import { Dialog, DialogContent, DialogTitle } from "../dialog";
import { Sheet, SheetContent, SheetTitle } from "../sheet";

/** La crocetta di chiusura di finestre e pannelli: il suo nome per i
 * lettori di schermo segue la lingua dell'interfaccia (common.close). */
function conLingua(locale: "it" | "en", figli: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === "it" ? messaggiIt : messaggiEn}>
      {figli}
    </NextIntlClientProvider>,
  );
}

describe("pulsante di chiusura tradotto", () => {
  it("Dialog: «Chiudi» in italiano, «Close» in inglese", () => {
    const finestra = (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Titolo</DialogTitle>
        </DialogContent>
      </Dialog>
    );
    const { unmount } = conLingua("it", finestra);
    expect(screen.getByRole("button", { name: "Chiudi" })).toBeInTheDocument();
    unmount();
    conLingua("en", finestra);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("Sheet: «Chiudi» in italiano, «Close» in inglese", () => {
    const pannello = (
      <Sheet open>
        <SheetContent>
          <SheetTitle>Titolo</SheetTitle>
        </SheetContent>
      </Sheet>
    );
    const { unmount } = conLingua("it", pannello);
    expect(screen.getByRole("button", { name: "Chiudi" })).toBeInTheDocument();
    unmount();
    conLingua("en", pannello);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});
