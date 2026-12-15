import { describe, expect, test } from "bun:test";
import { buildRecord, prepareGame, scoreAnswer } from "../src/game/engine";
import { computeInsights, computeTrend, solveWinPath } from "../src/game/insights";
import type { AnswerRecord } from "../src/game/types";
import { makeQuestions, settings } from "./fixtures";

function play(timeMs: number, wrongEvery = 0) {
  const qs = makeQuestions(12);
  const g = prepareGame(qs, settings(), 99);
  const recs: AnswerRecord[] = [];
  qs.forEach((q, i) => {
    const wrong = wrongEvery && i % wrongEvery === 0;
    recs.push(scoreAnswer(g, i, { choice: wrong ? (q.correctIndex + 1) % 4 : q.correctIndex, timeMs }, recs));
  });
  return { g, recs, rec: buildRecord(g, "s", "Set", recs) };
}

describe("insights", () => {
  test("all correct but slow -> speed-only path to #1", () => {
    const { g, recs } = play(9000);
    expect(recs.at(-1)!.rankAfter).toBeGreaterThan(1);
    const wp = solveWinPath(g, recs);
    expect(wp.fasterBySec).not.toBeNull();
    expect(wp.fasterBySec!).toBeGreaterThan(0);
    expect(wp.fasterBySec!).toBeLessThanOrEqual(9);
  });

  test("many wrong answers -> needs extra correct answers", () => {
    const { g, recs } = play(1500, 2);
    const wp = solveWinPath(g, recs);
    expect(wp.fasterBySec).toBeNull();
    expect(wp.extraCorrect).toBeGreaterThan(0);
  });

  test("instant perfect game wins", () => {
    const { rec, g } = play(300);
    expect(rec.finalRank).toBe(1);
    expect(computeInsights(rec, g).winPath?.alreadyWon).toBe(true);
  });

  test("points lost accounting", () => {
    const { rec, g } = play(10000, 3);
    const ins = computeInsights(rec, g);
    expect(ins.lostToWrong).toBe(4000);
    expect(ins.lostToSlowness).toBe(8 * 250);
    expect(ins.tips.length).toBeGreaterThanOrEqual(3);
  });

  test("trend: improving ranks give negative slope", () => {
    const base = play(5000).rec;
    const games = [50, 30, 20, 8, 3].map((r, i) => ({ ...base, id: String(i), playedAt: i, finalRank: r }));
    const t = computeTrend(games)!;
    expect(t.slopePerGame).toBeLessThan(0);
    expect(t.bestRank).toBe(3);
  });
});
