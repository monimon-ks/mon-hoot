import { describe, expect, test } from "bun:test";
import { pointsFor, streakBonus, timeForPoints } from "../src/game/scoring";

describe("Kahoot speed formula", () => {
  test("instant answer (<0.5s) earns full points", () => expect(pointsFor(true, 300, 20, 1)).toBe(1000));
  test("2s on a 20s timer earns 950", () => expect(pointsFor(true, 2000, 20, 1)).toBe(950));
  test("answer at the buzzer earns half", () => expect(pointsFor(true, 20000, 20, 1)).toBe(500));
  test("wrong answer earns 0", () => expect(pointsFor(false, 1000, 20, 1)).toBe(0));
  test("double points doubles", () => expect(pointsFor(true, 2000, 20, 2)).toBe(1900));
  test("no-points question earns 0", () => expect(pointsFor(true, 100, 20, 0)).toBe(0));
  test("30s timer, 2s answer ~967", () => expect(pointsFor(true, 2000, 30, 1)).toBe(967));
  test("timeForPoints inverts pointsFor", () => expect(timeForPoints(950, 20, 1)).toBeCloseTo(2000));
});

describe("legacy streak bonus", () => {
  test("off by default semantics", () => expect(streakBonus(5, false)).toBe(0));
  test("first correct has no bonus", () => expect(streakBonus(1, true)).toBe(0));
  test("2 in a row = +100, 3 = +200", () => {
    expect(streakBonus(2, true)).toBe(100);
    expect(streakBonus(3, true)).toBe(200);
  });
  test("capped at +500", () => expect(streakBonus(12, true)).toBe(500));
});

import { extractQuestions, isMetaReference } from "../server/claude";
describe("question wording filter", () => {
  test("flags references to the source material", () => {
    expect(isMetaReference("Which of these is listed on the slide as a main priority?")).toBe(true);
    expect(isMetaReference("According to the chart, what was Q3 revenue?")).toBe(true);
    expect(isMetaReference("Qual item aparece na apresentação?")).toBe(true);
  });
  test("keeps plain knowledge questions", () => {
    expect(isMetaReference("Which of these is a main priority of a Merchandiser?")).toBe(false);
    expect(isMetaReference("What was Northwind's revenue growth in 2026?")).toBe(false);
  });
  test("extractQuestions drops meta questions and strips meta explanations", () => {
    const r = extractQuestions(JSON.stringify([
      { question: "Which is listed on the slide?", options: ["a", "b"], correctIndex: 0 },
      { question: "Which is a Merchandiser priority?", options: ["Shelf replenishment", "Pricing"], correctIndex: 0, explanation: "The slide lists it." },
    ]));
    expect(r.meta).toBe(1);
    expect(r.ok.length).toBe(1);
    expect(r.ok[0].explanation).toBeUndefined();
  });
});

import { localDuplicates } from "../server/review";
describe("duplicate review (local pass)", () => {
  const mk = (question: string, ans: string) => ({ question, options: [ans, "x", "y", "z"], correctIndex: 0, type: "quiz" as const, difficulty: 2, topic: "t", timerSec: 20 });
  test("flags reworded repeats with the same answer", () => {
    const d = localDuplicates([mk("What was Northwind's revenue in 2026?", "$4.2 billion"), mk("What was the revenue of Northwind in 2026?", "$4.2 billion"), mk("Who is Northwind's CEO?", "Laura Mendes")]);
    expect(d).toEqual([{ i: 1, of: 0 }]);
  });
  test("keeps different facts", () => {
    expect(localDuplicates([mk("How many employees does Northwind have?", "12,400"), mk("In how many countries does Northwind operate?", "37")])).toEqual([]);
  });
});

import { normalizeAllOfAbove, isAllOfAbove } from "../server/claude";
describe("all of the above", () => {
  const base = { type: "quiz" as const, difficulty: 2, topic: "t", timerSec: 20, question: "Which is a core principle?" };
  test("recognizes EN and PT wording", () => {
    expect(isAllOfAbove("All of the above")).toBe(true);
    expect(isAllOfAbove("Todas as anteriores")).toBe(true);
    expect(isAllOfAbove("Above average")).toBe(false);
  });
  test("moves it to the last slot and keeps the right answer", () => {
    const q = normalizeAllOfAbove({ ...base, options: ["All of the above", "A", "B", "C"], correctIndex: 0 });
    expect(q.options).toEqual(["A", "B", "C", "All of the above"]);
    expect(q.correctIndex).toBe(3);
    const t = normalizeAllOfAbove({ ...base, options: ["A", "All of the above", "B", "C"], correctIndex: 2 });
    expect(t.options[t.correctIndex]).toBe("B");
  });
});
