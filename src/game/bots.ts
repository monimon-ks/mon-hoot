import type { BotAnswer, BotPreset, Question } from "./types";
import { beta, hashSeed, mulberry32, normal, pick } from "./rng";

export type Archetype = "shark" | "strong" | "average" | "casual";

export interface Bot {
  id: number;
  name: string;
  archetype: Archetype;
  skill: number; // base probability of a correct answer on a medium question
  medianSec: number; // median reaction time on a 20 s question
  sigma: number; // lognormal spread of reaction time
  afkRate: number; // chance of not answering at all
}

interface ArchetypeSpec {
  acc: number; // Beta mean
  conc: number; // Beta concentration
  median: [number, number]; // seconds range on a 20 s timer
  sigma: number;
  afk: number;
}

export const ARCHETYPES: Record<Archetype, ArchetypeSpec> = {
  shark: { acc: 0.9, conc: 40, median: [1.1, 2.2], sigma: 0.28, afk: 0.0 },
  strong: { acc: 0.78, conc: 25, median: [2.0, 4.0], sigma: 0.35, afk: 0.01 },
  average: { acc: 0.62, conc: 14, median: [3.0, 6.5], sigma: 0.45, afk: 0.03 },
  casual: { acc: 0.45, conc: 8, median: [4.5, 9.0], sigma: 0.55, afk: 0.08 },
};

/** Share of each archetype per preset (sums to 1). */
export const PRESETS: Record<BotPreset, Record<Archetype, number>> = {
  office: { shark: 0.02, strong: 0.18, average: 0.5, casual: 0.3 },
  competitive: { shark: 0.05, strong: 0.25, average: 0.5, casual: 0.2 },
  final: { shark: 0.1, strong: 0.35, average: 0.45, casual: 0.1 },
};

export const PRESET_LABELS: Record<BotPreset, string> = {
  office: "Office party",
  competitive: "Competitive",
  final: "Event final",
};

const FIRST = [
  "Ana", "Bruno", "Carla", "Diego", "Elisa", "Felipe", "Gabi", "Hugo", "Isa", "João",
  "Karina", "Leo", "Marina", "Nico", "Olivia", "Pedro", "Quim", "Rafa", "Sofia", "Tiago",
  "Uli", "Vitor", "Wes", "Xande", "Yasmin", "Zeca", "Lara", "Caio", "Bia", "Duda",
  "Enzo", "Lívia", "Theo", "Malu", "Gui", "Nina", "Otto", "Paula", "Renan", "Tati",
  "Alex", "Sam", "Jordan", "Priya", "Chen", "Mateo", "Lucía", "Omar", "Fatima", "Kenji",
];
const SUFFIX = ["", "", "", "_", "22", "99", "07", "Pro", "X", "Jr", "_ok", "BR", "!", "2k", "88", "Z"];
const SOLO = [
  "QuizWizard", "SpeedyFox", "NoIdea", "LuckyGuess", "BrainFreeze", "CoffeeFirst",
  "TheIntern", "BossMode", "Mr.Fast", "PixelCat", "ByteMe", "SalesHero", "OpsNinja",
  "DataDog", "CaptainMeeting", "MuteButton", "ClickClick", "SlideDeck", "KPIking", "Q4Ready",
];

function botName(rng: () => number, used: Set<string>): string {
  for (let i = 0; i < 20; i++) {
    const name = rng() < 0.12 ? pick(rng, SOLO) + (rng() < 0.5 ? "" : Math.floor(rng() * 99)) : pick(rng, FIRST) + pick(rng, SUFFIX);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Player${used.size + 1}`;
  used.add(fallback);
  return fallback;
}

export function createBots(count: number, preset: BotPreset, seed: number): Bot[] {
  const rng = mulberry32(hashSeed(seed, "bots"));
  const mix = PRESETS[preset];
  const order: Archetype[] = ["shark", "strong", "average", "casual"];
  const counts = order.map((a) => Math.round(mix[a] * count));
  counts[2] += count - counts.reduce((s, c) => s + c, 0); // fix rounding on "average"
  const used = new Set<string>();
  const bots: Bot[] = [];
  order.forEach((arch, ai) => {
    const spec = ARCHETYPES[arch];
    for (let i = 0; i < counts[ai]; i++) {
      bots.push({
        id: bots.length,
        name: botName(rng, used),
        archetype: arch,
        skill: beta(rng, spec.acc, spec.conc),
        medianSec: spec.median[0] + rng() * (spec.median[1] - spec.median[0]),
        sigma: spec.sigma,
        afkRate: spec.afk,
      });
    }
  });
  return bots;
}

/** Reading/answering time scales sub-linearly with the timer and with text length. */
function timeScale(q: Question): number {
  const timerFactor = Math.min(Math.max(Math.sqrt(q.timerSec / 20), 0.45), 2.5);
  const chars = q.options.reduce((s, o) => s + o.length, 0);
  const textFactor = 1 + Math.min(chars, 300) / 600;
  return timerFactor * textFactor;
}

/**
 * Each question has one "attractive" distractor that pulls ~half of wrong answers,
 * as in real games. Deterministic from seed + question index.
 */
export function simulateQuestion(bots: Bot[], q: Question, qIndex: number, seed: number): BotAnswer[] {
  const rng = mulberry32(hashSeed(seed, "q", qIndex));
  const n = q.options.length;
  const distractors = [...Array(n).keys()].filter((i) => i !== q.correctIndex);
  const lure = distractors[Math.floor(rng() * distractors.length)];
  const limitMs = q.timerSec * 1000;
  const scale = timeScale(q);
  const diffShift = (q.difficulty - 2) * 0.13;
  const questionNoise = normal(rng) * 0.06; // some questions are just easier for everyone

  return bots.map((b) => {
    if (rng() < b.afkRate) return { choice: null, timeMs: limitMs, correct: false };
    const p = Math.min(0.99, Math.max(0.05, b.skill - diffShift + questionNoise + normal(rng) * 0.05));
    const correct = rng() < p;
    // Wrong answers take a bit longer on average (hesitation).
    const median = b.medianSec * scale * (correct ? 1 : 1.15);
    const timeMs = Math.max(350, Math.exp(Math.log(median * 1000) + normal(rng) * b.sigma));
    if (timeMs >= limitMs) return { choice: null, timeMs: limitMs, correct: false };
    let choice = q.correctIndex;
    if (!correct) choice = distractors.length === 1 || rng() < 0.5 ? lure : pick(rng, distractors);
    return { choice, timeMs, correct };
  });
}
