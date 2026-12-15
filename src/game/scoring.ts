import type { PointsMode } from "./types";

/** Base points for a "Standard" question. Double = 2x, None = 0. */
export const BASE_POINTS = 1000;
/** Answers faster than this get full points (Kahoot rule). */
export const INSTANT_MS = 500;

export function maxPointsFor(mode: PointsMode): number {
  return BASE_POINTS * mode;
}

/**
 * Kahoot speed formula:
 *   points = round(max * (1 - (responseTime / timer) / 2))
 * Correct answers earn between 50% and 100% of max. Wrong / no answer = 0.
 */
export function pointsFor(correct: boolean, timeMs: number, timerSec: number, mode: PointsMode): number {
  if (!correct || mode === 0) return 0;
  const max = maxPointsFor(mode);
  if (timeMs < INSTANT_MS) return max;
  const ratio = Math.min(Math.max(timeMs / (timerSec * 1000), 0), 1);
  return Math.round(max * (1 - ratio / 2));
}

/**
 * Legacy answer-streak bonus: +100 per streak level starting at 2 correct in a row,
 * capped at +500. `streak` is the count INCLUDING the current correct answer.
 * Off by default (current Kahoot support docs say streaks add no points).
 */
export function streakBonus(streak: number, enabled: boolean): number {
  if (!enabled || streak < 2) return 0;
  return Math.min((streak - 1) * 100, 500);
}

/** Inverse of pointsFor: the time needed to earn `points` (for "what it takes" insights). */
export function timeForPoints(points: number, timerSec: number, mode: PointsMode): number {
  const max = maxPointsFor(mode);
  if (max === 0) return 0;
  const ratio = 2 * (1 - points / max);
  return Math.max(0, ratio * timerSec * 1000);
}
