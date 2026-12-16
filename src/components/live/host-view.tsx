"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import { ANSWER_TILES, CONFETTI_COLORS, GAME, PODIUM_TIMELINE } from "@/lib/game-theme";
import { useSocket } from "@/lib/socket/client";
import Link from "next/link";
import type { QuestionOptions, MultipleChoiceOptions, MatchingOptions, OrderingOptions, PointsBreakdown } from "@/types";
import type { QuestionType } from "@prisma/client";
import { isCustomAvatar } from "@/lib/emoji-avatars";
import { withBasePath } from "@/lib/base-path";
import { playTick, playTimeUp, playDrumroll, playFanfare, isMuted, toggleMute, startBgm, stopBgm } from "@/lib/sounds";
import { Volume2, VolumeX, X, AlertCircle, Flag, Ban } from "lucide-react";
import { TimerRing } from "@/components/live/timer-ring";
import { QRCodeSVG } from "qrcode.react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

function HostConfetti() {
  const pieces = Array.from({ length: 80 }, (_, i) => ({
    left: `${Math.random() * 100}%`,
    delay: `${Math.random() * 2}s`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 8 + Math.random() * 12,
    duration: `${2.5 + Math.random() * 2}s`,
    isCircle: Math.random() > 0.5,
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
            backgroundColor: p.color,
            width: p.size,
            height: p.isCircle ? p.size : p.size * 0.4,
            borderRadius: p.isCircle ? "50%" : "2px",
          }}
        />
      ))}
    </div>
  );
}

function HostAvatar({ avatar, className }: { avatar?: string; className?: string }) {
  const av = avatar || "👤";
  if (isCustomAvatar(av)) {
    return <img src={withBasePath(av)} alt="avatar" className={`object-contain inline-block ${className ?? ""}`} />;
  }
  return <span className={className}>{av}</span>;
}

function CorrectAnswerDisplay({ type, options }: { type?: QuestionType; options: QuestionOptions }) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const cls = "text-lg lg:text-2xl text-white/90 font-semibold";
  if (!type) return null;

  switch (type) {
    case "MULTIPLE_CHOICE": {
      const mc = options as MultipleChoiceOptions;
      const correct = mc.choices.filter((c) => c.isCorrect).map((c) => c.text);
      return <p className={cls}>{correct.join(", ")}</p>;
    }
    case "TRUE_FALSE": {
      const tf = options as { correct: boolean };
      return <p className={cls}>{tf.correct ? tc("true") : tc("false")}</p>;
    }
    case "OPEN_ANSWER": {
      const oa = options as { acceptedAnswers: string[] };
      return <p className={cls}>{oa.acceptedAnswers.join(", ")}</p>;
    }
    case "ORDERING": {
      const ord = options as { items: string[]; correctOrder: number[] };
      const ordered = ord.correctOrder.map((i) => ord.items[i]);
      return (
        <ol className={`${cls} list-decimal list-inside space-y-0.5`}>
          {ordered.map((item, i) => <li key={i}>{item}</li>)}
        </ol>
      );
    }
    case "MATCHING": {
      const m = options as { pairs: { left: string; right: string }[] };
      return (
        <div className={`${cls} space-y-0.5`}>
          {m.pairs.map((p, i) => <p key={i}>{p.left} → {p.right}</p>)}
        </div>
      );
    }
    case "SPOT_ERROR": {
      const se = options as { lines: string[]; errorIndices: number[]; explanation?: string };
      return (
        <div className={cls}>
          <p>{t("errorRows", { indices: se.errorIndices.map((i) => i + 1).join(", ") })}</p>
          {se.explanation && <p className="text-sm text-emerald-300/70 mt-1">{se.explanation}</p>}
        </div>
      );
    }
    case "NUMERIC_ESTIMATION": {
      const ne = options as { correctValue: number; unit?: string };
      return <p className={cls}>{ne.correctValue}{ne.unit ? ` ${ne.unit}` : ""}</p>;
    }
    case "IMAGE_HOTSPOT": {
      return <p className={cls}>{t("hotspotCorrect")}</p>;
    }
    case "CODE_COMPLETION": {
      const cc = options as { correctAnswer: string };
      return <pre className={`${cls} bg-slate-900/50 rounded-lg px-3 py-2 font-mono text-sm`}>{cc.correctAnswer}</pre>;
    }
    default:
      return null;
  }
}

type Phase = "lobby" | "countdown" | "question" | "result" | "podium";

interface Props {
  session: {
    /** Proves to the socket server that this page is the session's teacher */
    hostToken: string;
    id: string;
    pin: string;
    quiz: { title: string; questions: any[] };
    /** Opzione «risposte a schermo intero» salvata nella sessione */
    schermoIntero?: boolean;
  };
}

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
    confidenceEnabled?: boolean;
  };
  /** Seconds really left when the teacher reloads mid-question */
  remainingSeconds?: number;
}

interface ResultData {
  correctAnswer: QuestionOptions;
  distribution: Record<string, number>;
  /** Best of this question only, with how each earned the points */
  questionRanking: { playerName: string; playerAvatar?: string; points: number; breakdown?: PointsBreakdown }[];
  /** Overall standings: only every third question, never in the last three */
  overallRanking?: { playerName: string; playerAvatar?: string; score: number }[];
}

interface GameOverData {
  podium: { playerName: string; playerAvatar?: string; score: number; position: number }[];
  fullResults: { playerName: string; playerAvatar?: string; score: number }[];
}


/** How a player earned the points of a question: correctness, speed,
 * confidence (when asked) and the time taken, big enough for the board. */
function BreakdownLine({ breakdown }: { breakdown: PointsBreakdown }) {
  const t = useTranslations("live");
  const segno = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);
  const voce = "inline-flex items-center gap-1 rounded-md bg-black/20 px-2 py-0.5";
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5 pl-10 lg:pl-11 text-xs lg:text-sm text-slate-300 tabular-nums">
      <span className={voce}>✓ {t("breakdownCorrectness")} {segno(breakdown.correctness)}</span>
      <span className={voce}>⚡ {t("breakdownSpeed")} {segno(breakdown.speed)}</span>
      {breakdown.confidence !== null && (
        <span className={`${voce} ${breakdown.confidence < 0 ? "text-red-300" : ""}`}>
          🎯 {t("breakdownConfidence")} {segno(breakdown.confidence)}
        </span>
      )}
      <span className={voce}>⏱ {t("breakdownTime", { seconds: (breakdown.responseTimeMs / 1000).toFixed(1).replace(".", ",") })}</span>
    </div>
  );
}

function CountdownScreen({ onComplete }: { onComplete: () => void }) {
  const t = useTranslations("live");
  const [step, setStep] = useState(0); // 0=pronti, 1=partenza, 2=via

  const words = [t("ready"), t("set"), t("go")];
  const colors = [
    "from-amber-500 to-orange-600",
    "from-orange-500 to-red-600",
    "from-green-500 to-emerald-600",
  ];
  const scales = ["text-6xl lg:text-9xl", "text-7xl lg:text-[10rem]", "text-8xl lg:text-[12rem]"];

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
    <div className={`min-h-screen bg-gradient-to-br ${colors[step]} flex items-center justify-center transition-all duration-300`}>
      <div key={step} className={`${scales[step]} font-black text-white animate-zoom-in-bounce drop-shadow-2xl`}>
        {words[step]}
      </div>
    </div>
  );
}

