"use client";

import { useEffect, useRef, useState } from "react";
import { creaSocket } from "@/lib/socket/client";
import { applica, type EventoOsservatore, type MotivoUscita, type StatoOsservatore } from "@/lib/live-osservatore";

export type VoceRegistro = { at: number; nome: string; tipo: "uscita" | "rientro"; motivo?: MotivoUscita; durataMs?: number };

const MAX_VOCI = 30;
/** Finché la partita non è in memoria il server tace: si richiede ogni 5 s. */
const RIPROVA_MS = 5000;

/**
 * Osservatore in sola lettura della partita (secondo computer del docente).
 * Ogni fotografia sostituisce lo stato per intero; gli eventi lo aggiornano
 * con `applica` e le uscite/i rientri finiscono nel registro (solo in memoria).
 */
export function useOsservatore(
  sessionId: string,
  token: string,
): {
  stato: StatoOsservatore | null;
  collegato: boolean;
  finita: boolean;
  /** oraServer − Date.now() del browser, misurato all'ultima fotografia. */
  scartoMs: number;
  registro: VoceRegistro[];
} {
  const [stato, setStato] = useState<StatoOsservatore | null>(null);
  const [collegato, setCollegato] = useState(false);
  const [finita, setFinita] = useState(false);
  const [scartoMs, setScartoMs] = useState(0);
  const [registro, setRegistro] = useState<VoceRegistro[]>([]);
  const statoRef = useRef<StatoOsservatore | null>(null);
  const socketRef = useRef<ReturnType<typeof creaSocket> | null>(null);

  useEffect(() => {
    const socket = creaSocket();
    socketRef.current = socket;
    const osserva = () => socket.emit("osserva", { sessionId, token });
    // Torna in attesa: il server potrebbe non avere più la partita (riavvio,
    // fine per abbandono) e allora tace; la ripresa ogni 5 s la ritrova.
    const azzera = () => {
      statoRef.current = null;
      setStato(null);
    };
    let caduto = false;

    const suConnessione = () => {
      if (caduto) azzera();
      caduto = false;
      setCollegato(true);
      osserva();
    };
    const suDisconnessione = () => {
      caduto = true;
      setCollegato(false);
    };
    const suStato = (s: StatoOsservatore) => {
      statoRef.current = s;
      setStato(s);
      setScartoMs(s.oraServer - Date.now());
      setFinita(false);
    };
    const suEvento = (e: EventoOsservatore) => {
      const prima = statoRef.current;
      if (!prima) return;
      if (e.tipo === "uscita") {
        aggiungi({ at: e.at, nome: e.nome, tipo: "uscita", motivo: e.motivo });
      } else if (e.tipo === "rientro") {
        const da = prima.giocatori.find((g) => g.nome === e.nome)?.fuori?.da;
        aggiungi({
          at: e.at,
          nome: e.nome,
          tipo: "rientro",
          ...(da !== undefined && { durataMs: Math.max(0, e.at - da) }),
        });
      }
      const dopo = applica(prima, e);
      statoRef.current = dopo;
      setStato(dopo);
    };
    const suFine = () => {
      azzera();
      setFinita(true);
    };
    function aggiungi(v: VoceRegistro) {
      setRegistro((r) => [v, ...r].slice(0, MAX_VOCI));
    }

    socket.on("connect", suConnessione);
    socket.on("disconnect", suDisconnessione);
    socket.on("statoOsservatore", suStato);
    socket.on("eventoOsservatore", suEvento);
    socket.on("fineOsservazione", suFine);

    return () => {
      socket.off("connect", suConnessione);
      socket.off("disconnect", suDisconnessione);
      socket.off("statoOsservatore", suStato);
      socket.off("eventoOsservatore", suEvento);
      socket.off("fineOsservazione", suFine);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [sessionId, token]);

  const inAttesa = stato === null;
  useEffect(() => {
    if (!inAttesa) return;
    const id = setInterval(() => {
      const socket = socketRef.current;
      if (socket?.connected) socket.emit("osserva", { sessionId, token });
    }, RIPROVA_MS);
    return () => clearInterval(id);
  }, [inAttesa, sessionId, token]);

  return { stato, collegato, finita, scartoMs, registro };
}
