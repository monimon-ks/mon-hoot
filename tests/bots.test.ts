import { describe, expect, test } from "bun:test";
import { createBots } from "../src/game/bots";
import { prepareGame, rankOf } from "../src/game/engine";
import { makeQuestions, settings } from "./fixtures";

describe("bots", () => {
  test("creates the requested count with unique names", () => {
    const bots = createBots(300, "competitive", 1);
    expect(bots.length).toBe(300);
    expect(new Set(bots.map((b) => b.name)).size).toBe(300);
    expect(bots.filter((b) => b.archetype === "shark").length).toBe(15);
  });

  test("same seed replays identically", () => {
    const qs = makeQuestions();
    const a = prepareGame(qs, settings(), 42);
    const b = prepareGame(qs, settings(), 42);
    expect(a.botTotals.at(-1)).toEqual(b.botTotals.at(-1));
  });

  test("realistic spread: avg accuracy ~55-75%, sharks usually win", () => {
    const qs = makeQuestions(15);
    let sharkWins = 0;
    let accSum = 0;
    const N = 40;
    for (let s = 0; s < N; s++) {
      const g = prepareGame(qs, settings(), 1000 + s);
      const final = g.botTotals.at(-1)!;
      const winner = final.indexOf(Math.max(...final));
      if (["shark", "strong"].includes(g.bots[winner].archetype)) sharkWins++;
      const correct = g.botAnswers.flat().filter((a) => a.correct).length;
      accSum += correct / g.botAnswers.flat().length;
    }
    const acc = accSum / N;
    expect(acc).toBeGreaterThan(0.5);
    expect(acc).toBeLessThan(0.78);
    expect(sharkWins / N).toBeGreaterThan(0.85);
  });

  test("winning score is plausible for 15 questions (11k-15k)", () => {
    const g = prepareGame(makeQuestions(15), settings(), 7);
    const top = Math.max(...g.botTotals.at(-1)!);
    expect(top).toBeGreaterThan(11000);
    expect(top).toBeLessThanOrEqual(15000);
  });

  test("rankOf: ties go to the player", () => expect(rankOf(100, [200, 100, 50])).toBe(2));
});
