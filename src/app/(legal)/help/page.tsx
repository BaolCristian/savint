export default function HelpPage() {
  return (
    <article className="prose prose-slate dark:prose-invert max-w-none">
      <h1>Guida a SAVINT</h1>

      <p>
        <em>Versione 1.0.0 — aggiornato il 4 dicembre 2026</em>
      </p>

      <p>
        SAVINT è una piattaforma per la didattica con tre strumenti: i{" "}
        <strong>quiz dal vivo</strong>, che il docente avvia in classe e a cui
        gli studenti partecipano dai propri dispositivi; gli{" "}
        <strong>esercizi</strong>, che gli studenti svolgono da soli e il
        docente assegna come compito; le <strong>verifiche online</strong>, a
        tempo e corrette in automatico.
      </p>

      <hr />

      <h2>Per il docente</h2>

      <h3>Creare un quiz</h3>
      <ol>
        <li>Dalla <strong>Dashboard</strong>, clicca <strong>Nuovo Quiz</strong>.</li>
        <li>Inserisci il titolo e, opzionalmente, una descrizione e dei tag.</li>
        <li>
          Aggiungi le domande. Tipi disponibili:
          <ul>
            <li><strong>Scelta multipla</strong> — una o più risposte corrette</li>
            <li><strong>Vero / Falso</strong></li>
            <li><strong>Risposta aperta</strong> — lo studente scrive la risposta</li>
            <li><strong>Ordinamento</strong> — mettere gli elementi nell&apos;ordine corretto</li>
            <li><strong>Abbinamento</strong> — collegare coppie di elementi</li>
            <li><strong>Trova l&apos;errore</strong> — individuare le righe errate in un testo</li>
            <li><strong>Stima numerica</strong> — indovinare un valore numerico</li>
            <li><strong>Hotspot su immagine</strong> — cliccare il punto giusto su un&apos;immagine</li>
            <li><strong>Completamento codice</strong> — completare una riga di codice mancante</li>
          </ul>
        </li>
        <li>Per ogni domanda puoi impostare il <strong>tempo limite</strong> e i <strong>punti</strong>.</li>
        <li>Puoi abilitare la <strong>confidenza</strong>: dopo aver risposto, lo studente indica quanto è sicuro della risposta (influenza il punteggio).</li>
      </ol>

      <h3>Pubblicare un quiz</h3>
      <p>
        Usa l&apos;interruttore <strong>Pubblico/Privato</strong> nell&apos;editor del quiz.
        I quiz pubblici appaiono nella <strong>Libreria</strong> e possono essere
        giocati o duplicati da altri docenti.
      </p>

      <h3>Avviare una partita</h3>
      <ol>
        <li>Dalla dashboard, clicca <strong>Gioca</strong> sul quiz scelto.</li>
        <li>Viene generato un <strong>PIN</strong> a 6 cifre. Comunicalo agli studenti.</li>
        <li>Attendi che gli studenti si colleghino (li vedrai apparire nella lobby).</li>
        <li>Clicca <strong>Inizia Quiz</strong> — apparirà il countdown &quot;Pronti, Partenza, Via!&quot;.</li>
      </ol>

      <h3>Durante la partita</h3>
      <ul>
        <li>Le domande appaiono sulla lavagna (proiettore) e sui dispositivi degli studenti.</li>
        <li>Il <strong>timer</strong> conta alla rovescia. Negli ultimi 5 secondi si sente un tick e il timer diventa rosso.</li>
        <li>Puoi cliccare <strong>Avanti →</strong> per passare ai risultati senza aspettare il timer.</li>
        <li>Nella schermata dei risultati vedi la <strong>distribuzione delle risposte</strong> (istogramma) e la <strong>classifica</strong>.</li>
        <li>Le risposte corrette sono evidenziate in verde con ✓.</li>
        <li>Usa il bottone <strong>🔊/🔇</strong> per attivare/disattivare gli effetti sonori (vale anche per tutti gli studenti).</li>
      </ul>

      <h3>Fine partita</h3>
      <p>
        Dopo l&apos;ultima domanda, clicca <strong>Mostra podio</strong>.
        Appare la classifica finale con medaglie 🥇🥈🥉 e confetti.
      </p>

      <h3>Dopo la partita</h3>
      <p>
        In <strong>Sessioni</strong> trovi ogni partita giocata, con la
        classifica e il dettaglio domanda per domanda. La colonna{" "}
        <strong>Uscite dalla scheda</strong> dice quante volte e per quanto
        tempo ogni giocatore ha lasciato la pagina del quiz mentre una domanda
        era aperta. È un&apos;indicazione, non una prova: basta una notifica o
        un cambio di app per farla scattare. Durante il quiz puoi seguire le
        uscite dal vivo aprendo la pagina della sessione su un secondo
        computer. Se in sala d&apos;attesa accendi l&apos;opzione{" "}
        <strong>Risposte a schermo intero</strong>, vengono segnalati anche
        gli studenti che escono dallo schermo intero.
      </p>

      <h3>Importazione quiz</h3>
      <p>Puoi importare quiz da:</p>
      <ul>
        <li><strong>File Excel</strong> — usa il template scaricabile dalla dashboard</li>
        <li><strong>File .qlz</strong> — formato nativo SAVINT (esporta/importa tra docenti)</li>
        <li><strong>Moodle XML</strong> — importa quiz da Moodle</li>
      </ul>

      <hr />

      <h2>Esercizi, compiti e verifiche (docente)</h2>

      <p>
        Nel menu <strong>Esercizi</strong> trovi il catalogo degli esercizi di
        matematica, comprese le domande delle prove INVALSI. In molti esercizi
        i numeri cambiano a ogni tentativo e da studente a studente; la
        correzione è immediata.
      </p>

      <h3>Le classi</h3>
      <ol>
        <li>Apri <strong>Classi</strong> e spunta le classi che insegni: potrai assegnare compiti solo a queste.</li>
        <li>Se la scuola usa i gruppi di Google Workspace, le classi e gli iscritti arrivano da lì.</li>
        <li>Altrimenti usa <strong>Crea una nuova classe</strong>: ottieni un <strong>codice della classe</strong> da dare agli studenti, che lo inseriscono una sola volta.</li>
        <li>Con <strong>Misure PDP</strong>, accanto a ogni studente, imposti tempo supplementare, meno esercizi, calcolatrice e formulario: valgono in tutte le verifiche di quella classe.</li>
      </ol>

      <h3>Assegnare un compito</h3>
      <ol>
        <li>Clicca <strong>Nuovo compito</strong> e scegli la classe, con l&apos;eventuale data di apertura e di scadenza.</li>
        <li>
          Scegli da dove prendere gli esercizi. Puoi combinare più blocchi:
          <ul>
            <li><strong>da un argomento</strong> — indichi quanti prenderne, a caso;</li>
            <li><strong>da una raccolta</strong> — una tua cartella di esercizi;</li>
            <li><strong>scelti a mano</strong> — esattamente quelli che vuoi.</li>
          </ul>
        </li>
        <li>Controlla il <strong>riepilogo</strong> e l&apos;<strong>anteprima come la vedono i ragazzi</strong>, poi clicca <strong>Assegna</strong>.</li>
        <li>In <strong>Compiti</strong> vedi chi ha svolto il compito e con quali risultati, esercizio per esercizio.</li>
      </ol>
      <p>
        Un compito si può anche <strong>stampare</strong> su carta, in più
        versioni e con le soluzioni per il docente.
      </p>

      <h3>Preparare una verifica</h3>
      <ol>
        <li>In <strong>Nuovo compito</strong>, alla voce <strong>Che cosa prepari</strong>, scegli <strong>Verifica</strong>.</li>
        <li>Imposta la <strong>durata</strong> e l&apos;<strong>avvio</strong>: quando premi Avvia oppure a un orario.</li>
        <li>Scegli gli esercizi come per un compito e, per ogni blocco, i <strong>punti per esercizio</strong>.</li>
        <li>Se vuoi, carica un <strong>formulario</strong> e decidi chi può usare formulario e calcolatrice: nessuno, solo chi ha la misura PDP, tutti.</li>
        <li>
          Fai le due scelte sull&apos;estrazione:
          <ul>
            <li><strong>Quali esercizi riceve ogni studente</strong> — gli stessi per tutta la classe, oppure diversi per ognuno;</li>
            <li><strong>Numeri e ordine delle risposte</strong> — diversi per ogni studente (più difficile copiare) oppure uguali per tutti (una sola soluzione da correggere).</li>
          </ul>
        </li>
        <li>Clicca <strong>Crea la verifica</strong>.</li>
      </ol>

      <h3>Il giorno della verifica</h3>
      <ul>
        <li>Dalla pagina della verifica clicca <strong>Avvia</strong>: da quel momento gli studenti possono aprirla.</li>
        <li>Vedi chi è entrato e chi ha consegnato. Puoi dare minuti in più a tutti e <strong>chiudere</strong> la verifica prima del tempo.</li>
        <li>Alla fine la correzione è già fatta. Puoi <strong>modificare i punti</strong> di ogni studente, esercizio per esercizio.</li>
        <li>Gli studenti vedono il risultato solo quando clicchi <strong>Pubblica i risultati</strong>.</li>
      </ul>

      <hr />

      <h2>Per lo studente</h2>

      <h3>Partecipare a una partita</h3>
      <ol>
        <li>Vai su <strong>SAVINT</strong> dal browser del telefono o computer.</li>
        <li>Inserisci il <strong>PIN</strong> comunicato dal docente.</li>
        <li>Scegli un <strong>nome</strong> e un <strong>avatar</strong>.</li>
        <li>Clicca <strong>Entra</strong> e attendi l&apos;inizio del quiz.</li>
      </ol>

      <h3>Rispondere alle domande</h3>
      <ul>
        <li><strong>Scelta multipla</strong>: se c&apos;è una sola risposta corretta, basta toccarla. Se ce ne sono più di una, selezionale tutte e poi conferma.</li>
        <li><strong>Vero / Falso</strong>: tocca il pulsante corrispondente.</li>
        <li><strong>Risposta aperta</strong>: scrivi la risposta e premi Invio o il bottone Conferma.</li>
        <li><strong>Ordinamento</strong>: tocca un elemento per selezionarlo, poi tocca la posizione dove spostarlo. Puoi anche usare le frecce ▲▼.</li>
        <li><strong>Abbinamento</strong>: tocca un elemento a sinistra, poi il corrispondente a destra.</li>
        <li><strong>Stima numerica</strong>: inserisci il numero e premi Invio.</li>
        <li><strong>Hotspot</strong>: tocca il punto corretto sull&apos;immagine.</li>
        <li><strong>Completamento codice</strong>: scegli l&apos;opzione corretta o scrivi il codice mancante.</li>
      </ul>

      <h3>Punteggio</h3>
      <ul>
        <li>Rispondi <strong>velocemente e correttamente</strong> per ottenere più punti.</li>
        <li>Per le domande a scelta multipla con più risposte corrette, il punteggio è <strong>parziale</strong>: ogni risposta corretta dà punti, ogni risposta sbagliata toglie punti.</li>
        <li>Se è abilitata la <strong>confidenza</strong>, indicare alta sicurezza e rispondere correttamente dà un bonus; alta sicurezza con risposta sbagliata dà una penalità.</li>
      </ul>

      <h3>Compiti ed esercizi</h3>
      <ol>
        <li>Entra nell&apos;<strong>area studente</strong> con l&apos;account della scuola.</li>
        <li>La prima volta, se il docente ti ha dato un codice, apri <strong>Hai un codice classe?</strong> e inseriscilo.</li>
        <li>In <strong>I tuoi compiti</strong> trovi quelli assegnati, con la scadenza. In <strong>Esercizi liberi</strong> puoi allenarti quando vuoi.</li>
        <li>Dopo ogni risposta vedi subito se è giusta e come si risolve. Puoi ricominciare un esercizio: avrai numeri nuovi.</li>
      </ol>

      <h3>Verifiche</h3>
      <ul>
        <li>La verifica compare nel riquadro <strong>Verifiche</strong> della tua area. Quando il docente la avvia appare il pulsante <strong>Apri la verifica</strong>.</li>
        <li>Il tempo scorre da quando la verifica è avviata. Puoi passare da un esercizio all&apos;altro e cambiare le risposte finché non consegni.</li>
        <li>Il risultato lo vedi quando il docente lo pubblica.</li>
      </ul>

      <h3>Connessione</h3>
      <p>
        Se la connessione cade, il sistema tenta di riconnettersi automaticamente.
        Vedrai un banner giallo &quot;Riconnessione in corso...&quot;.
        Il tuo punteggio resta intatto per 2 minuti.
      </p>

      <hr />

      <h2>Informazioni</h2>
      <ul>
        <li><strong>Versione</strong>: 1.0.0</li>
        <li><strong>Autore</strong>: Cristian Virgili</li>
        <li><strong>Licenza</strong>: AGPL-3.0</li>
        <li><strong>Ultimo aggiornamento</strong>: 4 dicembre 2026</li>
      </ul>
    </article>
  );
}
