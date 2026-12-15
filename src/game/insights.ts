import type { AnswerRecord, GameRecord } from "./types";
import { replayFinalRank, type PlayerAnswer, type PreparedGame } from "./engine";

export interface GroupStat {
  key: string;
  total: number;
  correct: number;
  accuracy: number;
  avgTimeMs: number;
}

export interface WinPath {
  alreadyWon: boolean;
  /** Seconds faster per answered question (same answers) needed for #1; null if speed alone can't do it. */
  fasterBySec: number | null;
  /** Extra correct answers (at your average speed) needed for #1, after speed-only fails. */
  extraCorrect: number | null;
  /** When even fixing every miss isn't enough: seconds faster per question needed on top of all-correct. */
  thenFasterBySec: number | null;
  maxRankWithInstantAnswers: number;
}

export interface Insights {
  accuracy: number;
  avgTimeMs: number;
  avgCorrectTimeMs: number;
  lostToSlowness: number;
  lostToWrong: number;
  maxPossible: number;
  top10AvgTimeMs: number;
  byTopic: GroupStat[];
  byDifficulty: GroupStat[];
  hesitations: AnswerRecord[];
  streakBreaks: number;
  longestStreak: number;
  rankTrajectory: { q: number; rank: number }[];
  winPath: WinPath | null;
  tips: string[];
}

