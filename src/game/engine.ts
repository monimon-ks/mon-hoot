import type { AnswerRecord, BotAnswer, GameRecord, Question, Settings } from "./types";
import { createBots, simulateQuestion, type Bot } from "./bots";
import { maxPointsFor, pointsFor, streakBonus } from "./scoring";

export interface PreparedGame {
  seed: number;
  settings: Settings;
  questions: Question[];
  bots: Bot[];
  botAnswers: BotAnswer[][]; // [question][bot]
  botPoints: number[][]; // points earned per question (incl. streak bonus)
  botTotals: number[][]; // cumulative total after each question
}

export function prepareGame(questions: Question[], settings: Settings, seed: number): PreparedGame {
  const bots = createBots(settings.botCount, settings.preset, seed);
  const botAnswers = questions.map((q, i) => simulateQuestion(bots, q, i, seed));
  const streaks = new Array(bots.length).fill(0);
  const running = new Array(bots.length).fill(0);
  const botPoints: number[][] = [];
  const botTotals: number[][] = [];
  questions.forEach((q, qi) => {
    const pts = botAnswers[qi].map((a, b) => {
      streaks[b] = a.correct ? streaks[b] + 1 : 0;
      const p = pointsFor(a.correct, a.timeMs, q.timerSec, q.points);
      return p + (a.correct && q.points > 0 ? streakBonus(streaks[b], settings.streakBonus) : 0);
    });
    pts.forEach((p, b) => (running[b] += p));
    botPoints.push(pts);
    botTotals.push([...running]);
  });
  return { seed, settings, questions, bots, botAnswers, botPoints, botTotals };
}

/** Rank = 1 + number of bots strictly ahead (ties go to the player). */
export function rankOf(total: number, botTotals: number[]): number {
  let ahead = 0;
  for (const t of botTotals) if (t > total) ahead++;
  return ahead + 1;
}

export interface PlayerAnswer {
  choice: number | null;
  timeMs: number;
}

/** Score the player's answer to question `qi`, given previous records. */
export function scoreAnswer(game: PreparedGame, qi: number, ans: PlayerAnswer, prev: AnswerRecord[]): AnswerRecord {
  const q = game.questions[qi];
  const correct = ans.choice === q.correctIndex;
  const prevStreak = prev.length ? prev[prev.length - 1].streak : 0;
  const streak = correct ? prevStreak + 1 : 0;
  const base = pointsFor(correct, ans.timeMs, q.timerSec, q.points);
  const bonus = correct && q.points > 0 ? streakBonus(streak, game.settings.streakBonus) : 0;
  const points = base + bonus;
  const totalAfter = (prev.length ? prev[prev.length - 1].totalAfter : 0) + points;
  const totals = game.botTotals[qi];
  return {
    qid: q.id,
    question: q.question,
    choice: ans.choice,
    correctIndex: q.correctIndex,
    timeMs: ans.timeMs,
    correct,
    points,
    maxPoints: maxPointsFor(q.points),
    streak,
    rankAfter: rankOf(totalAfter, totals),
    totalAfter,
    leaderTotalAfter: Math.max(totalAfter, ...totals),
    topic: q.topic,
    difficulty: q.difficulty,
    timerSec: q.timerSec,
  };
}

/** Replay a whole game for the player with given answers (used by the insights solver). */
export function replayFinalRank(game: PreparedGame, answers: PlayerAnswer[]): { rank: number; total: number } {
  const recs: AnswerRecord[] = [];
  answers.forEach((a, qi) => recs.push(scoreAnswer(game, qi, a, recs)));
  const last = recs[recs.length - 1];
  return { rank: last.rankAfter, total: last.totalAfter };
}

export interface BoardRow {
  name: string;
  total: number;
  isPlayer: boolean;
  rank: number;
  delta: number; // points earned on this question
}

export function leaderboard(game: PreparedGame, qi: number, records: AnswerRecord[], nickname: string, limit = 5): BoardRow[] {
  const me = records[qi];
  const rows: BoardRow[] = game.bots.map((b, i) => ({
    name: b.name,
    total: game.botTotals[qi][i],
    isPlayer: false,
    rank: 0,
    delta: game.botPoints[qi][i],
  }));
  rows.push({ name: nickname, total: me.totalAfter, isPlayer: true, rank: 0, delta: me.points });
  // Player wins ties (same rule as rankOf).
  rows.sort((a, b) => b.total - a.total || Number(b.isPlayer) - Number(a.isPlayer));
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows.slice(0, limit);
}

/** Count of answers per option at question qi (bots + player). */
export function answerDistribution(game: PreparedGame, qi: number, playerChoice: number | null): number[] {
  const counts = new Array(game.questions[qi].options.length).fill(0);
  for (const a of game.botAnswers[qi]) if (a.choice !== null) counts[a.choice]++;
  if (playerChoice !== null) counts[playerChoice]++;
  return counts;
}

export function buildRecord(game: PreparedGame, setId: string, setName: string, answers: AnswerRecord[]): GameRecord {
  const last = game.questions.length - 1;
  const finals = game.botTotals[last];
  let winnerIdx = 0;
  finals.forEach((t, i) => t > finals[winnerIdx] && (winnerIdx = i));
  const me = answers[last];
  const playerWins = me.totalAfter >= finals[winnerIdx];
  const top10 = finals
    .map((t, i) => [t, i] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 10)
    .map(([, i]) => i);
  const times: number[] = [];
  for (const i of top10) game.botAnswers.forEach((qa) => qa[i].choice !== null && times.push(qa[i].timeMs));
  return {
    id: crypto.randomUUID(),
    setId,
    setName,
    playedAt: Date.now(),
    seed: game.seed,
    settings: game.settings,
    players: game.bots.length + 1,
    answers,
    finalRank: me.rankAfter,
    finalScore: me.totalAfter,
    winnerScore: playerWins ? me.totalAfter : finals[winnerIdx],
    winnerName: playerWins ? game.settings.nickname : game.bots[winnerIdx].name,
    top10AvgTimeMs: times.length ? times.reduce((s, t) => s + t, 0) / times.length : 0,
    questions: game.questions,
  };
}
