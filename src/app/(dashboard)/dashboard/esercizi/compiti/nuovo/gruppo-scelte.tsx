"use client";

export type OpzioneScelta<T extends string> = { valore: T; etichetta: string; aiuto?: string };

/** Un gruppo di scelte della verifica nel riepilogo di «Nuovo compito»: una
 * cornice con la sua legenda, radio veri, una riga d'aiuto sotto l'opzione
 * che ne ha una (collegata con `aria-describedby`, così il lettore di schermo
 * la legge insieme all'opzione) e una nota facoltativa per tutto il gruppo.
 *
 * Una cornice per gruppo perché il docente deve vedere a colpo d'occhio che
 * le decisioni sono DUE e separate (quali esercizi; quali numeri dentro).
 * Ogni riga è alta almeno 44 px: si tocca anche col dito. */
export function GruppoScelte<T extends string>({
  nome,
  legenda,
  opzioni,
  valore,
  onCambia,
  disabilitato = false,
  nota,
}: {
  /** Il `name` dei radio, e la radice degli id. */
  nome: string;
  legenda: string;
  opzioni: OpzioneScelta<T>[];
  valore: T;
  onCambia: (v: T) => void;
  disabilitato?: boolean;
  nota?: string;
}) {
  const idNota = `${nome}-nota`;
  return (
    <fieldset
      disabled={disabilitato}
      aria-describedby={nota ? idNota : undefined}
      className="min-w-0 space-y-1 rounded-lg border border-input bg-background p-3"
    >
      <legend className="px-1 text-[15px] font-bold">{legenda}</legend>
      {opzioni.map((o) => {
        const idAiuto = `${nome}-${o.valore}-aiuto`;
        return (
          <div key={o.valore} className={disabilitato ? "opacity-60" : undefined}>
            <label className={`flex min-h-11 items-center gap-2 text-sm ${disabilitato ? "" : "cursor-pointer"}`}>
              <input
                type="radio"
                name={nome}
                value={o.valore}
                checked={valore === o.valore}
                onChange={() => onCambia(o.valore)}
                disabled={disabilitato}
                aria-describedby={o.aiuto ? idAiuto : undefined}
                className="size-4 shrink-0 accent-brand-green"
              />
              <span className={valore === o.valore ? "font-semibold" : undefined}>{o.etichetta}</span>
            </label>
            {o.aiuto && (
              <p id={idAiuto} className="-mt-2 pb-1 pl-6 text-[13px] text-muted-foreground">
                {o.aiuto}
              </p>
            )}
          </div>
        );
      })}
      {nota && (
        <p id={idNota} className="rounded-md bg-brand-green-50 px-2 py-1.5 text-[13px] text-foreground">
          {nota}
        </p>
      )}
    </fieldset>
  );
}
