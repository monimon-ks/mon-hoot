export type QType = "quiz" | "tf";
export type PointsMode = 0 | 1 | 2; // none | standard | double
export type Difficulty = 1 | 2 | 3;

export interface Question {
  id: string;
  type: QType;
  question: string;
  options: string[];
  correctIndex: number;
  timerSec: number;
  points: PointsMode;
  difficulty: Difficulty;
  topic: string;
  explanation?: string;
}

export interface QSet {
  id: string;
  name: string;
  createdAt: number;
  questions: Question[];
  imageIds?: string[];
}

export type BotPreset = "office" | "competitive" | "final";

export interface Settings {
  botCount: number;
  preset: BotPreset;
  streakBonus: boolean;
  sounds: boolean;
  previewSec: number;
  nickname: string;
  /** phone = texts on the big screen, only colored shapes on your phone (like the real event). */
  layout: "phone" | "classic";
}

export const DEFAULT_SETTINGS: Settings = {
  botCount: 300,
  preset: "competitive",
  streakBonus: false,
  sounds: true,
  previewSec: 5,
  nickname: "You",
  layout: "phone",
};

export interface BotAnswer {
  choice: number | null; // null = no answer (timeout)
  timeMs: number;
  correct: boolean;
}

export interface AnswerRecord {
  qid: string;
  question: string;
  choice: number | null;
  correctIndex: number;
  timeMs: number;
  correct: boolean;
  points: number; // includes streak bonus
  maxPoints: number;
  streak: number;
  rankAfter: number;
  totalAfter: number;
  leaderTotalAfter: number;
  topic: string;
  difficulty: Difficulty;
  timerSec: number;
}

export interface GameRecord {
  id: string;
  setId: string;
  setName: string;
  playedAt: number;
  seed: number;
  settings: Settings;
  players: number;
  answers: AnswerRecord[];
  finalRank: number;
  finalScore: number;
  winnerScore: number;
  winnerName: string;
  top10AvgTimeMs: number;
  /** Snapshot so insights can replay the exact game later. */
  questions?: Question[];
}

export const TIMER_OPTIONS = [5, 10, 20, 30, 60, 90, 120, 240];
