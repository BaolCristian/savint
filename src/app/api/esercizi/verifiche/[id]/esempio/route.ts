import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth/require-role";
import { contenutiOriginaliEsempio } from "@/lib/esercizi/prova-esempio";

// «Prova come studente»: dopo la consegna della prova di esempio, i
// contenuti ORIGINALI (con svolgimento) delle sue versioni, per la
// correzione nel browser. Solo lettura, solo docenti con titolo sul
// compito: 404 per chi non ce l'ha e per una versione che non è della
// verifica (un 403 confermerebbe che la verifica esiste). Niente limite di
// richieste: quello del docente scrive un contatore nel database, e la
// prova di esempio non lascia tracce; la rotta legge una volta per consegna.
const MAX_VERSIONI = 200;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireTeacher();
  if (!gate.ok) return gate.response;

  const { id } = await params;
  const versioni = new URL(request.url).searchParams.getAll("versione").filter((v) => v.length > 0);
  if (versioni.length === 0 || versioni.length > MAX_VERSIONI) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const contenuti = await contenutiOriginaliEsempio(id, gate.session.user.id, versioni);
  if (!contenuti) return NextResponse.json({ error: "non_trovata" }, { status: 404 });
  return NextResponse.json({ contenuti }, { headers: { "Cache-Control": "private, no-store" } });
}
