import type { QuestionType } from "@prisma/client";
import type { EventoOsservatore, MotivoUscita, StatoOsservatore } from "@/lib/live-osservatore";

// Question option schemas per type
export type MultipleChoiceOptions = {
  choices: { text: string; isCorrect: boolean }[];
};

export type TrueFalseOptions = {
  correct: boolean;
};

export type OpenAnswerOptions = {
  acceptedAnswers: string[];
};

export type OrderingOptions = {
  items: string[];
  correctOrder: number[];
};

export type MatchingOptions = {
  pairs: { left: string; right: string }[];
};

export type SpotErrorOptions = {
  lines: string[];
  errorIndices: number[];
  explanation?: string;
};

export type NumericEstimationOptions = {
  correctValue: number;
  tolerance: number;
  maxRange: number;
  unit?: string;
};

export type ImageHotspotOptions = {
  imageUrl: string;
  hotspot: { x: number; y: number; radius: number };
  tolerance: number;
};

export type CodeCompletionOptions = {
  codeLines: string[];
  blankLineIndex: number;
  correctAnswer: string;
  mode: "choice" | "text";
  choices?: string[];
};

export type QuestionOptions =
  | MultipleChoiceOptions
  | TrueFalseOptions
  | OpenAnswerOptions
  | OrderingOptions
  | MatchingOptions
  | SpotErrorOptions
  | NumericEstimationOptions
  | ImageHotspotOptions
  | CodeCompletionOptions;

// Answer value schemas per type
export type MultipleChoiceValue = { selected: number[] };
export type TrueFalseValue = { selected: boolean };
export type OpenAnswerValue = { text: string };
export type OrderingValue = { order: number[]; orderedTexts: string[] };
export type MatchingValue = { matches: [number, number][]; matchedPairs: { left: string; right: string }[] };
export type SpotErrorValue = { selected: number[] };
export type NumericEstimationValue = { value: number };
export type ImageHotspotValue = { x: number; y: number };
export type CodeCompletionValue = { text: string } | { selected: number };

export type AnswerValue =
  | MultipleChoiceValue
  | TrueFalseValue
  | OpenAnswerValue
  | OrderingValue
  | MatchingValue
  | SpotErrorValue
  | NumericEstimationValue
  | ImageHotspotValue
  | CodeCompletionValue;

// Socket.io events
/** How a live answer earned its points (see scoreAnswer in scoring.ts):
 * correctness + speed + confidence = points. */
export interface PointsBreakdown {
  correctness: number;
  speed: number;
  /** Bonus or penalty of the declared confidence; null when not asked or not given */
  confidence: number | null;
  responseTimeMs: number;
}

