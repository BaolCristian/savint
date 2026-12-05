import { redirect } from "next/navigation";

// Le verifiche non hanno un elenco a parte: stanno in «Compiti e
// verifiche», con il filtro sulle verifiche. Chi scrive questo indirizzo (o
// lo ricava togliendo l'id da quello di una verifica) arriva lì, non a un 404.
export default function Page() {
  redirect("/dashboard/esercizi/compiti?tipo=verifiche");
}
