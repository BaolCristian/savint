import { isHubMode } from "@/lib/config/savint-mode";

export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const hub = isHubMode();
  // Installazione dimostrativa (login senza password): non è per classi vere.
  const demo = !hub && process.env.DEMO_MODE === "true";
  return (
    <article className="prose prose-slate dark:prose-invert max-w-none">
      <h1>Informativa sulla privacy</h1>

      <p>
        <em>Ultimo aggiornamento: dicembre 2026</em>
      </p>

      <h2>Chi tratta i dati</h2>
      {hub ? (
        <p>
          Questo sito è l&apos;archivio pubblico dei quiz di SAVINT. Il titolare
          del trattamento è chi lo gestisce, Cristian Virgili. Ogni scuola che
          installa SAVINT sui propri server è titolare, in modo indipendente,
          dei dati della propria installazione: per quelli vale
          l&apos;informativa della scuola.
        </p>
      ) : demo ? (
        <p>
          Questa è un&apos;<strong>installazione dimostrativa</strong> di
          SAVINT, gestita da Cristian Virgili per far provare il sistema. Non è
          destinata al lavoro con classi vere: <strong>non inserire dati reali
          di studenti</strong>. Quello che scrivi qui può essere visto da altri
          visitatori e cancellato in qualsiasi momento. Per usare SAVINT con le
          tue classi serve l&apos;installazione della tua scuola.
        </p>
      ) : (
        <p>
          Questa è l&apos;installazione di SAVINT di una scuola. Il titolare del
          trattamento è la scuola che la gestisce: i dati restano sui suoi
          server e non vengono trasmessi a chi sviluppa SAVINT. Per ogni
          richiesta rivolgiti alla scuola o al suo responsabile della
          protezione dei dati.
        </p>
      )}

      <h2>Dati raccolti</h2>

      {hub ? (
        <>
          <h3>Account</h3>
          <p>
            Per cercare e provare i quiz non serve un account. Se ti registri
            conserviamo:
          </p>
          <ul>
            <li>nome e indirizzo email;</li>
            <li>la password, in forma cifrata e non leggibile, oppure il collegamento all&apos;account Google usato per accedere;</li>
            <li>la scuola di appartenenza, se la indichi;</li>
            <li>i quiz che pubblichi, che sono visibili a tutti insieme al tuo nome.</li>
          </ul>
        </>
      ) : (
        <>
          <h3>Account</h3>
          <p>Quando accedi con l&apos;account Google della scuola conserviamo:</p>
          <ul>
            <li>nome e cognome;</li>
            <li>indirizzo email;</li>
            <li>immagine del profilo Google;</li>
            <li>il ruolo (docente o studente) e le classi di appartenenza, lette dai gruppi Google della scuola o dal codice classe inserito.</li>
          </ul>

          <h3>Quiz dal vivo</h3>
          <p>Chi partecipa a un quiz con il PIN non deve accedere. Conserviamo:</p>
          <ul>
            <li>il nome scelto per la partita;</li>
            <li>le risposte date, il tempo di risposta e il punteggio;</li>
            <li>
              quante volte e per quanto tempo la pagina del quiz è stata
              lasciata mentre una domanda era aperta. Il dato è visibile solo
              al docente che ha avviato la partita.
            </li>
          </ul>

          <h3>Esercizi, compiti e verifiche</h3>
          <ul>
            <li>le risposte date dagli studenti, i punteggi e i momenti di inizio e di consegna;</li>
            <li>i punteggi modificati dal docente in correzione;</li>
            <li>
              le <strong>misure PDP</strong> che il docente imposta per uno
              studente: tempo supplementare, meno esercizi, uso di calcolatrice
              e formulario. Sono visibili solo ai docenti della classe e
              all&apos;amministratore dell&apos;installazione.
            </li>
          </ul>
        </>
      )}

      <h2>Finalità del trattamento</h2>
      <p>I dati sono utilizzati esclusivamente per:</p>
      <ul>
        <li>consentire l&apos;accesso alla piattaforma;</li>
        <li>attribuire la paternità dei quiz pubblicati;</li>
        {!hub && <li>svolgere l&apos;attività didattica: partite, compiti, verifiche e la loro valutazione;</li>}
        {!hub && <li>applicare agli studenti le misure previste dal loro piano didattico.</li>}
      </ul>
      <p>
        Non usiamo i dati per pubblicità o profilazione e non li cediamo a
        terzi.
      </p>

      <h2>Cookie e memoria del browser</h2>
      <p>
        Il sito usa solo cookie tecnici, necessari al funzionamento: quello che
        ti mantiene collegato dopo l&apos;accesso e quello che ricorda la lingua
        scelta. Nella memoria del browser restano inoltre il tema chiaro o
        scuro{hub ? "" : " e i dati della partita o della verifica in corso, per riprenderla se la pagina si ricarica"}.
      </p>
      <p>
        Non ci sono cookie di profilazione né strumenti di statistica di terze
        parti: per questo non viene chiesto alcun consenso ai cookie.
      </p>

      <h2>Servizi esterni</h2>
      <ul>
        <li>
          <strong>Google</strong>: se accedi con Google, l&apos;autenticazione
          avviene sui server di Google, secondo la sua informativa.
        </li>
        {hub && (
          <li>
            <strong>Posta elettronica</strong>: usiamo il tuo indirizzo per i
            messaggi di servizio, come la verifica dell&apos;email e il
            ripristino della password.
          </li>
        )}
      </ul>

      <h2>Conservazione dei dati</h2>
      <p>
        I dati vengono conservati per tutta la durata dell&apos;utilizzo della piattaforma.
        Puoi richiedere la cancellazione del tuo account e dei dati associati
        contattando {hub || demo ? "il gestore del sito" : "la scuola"}.
      </p>

      <h2>Diritti dell&apos;utente</h2>
      <p>Hai il diritto di:</p>
      <ul>
        <li>Accedere ai tuoi dati personali</li>
        <li>Richiedere la rettifica dei dati inesatti</li>
        <li>Richiedere la cancellazione dei tuoi dati</li>
        <li>Opporti al trattamento dei dati</li>
      </ul>

      <p>
        <strong>Nota:</strong> Questa informativa è un documento preliminare.
        Si consiglia di farla revisionare da un professionista legale prima
        dell&apos;utilizzo in produzione.
      </p>
    </article>
  );
}
