import type { Question, Settings } from "../src/game/types";
import { DEFAULT_SETTINGS } from "../src/game/types";

export function makeQuestions(n = 12): Question[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `q${i}`,
    type: "quiz" as const,
    question: `Question ${i}?`,
    options: ["Alpha", "Beta", "Gamma", "Delta"],
    correctIndex: i % 4,
    timerSec: 20,
    points: 1 as const,
    difficulty: ((i % 3) + 1) as 1 | 2 | 3,
    topic: i % 2 ? "Finance" : "Product",
  }));
}

export const settings = (over: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...over });