function group(answers: AnswerRecord[], keyOf: (a: AnswerRecord) => string): GroupStat[] {
  const map = new Map<string, AnswerRecord[]>();
  for (const a of answers) map.set(keyOf(a), [...(map.get(keyOf(a)) ?? []), a]);
  return [...map.entries()]
    .map(([key, list]) => {
      const correct = list.filter((a) => a.correct).length;
      return {
        key,
        total: list.length,
        correct,
        accuracy: correct / list.length,
        avgTimeMs: list.reduce((s, a) => s + a.timeMs, 0) / list.length,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy);
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Binary-search the uniform speed-up (s) that gets the player to rank 1 with these answers; null if impossible. */
function speedToWin(game: PreparedGame, base: PlayerAnswer[]): number | null {
  if (replayFinalRank(game, base.map((a) => ({ ...a, timeMs: 0 }))).rank !== 1) return null;
  let lo = 0;
  let hi = Math.max(...base.map((a) => a.timeMs));
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const r = replayFinalRank(game, base.map((a) => ({ ...a, timeMs: Math.max(0, a.timeMs - mid) }))).rank;
    if (r === 1) hi = mid;
    else lo = mid;
  }
  return Math.max(0.1, Math.ceil(hi / 100) / 10);
}

export function solveWinPath(game: PreparedGame, answers: AnswerRecord[]): WinPath {
  const base: PlayerAnswer[] = answers.map((a) => ({ choice: a.choice, timeMs: a.timeMs }));
  const finalRank = answers[answers.length - 1].rankAfter;
  const instant = replayFinalRank(game, base.map((a) => ({ ...a, timeMs: 0 }))).rank;
  if (finalRank === 1) return { alreadyWon: true, fasterBySec: 0, extraCorrect: 0, thenFasterBySec: null, maxRankWithInstantAnswers: 1 };

  const fasterBySec = speedToWin(game, base);
  let thenFasterBySec: number | null = null;

  let extraCorrect: number | null = null;
  if (fasterBySec === null) {
    const avgCorrect = mean(answers.filter((a) => a.correct).map((a) => a.timeMs)) || 3000;
    const fixed = [...base];
    // Flip the highest-value misses first (double-points questions, then in order).
    const misses = answers
      .map((a, i) => ({ a, i }))
      .filter(({ a }) => !a.correct && a.maxPoints > 0)
      .sort((x, y) => y.a.maxPoints - x.a.maxPoints);
    for (let k = 0; k < misses.length; k++) {
      const { a, i } = misses[k];
      fixed[i] = { choice: a.correctIndex, timeMs: Math.min(avgCorrect, a.timerSec * 1000) };
      if (replayFinalRank(game, fixed).rank === 1) {
        extraCorrect = k + 1;
        break;
      }
    }
    if (extraCorrect === null && misses.length) {
      extraCorrect = misses.length;
      thenFasterBySec = speedToWin(game, fixed);
    }
  }
  return { alreadyWon: false, fasterBySec, extraCorrect, thenFasterBySec, maxRankWithInstantAnswers: instant };
}

export function computeInsights(record: GameRecord, game: PreparedGame | null): Insights {
  const A = record.answers;
  const correct = A.filter((a) => a.correct);
  const lostToSlowness = correct.reduce((s, a) => s + Math.max(0, a.maxPoints - a.points), 0);
  const lostToWrong = A.filter((a) => !a.correct).reduce((s, a) => s + a.maxPoints, 0);
  const hesitations = A.filter((a) => !a.correct && a.choice !== null && a.timeMs > a.timerSec * 600);
  let streakBreaks = 0;
  let longestStreak = 0;
  A.forEach((a, i) => {
    longestStreak = Math.max(longestStreak, a.streak);
    if (i > 0 && !a.correct && A[i - 1].streak >= 2) streakBreaks++;
  });

  const ins: Insights = {
    accuracy: correct.length / A.length,
    avgTimeMs: mean(A.filter((a) => a.choice !== null).map((a) => a.timeMs)),
    avgCorrectTimeMs: mean(correct.map((a) => a.timeMs)),
    lostToSlowness,
    lostToWrong,
    maxPossible: A.reduce((s, a) => s + a.maxPoints, 0),
    top10AvgTimeMs: record.top10AvgTimeMs,
    byTopic: group(A, (a) => a.topic || "General"),
    byDifficulty: group(A, (a) => ["", "Easy", "Medium", "Hard"][a.difficulty]),
    hesitations,
    streakBreaks,
    longestStreak,
    rankTrajectory: A.map((a, i) => ({ q: i + 1, rank: a.rankAfter })),
    winPath: game ? solveWinPath(game, A) : null,
    tips: [],
  };
  ins.tips = buildTips(record, ins);
  return ins;
}

function buildTips(r: GameRecord, i: Insights): string[] {
  const tips: string[] = [];
  const sec = (ms: number) => (ms / 1000).toFixed(1);
  const wp = i.winPath;
  if (wp?.alreadyWon) tips.push("You won this one. Raise the bots to “Event final” in Settings to train against tougher sharks.");
  else if (wp?.fasterBySec != null)
    tips.push(`Your answers were good enough to win. Answering ${wp.fasterBySec}s faster per question would have made you #1. Speed is your lever.`);
  else if (wp?.extraCorrect != null && wp.thenFasterBySec != null)
    tips.push(`To win you needed every answer right AND about ${wp.thenFasterBySec}s faster per question. Learn the content first, then drill speed.`);
  else if (wp?.extraCorrect != null)
    tips.push(`Speed alone can't close the gap: you needed ${wp.extraCorrect} more correct answer${wp.extraCorrect > 1 ? "s" : ""}. Study the content first, then drill speed.`);

  if (i.avgCorrectTimeMs > i.top10AvgTimeMs * 1.25 && i.top10AvgTimeMs > 0)
    tips.push(
      `The top 10 answer in ${sec(i.top10AvgTimeMs)}s on average; your correct answers took ${sec(i.avgCorrectTimeMs)}s. Read the question during the preview and decide before the tiles appear.`,
    );
  if (i.lostToSlowness > i.lostToWrong && i.lostToSlowness > 0)
    tips.push(`You lost ${i.lostToSlowness.toLocaleString()} points to slowness vs ${i.lostToWrong.toLocaleString()} to wrong answers. Each second on a 20s question costs 25 points.`);
  else if (i.lostToWrong > 0)
    tips.push(`Wrong answers cost you ${i.lostToWrong.toLocaleString()} points, more than slowness. Accuracy first: one miss outweighs answering 10s slower.`);

  const weak = i.byTopic.find((t) => t.total >= 2 && t.accuracy < 0.6);
  if (weak) tips.push(`Weak spot: “${weak.key}” (${Math.round(weak.accuracy * 100)}% correct). Upload more context on it and generate a focused set.`);
  if (i.hesitations.length >= 2)
    tips.push(`${i.hesitations.length} slow-and-wrong answers: when you're unsure after ~5s, go with your first instinct. Waiting doesn't improve your odds.`);
  if (i.streakBreaks >= 2 && r.settings.streakBonus) tips.push(`You broke ${i.streakBreaks} streaks. With streak bonus on, consistency is worth up to +500 per question.`);
  const doubles = r.answers.filter((a) => a.maxPoints >= 2000);
  if (doubles.some((a) => !a.correct)) tips.push("You missed a double-points question. Those swing the ranking most; take an extra second on them.");
  if (tips.length < 3) tips.push("Use the keyboard (1–4 or Q/W/A/S) for practice speed; on your phone, keep your thumb resting between the tiles.");
  return tips.slice(0, 5);
}

export interface Trend {
  games: number;
  bestRank: number;
  lastRank: number;
  avgRank: number;
  rankStdDev: number;
  slopePerGame: number; // negative = improving (rank going down)
  wins: number;
  top10Rate: number;
}

export function computeTrend(games: GameRecord[]): Trend | null {
  if (!games.length) return null;
  const sorted = [...games].sort((a, b) => a.playedAt - b.playedAt);
  const ranks = sorted.map((g) => g.finalRank);
  const avg = mean(ranks);
  const sd = Math.sqrt(mean(ranks.map((r) => (r - avg) ** 2)));
  const recent = ranks.slice(-10);
  const xs = recent.map((_, i) => i);
  const xm = mean(xs);
  const ym = mean(recent);
  const den = xs.reduce((s, x) => s + (x - xm) ** 2, 0);
  const slope = den ? xs.reduce((s, x, i) => s + (x - xm) * (recent[i] - ym), 0) / den : 0;
  return {
    games: games.length,
    bestRank: Math.min(...ranks),
    lastRank: ranks[ranks.length - 1],
    avgRank: avg,
    rankStdDev: sd,
    slopePerGame: slope,
    wins: ranks.filter((r) => r === 1).length,
    top10Rate: ranks.filter((r) => r <= 10).length / ranks.length,
  };
}

export const percentile = (rank: number, players: number) => Math.round((1 - (rank - 1) / players) * 100);