export function HostView({ session }: Props) {
  const t = useTranslations("live");
  const tc = useTranslations("common");
  const { socket, connected } = useSocket();
  const [phase, setPhase] = useState<Phase>("lobby");
  const [players, setPlayers] = useState<{ name: string; avatar?: string }[]>([]);
  const [playerCount, setPlayerCount] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<QuestionData | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answerCount, setAnswerCount] = useState({ count: 0, total: 0 });
  const [confidenceCount, setConfidenceCount] = useState({ count: 0, total: 0 });
  const [resultData, setResultData] = useState<ResultData | null>(null);
  // The overall standings screen, shown after the results when the server
  // sends them (every third question, never in the last three)
  const [showOverall, setShowOverall] = useState(false);
  const [gameOverData, setGameOverData] = useState<GameOverData | null>(null);
  const [resultsRevealed, setResultsRevealed] = useState(false);
  const [muted, setMutedState] = useState(false);
  /** Opzione «risposte a schermo intero»: cambia solo quando il server conferma */
  const [schermoIntero, setSchermoIntero] = useState(session.schermoIntero ?? false);
  const [kickTarget, setKickTarget] = useState<string | null>(null);
  const [kickError, setKickError] = useState<string | null>(null);
  /** Confirmation dialog for ending early or cancelling the game */
  const [stopAction, setStopAction] = useState<"end" | "cancel" | null>(null);
  /**
   * Podium reveal step: 0 intro, 1 third, 2 second, 3 drumroll for the
   * winner, 4 winner, 5 full leaderboard (see PODIUM_TIMELINE)
   */
  const [podiumStage, setPodiumStage] = useState(0);
  const podiumSkippedRef = useRef(false);

  const handleToggleMute = () => {
    const newVal = toggleMute();
    setMutedState(newVal);
    socket?.emit("toggleMute", { muted: newVal });
  };

  // Join session as host on mount
  useEffect(() => {
    if (!socket || !connected) return;
    socket.emit("joinSession", {
      pin: session.pin,
      playerName: "__host__",
      hostToken: session.hostToken,
    });
  }, [socket, connected, session.pin, session.hostToken]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    const handlePlayerJoined = (data: { playerName: string; playerAvatar?: string; playerCount: number }) => {
      if (data.playerName === "__host__") return;
      setPlayers((prev) => [
        ...prev.filter((p) => p.name !== data.playerName),
        { name: data.playerName, avatar: data.playerAvatar },
      ]);
      setPlayerCount(data.playerCount);
    };

    const handleGameState = (data: { status: string; currentQuestion?: number }) => {
      if (data.status === "IN_PROGRESS" && data.currentQuestion !== undefined) {
        // Host is rejoining a game in progress — set phase to question
        // The actual question data will arrive via questionStart if host emits nextQuestion
        // For now, show a "rejoin" state so host can advance
        setPhase("question");
      }
    };

    const handlePlayerLeft = (data: { playerName: string; playerCount: number }) => {
      setPlayers((prev) => prev.filter((p) => p.name !== data.playerName));
      setPlayerCount(data.playerCount);
    };

    const handlePlayerReconnected = (data: { playerName: string; playerCount: number; playerAvatar?: string }) => {
      if (data.playerName === "__host__") return;
      // Re-add to the list if they were removed (grace period expired)
      setPlayers((prev) => {
        if (prev.some((p) => p.name === data.playerName)) return prev;
        return [...prev, { name: data.playerName, avatar: data.playerAvatar }];
      });
      setPlayerCount(data.playerCount);
    };

    const handlePlayerRenamed = (data: { oldName: string; newName: string; playerAvatar?: string }) => {
      setPlayers((prev) =>
        prev.map((p) =>
          p.name === data.oldName ? { ...p, name: data.newName, avatar: data.playerAvatar ?? p.avatar } : p,
        ),
      );
    };

    const handleQuestionStart = (data: QuestionData) => {
      setCurrentQuestion(data);
      setTimeLeft(data.remainingSeconds ?? data.question.timeLimit);
      setAnswerCount({ count: 0, total: 0 });
      setConfidenceCount({ count: 0, total: 0 });
      setResultData(null);
      setResultsRevealed(false);
      setShowOverall(false);
      setPhase("question");
    };

    const handleAnswerCount = (data: { count: number; total: number }) => {
      setAnswerCount(data);
    };

    const handleConfidenceCount = (data: { count: number; total: number }) => {
      setConfidenceCount(data);
    };

    const handleQuestionResult = (data: ResultData) => {
      setResultData(data);
      setResultsRevealed(true);
      playDrumroll(1500);
    };

    const handleGameOver = (data: GameOverData) => {
      setGameOverData(data);
      setPodiumStage(0);
      podiumSkippedRef.current = false;
      setPhase("podium");
    };

    const handleGameCancelled = () => {
      window.location.href = withBasePath("/dashboard");
    };

    const handleSchermoIntero = (data: { on: boolean }) => {
      setSchermoIntero(data.on);
    };

    const handleSessionError = (data: { message: string }) => {
      if (data.message === "kickDuringQuestion") {
        setKickError("kickDuringQuestion");
        setTimeout(() => setKickError(null), 4000);
      }
    };

    socket.on("playerJoined", handlePlayerJoined);
    socket.on("gameState", handleGameState);
    socket.on("playerLeft", handlePlayerLeft);
    socket.on("playerReconnected", handlePlayerReconnected);
    socket.on("playerRenamed", handlePlayerRenamed);
    socket.on("questionStart", handleQuestionStart);
    socket.on("answerCount", handleAnswerCount);
    socket.on("confidenceCount", handleConfidenceCount);
    socket.on("questionResult", handleQuestionResult);
    socket.on("gameOver", handleGameOver);
    socket.on("sessionError", handleSessionError);
    socket.on("gameCancelled", handleGameCancelled);
    socket.on("schermoIntero", handleSchermoIntero);

    return () => {
      socket.off("playerJoined", handlePlayerJoined);
      socket.off("gameState", handleGameState);
      socket.off("playerLeft", handlePlayerLeft);
      socket.off("playerReconnected", handlePlayerReconnected);
      socket.off("playerRenamed", handlePlayerRenamed);
      socket.off("questionStart", handleQuestionStart);
      socket.off("answerCount", handleAnswerCount);
      socket.off("confidenceCount", handleConfidenceCount);
      socket.off("questionResult", handleQuestionResult);
      socket.off("gameOver", handleGameOver);
      socket.off("sessionError", handleSessionError);
      socket.off("gameCancelled", handleGameCancelled);
      socket.off("schermoIntero", handleSchermoIntero);
    };
  }, [socket]);

  // Timer countdown
  useEffect(() => {
    if (phase !== "question" || timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          playTimeUp();
          return 0;
        }
        if (t <= 6) playTick();
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase, timeLeft]);

  // Auto-transition to result phase when timer expires
  useEffect(() => {
    if (phase === "question" && timeLeft === 0) {
      setPhase("result");
    }
  }, [phase, timeLeft]);

  // Auto-transition when all answered
  useEffect(() => {
    if (phase === "question" && answerCount.total > 0 && answerCount.count >= answerCount.total) {
      setPhase("result");
    }
  }, [phase, answerCount]);

  // Final podium: reveal 3rd, 2nd, then — after a long drumroll — the winner
  useEffect(() => {
    if (phase !== "podium" || !gameOverData) return;
    const T = PODIUM_TIMELINE;
    const step = (n: number) => setPodiumStage((s) => Math.max(s, n));
    const sound = (play: () => void) => {
      if (!podiumSkippedRef.current) play();
    };
    sound(() => playDrumroll(T.third - 400));
    const ids = [
      setTimeout(() => step(1), T.third),
      setTimeout(() => step(2), T.second),
      setTimeout(() => {
        step(3);
        sound(() => playDrumroll(T.first - T.firstTease));
      }, T.firstTease),
      setTimeout(() => {
        step(4);
        sound(playFanfare);
      }, T.first),
      setTimeout(() => step(5), T.list),
    ];
    return () => ids.forEach(clearTimeout);
  }, [phase, gameOverData]);

  const skipPodiumReveal = useCallback(() => {
    if (!podiumSkippedRef.current) {
      podiumSkippedRef.current = true;
      playFanfare();
    }
    setPodiumStage(5);
  }, []);

  // Background music: play during question, stop otherwise
  useEffect(() => {
    if (phase === "question") {
      startBgm();
    } else {
      stopBgm();
    }
    return () => { stopBgm(); };
  }, [phase]);

  const handleStartGame = useCallback(() => {
    setPhase("countdown");
  }, []);

  const handleShowResults = useCallback(() => {
    socket?.emit("showResults");
    setPhase("result");
  }, [socket]);

  const handleNextQuestion = useCallback(() => {
    socket?.emit("nextQuestion");
  }, [socket]);

  const handleEndGame = useCallback(() => {
    socket?.emit("endGame");
  }, [socket]);

  const handleConfirmStop = useCallback(() => {
    if (stopAction === "end") socket?.emit("endGame");
    if (stopAction === "cancel") socket?.emit("cancelGame");
    setStopAction(null);
  }, [socket, stopAction]);

  /** "End now" / "Cancel game" buttons for the question and result screens */
  const stopButtons = (
    <>
      <button
        type="button"
        onClick={() => setStopAction("end")}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors"
        title={t("endNowHint")}
      >
        <Flag className="size-4" />
        <span className="hidden md:inline">{t("endNow")}</span>
      </button>
      <button
        type="button"
        onClick={() => setStopAction("cancel")}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-700 hover:bg-red-700 text-white text-sm font-semibold transition-colors"
        title={t("cancelGameHint")}
      >
        <Ban className="size-4" />
        <span className="hidden md:inline">{t("cancelGame")}</span>
      </button>
    </>
  );

  const stopDialog = (
    <Dialog open={stopAction !== null} onOpenChange={(open) => !open && setStopAction(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {stopAction === "cancel" ? t("cancelGameConfirmTitle") : t("endNowConfirmTitle")}
          </DialogTitle>
          <DialogDescription>
            {stopAction === "cancel" ? t("cancelGameConfirmDescription") : t("endNowConfirmDescription")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setStopAction(null)}>
            {tc("cancel")}
          </Button>
          <Button variant={stopAction === "cancel" ? "destructive" : "default"} onClick={handleConfirmStop}>
            {stopAction === "cancel" ? t("cancelGameConfirmAction") : t("endNowConfirmAction")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const handleConfirmKick = useCallback(() => {
    if (!kickTarget) return;
    socket?.emit("kickPlayer", { playerName: kickTarget });
    setKickTarget(null);
  }, [socket, kickTarget]);

  const [origin, setOrigin] = useState("");
  useEffect(() => { setOrigin(window.location.origin); }, []);

  // Domain shown in the join instructions, derived from the actual origin so a
  // self-hosted instance displays its own domain (e.g. quiz.scuola.edu.it)
  // instead of a hardcoded value. Mirrors the QR code, which already uses origin.
  const joinHost = origin ? new URL(origin).host : "";

  // Format PIN with spacing for readability (e.g. "982 025")
  const formattedPin = session.pin.length === 6
    ? `${session.pin.slice(0, 3)} ${session.pin.slice(3)}`
    : session.pin;

  /* ================================================================== */
  /*  LOBBY                                                              */
  /* ================================================================== */
  if (phase === "lobby") {

    return (
      <div className="min-h-screen live-stage text-white flex flex-col">
        {/* Top bar */}
        <header className="bg-slate-800/80 backdrop-blur border-b border-slate-700 px-6 lg:px-10 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img src={withBasePath("/logo_savint.png")} alt="SAVINT" className="w-9 h-9 object-contain shrink-0" />
            <h1 className="text-lg lg:text-xl font-bold truncate text-slate-200">{session.quiz.title}</h1>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="text-sm text-slate-400 hidden sm:inline">
              {tc("questions", { count: session.quiz.questions.length })}
            </span>
            <div className="flex items-center gap-2">
              <span className={`inline-block w-2.5 h-2.5 rounded-full ${connected ? "bg-green-400" : "bg-red-400 animate-pulse"}`} />
              <span className="text-sm text-slate-500">{connected ? "Online" : "..."}</span>
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* ── Left: JOIN instructions + PIN ── */}
          <section className="lg:w-5/12 flex flex-col items-center justify-center p-8 lg:p-12 xl:p-16 bg-gradient-to-br from-brand-blue via-blue-700 to-brand-magenta relative overflow-hidden">
            {/* Subtle decorative circles */}
            <div className="absolute -top-20 -left-20 w-64 h-64 bg-white/5 rounded-full blur-3xl" />
            <div className="absolute -bottom-32 -right-16 w-80 h-80 bg-brand-magenta/10 rounded-full blur-3xl" />

            {/* Step instructions */}
            <div className="relative z-10 text-center mb-8">
              <div className="inline-flex flex-col gap-3 text-left">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-sm font-bold">1</span>
                  <span className="text-lg lg:text-xl text-blue-100 font-medium">
                    {t("goTo")} <span className="font-bold text-white underline underline-offset-4 decoration-2">{joinHost}</span>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-sm font-bold">2</span>
                  <span className="text-lg lg:text-xl text-blue-100 font-medium">{t("enterThisPin")}</span>
                </div>
              </div>
            </div>

            {/* PIN card */}
            <div className="relative z-10 bg-white rounded-3xl px-10 lg:px-14 xl:px-20 py-6 lg:py-8 shadow-2xl shadow-black/30">
              <p className="text-xs uppercase tracking-[0.3em] text-slate-400 text-center mb-2 font-semibold">
                {t("gamePin")}
              </p>
              <p data-testid="session-pin" className="text-7xl lg:text-8xl xl:text-9xl font-black text-slate-900 tracking-[0.2em] text-center tabular-nums leading-none">
                {formattedPin}
              </p>
            </div>

            {/* QR code */}
            {origin && (
              <div className="relative z-10 mt-6 flex flex-col items-center gap-2">
                <p className="text-xs uppercase tracking-[0.2em] text-blue-200/70 font-semibold">
                  {t("orScanQr")}
                </p>
                <div className="bg-white rounded-2xl p-3 shadow-lg shadow-black/20">
                  <QRCodeSVG
                    value={`${origin}${withBasePath("/play")}?pin=${session.pin}`}
                    size={160}
                    level="M"
                    includeMargin={false}
                  />
                </div>
              </div>
            )}

            {/* Quiz info */}
            <div className="relative z-10 mt-6 flex items-center gap-4 text-blue-200 text-sm lg:text-base">
              <span>{tc("questions", { count: session.quiz.questions.length })}</span>
            </div>
          </section>

          {/* ── Right: Players + Start ── */}
          <section className="lg:w-7/12 flex flex-col p-5 lg:p-8 xl:p-10 bg-slate-900">
            {/* Players header */}
            <div className="flex items-center justify-between mb-4 shrink-0">
              <div className="flex items-center gap-3">
                <h2 className="text-xl lg:text-2xl font-bold text-slate-200">
                  {t("players")}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="bg-brand-blue/20 text-blue-300 border border-brand-blue/30 text-lg lg:text-xl font-bold px-4 py-1.5 rounded-full tabular-nums">
                  {playerCount}
                </span>
              </div>
            </div>

            {/* Players grid */}
            <div className="flex-1 bg-slate-800/50 rounded-2xl border border-slate-700/50 p-4 lg:p-6 overflow-y-auto mb-5">
              {players.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-500">
                  <span className="text-5xl lg:text-6xl mb-4 animate-float-bounce">⏳</span>
                  <p className="text-lg lg:text-xl font-medium">{t("waitingForPlayers")}</p>
                  <p className="text-sm text-slate-600 mt-1 flex items-center gap-1">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-pulse" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-pulse" style={{ animationDelay: "300ms" }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-pulse" style={{ animationDelay: "600ms" }} />
                    </span>
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 lg:gap-3 content-start">
                  {players.map((player, i) => (
                    <div
                      key={player.name}
                      data-testid="player-card"
                      className="relative bg-slate-700/70 hover:bg-slate-700 border border-slate-600/50 rounded-xl p-3 flex flex-col items-center gap-1.5 transition-all animate-score-pop"
                      style={{ animationDelay: `${i * 50}ms` }}
                    >
                      <button
                        type="button"
                        onClick={() => setKickTarget(player.name)}
                        aria-label={t("kickPlayer")}
                        title={t("kickPlayer")}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-500/80 hover:bg-red-500 text-white flex items-center justify-center transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <HostAvatar avatar={player.avatar} className={isCustomAvatar(player.avatar || "") ? "w-10 h-10 lg:w-12 lg:h-12" : "text-3xl lg:text-4xl"} />
                      <span className="text-sm lg:text-base font-semibold text-slate-200 truncate max-w-full text-center">
                        {player.name}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Opzione «risposte a schermo intero» */}
            <div className="flex items-center justify-between gap-4 mb-4 shrink-0 bg-slate-800/50 rounded-2xl border border-slate-700/50 px-4 py-3">
              <div className="min-w-0">
                <p id="opzione-schermo-intero" className="text-base lg:text-lg font-semibold text-slate-200">
                  {t("fullscreenOption")}
                </p>
                <p className="text-sm text-slate-400">{t("fullscreenOptionHelp")}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={schermoIntero}
                aria-labelledby="opzione-schermo-intero"
                onClick={() => socket?.emit("impostaSchermoIntero", { on: !schermoIntero })}
                className={`relative shrink-0 w-14 h-8 rounded-full transition-colors ${
                  schermoIntero ? "bg-green-500" : "bg-slate-600"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                    schermoIntero ? "translate-x-6" : ""
                  }`}
                />
              </button>
            </div>

            {/* Start + Mute buttons */}
            <div className="flex gap-3 shrink-0">
              <button
                onClick={handleStartGame}
                disabled={playerCount === 0}
                className={`flex-1 font-extrabold px-10 py-5 lg:py-6 rounded-2xl text-xl lg:text-2xl transition-all ${
                  playerCount === 0
                    ? "bg-slate-700 text-slate-500 cursor-not-allowed"
                    : "bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white shadow-lg shadow-green-900/30 hover:shadow-green-500/30 hover:scale-[1.01] active:scale-[0.98]"
                }`}
              >
                {playerCount === 0
                  ? t("waitingForPlayersBtn")
                  : t("startQuiz", { count: playerCount, suffix: playerCount === 1 ? "e" : "i" })}
              </button>
              <button
                onClick={handleToggleMute}
                className="w-14 lg:w-16 rounded-2xl bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center transition-colors"
                title={muted ? t("unmute") : t("mute")}
              >
                {muted ? <VolumeX className="size-6" /> : <Volume2 className="size-6" />}
              </button>
            </div>
          </section>
        </div>

        <Dialog open={kickTarget !== null} onOpenChange={(open) => !open && setKickTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("kickConfirmTitle", { name: kickTarget ?? "" })}</DialogTitle>
              <DialogDescription>{t("kickConfirmDescription")}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setKickTarget(null)}>
                {tc("cancel")}
              </Button>
              <Button variant="destructive" onClick={handleConfirmKick}>
                {t("kickConfirmAction")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {kickError && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-amber-500/95 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 z-50">
            <AlertCircle className="w-5 h-5" />
            <span>{t("kickDuringQuestion")}</span>
          </div>
        )}
      </div>
    );
  }

  /* ================================================================== */
  /*  COUNTDOWN — "Pronti, Partenza, Via!"                               */
  /* ================================================================== */
  if (phase === "countdown") {
    return (
      <CountdownScreen
        onComplete={() => {
          socket?.emit("startGame");
          setPhase("question");
        }}
      />
    );
  }

  /* ================================================================== */
  /*  QUESTION                                                           */
  /* ================================================================== */
  if (phase === "question") {
    const q = currentQuestion;
    if (!q) return null;

    const progressPercent =
      answerCount.total > 0
        ? Math.round((answerCount.count / answerCount.total) * 100)
        : 0;

    return (
      <div className="min-h-screen live-stage text-white flex flex-col">
        {/* Top bar */}
        <header className="bg-black/25 border-b border-white/10 backdrop-blur-sm px-6 lg:px-10 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-sm lg:text-base font-semibold text-slate-400">
              {t("questionHeader", { index: q.questionIndex + 1, total: q.totalQuestions })}
            </span>
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-32 lg:w-48 bg-slate-700 rounded-full h-2.5">
                <div
                  className="bg-brand-blue h-full rounded-full transition-all duration-300"
                  style={{ width: `${((q.questionIndex + 1) / q.totalQuestions) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 lg:gap-6">
            {/* PIN badge */}
            <div className="hidden sm:flex items-center gap-1.5 bg-brand-blue/30 border border-brand-blue/40 rounded-xl px-3 py-2">
              <span className="text-xs uppercase tracking-wider text-blue-300 font-semibold">PIN</span>
              <span className="text-base lg:text-lg font-bold text-white tabular-nums">{formattedPin}</span>
            </div>

            {/* Answer counter */}
            <div className="flex items-center gap-2 bg-slate-700 rounded-xl px-4 py-2">
              <span className="text-lg">✋</span>
              <span className="text-base lg:text-lg font-bold">
                {answerCount.count}
                <span className="text-slate-400 font-normal">/{answerCount.total}</span>
              </span>
            </div>

            {/* Confidence counter — only when enabled */}
            {q.question.confidenceEnabled && answerCount.count > 0 && (
              <div className={`flex items-center gap-2 rounded-xl px-4 py-2 ${
                confidenceCount.count < answerCount.count
                  ? "bg-amber-600/30 border border-amber-500/40"
                  : "bg-emerald-600/30 border border-emerald-500/40"
              }`}>
                <span className="text-lg">🎯</span>
                <span className="text-base lg:text-lg font-bold">
                  {confidenceCount.count}
                  <span className="text-slate-400 font-normal">/{answerCount.count}</span>
                </span>
              </div>
            )}

            {/* Skip to results */}
            <button
              onClick={handleShowResults}
              className="bg-brand-blue hover:bg-blue-700 text-white font-bold px-4 lg:px-6 py-2.5 rounded-full transition-all text-sm lg:text-base shadow-md hover:shadow-lg active:scale-95"
            >
              {t("skipToResults")} →
            </button>

            {/* Mute toggle */}
            <button
              onClick={handleToggleMute}
              className="p-2.5 rounded-full bg-slate-700 hover:bg-slate-600 text-white transition-colors"
              title={muted ? t("unmute") : t("mute")}
            >
              {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>

            {stopButtons}
          </div>
        </header>
        {stopDialog}

        {/* Question body */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 lg:px-16 py-8">
          {/* The timer is what the class watches: big, above the question */}
          <TimerRing
            timeLeft={timeLeft}
            total={q.question.timeLimit}
            label={t("timeLeftLabel")}
            className="size-28 lg:size-40 xl:size-44 mb-6 lg:mb-8"
          />
          <h2 className="text-3xl lg:text-5xl xl:text-6xl font-bold text-center mb-8 max-w-5xl animate-slide-up-fade leading-tight">
            {q.question.text}
          </h2>

          {q.question.mediaUrl && (
            <img
              src={q.question.mediaUrl.startsWith("/") ? withBasePath(q.question.mediaUrl) : q.question.mediaUrl}
              alt="Immagine della domanda"
              className="max-h-48 lg:max-h-72 rounded-2xl mb-8 object-contain shadow-lg"
            />
          )}
        </div>

        {/* Answer options (MULTIPLE_CHOICE) */}
        {q.question.type === "MULTIPLE_CHOICE" && (
          <div className="grid grid-cols-2 gap-3 lg:gap-4 px-6 lg:px-10 pb-6">
            {(q.question.options as MultipleChoiceOptions).choices.map(
              (choice, i) => (
                <div
                  key={i}
                  className={`bg-gradient-to-br ${ANSWER_TILES[i % ANSWER_TILES.length].gradient} rounded-2xl p-4 lg:p-6 flex items-center gap-3 lg:gap-4 shadow-lg`}
                >
                  <span className="grid size-10 lg:size-14 shrink-0 place-items-center rounded-xl bg-black/15 text-xl lg:text-3xl" aria-hidden>
                    {ANSWER_TILES[i % ANSWER_TILES.length].shape}
                  </span>
                  <span className="text-lg lg:text-3xl font-bold leading-tight">{choice.text}</span>
                </div>
              )
            )}
          </div>
        )}

        {/* True/False display */}
        {q.question.type === "TRUE_FALSE" && (
          <div className="grid grid-cols-2 gap-3 lg:gap-4 px-6 lg:px-10 pb-6">
            <div className="bg-gradient-to-br from-emerald-500 to-green-600 rounded-2xl p-6 lg:p-8 flex items-center justify-center shadow-lg">
              <span className="text-2xl lg:text-3xl font-extrabold">{tc("true")}</span>
            </div>
            <div className="bg-gradient-to-br from-red-500 to-rose-600 rounded-2xl p-6 lg:p-8 flex items-center justify-center shadow-lg">
              <span className="text-2xl lg:text-3xl font-extrabold">{tc("false")}</span>
            </div>
          </div>
        )}

        {/* MATCHING display: left column and (shuffled) right column, as players see them */}
        {q.question.type === "MATCHING" && (
          <div className="px-6 lg:px-10 pb-6 max-w-5xl mx-auto w-full">
            <div className="grid grid-cols-2 gap-4 lg:gap-8">
              <div className="flex flex-col gap-2 lg:gap-3">
                {(q.question.options as MatchingOptions).pairs.map((p, i) => (
                  <div key={i} className="flex items-center gap-3 bg-brand-blue/80 rounded-2xl px-4 py-3 lg:px-6 lg:py-4 shadow-lg">
                    <span className="grid size-8 lg:size-10 shrink-0 place-items-center rounded-lg bg-black/20 text-base lg:text-xl font-bold">{i + 1}</span>
                    <span className="text-lg lg:text-2xl font-bold leading-tight">{p.left}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2 lg:gap-3">
                {(q.question.options as MatchingOptions).pairs.map((p, i) => (
                  <div key={i} className="flex items-center gap-3 bg-slate-700 border border-slate-600 rounded-2xl px-4 py-3 lg:px-6 lg:py-4 shadow-lg">
                    <span className="grid size-8 lg:size-10 shrink-0 place-items-center rounded-lg bg-black/20 text-base lg:text-xl font-bold">{String.fromCharCode(65 + i)}</span>
                    <span className="text-lg lg:text-2xl font-bold leading-tight">{p.right}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-center text-sm lg:text-base text-slate-400 mt-3">{t("matchThePairs")}</p>
          </div>
        )}

        {/* ORDERING display: items in the (shuffled) order players see */}
        {q.question.type === "ORDERING" && (
          <div className="px-6 lg:px-10 pb-6 max-w-3xl mx-auto w-full">
            <div className="flex flex-col gap-2 lg:gap-3">
              {(q.question.options as OrderingOptions).items.map((item, i) => (
                <div key={i} className="flex items-center gap-3 bg-slate-700 border border-slate-600 rounded-2xl px-4 py-3 lg:px-6 lg:py-4 shadow-lg">
                  <span className="grid size-8 lg:size-10 shrink-0 place-items-center rounded-lg bg-black/20 text-base lg:text-xl font-bold">{String.fromCharCode(65 + i)}</span>
                  <span className="text-lg lg:text-2xl font-bold leading-tight">{item}</span>
                </div>
              ))}
            </div>
            <p className="text-center text-sm lg:text-base text-slate-400 mt-3">{t("putInOrder")}</p>
          </div>
        )}

        {/* OPEN_ANSWER display */}
        {q.question.type === "OPEN_ANSWER" && (
          <div className="px-6 lg:px-10 pb-6 flex justify-center">
            <div className="bg-slate-800 rounded-2xl px-8 py-6 flex items-center gap-3 border border-slate-700">
              <span className="text-4xl lg:text-5xl">✍️</span>
              <span className="text-xl lg:text-2xl font-semibold text-slate-300">{t("typeYourAnswer")}</span>
            </div>
          </div>
        )}

        {/* SPOT_ERROR display */}
        {q.question.type === "SPOT_ERROR" && (
          <div className="px-6 lg:px-10 pb-6 max-w-3xl mx-auto w-full">
            <div className="bg-slate-800 rounded-2xl p-4 lg:p-6 font-mono text-sm lg:text-base space-y-1">
              {((q.question.options as any).lines as string[]).map((line, i) => (
                <div key={i} className="flex gap-3 px-3 py-1.5 rounded-lg hover:bg-slate-700/50">
                  <span className="text-slate-500 w-6 text-right shrink-0">{i + 1}</span>
                  <span className="text-green-300">{line}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* NUMERIC_ESTIMATION display */}
        {q.question.type === "NUMERIC_ESTIMATION" && (
          <div className="px-6 lg:px-10 pb-6 flex justify-center">
            <div className="bg-slate-800 rounded-2xl px-8 py-6 flex items-center gap-3 border border-slate-700">
              <span className="text-4xl lg:text-5xl">🔢</span>
              <span className="text-xl lg:text-2xl font-semibold text-slate-300">
                {t("enterNumericValue")}
                {(q.question.options as any).unit && (
                  <span className="text-slate-400 ml-2">({(q.question.options as any).unit})</span>
                )}
              </span>
            </div>
          </div>
        )}

        {/* IMAGE_HOTSPOT display */}
        {q.question.type === "IMAGE_HOTSPOT" && (
          <div className="px-6 lg:px-10 pb-6 flex justify-center">
            <div className="bg-slate-800 rounded-2xl p-4 border border-slate-700">
              <img
                src={((q.question.options as any).imageUrl || "").startsWith("/") ? withBasePath((q.question.options as any).imageUrl) : (q.question.options as any).imageUrl}
                alt="Hotspot"
                className="max-h-64 lg:max-h-96 rounded-xl"
              />
              <p className="text-center text-sm text-slate-400 mt-2">{t("tapCorrectPoint")}</p>
            </div>
          </div>
        )}

        {/* CODE_COMPLETION display */}
        {q.question.type === "CODE_COMPLETION" && (
          <div className="px-6 lg:px-10 pb-6 max-w-3xl mx-auto w-full">
            <div className="bg-slate-800 rounded-2xl p-4 lg:p-6 font-mono text-sm lg:text-base space-y-1">
              {((q.question.options as any).codeLines as string[]).map((line, i) => (
                <div key={i} className="flex gap-3 px-3 py-1.5 rounded-lg">
                  <span className="text-slate-500 w-6 text-right shrink-0">{i + 1}</span>
                  {i === (q.question.options as any).blankLineIndex ? (
                    <span className="text-amber-400 font-bold animate-pulse">{"??? ←"}</span>
                  ) : (
                    <span className="text-green-300">{line}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Progress bar */}
        <div className="px-6 lg:px-10 pb-4">
          <div className="bg-slate-800 rounded-full h-3 lg:h-4 overflow-hidden border border-slate-700">
            <div
              className="bg-gradient-to-r from-green-400 to-emerald-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="text-center text-sm text-slate-500 mt-2">
            {t("answeredPercent", { value: progressPercent })}
          </p>
        </div>
      </div>
    );
  }

  /* ================================================================== */
  /*  RESULT                                                             */
  /* ================================================================== */
  if (phase === "result") {
    const q = currentQuestion;
    const isLastQuestion = q && q.questionIndex + 1 >= q.totalQuestions;

    if (showOverall && resultData?.overallRanking) {
      return (
        <div className="min-h-screen live-stage text-white flex flex-col">
          <header className="bg-black/25 border-b border-white/10 backdrop-blur-sm px-6 lg:px-10 py-4 flex items-center justify-between">
            <h2 className="text-xl lg:text-2xl font-bold">🏆 {t("overallStandings")}</h2>
            <span className="text-sm lg:text-base text-slate-400">
              {t("overallAfter", { index: q ? q.questionIndex + 1 : "", total: q?.totalQuestions ?? "" })}
            </span>
          </header>
          <div className="flex-1 flex flex-col items-center justify-center gap-8 px-6 lg:px-10 py-8">
            <div className="w-full max-w-3xl space-y-3 lg:space-y-4">
              {resultData.overallRanking.map((entry, i) => (
                <div
                  key={entry.playerName}
                  className="flex items-center justify-between bg-slate-800/90 border border-slate-600/60 rounded-2xl px-5 lg:px-7 py-4 lg:py-5 animate-slide-up-dramatic"
                  style={{ animationDelay: `${(resultData.overallRanking!.length - i) * 250}ms` }}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="text-2xl lg:text-3xl font-black text-amber-300 w-9 shrink-0 tabular-nums">{i + 1}</span>
                    <HostAvatar avatar={entry.playerAvatar} className={isCustomAvatar(entry.playerAvatar || "") ? "w-10 h-10 lg:w-12 lg:h-12" : "text-3xl lg:text-4xl"} />
                    <span className="font-bold text-xl lg:text-3xl truncate">{entry.playerName}</span>
                  </div>
                  <span className="text-xl lg:text-3xl font-extrabold tabular-nums">{entry.score}</span>
                </div>
              ))}
            </div>
            <button
              onClick={handleNextQuestion}
              className="w-full max-w-3xl bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white font-extrabold px-8 py-5 lg:py-6 rounded-2xl text-xl lg:text-2xl transition-all shadow-lg shadow-green-900/30 hover:scale-[1.02] active:scale-[0.98]"
            >
              {t("nextQuestion")}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen live-stage text-white flex flex-col">
        {/* Top bar */}
        <header className="bg-black/25 border-b border-white/10 backdrop-blur-sm px-6 lg:px-10 py-4 flex items-center justify-between">
          <h2 className="text-xl lg:text-2xl font-bold">
            {t("resultsHeader", { index: q ? q.questionIndex + 1 : "" })}
          </h2>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-1.5 bg-brand-blue/30 border border-brand-blue/40 rounded-xl px-3 py-2">
              <span className="text-xs uppercase tracking-wider text-blue-300 font-semibold">PIN</span>
              <span className="text-base lg:text-lg font-bold text-white tabular-nums">{formattedPin}</span>
            </div>
            <span className="text-sm lg:text-base text-slate-400">
              {q ? `${q.questionIndex + 1} / ${q.totalQuestions}` : ""}
            </span>
            <button
              onClick={handleToggleMute}
              className="p-2.5 rounded-full bg-slate-700 hover:bg-slate-600 text-white transition-colors"
              title={muted ? t("unmute") : t("mute")}
            >
              {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>

            {stopButtons}
          </div>
        </header>
        {stopDialog}

        {/* Question text reminder */}
        {q && (
          <div className="mx-6 lg:mx-10 mt-4 bg-slate-800/80 border border-slate-700 rounded-2xl px-6 py-4">
            <p className="text-lg lg:text-xl xl:text-2xl font-semibold text-white text-center leading-relaxed">
              {q.question.text}
            </p>
          </div>
        )}

        {!resultsRevealed ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <span className="text-7xl">📊</span>
            <p className="text-xl lg:text-2xl text-slate-400">{t("readyToShowResults")}</p>

            {/* Warning: confidence responses still pending */}
            {q?.question.confidenceEnabled && answerCount.count > 0 && confidenceCount.count < answerCount.count && (
              <div className="bg-amber-600/20 border border-amber-500/40 rounded-xl px-6 py-3 text-amber-200 text-sm lg:text-base flex items-center gap-3">
                <span className="text-xl">🎯</span>
                <span>
                  {t("confidencePending", {
                    count: confidenceCount.count,
                    total: answerCount.count,
                  })}
                </span>
              </div>
            )}

            <button
              onClick={handleShowResults}
              className="bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-900 font-extrabold px-10 lg:px-14 py-4 lg:py-5 rounded-2xl text-xl lg:text-2xl transition-all shadow-lg shadow-amber-900/30 hover:scale-105 active:scale-95"
            >
              {t("showResults")}
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-6 p-6 lg:p-10 overflow-auto">
            {/* Correct answer — only for types where chart can't show it */}
            {resultData && q?.question.type !== "MULTIPLE_CHOICE" && q?.question.type !== "TRUE_FALSE" && (
              <div className="bg-emerald-800/40 border border-emerald-600/50 rounded-2xl p-5 lg:p-6">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xl">✅</span>
                  <h3 className="text-lg lg:text-xl font-bold text-emerald-300">{t("correctAnswer")}</h3>
                </div>
                <CorrectAnswerDisplay type={q?.question.type} options={resultData.correctAnswer} />
              </div>
            )}

            {/* Distribution + Leaderboard side by side */}
            <div className="flex-1 flex flex-col lg:flex-row gap-6">
            {resultData && (
              <section className="lg:w-3/5 flex flex-col">
              <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6 lg:p-8 flex flex-col flex-1">
                <div className="flex items-center gap-2 mb-6">
                  <span className="text-2xl">📊</span>
                  <h3 className="text-xl lg:text-2xl font-bold">{t("answerDistribution")}</h3>
                </div>
                <div className="flex-1 flex flex-col justify-center gap-2 lg:gap-3">
                  {(() => {
                    const entries = Object.entries(resultData.distribution);
                    const maxVal = Math.max(...entries.map(([, v]) => v), 1);
                    const correctTexts = new Set<string>();
                    if (q?.question.type === "MULTIPLE_CHOICE") {
                      const choices = (resultData.correctAnswer as MultipleChoiceOptions)?.choices ?? [];
                      choices.filter(c => c.isCorrect).forEach(c => correctTexts.add(c.text));
                    } else if (q?.question.type === "TRUE_FALSE") {
                      const tf = resultData.correctAnswer as { correct: boolean };
                      correctTexts.add(String(tf.correct));
                    }
                    return entries.map(([key, value], i) => {
                      const widthPercent = (value / maxVal) * 100;
                      const isCorrect = correctTexts.has(key);
                      const label = q?.question.type === "TRUE_FALSE" ? (key === "true" ? tc("true") : tc("false")) : key;
                      return (
                        <div
                          key={key}
                          className={`flex items-center gap-3 rounded-xl px-3 py-2 animate-slot-reveal ${isCorrect ? "bg-emerald-500/20 ring-2 ring-emerald-400/70" : correctTexts.size > 0 ? "opacity-55" : ""}`}
                          style={{ animationDelay: `${i * 150}ms` }}
                        >
                          {/* Answer label */}
                          <div className="w-[40%] shrink-0 flex items-center gap-2 min-w-0">
                            {q?.question.type === "MULTIPLE_CHOICE" && (
                              <span className={`grid size-7 lg:size-9 shrink-0 place-items-center rounded-lg text-sm lg:text-lg ${ANSWER_TILES[i % ANSWER_TILES.length].solid}`} aria-hidden>
                                {ANSWER_TILES[i % ANSWER_TILES.length].shape}
                              </span>
                            )}
                            {isCorrect && <span className="text-emerald-400 text-lg lg:text-2xl font-black shrink-0">✓</span>}
                            <span className={`text-base lg:text-xl leading-tight line-clamp-2 ${isCorrect ? "text-white font-bold" : "text-slate-200"}`} title={label}>
                              {label}
                            </span>
                          </div>
                          {/* Bar */}
                          <div className="flex-1 flex items-center gap-2">
                            <div className="flex-1 bg-slate-700/50 rounded-lg h-8 lg:h-10 overflow-hidden">
                              <div
                                className={`h-full bg-gradient-to-r ${ANSWER_TILES[i % ANSWER_TILES.length].gradient} rounded-lg transition-all duration-1000 flex items-center justify-end pr-2`}
                                style={{ width: `${Math.max(widthPercent, 4)}%`, transitionDelay: `${i * 150}ms` }}
                              >
                                {widthPercent > 15 && (
                                  <span className="text-sm lg:text-base font-bold text-white/90">{value}</span>
                                )}
                              </div>
                            </div>
                            {widthPercent <= 15 && (
                              <span className="text-sm lg:text-base font-bold text-slate-300 w-6 shrink-0">{value}</span>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
              </section>
            )}

            {/* Leaderboard + actions */}
            <section className="lg:w-2/5 flex flex-col gap-6">
              {/* Only this question's ranking, after every question: the
                  overall standings stay a secret until the podium */}
              {resultData && (
                <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6 lg:p-8 flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">⚡</span>
                    <h3 className="text-xl lg:text-2xl font-bold">{t("bestThisQuestion")}</h3>
                  </div>
                  <p className="text-sm text-slate-400 mb-5">
                    {resultData.overallRanking ? t("overallComing") : t("finalStandingsSecret")}
                  </p>
                  {resultData.questionRanking.length === 0 ? (
                    <p className="text-slate-400">{t("nobodyScored")}</p>
                  ) : (
                    <div className="space-y-3">
                      {resultData.questionRanking.map((entry, i) => (
                        <div
                          key={entry.playerName}
                          className="bg-slate-700/50 border border-slate-600/50 rounded-xl px-4 lg:px-5 py-3 lg:py-4 animate-slide-up-dramatic"
                          style={{ animationDelay: `${i * 150 + 500}ms` }}
                        >
                          <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3 lg:gap-4 min-w-0">
                            <span className="text-xl lg:text-2xl font-black text-slate-400 w-7 shrink-0 tabular-nums">{i + 1}</span>
                            <HostAvatar avatar={entry.playerAvatar} className={isCustomAvatar(entry.playerAvatar || "") ? "w-8 h-8 lg:w-10 lg:h-10" : "text-2xl lg:text-3xl"} />
                            <span className="font-bold text-base lg:text-xl truncate">{entry.playerName}</span>
                          </div>
                          <span className="text-green-400 text-lg lg:text-xl font-extrabold bg-green-400/10 px-3 py-1 rounded-lg tabular-nums">
                            +{entry.points}
                          </span>
                          </div>
                          {entry.breakdown && <BreakdownLine breakdown={entry.breakdown} />}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Action button */}
              <div className="flex">
                {isLastQuestion ? (
                  <button
                    onClick={handleEndGame}
                    className="w-full bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-900 font-extrabold px-8 py-5 lg:py-6 rounded-2xl text-xl lg:text-2xl transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                  >
                    {t("showPodium")}
                  </button>
                ) : resultData?.overallRanking ? (
                  <button
                    onClick={() => setShowOverall(true)}
                    className="w-full bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-900 font-extrabold px-8 py-5 lg:py-6 rounded-2xl text-xl lg:text-2xl transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                  >
                    🏆 {t("showOverallStandings")}
                  </button>
                ) : (
                  <button
                    onClick={handleNextQuestion}
                    className="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white font-extrabold px-8 py-5 lg:py-6 rounded-2xl text-xl lg:text-2xl transition-all shadow-lg shadow-green-900/30 hover:scale-[1.02] active:scale-[0.98]"
                  >
                    {t("nextQuestion")}
                  </button>
                )}
              </div>
            </section>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ================================================================== */
  /*  PODIUM                                                             */
  /* ================================================================== */
  if (phase === "podium" && gameOverData) {
    const medals = ["🥇", "🥈", "🥉"];
    const podiumBg = [
      "from-amber-400 to-yellow-500",
      "from-slate-300 to-slate-400",
      "from-amber-600 to-orange-700",
    ];
    const podiumHeights = ["h-44 lg:h-56", "h-32 lg:h-40", "h-24 lg:h-32"];
    const podiumOrder = [1, 0, 2]; // Display: 2nd, 1st, 3rd
    // Stage at which each position (index 0 = 1st) is revealed
    const revealAt = [4, 2, 1];
    const stage = podiumStage;
    const caption =
      stage === 0 ? t("podiumIntro")
      : stage === 1 ? t("podiumThird")
      : stage === 2 ? t("podiumSecond")
      : stage === 3 ? t("podiumFirstTease")
      : t("podiumFirst");

    return (
      <div className="relative min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white flex flex-col overflow-hidden">
        {stage >= 4 && <HostConfetti />}
        {stage === 4 && <div className="pointer-events-none fixed inset-0 z-40 bg-white animate-screen-flash opacity-0" />}

        {/* Header */}
        <header className="text-center pt-8 lg:pt-12 pb-4 relative z-10">
          <div className="absolute top-4 right-6 lg:right-10 hidden sm:flex items-center gap-1.5 bg-brand-blue/30 border border-brand-blue/40 rounded-xl px-3 py-2">
            <span className="text-xs uppercase tracking-wider text-blue-300 font-semibold">PIN</span>
            <span className="text-base lg:text-lg font-bold text-white tabular-nums">{formattedPin}</span>
          </div>
          {stage < 5 && (
            <button
              type="button"
              onClick={skipPodiumReveal}
              className="absolute top-4 left-6 lg:left-10 px-3 py-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-sm font-semibold transition-colors"
            >
              {t("skipReveal")} ⏭
            </button>
          )}
          <h2 className="text-4xl lg:text-6xl font-black animate-zoom-in-bounce">{t("podiumTitle")}</h2>
          <p className="text-lg lg:text-xl text-slate-400 mt-2">{session.quiz.title}</p>
          <p
            key={stage}
            className={`mt-6 text-2xl lg:text-4xl font-extrabold animate-caption-in ${
              stage === 3 ? "text-amber-300" : stage >= 4 ? "text-amber-400" : "text-slate-200"
            }`}
            aria-live="polite"
          >
            {caption}
          </p>
        </header>

        {/* Top 3 podium visual: empty steps with a "?" until revealed */}
        <div className="relative flex-1 flex items-end justify-center gap-3 lg:gap-6 px-6 lg:px-16 pb-0 min-h-[24rem]">
          {podiumOrder.map((position) => {
            const player = gameOverData.podium.find((p) => p.position === position + 1);
            const revealed = stage >= revealAt[position];
            const isWinner = position === 0;
            const teasing = isWinner && stage === 3;
            if (!player) return <div key={position} className="flex-1 max-w-[220px]" />;
            return (
              <div key={position} className="relative flex-1 max-w-[220px] flex flex-col items-center">
                {isWinner && revealed && <div className="podium-rays" aria-hidden />}
                <div className="relative z-10 flex flex-col items-center min-h-[11rem] lg:min-h-[13rem] justify-end w-full">
                  {revealed ? (
                    <div className="flex flex-col items-center animate-winner-drop w-full">
                      {isWinner && <span className="text-4xl lg:text-5xl mb-1 animate-float-bounce">👑</span>}
                      <HostAvatar
                        avatar={player.playerAvatar}
                        className={isCustomAvatar(player.playerAvatar || "")
                          ? `${isWinner ? "w-28 h-28 lg:w-36 lg:h-36" : "w-20 h-20 lg:w-28 lg:h-28"} mb-2`
                          : `${isWinner ? "text-7xl lg:text-8xl" : "text-5xl lg:text-7xl"} mb-2`}
                      />
                      <span className="text-3xl lg:text-4xl mb-1">{medals[position]}</span>
                      <span className={`font-extrabold mb-1 text-center truncate max-w-full ${isWinner ? "text-2xl lg:text-4xl text-amber-300" : "text-lg lg:text-2xl"}`}>
                        {player.playerName}
                      </span>
                      <span className="text-sm lg:text-lg text-slate-300 mb-3 font-semibold animate-count-up-pop" style={{ animationDelay: "500ms" }}>
                        {t("pointsCount", { score: player.score })}
                      </span>
                    </div>
                  ) : (
                    <span className={`text-6xl lg:text-7xl font-black text-slate-500 mb-4 ${teasing ? "animate-drum-shake text-amber-300" : "animate-mystery-pulse"}`}>
                      ?
                    </span>
                  )}
                </div>
                <div
                  className={`${podiumHeights[position]} w-full bg-gradient-to-t ${podiumBg[position]} rounded-t-2xl flex items-start justify-center pt-4 animate-podium-rise transition-all duration-700 ${
                    revealed ? "" : "opacity-40 saturate-0"
                  } ${teasing ? "animate-drum-shake" : ""} ${isWinner && revealed ? "shadow-[0_0_60px_rgba(251,191,36,0.6)]" : ""}`}
                  style={{ animationDelay: `${(2 - position) * 200}ms` }}
                >
                  <span className="text-4xl lg:text-5xl font-black text-white/80">{position + 1}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Full results, after the winner */}
        {stage >= 5 && (
          <section className="relative z-10 bg-slate-800 border-t border-slate-700 px-6 lg:px-16 py-6 lg:py-8 animate-slide-up-fade">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-xl">📋</span>
                <h3 className="text-lg lg:text-xl font-bold">{t("fullLeaderboard")}</h3>
              </div>
              <div className="space-y-2">
                {gameOverData.fullResults.map((entry, i) => (
                  <div
                    key={entry.playerName}
                    className={`flex items-center justify-between border rounded-xl px-4 lg:px-5 py-2.5 lg:py-3 animate-slide-up-fade ${
                      i < 3 ? "bg-amber-500/10 border-amber-500/30" : "bg-slate-700/50 border-slate-600/50"
                    }`}
                    style={{ animationDelay: `${i * 80}ms` }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-black text-slate-500 w-8 text-lg">{i < 3 ? medals[i] : `${i + 1}.`}</span>
                      <HostAvatar avatar={entry.playerAvatar} className={isCustomAvatar(entry.playerAvatar || "") ? "w-8 h-8 lg:w-10 lg:h-10" : "text-xl lg:text-2xl"} />
                      <span className="font-semibold text-base lg:text-lg">{entry.playerName}</span>
                    </div>
                    <span className="font-extrabold text-lg lg:text-xl">{entry.score} pt</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Footer action */}
        <footer className="bg-slate-900 border-t border-slate-700 px-6 lg:px-16 py-5 flex flex-col items-center gap-3">
          <Link
            href="/dashboard"
            className="bg-gradient-to-r from-brand-blue to-brand-magenta hover:opacity-90 text-white font-extrabold px-10 lg:px-14 py-4 lg:py-5 rounded-2xl text-lg lg:text-xl transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98]"
          >
            {t("backToDashboard")}
          </Link>
          <p className="text-xs text-slate-500">
            SAVINT v{process.env.NEXT_PUBLIC_APP_VERSION} — {t("madeBy")} Cristian Virgili · {t("updated")}{" "}
            {(process.env.NEXT_PUBLIC_APP_BUILD_DATE ?? "").split("-").reverse().join("/")} · AGPL-3.0 ·{" "}
            <a href="https://www.savint.it" target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-300">
              savint.it
            </a>{" "}
            ·{" "}
            <Link href="/help" className="underline hover:text-slate-300">Help</Link>
          </p>
        </footer>
      </div>
    );
  }

  return null;
}
