-- Modalità verifica: in quale esercizio si trovava lo studente quando è
-- uscito dalla prova (o è rientrato), come posizione (da 0) nel layout pieno
-- della verifica. Facoltativa: gli eventi già registrati restano senza.
ALTER TABLE "EventoVerifica" ADD COLUMN "posizione" INTEGER;