export interface ServerToClientEvents {
  playerJoined: (data: { playerName: string; playerCount: number; playerAvatar?: string }) => void;
  playerLeft: (data: { playerName: string; playerCount: number }) => void;
  playerReconnected: (data: { playerName: string; playerCount: number; playerAvatar?: string }) => void;
  rejoinSuccess: (data: {
    totalScore: number;
    currentQuestion?: number;
    totalQuestions: number;
    phase: "waiting" | "question" | "feedback";
    /** The picture the player had: a reloaded page has forgotten it */
    playerAvatar?: string;
    /** Il docente chiede le risposte a schermo intero */
    schermoIntero?: boolean;
  }) => void;
  questionStart: (data: {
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
    /** Seconds really left, when the question is not starting right now (reconnection, late join) */
    remainingSeconds?: number;
  }) => void;
  answerCount: (data: { count: number; total: number }) => void;
  confidenceCount: (data: { count: number; total: number }) => void;
  questionResult: (data: {
    correctAnswer: QuestionOptions;
    distribution: Record<string, number>;
    /**
     * Best of this question only (points earned now, highest first), each
     * with how the points were earned.
     */
    questionRanking: { playerName: string; points: number; playerAvatar?: string; breakdown?: PointsBreakdown }[];
    /**
     * Overall standings (top 5), sent only every third question and never
     * in the last three (see live-classifica.ts): the end stays the
     * podium's surprise.
     */
    overallRanking?: { playerName: string; score: number; playerAvatar?: string }[];
  }) => void;
  /** Answer stored; the outcome arrives later with answerFeedback */
  answerReceived: (data: { confidenceEnabled: boolean }) => void;
  /** Outcome of the player's answer, sent when the host reveals the answer */
  answerFeedback: (data: {
    isCorrect: boolean;
    score: number;
    totalScore: number;
    classCorrectPercent: number;
    confidenceEnabled?: boolean;
    /** How the points were earned (absent if the player did not answer) */
    breakdown?: PointsBreakdown;
  }) => void;
  playerStats: (data: {
    /** Overall position; 0 on the last question (kept for the podium) */
    position: number;
    totalPlayers: number;
    responseTimeMs: number;
    correctCount: number;
    totalAnswered: number;
    streak: number;
    /** Overall position, only when the board shows the overall standings */
    overallPosition?: number;
  }) => void;
  gameOver: (data: {
    podium: { playerName: string; score: number; position: number; playerAvatar?: string }[];
    fullResults: { playerName: string; score: number; playerAvatar?: string }[];
  }) => void;
  sessionError: (data: { message: string }) => void;
  gameState: (data: {
    status: string;
    currentQuestion?: number;
    sessionId: string;
    /** Secret for this player: needed to rejoin or reclaim the name */
    playerToken?: string;
    /** Il docente chiede le risposte a schermo intero */
    schermoIntero?: boolean;
  }) => void;
  muteChanged: (data: { muted: boolean }) => void;
  /** The host cancelled the game: nothing is kept */
  gameCancelled: () => void;
  kicked: (data: { reason: "host" }) => void;
  playerRenamed: (data: { oldName: string; newName: string; playerAvatar?: string }) => void;
  renameSuccess: (data: { newName: string }) => void;
  /** Solo all'osservatore: fotografia completa della partita */
  statoOsservatore: (data: StatoOsservatore) => void;
  /** Solo all'osservatore: uscita, rientro o risposta di un giocatore */
  eventoOsservatore: (data: EventoOsservatore) => void;
  /** Partita finita o annullata. */
  fineOsservazione: () => void;
  /** Opzione «risposte a schermo intero» cambiata dal docente (a tutta la stanza) */
  schermoIntero: (data: { on: boolean }) => void;
}

export interface ClientToServerEvents {
  joinSession: (data: {
    pin: string;
    playerName: string;
    playerEmail?: string;
    playerAvatar?: string;
    /** Token received on a previous join of this name (to reclaim it) */
    playerToken?: string;
    /** Required to join as __host__; issued by the teacher's page */
    hostToken?: string;
  }) => void;
  rejoinSession: (data: { sessionId: string; playerName: string; playerToken?: string }) => void;
  startGame: () => void;
  nextQuestion: () => void;
  submitAnswer: (data: { value: AnswerValue }) => void;
  showResults: () => void;
  endGame: () => void;
  submitConfidence: (data: { confidenceLevel: number }) => void;
  leaveSession: () => void;
  toggleMute: (data: { muted: boolean }) => void;
  kickPlayer: (data: { playerName: string }) => void;
  renamePlayer: (data: { newName: string }) => void;
  changeAvatar: (data: { avatar: string }) => void;
  /** Host only: stop the game and delete it with all its answers */
  cancelGame: () => void;
  /** Presenza del giocatore durante la domanda */
  ps: (data: { on: boolean; m?: MotivoUscita }) => void;
  /** Osservatore in sola lettura (secondo computer del docente) */
  osserva: (data: { sessionId: string; token: string }) => void;
  /** Solo docente, solo in sala d'attesa. */
  impostaSchermoIntero: (data: { on: boolean }) => void;
  /** Il giocatore dice se il suo browser può andare a schermo intero. */
  sf: (data: { ok: boolean }) => void;
}
