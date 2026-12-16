"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ANSWER_TILES, CONFETTI_COLORS, GAME, PODIUM_TIMELINE } from "@/lib/game-theme";
import { useSocket } from "@/lib/socket/client";
import { usePresenza } from "./usa-presenza";
import { useSchermoIntero } from "./usa-schermo-intero";
import { useSorveglianza } from "@/components/esercizi/verifica/usa-sorveglianza";
import { fetchCustomEmoticons, buildCategories, randomEmoji, isCustomAvatar } from "@/lib/emoji-avatars";
import { useSearchParams } from "next/navigation";
import { withBasePath } from "@/lib/base-path";
import { playCorrect, playWrong, playTick, playTimeUp, setMuted } from "@/lib/sounds";
import { UserX, Pencil, Maximize } from "lucide-react";
import { TimerRing } from "@/components/live/timer-ring";
import { SiteFooter } from "@/components/site-footer";
import type {
  AnswerValue,
  MatchingOptions,
  MultipleChoiceOptions,
  OpenAnswerOptions,
  OrderingOptions,
  QuestionOptions,
  SpotErrorOptions,
  NumericEstimationOptions,
  ImageHotspotOptions,
  CodeCompletionOptions,
  PointsBreakdown,
} from "@/types";
import type { QuestionType } from "@prisma/client";
import type { MotivoUscita } from "@/lib/live-osservatore";
// Solo il tipo: prova-verifica.ts legge il database e non entra nel bundle.
import type { EventoInput } from "@/lib/esercizi/prova-verifica";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type Phase = "join" | "waiting" | "countdown" | "question" | "feedback" | "podium" | "kicked" | "cancelled";

interface QuestionData {
  questionIndex: number;
  totalQuestions: number;
  question: {
    text: string;
    type: QuestionType;
    options: QuestionOptions;
    timeLimit: number;
    points: number;
    mediaUrl: string | null;
  };
  /** Seconds really left when coming back mid-question */
  remainingSeconds?: number;
}

interface FeedbackData {
  isCorrect: boolean;
  score: number;
  totalScore: number;
  classCorrectPercent: number;
  /** How the points were earned: correctness, speed, confidence */
  breakdown?: PointsBreakdown;
}

interface PlayerStatsData {
  position: number;
  totalPlayers: number;
  responseTimeMs: number;
  correctCount: number;
  totalAnswered: number;
  streak: number;
  /** Overall position, only when the board shows the overall standings */
  overallPosition?: number;
}

interface PodiumData {
  podium: { playerName: string; score: number; position: number; playerAvatar?: string }[];
  fullResults: { playerName: string; score: number; playerAvatar?: string }[];
}

/* ------------------------------------------------------------------ */
/*  Confetti                                                           */
/* ------------------------------------------------------------------ */

