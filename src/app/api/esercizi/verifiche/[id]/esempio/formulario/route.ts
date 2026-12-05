import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth/require-role";
import { leggiFormulario } from "@/lib/esercizi/formulari";
import { formularioDiEsempio } from "@/lib/esercizi/prova-esempio";

// «Prova come studente»: il formulario della verifica per la prova di
// esempio. Di sole letture, come la rotta `/esempio`: niente limite di
// richieste (quello del docente scrive un contatore nel database) e niente
// `sincronizzaVerifica` (che può avviare, chiudere o consegnare prove). Solo
// docenti con titolo sul compito; 404 per ogni rifiuto, un 403 confermerebbe
// che la verifica esiste.
const NON_TROVATO = () => NextResponse.json({ error: "non_trovato" }, { status: 404 });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireTeacher();
  if (!gate.ok) return gate.response;

  const { id } = await params;
  const nome = await formularioDiEsempio(id, gate.session.user.id);
  const file = nome ? await leggiFormulario(nome) : null;
  if (!file) return NON_TROVATO();

  return new NextResponse(Buffer.from(file.byte), {
    status: 200,
    headers: {
      "Content-Type": file.tipo,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
