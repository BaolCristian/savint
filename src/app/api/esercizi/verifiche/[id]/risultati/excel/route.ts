import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth/require-role";
import { excelRisultati } from "@/lib/esercizi/excel-risultati";
import { risultatiVerifica } from "@/lib/esercizi/risultati-verifica";
import { SCALA_VOTI_PREDEFINITA, VOTI_MASSIMI, VOTI_MINIMI } from "@/lib/esercizi/sintesi-risultati";
import { limiteVerifiche } from "../../comune";

// I risultati di una verifica chiusa o pubblicata in un foglio Excel, con
// il voto sulla scala che il docente ha scelto nella pagina (`?min=&max=`;
// valori non previsti valgono 0–10). Stessi permessi e stessi rifiuti della
// rotta dei risultati.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireTeacher();
  if (!gate.ok) return gate.response;

  const { id } = await params;
  const teacherId = gate.session.user.id;
  const bloccato = await limiteVerifiche(teacherId);
  if (bloccato) return bloccato;

  const esito = await risultatiVerifica(id, teacherId);
  if (!esito.ok) return NextResponse.json({ error: esito.motivo }, { status: esito.motivo === "non_trovata" ? 404 : 409 });

  const query = new URL(request.url).searchParams;
  const min = Number(query.get("min"));
  const max = Number(query.get("max"));
  const scala =
    query.has("min") && query.has("max") && (VOTI_MINIMI as readonly number[]).includes(min) && (VOTI_MASSIMI as readonly number[]).includes(max)
      ? { min, max }
      : SCALA_VOTI_PREDEFINITA;

  const buffer = await excelRisultati(esito.risultati, scala, query.get("lingua") === "en" ? "en" : "it");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="risultati-verifica.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
