import type { ReactNode } from "react";
import { IntestazionePagina } from "@/components/esercizi/registro/registro";
import { AREE, type Area } from "./aree";

/** Il titolo di una pagina della sezione esercizi: il riquadro col colore
 * e l'icona della zona (gli stessi della barra), il titolo, una riga che
 * dice a cosa serve la pagina e, a destra, la sua azione principale (una
 * sola in evidenza; le altre, se ci sono, leggere accanto). */
export function IntestazioneArea({
  area,
  titolo,
  descrizione,
  azioni,
  notaAzione,
}: {
  area: Area;
  titolo: string;
  descrizione?: ReactNode;
  azioni?: ReactNode;
  notaAzione?: ReactNode;
}) {
  const stile = AREE[area];
  return (
    <IntestazionePagina
      icona={stile.icona}
      tinta={`${stile.tenue} ${stile.testo}`}
      titolo={titolo}
      descrizione={descrizione}
      azione={azioni}
      notaAzione={notaAzione}
    />
  );
}
