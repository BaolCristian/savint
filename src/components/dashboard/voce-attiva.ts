// Quale voce del menu laterale accendere per la pagina aperta. Il menu
// elenca LUOGHI: una pagina interna (il dettaglio di un compito, Nuovo
// compito, l'andamento di una classe) accende il luogo che la contiene.
// `anche`: pagine che vivono sotto un altro indirizzo ma appartengono a quel
// luogo (una verifica sta fra i compiti). `esatta`: la voce si accende solo
// sulla sua pagina (Home, la Panoramica degli esercizi, che altrimenti
// conterrebbero tutto). Vince l'indirizzo più lungo che corrisponde.

export type VoceConIndirizzo = { href: string; esatta?: boolean; anche?: string[] };

const dentro = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

export function voceAttiva(pathname: string, voci: VoceConIndirizzo[]): string | null {
  let migliore: { href: string; lunghezza: number } | null = null;
  for (const v of voci) {
    const basi = v.esatta ? [] : [v.href, ...(v.anche ?? [])];
    const lunghezza = pathname === v.href
      ? Number.MAX_SAFE_INTEGER
      : Math.max(-1, ...basi.filter((b) => dentro(pathname, b)).map((b) => b.length));
    if (lunghezza >= 0 && (!migliore || lunghezza > migliore.lunghezza)) migliore = { href: v.href, lunghezza };
  }
  return migliore?.href ?? null;
}
