import { notFound } from "next/navigation";
import { redirectUnlessTeacher } from "@/lib/auth/require-role";
import { misureDellaVerifica, monitoraggioVerifica } from "@/lib/esercizi/verifiche";
import type { SchedaVerifica } from "@/lib/esercizi/stato-compiti";
import { VerificaDocenteClient, type MonitoraggioJson } from "./verifica-docente-client";

const SCHEDE: SchedaVerifica[] = ["prepara", "svolgimento", "risultati"];

// La pagina di una verifica per il docente, a schede: Prepara, Svolgimento,
// Risultati. `monitoraggioVerifica` è anche il controllo di
// titolo: null per un docente senza titolo, una verifica che non c'è o
// ritirata, e in tutti i casi lo stesso 404 (un 403 confermerebbe che la
// verifica esiste).
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ scheda?: string }>;
}) {
  const session = await redirectUnlessTeacher();
  const { id } = await params;
  // La scheda dell'indirizzo, se è una delle tre: un link porta dritto ai
  // Risultati. Altrimenti si apre quella dello stato.
  const chiesta = (await searchParams)?.scheda;
  const schedaIniziale = SCHEDE.find((s) => s === chiesta) ?? null;

  const monitoraggio = await monitoraggioVerifica(id, session.user.id);
  if (!monitoraggio) notFound();

  // Le misure si cambiano solo prima dell'avvio: dopo non servono qui.
  const misure = monitoraggio.verifica.stato === "PREPARATA" ? await misureDellaVerifica(id, session.user.id) : null;

  // Il client riceve il monitoraggio nella stessa forma della GET (date come
  // stringhe ISO): un solo tipo per lo stato iniziale e per gli aggiornamenti.
  const iniziale = JSON.parse(JSON.stringify(monitoraggio)) as MonitoraggioJson;

  return (
    <div className="space-y-6">
      <VerificaDocenteClient compitoId={id} iniziale={iniziale} misureIniziali={misure} schedaIniziale={schedaIniziale} />
    </div>
  );
}
