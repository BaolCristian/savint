// Il seme dei numeri variabili quando una verifica li dà uguali a tutti.
// Modulo puro, senza import dal server: lo usa anche il client.

/**
 * Lo stesso seme per chiunque riceva quella versione in quel compito: dal
 * seme del compito (`Compito.drawSeed`) e dalla versione, non dallo
 * studente. Così due studenti con lo stesso esercizio vedono gli stessi
 * numeri anche nel modo STUDENTE, in un recupero o con «meno esercizi»; e
 * due esercizi diversi dello stesso compito non hanno lo stesso seme.
 */
export function semeNumeriUguali(drawSeed: string, esercizioVersioneId: string): string {
  return `${drawSeed}:numeri:${esercizioVersioneId}`;
}