function Confetti() {
  const shapes = ["circle", "rect", "star"] as const;
  const pieces = Array.from({ length: 60 }, (_, i) => ({
    left: `${Math.random() * 100}%`,
    delay: `${Math.random() * 1}s`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 6 + Math.random() * 10,
    shape: shapes[i % shapes.length],
    duration: `${2 + Math.random() * 1.5}s`,
  }));
  return (
    <div className="confetti-container">
      {pieces.map((p, i) => (
        <div
          key={i}
          className="confetti-piece-v2"
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
            backgroundColor: p.shape !== "star" ? p.color : "transparent",
            width: p.size,
            height: p.shape === "rect" ? p.size * 0.4 : p.size,
            borderRadius: p.shape === "circle" ? "50%" : p.shape === "rect" ? "2px" : "0",
            ...(p.shape === "star" ? {
              borderLeft: `${p.size / 2}px solid transparent`,
              borderRight: `${p.size / 2}px solid transparent`,
              borderBottom: `${p.size}px solid ${p.color}`,
              backgroundColor: "transparent",
              width: 0,
              height: 0,
            } : {}),
          }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Countdown "Pronti, Partenza, Via!"                                 */
/* ------------------------------------------------------------------ */

function PlayerCountdownScreen({ onComplete }: { onComplete: () => void }) {
  const t = useTranslations("live");
  const [step, setStep] = useState(0);

  const words = [t("ready"), t("set"), t("go")];
  const colors = [
    "from-amber-500 to-orange-600",
    "from-orange-500 to-red-600",
    "from-green-500 to-emerald-600",
  ];

  useEffect(() => {
    if (step < 2) {
      const timer = setTimeout(() => setStep((s) => s + 1), 1000);
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(onComplete, 800);
      return () => clearTimeout(timer);
    }
  }, [step, onComplete]);

  useEffect(() => {
    playTick();
  }, [step]);

  return (
    <div className={`min-h-dvh bg-gradient-to-br ${colors[step]} flex items-center justify-center transition-all duration-300`}>
      <div key={step} className="text-5xl sm:text-7xl lg:text-9xl font-black text-white animate-zoom-in-bounce drop-shadow-2xl">
        {words[step]}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Saved identity (one player per browser)                            */
/* ------------------------------------------------------------------ */

/**
 * The player's identity for the current game, kept in localStorage so every
 * tab of the browser is the same player: a reload or a second tab rejoins
 * instead of entering with another name. The token proves the identity to
 * the server (rejoin / reclaim the name).
 */
const SAVED_KEY = "savint-session";
interface SavedSession {
  sessionId: string;
  playerName: string;
  playerToken?: string;
  pin?: string;
}
function readSaved(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return raw ? (JSON.parse(raw) as SavedSession) : null;
  } catch {
    return null;
  }
}
function writeSaved(saved: SavedSession) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  } catch {
    // storage blocked: the game still works, only rejoin won't
  }
}
function clearSaved() {
  try {
    localStorage.removeItem(SAVED_KEY);
    sessionStorage.removeItem(SAVED_KEY); // left by older versions
  } catch {
    // ignore
  }
}

/** Server errors meaning the saved identity is no longer usable */
const STALE_SESSION_ERRORS = new Set([
  "Session not found or expired",
  "This session has already ended",
  "Invalid PIN",
  "nicknameKicked",
]);

/* ------------------------------------------------------------------ */
/*  Avatar picker                                                      */
/* ------------------------------------------------------------------ */

function AvatarPicker({
  categories,
  category,
  onCategory,
  selected,
  onSelect,
}: {
  categories: { name: string; emojis: string[] }[];
  category: number;
  onCategory: (i: number) => void;
  selected: string;
  onSelect: (avatar: string) => void;
}) {
  const emojis = categories[category]?.emojis ?? [];
  return (
    <>
      {/* Category tabs */}
      <div className="flex gap-1.5 mb-2.5">
        {categories.map((cat, i) => (
          <button
            key={cat.name}
            type="button"
            onClick={() => onCategory(i)}
            className={`flex-1 px-1 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              category === i
                ? "bg-brand-blue text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Emoji grid */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2 max-h-28 sm:max-h-48 overflow-y-auto p-1.5 sm:p-2 bg-white rounded-xl border border-slate-200">
        {emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            aria-label={`Avatar ${emoji}`}
            aria-pressed={selected === emoji}
            className={`p-2 rounded-xl cursor-pointer transition-all flex items-center justify-center ${
              isCustomAvatar(emoji) ? "w-full aspect-square" : "text-2xl sm:text-3xl"
            } ${
              selected === emoji
                ? "bg-brand-blue-50 ring-2 ring-brand-blue scale-110 shadow-sm"
                : "hover:bg-slate-50 hover:shadow-sm"
            }`}
          >
            {isCustomAvatar(emoji) ? (
              <img src={withBasePath(emoji)} alt="avatar" className="w-10 h-10 sm:w-12 sm:h-12 object-contain" />
            ) : (
              emoji
            )}
          </button>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Avatar renderer                                                    */
/* ------------------------------------------------------------------ */

function AvatarDisplay({ avatar, className }: { avatar: string; className?: string }) {
  if (isCustomAvatar(avatar)) {
    return <img src={withBasePath(avatar)} alt="avatar" className={`object-contain inline-block ${className ?? ""}`} />;
  }
  return <span className={className}>{avatar}</span>;
}

/* ------------------------------------------------------------------ */
/*  PlayerView                                                         */
/* ------------------------------------------------------------------ */

/** Il motivo dell'uscita, dalla sorveglianza degli esercizi a quello di `ps` */
const MOTIVO_PS: Record<NonNullable<EventoInput["motivo"]>, MotivoUscita> = {
  SCHERMO_INTERO: "schermo",
  SCHEDA: "scheda",
  FOCUS: "focus",
};

/**
 * La sorveglianza degli esercizi per UNA domanda: non disegna niente. Va
 * montata con `key` = indice della domanda, così riparte da capo a ogni
 * domanda anche quando la fase resta "question" (chi non risponde non
 * riceve il riscontro e passa dritto alla domanda dopo): un episodio
 * rimasto aperto non nasconde le uscite delle domande seguenti.
 */
function SorveglianzaDomanda({ attiva, onEvento }: { attiva: boolean; onEvento: (e: EventoInput) => void }) {
  useSorveglianza({ attiva, scartoMs: 0, onEvento });
  return null;
}

interface PlayerViewProps {
  testMode?: boolean;
  testPin?: string;
  testPlayerName?: string;
}

export function PlayerView({ testMode, testPin, testPlayerName }: PlayerViewProps = {}) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const { socket, connected, reconnecting } = useSocket();
  const searchParams = useSearchParams();

  const [phase, setPhase] = useState<Phase>(testMode ? "waiting" : "join");
  const [pin, setPin] = useState(() => (testMode ? testPin ?? "" : searchParams.get("pin") ?? ""));
  const [name, setName] = useState(testMode ? testPlayerName ?? "" : "");
  const [error, setError] = useState<string | null>(null);
  const [questionData, setQuestionData] = useState<QuestionData | null>(null);
  const [feedback, setFeedback] = useState<FeedbackData | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerStatsData | null>(null);
  const [podium, setPodium] = useState<PodiumData | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [awaitingConfidence, setAwaitingConfidence] = useState(false);
  /** False while the teacher's screen is still revealing the podium */
  const [podiumRevealed, setPodiumRevealed] = useState(true);
  /** True once the first question has started: the name is then fixed */
  const [gameStarted, setGameStarted] = useState(false);
  /** Opzione del docente «risposte a schermo intero» per questa partita */
  const [schermoIntero, setSchermoIntero] = useState(false);
  /** Ogni (ri)annuncio del server con l'opzione accesa: si ridice `sf` */
  const [annuncioSchermo, setAnnuncioSchermo] = useState(0);
  /** Il browser ha rifiutato lo schermo intero a un clic: sorvegliato come
   * un dispositivo che non ce l'ha, finché non ci entra davvero */
  const [schermoRifiutato, setSchermoRifiutato] = useState(false);
  /** Edit panel in the waiting room: draft name and picture */
  const [editing, setEditing] = useState(false);
  const [draftAvatar, setDraftAvatar] = useState("");
  /** Name actually sent to the server (trimmed) on the last join */
  const joinedNameRef = useRef("");

  const [renameInput, setRenameInput] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const [avatar, setAvatar] = useState("");
  const [avatarCategory, setAvatarCategory] = useState(0);
  const [emojiCategories, setEmojiCategories] = useState(buildCategories([]));

  // Load custom emoticons and pick a random avatar on mount
  useEffect(() => {
    fetchCustomEmoticons().then((custom) => {
      const cats = buildCategories(custom);
      setEmojiCategories(cats);
      const allEmojis = cats.flatMap((c) => c.emojis);
      setAvatar((prev) => prev || randomEmoji(allEmojis));
    });
  }, []);

  const questionStartTime = useRef<number>(0);

  /* ---------- auto-rejoin on reconnect ---------- */

  useEffect(() => {
    if (!socket || !connected) return;
    if (testMode) return; // skip auto-rejoin in test mode
    // On (re)connect, try to rejoin if we have saved session info
    const saved = readSaved();
    if (!saved) return;

    if (saved.sessionId && saved.playerName) {
      setName(saved.playerName);
      if (saved.pin) setPin(saved.pin);
      joinedNameRef.current = saved.playerName;
      socket.emit("rejoinSession", {
        sessionId: saved.sessionId,
        playerName: saved.playerName,
        playerToken: saved.playerToken,
      });
    } else {
      clearSaved();
    }
  }, [socket, connected]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- auto-join in test mode ---------- */

  const testJoinedRef = useRef(false);
  useEffect(() => {
    if (!testMode || !socket || !connected) return;
    if (testJoinedRef.current) return;
    if (!testPin || !testPlayerName) return;
    testJoinedRef.current = true;
    socket.emit("joinSession", { pin: testPin, playerName: testPlayerName });
  }, [testMode, socket, connected, testPin, testPlayerName]);

  /* ---------- socket listeners ---------- */

  useEffect(() => {
    if (!socket) return;

    const onSessionError = (data: { message: string }) => {
      // Rename-specific errors: show inline in the rename UI, keep session
      if (data.message === "nameAlreadyTaken" || data.message === "renameAfterStart" || data.message === "invalidName") {
        setRenameError(t(data.message));
        return;
      }
      // Rename onto a name the teacher removed: the player is still in the
      // game, so the reason goes in the rename panel and the identity stays
      if (data.message === "nameRemoved") {
        setRenameError(t("nicknameKicked"));
        return;
      }
      // If rejoin failed, forget the saved identity and stay on join screen
      if (STALE_SESSION_ERRORS.has(data.message)) clearSaved();
      if (data.message === "nicknameKicked") {
        setError(t("nicknameKicked"));
      } else {
        setError(data.message);
      }
    };

    const onRenameSuccess = (data: { newName: string }) => {
      setName(data.newName);
      setEditing(false);
      setRenameInput("");
      setRenameError(null);
      joinedNameRef.current = data.newName;
      // Update saved identity to use the new name for reconnection
      const saved = readSaved();
      if (saved) writeSaved({ ...saved, playerName: data.newName });
    };

    const onKicked = () => {
      clearSaved();
      setPhase("kicked");
    };

    // gameState is sent only to the socket that just joined, and only when
    // the server accepted it: that is the signal to leave the join form.
    // (Matching playerJoined by name missed a name with a trailing space —
    // the server stores it trimmed — and a retry, which the server announces
    // as playerReconnected.)
    const onGameState = (data: { sessionId: string; status?: string; playerToken?: string; schermoIntero?: boolean }) => {
      const joinedName = joinedNameRef.current || name;
      // Save identity for reconnection (not in the teacher's test panel)
      if (!testMode && data.sessionId && joinedName) {
        writeSaved({
          sessionId: data.sessionId,
          playerName: joinedName,
          playerToken: data.playerToken,
          pin,
        });
      }
      // Set both ways: a new game entered from the same page (after
      // "play again") starts in its waiting room, where the name is free.
      setGameStarted(data.status === "IN_PROGRESS");
      setSchermoIntero(data.schermoIntero === true);
      // Anche dopo un riavvio del server, che non sa più chi non può
      if (data.schermoIntero === true) setAnnuncioSchermo((n) => n + 1);
      setError(null);
      setPhase((p) => (p === "join" ? "waiting" : p));
    };

    const onRejoinSuccess = (data: {
      totalScore: number;
      currentQuestion?: number;
      totalQuestions: number;
      phase: "waiting" | "question" | "feedback";
      playerAvatar?: string;
      schermoIntero?: boolean;
    }) => {
      setError(null);
      setSchermoIntero(data.schermoIntero === true);
      if (data.schermoIntero === true) setAnnuncioSchermo((n) => n + 1);
      // A reloaded page picked a new random picture: put back the real one
      if (data.playerAvatar) setAvatar(data.playerAvatar);
      if (data.currentQuestion !== undefined) setGameStarted(true);
      if (data.phase === "question" || data.phase === "feedback") {
        // Player is back mid-game — show waiting for next question
        setPhase("waiting");
      } else {
        setPhase("waiting");
      }
    };

    const onQuestionStart = (data: QuestionData) => {
      setGameStarted(true);
      setQuestionData(data);
      setTimeLeft(data.remainingSeconds ?? data.question.timeLimit);
      setSubmitted(false);
      setPlayerStats(null);
      questionStartTime.current = Date.now();
      setPhase("question");
    };

    // Answer stored: stay on the question screen ("answer sent, wait")
    // and, if enabled, ask how sure the player is. The outcome comes later.
    const onAnswerReceived = (data: { confidenceEnabled: boolean }) => {
      setSubmitted(true);
      setAwaitingConfidence(data.confidenceEnabled);
    };

    // Outcome revealed by the host
    const onAnswerFeedback = (data: FeedbackData) => {
      setFeedback(data);
      setAwaitingConfidence(false);
      setPhase("feedback");
    };

    const onGameOver = (data: PodiumData) => {
      setPodium(data);
      // Keep the suspense on the phone until the teacher's screen reveals the winner
      setPodiumRevealed(false);
      setTimeout(() => setPodiumRevealed(true), PODIUM_TIMELINE.first);
      setPhase("podium");
      clearSaved();
    };

    const onGameCancelled = () => {
      clearSaved();
      setPhase("cancelled");
    };

    const onPlayerStats = (data: PlayerStatsData) => {
      setPlayerStats(data);
    };

    const onMuteChanged = ({ muted }: { muted: boolean }) => {
      setMuted(muted);
    };

    // Il docente accende o spegne l'opzione in sala d'attesa
    const onSchermoIntero = ({ on }: { on: boolean }) => {
      setSchermoIntero(on === true);
    };

    socket.on("sessionError", onSessionError);
    socket.on("renameSuccess", onRenameSuccess);
    socket.on("kicked", onKicked);
    socket.on("gameState", onGameState);
    socket.on("rejoinSuccess", onRejoinSuccess);
    socket.on("questionStart", onQuestionStart);
    socket.on("answerReceived", onAnswerReceived);
    socket.on("answerFeedback", onAnswerFeedback);
    socket.on("playerStats", onPlayerStats);
    socket.on("gameCancelled", onGameCancelled);
    socket.on("gameOver", onGameOver);
    socket.on("muteChanged", onMuteChanged);
    socket.on("schermoIntero", onSchermoIntero);

    return () => {
      socket.off("sessionError", onSessionError);
      socket.off("renameSuccess", onRenameSuccess);
      socket.off("kicked", onKicked);
      socket.off("gameState", onGameState);
      socket.off("rejoinSuccess", onRejoinSuccess);
      socket.off("questionStart", onQuestionStart);
      socket.off("answerReceived", onAnswerReceived);
      socket.off("answerFeedback", onAnswerFeedback);
      socket.off("playerStats", onPlayerStats);
      socket.off("gameCancelled", onGameCancelled);
      socket.off("gameOver", onGameOver);
      socket.off("muteChanged", onMuteChanged);
      socket.off("schermoIntero", onSchermoIntero);
    };
  }, [socket, name, pin, testMode]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- countdown timer ---------- */

  useEffect(() => {
    if (phase !== "question" || !questionData) return;
    if (timeLeft <= 0) return;

    const id = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(id);
          playTimeUp();
          return 0;
        }
        if (t <= 6) playTick(); // tick for last 5 seconds (t-1 will be <=5)
        return t - 1;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [phase, questionData, timeLeft]);

  /* ---------- sound + vibrate on feedback ---------- */

  const soundPlayedRef = useRef(false);

  useEffect(() => {
    // Reset sound flag when new feedback arrives
    if (phase === "feedback" && feedback) {
      soundPlayedRef.current = false;
    }
  }, [phase, feedback]);

  // Play sound when the outcome is revealed
  useEffect(() => {
    if (!feedback || soundPlayedRef.current) return;

    if (phase === "feedback") {
      soundPlayedRef.current = true;
      if (feedback.isCorrect) {
        playCorrect();
      } else {
        playWrong();
        navigator.vibrate?.(200);
      }
    }
  }, [phase, feedback]);

  /* ---------- submit handler ---------- */

  const handleSubmit = useCallback(
    (value: AnswerValue) => {
      if (!socket || submitted || timeLeft <= 0) return;
      socket.emit("submitAnswer", { value });
      setSubmitted(true);
    },
    [socket, submitted, timeLeft],
  );

  /* ---------- join handler ---------- */

  const handleJoin = () => {
    if (!socket || !connected) return;
    if (!pin || !/^\d{5,8}$/.test(pin)) {
      setError(t("enterPin"));
      return;
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError(t("invalidName"));
      return;
    }
    // One player per browser: already in this game under another name
    const saved = testMode ? null : readSaved();
    if (saved && saved.pin === pin && saved.playerName !== trimmedName) {
      setError(t("alreadyJoinedAs", { name: saved.playerName }));
      return;
    }
    setError(null);
    joinedNameRef.current = trimmedName;
    setName(trimmedName);
    socket.emit("joinSession", {
      pin,
      playerName: trimmedName,
      playerAvatar: avatar,
      playerToken: saved?.playerName === trimmedName ? saved.playerToken : undefined,
    });
  };

  /* ---------- leave handler ---------- */
  const handleLeave = useCallback(() => {
    if (!confirm(t("leaveConfirm"))) return;
    socket?.emit("leaveSession");
    clearSaved();
    setPhase("join");
    setGameStarted(false);
    setSchermoIntero(false);
    setPin("");
    setName("");
    setQuestionData(null);
    setFeedback(null);
    setPlayerStats(null);
    setPodium(null);
  }, [socket, t]);

  /* ---------- schermo intero (opzione del docente) ---------- */

  // Nella modalità di prova del docente l'opzione non vale
  const conSchermoIntero = schermoIntero && !testMode;
  const schermo = useSchermoIntero();

  // Il server sa se questo browser può andare a schermo intero: detto quando
  // l'opzione si accende (di nuovo, se la si riaccende) e a ogni gameState o
  // rejoinSuccess che la annuncia accesa (un server riavviato l'ha scordato)
  useEffect(() => {
    if (conSchermoIntero) socket?.emit("sf", { ok: schermo.supportato && !schermoRifiutato });
  }, [conSchermoIntero, annuncioSchermo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Un clic chiede lo schermo intero, una volta sola. Se il browser rifiuta
  // (browser gestiti, webview, criteri della scuola) non si blocca lo
  // studente: niente sovrapposizione, il docente vede «senza schermo
  // intero» e da qui in poi valgono scheda e focus, come senza l'API.
  const chiediSchermo = async () => {
    if (await schermo.entra()) return;
    setSchermoRifiutato(true);
    socket?.emit("sf", { ok: false });
    // L'uscita aperta a inizio domanda per lo schermo mancato si chiude:
    // lo studente è qui, ha appena cliccato
    if (phase === "question") socket?.emit("ps", { on: true });
  };

  // Se poi ci entra davvero, tutto torna come per gli altri
  useEffect(() => {
    if (!schermoRifiutato) return;
    const suSchermo = () => {
      if (document.fullscreenElement == null) return;
      setSchermoRifiutato(false);
      if (conSchermoIntero) socket?.emit("sf", { ok: true });
    };
    document.addEventListener("fullscreenchange", suSchermo);
    return () => document.removeEventListener("fullscreenchange", suSchermo);
  }, [schermoRifiutato, conSchermoIntero, socket]);

  // Al podio e fuori dalla partita si lascia lo schermo intero, ma solo se
  // l'opzione era accesa in questa partita: spenta, tutto come prima
  const opzioneUsataRef = useRef(false);
  useEffect(() => {
    if (conSchermoIntero) opzioneUsataRef.current = true;
  }, [conSchermoIntero]);
  const finePartita = phase === "podium" || phase === "join" || phase === "cancelled" || phase === "kicked";
  useEffect(() => {
    if (!finePartita || !opzioneUsataRef.current) return;
    opzioneUsataRef.current = false;
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } catch {
      // Niente schermo intero da lasciare.
    }
  }, [finePartita]);

  // Opzione spenta (o schermo intero rifiutato dal browser): la presenza come
  // sempre; accesa: la sorveglianza degli esercizi (`SorveglianzaDomanda`,
  // nella schermata della domanda), che sa anche dello schermo intero. Una
  // sola delle due è attiva.
  const sorveglianzaSchermo = conSchermoIntero && !schermoRifiutato;
  usePresenza(
    phase === "question" && !testMode && !sorveglianzaSchermo,
    (on) => socket?.emit("ps", { on }),
    questionData?.questionIndex,
  );
  // Il server data l'uscita a quando riceve `ps`, non all'`at` dell'evento:
  // un'uscita per FOCUS (vista dopo i 2 s di tolleranza) risulta così circa
  // 2 s più corta che nella verifica.
  const inviaEvento = (e: EventoInput) => {
    if (e.tipo === "RIENTRO") socket?.emit("ps", { on: true });
    else socket?.emit("ps", { on: false, m: e.motivo ? MOTIVO_PS[e.motivo] : undefined });
  };

  // Partita avviata: oltre la sala d'attesa, prima del podio
  const inPartita =
    phase === "countdown" || phase === "question" || phase === "feedback" || (phase === "waiting" && gameStarted);
  // Solo lo schermo intero mancato la mostra: scheda o focus persi no
  const fuoriDalloSchermo = sorveglianzaSchermo && inPartita && schermo.supportato && !schermo.attivo ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="fuori-titolo" className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-xl">
        <Maximize aria-hidden="true" className="mx-auto size-10 text-brand-orange-text" />
        <h2 id="fuori-titolo" className="text-xl font-bold">{t("fullscreenOutTitle")}</h2>
        <p className="text-base text-foreground/85">{t("fullscreenOutBody")}</p>
        <button type="button" className="h-12 w-full rounded-xl text-base font-bold bg-brand-blue-strong text-white hover:bg-brand-blue-strong/90" onClick={() => void chiediSchermo()}>
          {t("fullscreenBack")}
        </button>
      </div>
    </div>
  ) : null;

  /* ---------- render phases ---------- */

  if (phase === "join") {
    const isFormValid = pin.length >= 5 && name.trim().length >= 2;

    return (
      <div className="flex min-h-dvh flex-col bg-gradient-to-br from-brand-blue-50 via-background to-brand-magenta-50 px-5 sm:px-8 py-3 sm:py-10 overflow-y-auto">
        <div className="w-full max-w-md mx-auto flex flex-col gap-3 sm:gap-8 flex-1">
          {/* Header */}
          <div className="flex items-center gap-3 sm:flex-col sm:text-center">
            <img src={withBasePath("/logo_savint.png")} alt="SAVINT" className="w-12 h-12 sm:w-32 sm:h-32 object-contain shrink-0" />
            <p className="text-xs sm:text-base text-slate-500 leading-snug">
              {t("joinInstruction")}
            </p>
          </div>

          {/* Game PIN */}
          <div>
            <label htmlFor="pin-input" className="block text-sm font-semibold text-slate-700 mb-1.5">
              {t("pinLabel")}
            </label>
            <input
              id="pin-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              autoFocus
              placeholder={t("pinPlaceholder")}
              value={pin}
              onChange={(e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 8)); setError(null); }}
              className="h-11 sm:h-16 w-full bg-white border-2 border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl text-center text-xl sm:text-3xl font-bold tracking-[0.25em] px-4 focus:outline-none focus:border-brand-blue focus:ring-4 focus:ring-brand-blue/20 transition-all"
            />
          </div>

          {/* Nickname */}
          <div>
            <label htmlFor="name-input" className="block text-sm font-semibold text-slate-700 mb-1.5">
              {t("yourName")}
            </label>
            <input
              id="name-input"
              type="text"
              maxLength={24}
              placeholder={t("namePlaceholder")}
              value={name}
              onChange={(e) => { setName(e.target.value); setError(null); }}
              className="h-10 sm:h-14 w-full bg-white border-2 border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl text-center text-base sm:text-xl font-semibold px-4 focus:outline-none focus:border-brand-blue focus:ring-4 focus:ring-brand-blue/20 transition-all"
            />
          </div>

          {/* Avatar selector */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-slate-700">
                {t("chooseAvatar")}
              </p>
              <button
                type="button"
                onClick={() => setAvatar(randomEmoji(emojiCategories.flatMap((c) => c.emojis)))}
                className="flex items-center gap-1 text-xs font-semibold text-brand-blue hover:text-blue-700 bg-brand-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors"
                title="Avatar casuale"
              >
                <span className="text-sm">🎲</span> {t("random")}
              </button>
            </div>

            {/* Selected avatar preview */}
            <div className="flex justify-center mb-2 sm:mb-3">
              <div className="w-12 h-12 sm:w-20 sm:h-20 rounded-full bg-brand-blue-50 border-2 border-brand-blue/20 flex items-center justify-center text-3xl sm:text-5xl overflow-hidden">
                <AvatarDisplay avatar={avatar} className={isCustomAvatar(avatar) ? "w-10 h-10 sm:w-18 sm:h-18" : ""} />
              </div>
            </div>

            <AvatarPicker
              categories={emojiCategories}
              category={avatarCategory}
              onCategory={setAvatarCategory}
              selected={avatar}
              onSelect={setAvatar}
            />
          </div>

          {/* Spacer to push button down */}
          <div className="flex-1" />

          {/* Error message */}
          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3">
              <span className="text-red-500 text-lg shrink-0">!</span>
              <p className="text-sm font-medium text-red-700">{error}</p>
            </div>
          )}

          {/* Join button */}
          <button
            onClick={handleJoin}
            disabled={!connected || !isFormValid}
            className={`w-full font-bold text-base sm:text-xl rounded-xl py-3 sm:py-5 transition-all ${
              !connected || !isFormValid
                ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-brand-blue text-white shadow-lg shadow-blue-200 hover:bg-blue-700 hover:shadow-xl active:scale-[0.98]"
            }`}
          >
            Entra nel quiz
          </button>

          {/* Connection status */}
          {!connected && (
            <p className="text-center text-sm text-slate-400 animate-pulse pb-2">Connessione in corso...</p>
          )}

          {/* Explore public quizzes */}
          <a
            href={withBasePath("/explore")}
            className="text-center text-sm font-semibold text-brand-blue hover:text-blue-800 py-2"
          >
            {t("exploreLink")}
          </a>

          {/* Teacher login */}
          <p className="text-center text-sm text-slate-500">
            {t("teacherLoginPrompt")}{" "}
            <a
              href={withBasePath("/login")}
              className="font-semibold text-brand-blue hover:text-blue-800"
            >
              {t("teacherLoginAction")}
            </a>
          </p>

          {/* Exercises (students and teachers) */}
          <p className="text-center text-sm text-slate-500">
            {t("exercisesPrompt")}{" "}
            <a
              href={withBasePath("/esercizi")}
              className="font-semibold text-brand-blue hover:text-blue-800"
            >
              {t("exercisesAction")}
            </a>
          </p>

          {/* Version / creator / savint.it */}
          <div className="pb-3">
            <SiteFooter />
          </div>
        </div>
      </div>
    );
  }

  if (phase === "cancelled") {
    return (
      <div className="min-h-dvh bg-slate-900 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-slate-800 rounded-2xl p-8 text-center text-white shadow-2xl">
          <div className="text-5xl mb-4" aria-hidden>🛑</div>
          <h1 className="text-2xl font-bold mb-2">{t("gameCancelledTitle")}</h1>
          <p className="text-slate-300 mb-6">{t("gameCancelledSubtitle")}</p>
          <button
            type="button"
            onClick={() => { window.location.href = withBasePath("/"); }}
            className="w-full bg-brand-blue hover:bg-blue-500 text-white font-semibold py-3 rounded-xl transition-colors"
          >
            {t("kickedBackHome")}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "kicked") {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center bg-slate-800/60 border border-slate-700 rounded-2xl p-8">
          <div className="flex justify-center mb-5">
            <div className="w-16 h-16 rounded-full bg-amber-500/20 flex items-center justify-center">
              <UserX className="w-9 h-9 text-amber-400" />
            </div>
          </div>
          <h1 className="text-2xl font-bold mb-2">{t("kickedTitle")}</h1>
          <p className="text-slate-300 mb-6">{t("kickedSubtitle")}</p>
          <button
            type="button"
            onClick={() => {
              clearSaved();
              window.location.href = withBasePath("/");
            }}
            className="w-full bg-brand-blue hover:bg-blue-500 text-white font-semibold py-3 rounded-xl transition-colors"
          >
            {t("kickedBackHome")}
          </button>
        </div>
      </div>
    );
  }

  /* ---------- leave button ---------- */
  const leaveButton = (dark = true) => (
    <button
      onClick={handleLeave}
      className={`absolute top-3 right-3 z-10 rounded-full backdrop-blur-sm px-3 py-1.5 text-xs font-bold transition-colors ${
        dark
          ? "bg-white/10 text-white/70 hover:bg-white/20 hover:text-white"
          : "bg-black/5 text-brand-blue/60 hover:bg-black/10 hover:text-brand-blue"
      }`}
    >
      {t("leave")}
    </button>
  );

  /* ---------- Reconnection banner ---------- */
  const reconnectionBanner = reconnecting ? (
    <div className="fixed top-0 inset-x-0 z-50 bg-amber-500 text-amber-950 text-center text-sm font-semibold py-2 px-4 animate-pulse">
      {t("reconnecting")}
    </div>
  ) : null;

  /* ---------- PIN badge (shown on all in-game screens) ---------- */
  const pinBadge = (dark = true) => pin ? (
    <div className={`absolute top-3 left-3 z-10 rounded-full backdrop-blur-sm px-3 py-1 text-xs font-bold select-none ${
      dark ? "bg-black/20 text-white/80" : "bg-black/10 text-brand-blue/70"
    }`}>
      PIN: {pin}
    </div>
  ) : null;

  if (phase === "countdown") {
    return (
      <>
        <PlayerCountdownScreen onComplete={() => setPhase("question")} />
        {fuoriDalloSchermo}
      </>
    );
  }

  if (phase === "waiting") {
    const openEditor = () => {
      setRenameInput(name);
      setDraftAvatar(avatar);
      setRenameError(null);
      setEditing(true);
    };

    const saveProfile = () => {
      const trimmed = renameInput.trim();
      const nameChanged = !gameStarted && trimmed !== name;
      if (nameChanged && (trimmed.length < 2 || trimmed.length > 24)) {
        setRenameError(t("invalidName"));
        return;
      }
      if (draftAvatar && draftAvatar !== avatar) {
        socket?.emit("changeAvatar", { avatar: draftAvatar });
        setAvatar(draftAvatar);
      }
      if (nameChanged) {
        // The panel closes on renameSuccess; errors show inside it
        setRenameError(null);
        socket?.emit("renamePlayer", { newName: trimmed });
        return;
      }
      setEditing(false);
    };

    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center bg-brand-blue-50 p-6 text-center" style={{ backgroundImage: "url('/pattern-school.svg')", backgroundSize: "200px 200px" }}>
        {reconnectionBanner}
        {pinBadge(false)}
        {leaveButton(false)}
        <div className="mb-4 sm:mb-6 animate-float-bounce">
          <AvatarDisplay avatar={avatar} className={isCustomAvatar(avatar) ? "w-24 h-24 sm:w-32 sm:h-32 lg:w-40 lg:h-40" : "text-6xl sm:text-8xl lg:text-9xl"} />
        </div>
        <h2 className="mb-2 text-xl sm:text-2xl lg:text-3xl font-bold text-brand-ink">{name}</h2>
        {editing ? (
          <div className="w-full max-w-sm flex flex-col gap-3 mb-4 rounded-2xl bg-white/90 p-4 shadow-lg text-left">
            {!gameStarted && (
              <div>
                <label htmlFor="edit-name-input" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {t("yourName")}
                </label>
                <input
                  id="edit-name-input"
                  type="text"
                  maxLength={24}
                  value={renameInput}
                  onChange={(e) => { setRenameInput(e.target.value); setRenameError(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") saveProfile(); }}
                  className="h-11 w-full bg-white border-2 border-brand-blue/30 text-slate-900 rounded-xl text-center text-lg font-semibold px-3 focus:outline-none focus:border-brand-blue focus:ring-4 focus:ring-brand-blue/20 transition-all"
                />
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-slate-700 mb-1.5">{t("chooseAvatar")}</p>
              <AvatarPicker
                categories={emojiCategories}
                category={avatarCategory}
                onCategory={setAvatarCategory}
                selected={draftAvatar}
                onSelect={setDraftAvatar}
              />
            </div>
            {renameError && (
              <p className="text-xs font-medium text-red-600 text-center">{renameError}</p>
            )}
            <div className="flex gap-2 w-full">
              <button
                type="button"
                onClick={() => { setEditing(false); setRenameError(null); }}
                className="flex-1 h-10 rounded-xl bg-white text-brand-blue border border-brand-blue/30 font-semibold hover:bg-brand-blue-50 transition-colors"
              >
                {tc("cancel")}
              </button>
              <button
                type="button"
                onClick={saveProfile}
                disabled={!gameStarted && renameInput.trim().length < 2}
                className="flex-1 h-10 rounded-xl bg-brand-blue text-white font-semibold shadow-sm hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors"
              >
                {tc("save")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={openEditor}
            className="inline-flex items-center gap-2 mb-4 px-4 py-2 rounded-xl border-2 border-brand-blue/40 bg-white/80 text-brand-blue font-semibold hover:bg-white hover:border-brand-blue transition-colors"
          >
            <Pencil className="w-4 h-4" />
            {gameStarted ? t("changeAvatar") : t("editProfile")}
          </button>
        )}
        <p className="text-base sm:text-lg lg:text-xl text-brand-blue">
          {gameStarted ? t("waitingNextQuestion") : t("waitingForStart")}
        </p>
        {conSchermoIntero && !gameStarted && (
          <div className="mt-4 flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl bg-white/90 p-4 shadow-lg">
            <p className="flex items-center gap-2 font-semibold text-brand-ink">
              <Maximize aria-hidden="true" className="size-5 text-brand-orange-text" />
              {t("fullscreenNotice")}
            </p>
            {schermo.supportato && !schermo.attivo && !schermoRifiutato && (
              <button
                type="button"
                onClick={() => void chiediSchermo()}
                className="h-11 w-full rounded-xl bg-brand-blue-strong text-white font-bold hover:bg-brand-blue-strong/90 transition-colors"
              >
                {t("fullscreenEnter")}
              </button>
            )}
          </div>
        )}
        {fuoriDalloSchermo}
      </div>
    );
  }

  if (phase === "question" && questionData) {
    return (
      <div className="relative flex min-h-dvh flex-col live-stage p-3 sm:p-4 lg:p-6 text-white">
        {reconnectionBanner}
        {pinBadge()}
        {leaveButton()}
        <SorveglianzaDomanda key={questionData.questionIndex} attiva={sorveglianzaSchermo} onEvento={inviaEvento} />
        {/* Header */}
        <div className="mb-1 sm:mb-2 flex items-center justify-between">
          <span className="text-xs sm:text-sm lg:text-base font-medium text-gray-400">
            {t("questionCounter", { index: questionData.questionIndex + 1, total: questionData.totalQuestions })}
          </span>
          <TimerRing
            timeLeft={timeLeft}
            total={questionData.question.timeLimit}
            label={t("timeLeftLabel")}
            className="size-12 sm:size-14 lg:size-16"
          />
        </div>

        {/* Progress bar timer */}
        {questionData.question.timeLimit > 0 && (
          <div className="mb-3 sm:mb-4 h-2 sm:h-2.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                timeLeft <= 5 && timeLeft > 0
                  ? "bg-brand-magenta"
                  : timeLeft <= 10 && timeLeft > 0
                    ? "bg-brand-orange"
                    : "bg-brand-green"
              }`}
              style={{ width: `${(timeLeft / questionData.question.timeLimit) * 100}%` }}
            />
          </div>
        )}

        {/* Question text */}
        <h2 className="mb-4 sm:mb-6 text-lg sm:text-xl lg:text-3xl font-bold text-white text-center animate-slide-up-fade">
          {questionData.question.text}
        </h2>

        {/* Answer area */}
        {submitted && awaitingConfidence ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
              {t("confidenceQuestion")}
            </h2>
            <div className="space-y-3 w-full max-w-xs">
              {[
                { level: 1, label: t("notSure"), stake: t("confidenceStakeLow"), color: "from-slate-500 to-slate-600" },
                { level: 2, label: t("somewhatSure"), stake: t("confidenceStakeMid"), color: "from-brand-blue to-blue-700" },
                { level: 3, label: t("verySure"), stake: t("confidenceStakeHigh"), color: "from-brand-orange to-brand-magenta" },
              ].map(({ level, label, stake, color }) => (
                <button
                  key={level}
                  onClick={() => {
                    socket?.emit("submitConfidence", { confidenceLevel: level });
                    setAwaitingConfidence(false);
                  }}
                  className={`w-full py-3 rounded-2xl bg-gradient-to-r ${color} text-white shadow-lg hover:scale-105 active:scale-95 transition-all`}
                >
                  <span className="block font-bold text-lg">{label}</span>
                  {/* What is at stake, so the choice is a real bet */}
                  <span className="block text-sm text-white/85">{stake}</span>
                </button>
              ))}
            </div>
          </div>
        ) : submitted ? (
          <div className="flex flex-1 flex-col items-center justify-center">
            <div className="relative mb-4 sm:mb-5">
              <AvatarDisplay avatar={avatar} className={isCustomAvatar(avatar) ? "w-20 h-20 sm:w-24 sm:h-24 lg:w-28 lg:h-28" : "text-6xl sm:text-7xl lg:text-8xl"} />
              <span className="absolute -bottom-1 -right-3 grid size-9 sm:size-10 place-items-center rounded-full bg-brand-green text-white text-xl font-black ring-4 ring-[#0f1b33] animate-zoom-in-bounce" aria-hidden>
                ✓
              </span>
            </div>
            <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-white">
              {t("answerSubmitted")}
            </p>
            <p className="mt-2 text-sm sm:text-base lg:text-lg text-white/60">{t("waitingResults")}</p>
          </div>
        ) : timeLeft <= 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center">
            <span className="text-5xl sm:text-6xl mb-4">&#9203;</span>
            <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-red-400">
              {t("timeUp")}
            </p>
            <p className="mt-2 text-sm sm:text-base lg:text-lg text-white/60">{t("waitingResults")}</p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col">
            <AnswerInput
              type={questionData.question.type}
              options={questionData.question.options}
              onSubmit={handleSubmit}
            />
          </div>
        )}
        {fuoriDalloSchermo}
      </div>
    );
  }

  if (phase === "feedback" && feedback) {
    const isCorrect = feedback.isCorrect;

    return (
      <div
        className={`relative flex min-h-dvh flex-col p-4 sm:p-6 ${
          isCorrect
            ? "bg-gradient-to-b from-emerald-400 to-green-600"
            : "bg-gradient-to-b from-red-400 to-rose-600"
        }`}
      >
        {reconnectionBanner}
        {pinBadge()}
        {isCorrect && <Confetti />}

        <div className={`flex flex-1 flex-col items-center justify-center gap-4 sm:gap-5 text-center ${isCorrect ? "" : "animate-shake"}`}>
          {/* Question text reminder */}
          {questionData && (
            <div className="w-full max-w-lg bg-black/20 backdrop-blur-sm rounded-2xl px-4 py-3 sm:px-6 sm:py-4 animate-slide-up-fade">
              <p className="text-xs sm:text-sm text-white/60 mb-1">{t("questionWas")}</p>
              <p className="text-base sm:text-lg lg:text-xl font-semibold text-white leading-snug">
                {questionData.question.text}
              </p>
            </div>
          )}

          {/* Result icon + label */}
          <div className="flex items-center gap-3 sm:gap-4">
            <div className={`text-5xl sm:text-7xl lg:text-8xl animate-zoom-in-bounce ${isCorrect ? "animate-pulse-glow rounded-full" : ""}`}>
              {isCorrect ? "\u2713" : "\u2717"}
            </div>
            <div className="text-left">
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white">
                {isCorrect ? t("correct") : t("wrong")}
              </h2>
              <p className="text-lg sm:text-xl lg:text-2xl font-semibold text-white/90 animate-count-up-pop" style={{ animationDelay: "200ms" }}>
                {feedback.score < 0 ? "−" : "+"}{Math.abs(feedback.score)} {t("pointsLabel")}
              </p>
            </div>
          </div>

          {/* Where the points came from */}
          {feedback.breakdown && feedback.score !== 0 && (
            <div className="flex flex-wrap justify-center gap-1.5 text-xs sm:text-sm text-white/90 tabular-nums animate-slide-up-fade" style={{ animationDelay: "250ms" }}>
              <span className="rounded-md bg-black/15 px-2 py-0.5">✓ {t("breakdownCorrectness")} +{feedback.breakdown.correctness}</span>
              <span className="rounded-md bg-black/15 px-2 py-0.5">⚡ {t("breakdownSpeed")} +{feedback.breakdown.speed}</span>
              {feedback.breakdown.confidence !== null && (
                <span className="rounded-md bg-black/15 px-2 py-0.5">
                  🎯 {t("breakdownConfidence")} {feedback.breakdown.confidence < 0 ? "−" : "+"}{Math.abs(feedback.breakdown.confidence)}
                </span>
              )}
            </div>
          )}

          {/* Total score */}
          <div className="w-full max-w-sm animate-slide-up-fade" style={{ animationDelay: "300ms" }}>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl px-4 py-3 text-center">
              <p className="text-2xl sm:text-3xl font-black text-white">{feedback.totalScore.toLocaleString()}</p>
              <p className="text-xs sm:text-sm text-white/70">{t("totalScoreLabel")}</p>
            </div>
          </div>

          {/* Class correct % */}
          <p className="text-sm sm:text-base text-white/60 animate-slide-up-fade" style={{ animationDelay: "400ms" }}>
            {t("classCorrect", { percent: feedback.classCorrectPercent })}
          </p>

          {/* Overall position, when the board shows the overall standings */}
          {playerStats?.overallPosition ? (
            <div className="w-full max-w-sm bg-amber-300/25 border border-amber-200/40 rounded-xl px-4 py-2 text-center animate-slide-up-fade">
              <p className="text-sm sm:text-base font-bold text-white">
                🏆 {t("overallPositionLabel", { position: playerStats.overallPosition, total: playerStats.totalPlayers })}
              </p>
            </div>
          ) : null}

          {/* Player stats (shown when host reveals results) */}
          {playerStats && (
            <div className="w-full max-w-sm animate-slide-up-fade" style={{ animationDelay: "100ms" }}>
              <div className="grid grid-cols-2 gap-2">
                {/* Position in this question; the overall one waits for the podium */}
                <div className="bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2 text-center">
                  <p className="text-xl sm:text-2xl font-black text-white">{playerStats.position}&deg;</p>
                  <p className="text-xs text-white/70">{t("positionQuestionLabel")}</p>
                </div>
                <div className="bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2 text-center">
                  <p className="text-xl sm:text-2xl font-black text-white">{(playerStats.responseTimeMs / 1000).toFixed(1)}s</p>
                  <p className="text-xs text-white/70">{t("responseTimeLabel")}</p>
                </div>
                <div className="bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2 text-center">
                  <p className="text-xl sm:text-2xl font-black text-white">{playerStats.correctCount}/{playerStats.totalAnswered}</p>
                  <p className="text-xs text-white/70">{t("correctCountLabel")}</p>
                </div>
                <div className="bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2 text-center">
                  <p className="text-xl sm:text-2xl font-black text-white">{playerStats.streak}</p>
                  <p className="text-xs text-white/70">{t("streakLabel")}</p>
                </div>
              </div>
            </div>
          )}

          {/* Avatar small */}
          <div className="animate-slide-up-fade" style={{ animationDelay: playerStats ? "200ms" : "500ms" }}>
            <AvatarDisplay avatar={avatar} className={isCustomAvatar(avatar) ? "w-10 h-10 sm:w-12 sm:h-12" : "text-2xl sm:text-3xl"} />
          </div>
        </div>
        {fuoriDalloSchermo}
      </div>
    );
  }

  if (phase === "podium" && podium && !podiumRevealed) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-gradient-to-br from-slate-950 via-brand-blue to-brand-magenta p-6 text-center text-white">
        <span className="text-8xl sm:text-9xl animate-drum-beat" aria-hidden>🥁</span>
        <h2 className="text-2xl sm:text-3xl font-black animate-caption-in">{t("podiumSuspenseTitle")}</h2>
        <p className="text-lg sm:text-xl text-white/80 animate-slide-up-fade" style={{ animationDelay: "300ms" }}>
          {t("podiumSuspenseSubtitle")}
        </p>
        <div className="flex gap-2" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="w-3 h-3 rounded-full bg-white animate-mystery-pulse" style={{ animationDelay: `${i * 200}ms` }} />
          ))}
        </div>
      </div>
    );
  }

  if (phase === "podium" && podium) {
    const medals = ["\uD83E\uDD47", "\uD83E\uDD48", "\uD83E\uDD49"];
    // Check if the current player is on the podium
    const myPodiumEntry = podium.podium.find((p) => p.playerName === name);
    const myPosition = myPodiumEntry
      ? myPodiumEntry.position
      : podium.fullResults.findIndex((p) => p.playerName === name) + 1;

    const handlePlayAgain = () => {
      setPhase("join");
      setGameStarted(false);
      setSchermoIntero(false);
      setPin("");
      setQuestionData(null);
      setFeedback(null);
      setPodium(null);
      setSubmitted(false);
      setAwaitingConfidence(false);
      clearSaved();
    };

    return (
      <div className="flex min-h-dvh flex-col items-center bg-gradient-to-br from-brand-orange via-brand-magenta to-brand-blue p-4 sm:p-6 lg:p-8 pt-8 sm:pt-12">
        {myPodiumEntry && <Confetti />}
        <h2 className="mb-4 sm:mb-6 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white">{t("podium")}</h2>

        {/* Personal result banner */}
        {myPodiumEntry ? (
          <div className="mb-6 sm:mb-8 text-center animate-zoom-in-bounce">
            <span className="text-6xl sm:text-7xl lg:text-8xl block mb-2">{medals[myPodiumEntry.position - 1]}</span>
            <p className="text-xl sm:text-2xl lg:text-3xl font-black text-white">
              {t("youFinished", { position: myPodiumEntry.position })}
            </p>
          </div>
        ) : myPosition > 0 ? (
          <div className="mb-6 sm:mb-8 text-center animate-slide-up-fade">
            <p className="text-lg sm:text-xl lg:text-2xl font-bold text-white/90">
              {t("youFinished", { position: myPosition })}
            </p>
          </div>
        ) : null}

        {/* Top 3 */}
        <div className="mb-6 sm:mb-8 w-full max-w-sm md:max-w-lg space-y-2 sm:space-y-3 lg:space-y-4">
          {podium.podium.map((p, i) => {
            const isMe = p.playerName === name;
            return (
              <div
                key={p.position}
                className={`flex items-center gap-2 sm:gap-3 lg:gap-4 backdrop-blur-md rounded-2xl p-3 sm:p-4 lg:p-5 animate-podium-rise ${
                  isMe ? "bg-white/30 ring-2 ring-white" : "bg-white/15"
                }`}
                style={{ animationDelay: `${i * 300}ms` }}
              >
                <span className="text-2xl sm:text-3xl lg:text-4xl">{medals[p.position - 1]}</span>
                <AvatarDisplay avatar={p.playerAvatar ?? avatar} className={isCustomAvatar(p.playerAvatar ?? avatar) ? "w-10 h-10 sm:w-14 sm:h-14 lg:w-16 lg:h-16" : "text-3xl sm:text-5xl lg:text-6xl"} />
                <div className="flex-1 min-w-0">
                  <span className={`text-base sm:text-lg lg:text-xl font-bold text-white block truncate ${isMe ? "underline" : ""}`}>
                    {p.playerName}
                  </span>
                </div>
                <span className="text-base sm:text-lg lg:text-xl font-semibold text-white/90">
                  {p.score} pt
                </span>
              </div>
            );
          })}
        </div>

        {/* Full list (4+) */}
        {podium.fullResults.length > 3 && (
          <div className="w-full max-w-sm space-y-2 mb-6">
            {podium.fullResults.slice(3).map((p, i) => {
              const isMe = p.playerName === name;
              return (
                <div
                  key={p.playerName}
                  className={`flex items-center gap-2 sm:gap-3 lg:gap-4 rounded-xl p-2.5 sm:p-3 lg:p-4 ${
                    isMe ? "bg-white/25 ring-2 ring-white" : "bg-white/10"
                  }`}
                >
                  <span className="w-7 sm:w-8 text-center text-sm sm:text-base lg:text-lg font-bold text-white/70">
                    {i + 4}
                  </span>
                  <AvatarDisplay avatar={p.playerAvatar ?? avatar} className={isCustomAvatar(p.playerAvatar ?? avatar) ? "w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10" : "text-xl sm:text-2xl lg:text-3xl"} />
                  <span className={`flex-1 text-sm sm:text-base lg:text-lg font-medium text-white/90 truncate ${isMe ? "underline font-bold" : ""}`}>
                    {p.playerName}
                  </span>
                  <span className="text-xs sm:text-sm lg:text-base text-white/70">{p.score} pt</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Play again button */}
        <button
          onClick={handlePlayAgain}
          className="w-full max-w-sm mt-auto mb-4 py-4 rounded-2xl bg-white text-gray-900 font-bold text-lg shadow-lg hover:scale-[1.02] active:scale-95 transition-all"
        >
          {t("playAgain")}
        </button>
      </div>
    );
  }

  return null;
}

/* ================================================================== */
/*  Answer Input components                                            */
/* ================================================================== */

export function AnswerInput({
  type,
  options,
  onSubmit,
}: {
  type: QuestionType;
  options: QuestionOptions;
  onSubmit: (value: AnswerValue) => void;
}) {
  switch (type) {
    case "MULTIPLE_CHOICE":
      return (
        <MultipleChoiceInput
          options={options as MultipleChoiceOptions}
          onSubmit={onSubmit}
        />
      );
    case "TRUE_FALSE":
      return <TrueFalseInput onSubmit={onSubmit} />;
    case "OPEN_ANSWER":
      return <OpenAnswerInput onSubmit={onSubmit} />;
    case "ORDERING":
      return (
        <OrderingInput
          options={options as OrderingOptions}
          onSubmit={onSubmit}
        />
      );
    case "MATCHING":
      return (
        <MatchingInput
          options={options as MatchingOptions}
          onSubmit={onSubmit}
        />
      );
    case "SPOT_ERROR":
      return <SpotErrorInput options={options as any} onSubmit={onSubmit} />;
    case "NUMERIC_ESTIMATION":
      return <NumericEstimationInput options={options as any} onSubmit={onSubmit} />;
    case "IMAGE_HOTSPOT":
      return <ImageHotspotInput options={options as any} onSubmit={onSubmit} />;
    case "CODE_COMPLETION":
      return <CodeCompletionInput options={options as any} onSubmit={onSubmit} />;
    default:
      return null;
  }
}

/* ---------- MULTIPLE_CHOICE ---------- */


function MultipleChoiceInput({
  options,
  onSubmit,
}: {
  options: MultipleChoiceOptions;
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const [selected, setSelected] = useState<number[]>([]);
  const correctCount = (options as any).correctCount ?? options.choices.filter((c) => c.isCorrect).length;
  const isMulti = correctCount > 1;

  const toggle = (i: number) => {
    setSelected((prev) =>
      prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      {isMulti && (
        <p className="text-center text-sm text-gray-400">{t("selectMultiple")}</p>
      )}
      <div className="grid flex-1 grid-cols-2 gap-3">
        {options.choices.map((c, i) => {
          const isSelected = selected.includes(i);
          return (
            <button
              key={i}
              onClick={() => isMulti ? toggle(i) : onSubmit({ selected: [i] })}
              className={`flex items-center justify-center gap-2 rounded-2xl min-h-16 sm:min-h-20 lg:min-h-24 p-2 sm:p-3 lg:p-4 text-white font-bold text-base sm:text-lg lg:text-xl shadow-lg transition-all bg-gradient-to-br ${ANSWER_TILES[i % 4].gradient} ${isMulti && isSelected ? "ring-4 ring-white scale-105" : ""} ${isMulti && !isSelected ? "opacity-80 hover:opacity-100" : "hover:scale-105 active:scale-95"}`}
            >
              <span className="grid size-8 sm:size-9 shrink-0 place-items-center rounded-lg bg-black/15 text-lg sm:text-xl" aria-hidden>{ANSWER_TILES[i % 4].shape}</span>
              {isMulti && isSelected && <span>✓</span>}
              <span>{c.text}</span>
            </button>
          );
        })}
      </div>
      {isMulti && selected.length > 0 && (
        <button
          onClick={() => onSubmit({ selected })}
          className="w-full py-4 rounded-2xl bg-white text-gray-900 font-bold text-lg shadow-lg hover:scale-[1.02] active:scale-95 transition-all"
        >
          {t("confirmAnswer")}
        </button>
      )}
    </div>
  );
}

/* ---------- TRUE_FALSE ---------- */

function TrueFalseInput({
  onSubmit,
}: {
  onSubmit: (value: AnswerValue) => void;
}) {
  const tc = useTranslations("common");
  return (
    <div className="flex flex-1 gap-4">
      <button
        onClick={() => onSubmit({ selected: true })}
        className="flex flex-1 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 py-6 sm:py-8 lg:py-10 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white shadow-lg hover:scale-105 active:scale-95 transition-all"
      >
        {tc("true")}
      </button>
      <button
        onClick={() => onSubmit({ selected: false })}
        className="flex flex-1 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 py-6 sm:py-8 lg:py-10 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white shadow-lg hover:scale-105 active:scale-95 transition-all"
      >
        {tc("false")}
      </button>
    </div>
  );
}

/* ---------- OPEN_ANSWER ---------- */

function OpenAnswerInput({
  onSubmit,
}: {
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const [text, setText] = useState("");

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && text.trim()) {
      e.preventDefault();
      onSubmit({ text });
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-end gap-4">
      <input
        type="text"
        enterKeyHint="send"
        placeholder={t("openAnswerPlaceholder")}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        className="h-14 w-full bg-white/10 backdrop-blur text-white border border-white/20 rounded-2xl px-4 text-lg placeholder:text-gray-500 focus:outline-none focus:ring-4 focus:ring-purple-500/50"
      />
      <button
        onClick={() => onSubmit({ text })}
        disabled={!text.trim()}
        className="h-14 w-full rounded-2xl bg-gradient-to-r from-purple-600 to-purple-700 text-xl font-bold text-white transition active:scale-95 disabled:opacity-40"
      >
        {tc("submit")}
      </button>
    </div>
  );
}

/* ---------- ORDERING ---------- */

function OrderingInput({
  options,
  onSubmit,
}: {
  options: OrderingOptions;
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const [order, setOrder] = useState<number[]>(() =>
    options.items.map((_, i) => i),
  );
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    setOrder((prev) => {
      const next = [...prev];
      const [removed] = next.splice(from, 1);
      next.splice(to, 0, removed);
      return next;
    });
  };

  const handleTap = (pos: number) => {
    if (activeIdx === null) {
      // First tap: select the item to move
      setActiveIdx(pos);
    } else if (activeIdx === pos) {
      // Tap same item: deselect
      setActiveIdx(null);
    } else {
      // Second tap: move the selected item to this position
      moveItem(activeIdx, pos);
      setActiveIdx(null);
    }
  };

  return (
    <>
      <p className="text-center text-sm text-white/60 mb-2">
        {activeIdx !== null ? t("orderingTapTarget") : t("orderingInstruction")}
      </p>
      <div className="flex-1 space-y-2 overflow-y-auto">
        {order.map((itemIdx, pos) => {
          const isActive = activeIdx === pos;
          return (
            <div
              key={itemIdx}
              onClick={() => handleTap(pos)}
              className={`flex items-center gap-3 rounded-xl px-4 py-3.5 transition-all select-none cursor-pointer ${
                isActive
                  ? "bg-brand-blue/40 ring-2 ring-brand-blue scale-[1.03] shadow-lg shadow-brand-blue/20"
                  : activeIdx !== null
                    ? "bg-white/10 hover:bg-white/20 ring-1 ring-dashed ring-white/20"
                    : "bg-white/10 hover:bg-white/15 active:scale-[0.98]"
              }`}
            >
              {/* Position number */}
              <span className={`w-8 h-8 rounded-full text-sm font-bold flex items-center justify-center shrink-0 transition-colors ${
                isActive
                  ? "bg-brand-blue text-white"
                  : "bg-white/20 text-white/80"
              }`}>
                {pos + 1}
              </span>
              {/* Item text */}
              <span className="flex-1 text-base sm:text-lg font-medium">
                {options.items[itemIdx]}
              </span>
              {/* Arrow buttons */}
              <div className="flex flex-col gap-0.5 shrink-0">
                <button
                  onClick={(e) => { e.stopPropagation(); moveItem(pos, pos - 1); setActiveIdx(null); }}
                  disabled={pos === 0}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-sm font-bold disabled:opacity-20 active:bg-white/30 transition-colors"
                  aria-label={t("moveUp")}
                >
                  ▲
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); moveItem(pos, pos + 1); setActiveIdx(null); }}
                  disabled={pos === order.length - 1}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-sm font-bold disabled:opacity-20 active:bg-white/30 transition-colors"
                  aria-label={t("moveDown")}
                >
                  ▼
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button
        onClick={() => onSubmit({ order, orderedTexts: order.map((i) => options.items[i]) })}
        className="mt-4 h-14 w-full rounded-2xl bg-white text-xl font-bold text-gray-900 transition active:scale-95"
      >
        {tc("confirm")}
      </button>
    </>
  );
}

/* ---------- MATCHING ---------- */

function MatchingInput({
  options,
  onSubmit,
}: {
  options: MatchingOptions;
  onSubmit: (value: AnswerValue) => void;
}) {
  const tc = useTranslations("common");
  const [matches, setMatches] = useState<[number, number][]>([]);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);

  const leftItems = options.pairs.map((p) => p.left);
  // Right items are already shuffled by the server in sanitizeOptions
  const rightItems = options.pairs.map((p) => p.right);

  const usedLeft = new Set(matches.map(([l]) => l));
  const usedRight = new Set(matches.map(([, r]) => r));

  const handleLeftTap = (i: number) => {
    if (usedLeft.has(i)) {
      // remove the match that uses this left item
      setMatches((prev) => prev.filter(([l]) => l !== i));
      return;
    }
    setSelectedLeft(i);
  };

  const handleRightTap = (i: number) => {
    if (selectedLeft === null) return;
    if (usedRight.has(i)) {
      // remove old match on this right item
      setMatches((prev) => prev.filter(([, r]) => r !== i));
    }
    setMatches((prev) => [...prev.filter(([l]) => l !== selectedLeft), [selectedLeft, i]]);
    setSelectedLeft(null);
  };

  return (
    <>
      <div className="flex flex-1 gap-3 overflow-y-auto">
        {/* Left column */}
        <div className="flex flex-1 flex-col gap-2">
          {leftItems.map((item, i) => (
            <button
              key={i}
              onClick={() => handleLeftTap(i)}
              className={`rounded-xl px-3 py-3 text-left text-base font-medium transition backdrop-blur-md ${
                selectedLeft === i
                  ? "bg-blue-600 text-white ring-2 ring-white"
                  : usedLeft.has(i)
                    ? "bg-green-700 text-white"
                    : "bg-white/10 text-white"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {/* Right column */}
        <div className="flex flex-1 flex-col gap-2">
          {rightItems.map((item, i) => (
            <button
              key={i}
              onClick={() => handleRightTap(i)}
              className={`rounded-xl px-3 py-3 text-left text-base font-medium transition backdrop-blur-md ${
                usedRight.has(i)
                  ? "bg-green-700 text-white"
                  : "bg-white/10 text-white"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Connection indicators */}
      {matches.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {matches.map(([l, r]) => (
            <span
              key={`${l}-${r}`}
              className="rounded bg-green-800/60 px-2 py-1 text-xs text-green-200"
            >
              {leftItems[l]} &rarr; {rightItems[r]}
            </span>
          ))}
        </div>
      )}

      <button
        onClick={() => onSubmit({
          matches,
          matchedPairs: matches.map(([l, r]) => ({
            left: leftItems[l],
            right: rightItems[r],
          })),
        })}
        disabled={matches.length === 0}
        className="mt-4 h-14 w-full rounded-2xl bg-white text-xl font-bold text-gray-900 transition active:scale-95 disabled:opacity-40"
      >
        {tc("confirm")}
      </button>
    </>
  );
}

/* ---------- SPOT_ERROR ---------- */

function SpotErrorInput({
  options,
  onSubmit,
}: {
  options: { lines: string[] };
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const toggle = (i: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  return (
    <>
      <div className="flex-1 space-y-1.5 overflow-y-auto">
        {options.lines.map((line, i) => (
          <button
            key={i}
            onClick={() => toggle(i)}
            className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-all ${
              selected.has(i)
                ? "bg-red-600 text-white ring-2 ring-red-400"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <span className="text-sm font-bold text-white/60 w-6 text-center shrink-0">{i + 1}</span>
            <span className="font-mono text-base">{line}</span>
          </button>
        ))}
      </div>
      <button
        onClick={() => onSubmit({ selected: [...selected] })}
        disabled={selected.size === 0}
        className="mt-4 h-14 w-full rounded-2xl bg-white text-xl font-bold text-gray-900 transition active:scale-95 disabled:opacity-40"
      >
        {t("confirmCount", { count: selected.size, suffix: selected.size === 1 ? "a" : "e" })}
      </button>
    </>
  );
}

/* ---------- NUMERIC_ESTIMATION ---------- */

function NumericEstimationInput({
  options,
  onSubmit,
}: {
  options: { unit?: string };
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const [val, setVal] = useState("");

  const canSubmit = val !== "" && !isNaN(Number(val));

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && canSubmit) {
      e.preventDefault();
      onSubmit({ value: Number(val) });
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-end gap-4">
      <div className="flex items-center gap-3">
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="send"
          placeholder={t("estimatePlaceholder")}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={handleKeyDown}
          className="h-16 flex-1 bg-white/10 backdrop-blur text-white border border-white/20 rounded-2xl px-4 text-2xl font-bold text-center placeholder:text-gray-500 focus:outline-none focus:ring-4 focus:ring-purple-500/50"
        />
        {options.unit && (
          <span className="text-xl font-semibold text-white/70">{options.unit}</span>
        )}
      </div>
      <button
        onClick={() => onSubmit({ value: Number(val) })}
        disabled={!canSubmit}
        className="h-14 w-full rounded-2xl bg-gradient-to-r from-purple-600 to-purple-700 text-xl font-bold text-white transition active:scale-95 disabled:opacity-40"
      >
        {tc("submit")}
      </button>
    </div>
  );
}

/* ---------- IMAGE_HOTSPOT ---------- */

function ImageHotspotInput({
  options,
  onSubmit,
}: {
  options: { imageUrl: string };
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const [tap, setTap] = useState<{ x: number; y: number } | null>(null);

  const handleTap = (e: React.MouseEvent<HTMLImageElement> | React.TouchEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    let clientX: number, clientY: number;
    if ("touches" in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    setTap({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
  };

  return (
    <>
      <div className="flex-1 flex flex-col items-center justify-center">
        <p className="text-sm text-gray-400 mb-3">{t("tapCorrectPoint")}</p>
        <div className="relative inline-block max-w-full">
          <img
            src={options.imageUrl.startsWith("/") ? withBasePath(options.imageUrl) : options.imageUrl}
            alt="Domanda"
            className="max-h-64 sm:max-h-80 max-w-full rounded-xl"
            onClick={handleTap}
            onTouchStart={handleTap}
          />
          {tap && (
            <div
              className="absolute w-6 h-6 -ml-3 -mt-3 bg-red-500 rounded-full border-2 border-white shadow-lg pointer-events-none animate-score-pop"
              style={{ left: `${tap.x * 100}%`, top: `${tap.y * 100}%` }}
            />
          )}
        </div>
      </div>
      <button
        onClick={() => tap && onSubmit({ x: tap.x, y: tap.y })}
        disabled={!tap}
        className="mt-4 h-14 w-full rounded-2xl bg-white text-xl font-bold text-gray-900 transition active:scale-95 disabled:opacity-40"
      >
        {tc("confirm")}
      </button>
    </>
  );
}

/* ---------- CODE_COMPLETION ---------- */

function CodeCompletionInput({
  options,
  onSubmit,
}: {
  options: { codeLines: string[]; blankLineIndex: number; mode: "choice" | "text"; choices?: string[] };
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const [text, setText] = useState("");

  return (
    <div className="flex flex-1 flex-col">
      {/* Code block */}
      <div className="bg-slate-800 rounded-xl p-3 mb-4 font-mono text-sm overflow-x-auto">
        {options.codeLines.map((line, i) => (
          <div key={i} className="flex gap-2">
            <span className="text-slate-500 w-6 text-right shrink-0">{i + 1}</span>
            {i === options.blankLineIndex ? (
              <span className="text-amber-400 font-bold">{"??? ←"}</span>
            ) : (
              <span className="text-green-300">{line}</span>
            )}
          </div>
        ))}
      </div>

      {options.mode === "choice" && options.choices ? (
        <div className="flex-1 space-y-2">
          {options.choices.map((choice, i) => (
            <button
              key={i}
              onClick={() => onSubmit({ text: choice })}
              className="w-full text-left bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-xl px-4 py-3 text-base font-mono text-white transition-all active:scale-95"
            >
              {choice}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col justify-end gap-3 flex-1">
          <input
            type="text"
            enterKeyHint="send"
            placeholder={t("writeCode")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { e.preventDefault(); onSubmit({ text }); } }}
            className="h-14 w-full bg-white/10 backdrop-blur text-white border border-white/20 rounded-2xl px-4 text-lg font-mono placeholder:text-gray-500 focus:outline-none focus:ring-4 focus:ring-purple-500/50"
          />
          <button
            onClick={() => onSubmit({ text })}
            disabled={!text.trim()}
            className="h-14 w-full rounded-2xl bg-gradient-to-r from-purple-600 to-purple-700 text-xl font-bold text-white transition active:scale-95 disabled:opacity-40"
          >
            {tc("submit")}
          </button>
        </div>
      )}
    </div>
  );
}
