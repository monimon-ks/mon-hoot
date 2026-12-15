import type { QSet } from "./types";

const q = (
  id: string, question: string, options: string[], correctIndex: number,
  topic: string, difficulty: 1 | 2 | 3 = 2, timerSec = 20, points: 0 | 1 | 2 = 1, explanation = "",
) => ({ id, type: (options.length === 2 ? "tf" : "quiz") as "tf" | "quiz", question, options, correctIndex, topic, difficulty, timerSec, points, explanation });

/** Built-in warm-up set so the game can be tried before uploading anything. */
export const SAMPLE_SET: QSet = {
  id: "sample-warmup",
  name: "Warm-up (built-in demo)",
  createdAt: 0,
  questions: [
    q("s1", "How many points is the fastest correct answer worth on a standard question?", ["500", "1000", "1500", "2000"], 1, "Scoring", 1, 20, 1, "Standard questions max out at 1,000 points."),
    q("s2", "A correct answer given at the very last second still earns half the points.", ["True", "False"], 0, "Scoring", 1, 10, 1, "The speed formula never drops below 50% for a correct answer."),
    q("s3", "Which planet is known as the Red Planet?", ["Venus", "Jupiter", "Mars", "Mercury"], 2, "Science", 1, 10),
    q("s4", "What is 15% of 240?", ["32", "36", "38", "42"], 1, "Math", 2, 20),
    q("s5", "Which ocean is the largest by area?", ["Atlantic", "Indian", "Arctic", "Pacific"], 3, "Geography", 1, 10),
    q("s6", "On a 20 s question, how many points do you lose per second of delay?", ["10", "25", "50", "100"], 1, "Scoring", 3, 20, 2, "1000 × (1/20) / 2 = 25 points per second."),
    q("s7", "Which gas do plants absorb from the air for photosynthesis?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], 2, "Science", 1, 10),
    q("s8", "A year that is divisible by 100 is always a leap year.", ["True", "False"], 1, "Math", 3, 10, 1, "Century years are leap years only if divisible by 400."),
    q("s9", "Which language has the most native speakers worldwide?", ["English", "Spanish", "Mandarin Chinese", "Hindi"], 2, "Geography", 2, 20),
    q("s10", "What is the next number: 2, 6, 12, 20, 30, …?", ["38", "40", "42", "44"], 2, "Math", 3, 30),
  ],
};
