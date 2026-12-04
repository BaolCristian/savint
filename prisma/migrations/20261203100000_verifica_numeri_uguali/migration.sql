-- Modalità verifica: se i numeri variabili degli esercizi sono uguali per
-- tutti gli studenti (un seme comune per versione) o diversi per ciascuno.
-- Default false: ogni verifica già creata resta com'era, un seme per studente.
ALTER TABLE "Verifica" ADD COLUMN "numeriUguali" BOOLEAN NOT NULL DEFAULT false;
