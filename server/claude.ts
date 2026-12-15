import { z } from "zod";

/** Kahoot limits: question 120 chars, answers 75 chars. */
const QuestionSchema = z.object({
  question: z.string().min(3).transform((s) => s.slice(0, 120)),
  options: z.array(z.string().min(1).transform((s) => s.slice(0, 75))).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  type: z.enum(["quiz", "tf"]).default("quiz"),
  difficulty: z.number().int().min(1).max(3).default(2),
  topic: z.string().default("General"),
  timerSec: z.number().int().min(5).max(240).default(20),
  explanation: z.string().optional(),
  file: z.string().optional(),
});
export type GenQuestion = z.infer<typeof QuestionSchema>;

export interface GenOptions {
  count: number;
  language: "en" | "pt";
  difficulty: "mixed" | "easy" | "hard";
  tricky: boolean;
  /** One question per image (default). `count` is then ignored. */
  perImage: boolean;
  /** Mix in "All of the above" questions (sometimes correct, sometimes a trap). */
  allOfAbove: boolean;
}

const ALL_ABOVE = /^\s*(all of the above|all the above|todas as anteriores|todas as alternativas( anteriores)?|todas acima)\s*[.!]?\s*$/i;
export const isAllOfAbove = (o: string) => ALL_ABOVE.test(o);

/** "All of the above" only makes sense as the last option: move it there and keep the answer pointing right. */
export function normalizeAllOfAbove(q: GenQuestion): GenQuestion {
  const i = q.options.findIndex(isAllOfAbove);
  if (i < 0 || i === q.options.length - 1) return q;
  const correct = q.options[q.correctIndex];
  const options = [...q.options.filter((_, k) => k !== i), q.options[i]];
  return { ...q, options, correctIndex: options.indexOf(correct) };
}

const CLAUDE_BIN = process.env.CLAUDE_BIN || "claude";

/** Base flags: isolated, read-only, no user plugins/hooks/MCP, uses the logged-in subscription. */
function claudeArgs(prompt: string, dir: string): string[] {
  return [
    CLAUDE_BIN, "-p", prompt,
    "--output-format", "json",
    "--allowedTools", "Read",
    "--add-dir", dir,
    "--setting-sources", "project",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--model", process.env.MONHOOT_MODEL || "haiku",
  ];
}

export class ClaudeError extends Error {
  constructor(message: string, public kind: "auth" | "missing" | "failed" | "parse") {
    super(message);
  }
}

export async function runClaude(prompt: string, dir: string, signal?: AbortSignal): Promise<string> {
  let proc;
  try {
    proc = Bun.spawn(claudeArgs(prompt, dir), { cwd: dir, stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  } catch {
    throw new ClaudeError("Claude Code isn't installed on this Mac (the `claude` command was not found).", "missing");
  }
  const kill = () => proc.kill();
  signal?.addEventListener("abort", kill);
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  signal?.removeEventListener("abort", kill);
  let parsed: { result?: string; is_error?: boolean } | null = null;
  try {
    parsed = JSON.parse(out);
  } catch {
    /* fallthrough */
  }
  const text = parsed?.result ?? "";
  const blob = `${text}\n${err}`.toLowerCase();
  if (blob.includes("not logged in") || blob.includes("/login") || blob.includes("invalid api key") || blob.includes("oauth")) {
    throw new ClaudeError("Claude isn't connected. Click “Connect Claude” at the top, sign in, then retry.", "auth");
  }
  if (code !== 0 || parsed?.is_error || !text) {
    const detail = (text || err || out).trim().split("\n").slice(-3).join(" ").slice(0, 300);
    throw new ClaudeError(`Claude couldn't finish this batch${detail ? `: ${detail}` : "."}`, "failed");
  }
  return text;
}

/**
 * Questions must test the knowledge itself, never the source material
 * ("which is listed on the slide…", "according to the image…").
 */
const META_REF =
  /\b(slides?|images?|pictures?|screenshots?|photos?|presentation|deck|diagram|document|page|figure|imagem|imagens|apresenta[çc][ãa]o|documento|p[áa]gina|figura|foto)\b|\b(shown|displayed|depicted|pictured|mostrad[oa]s?|exibid[oa]s?)\b|according to the|segundo o|de acordo com o/i;

export const isMetaReference = (text: string) => META_REF.test(text);

/** Pull a JSON array out of model text (tolerates ```json fences or stray prose). */
export function extractQuestions(text: string): { ok: GenQuestion[]; dropped: number; meta: number } {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("[");
  const end = body.lastIndexOf("]");
  if (start < 0 || end <= start) throw new ClaudeError("Claude's answer had no question list.", "parse");
  let raw: unknown;
  try {
    raw = JSON.parse(body.slice(start, end + 1));
  } catch {
    throw new ClaudeError("Claude's question list wasn't valid JSON.", "parse");
  }
  if (!Array.isArray(raw)) throw new ClaudeError("Claude's answer wasn't a list.", "parse");
  const ok: GenQuestion[] = [];
  let dropped = 0;
  let meta = 0;
  for (const item of raw) {
    const r = QuestionSchema.safeParse(item);
    if (r.success && r.data.correctIndex < r.data.options.length) {
      const q = r.data;
      if (isMetaReference(q.question) || q.options.some(isMetaReference)) {
        meta++;
        continue;
      }
      if (q.explanation && isMetaReference(q.explanation)) q.explanation = undefined;
      if (q.options.length === 2) q.type = "tf";
      ok.push(normalizeAllOfAbove(q));
    } else dropped++;
  }
  return { ok, dropped, meta };
}

export function buildPrompt(files: string[], count: number, opt: GenOptions, avoid: string[] = []): string {
  const lang = opt.language === "pt" ? "Brazilian Portuguese" : "English";
  const tf = opt.language === "pt" ? '["Verdadeiro","Falso"]' : '["True","False"]';
  const diff =
    opt.difficulty === "easy" ? "mostly easy (difficulty 1), some medium" : opt.difficulty === "hard" ? "mostly hard (difficulty 3) details, some medium" : "about 30% easy, 45% medium, 25% hard";
  return [
    "You write practice questions for a live, fast-paced multiple-choice quiz game at a company event.",
    `Use the Read tool to view these image files:\n${files.map((f) => `- ${f}`).join("\n")}`,
    opt.perImage && count === files.length
      ? `Write exactly ONE question per image file (${count} questions total), one for each file in the order listed. Each question must test the single most important fact of its image, and every question must test a DIFFERENT fact. Set "file" to the file name of the image the question comes from.`
      : "",
    `Write exactly ${count} questions that test the KNOWLEDGE the images teach (numbers, names, dates, definitions, processes, priorities, chart values). Use only information in the images.`,
    [
      "CRITICAL: the player will never see the images. Questions must read as plain knowledge questions about the subject itself.",
      "NEVER mention or allude to the source: no 'slide', 'image', 'picture', 'presentation', 'deck', 'document', 'page', 'chart shown', 'listed', 'according to', 'mentioned', 'displayed'.",
      "Bad: \"Which of these is listed on the slide as a Merchandiser main priority?\"",
      "Good: \"Which of these is a main priority of a Merchandiser?\"",
      "Bad: \"According to the chart, what was Q3 revenue?\"  Good: \"What was Q3 revenue?\"",
    ].join("\n"),
    `Language: ${lang}. Difficulty mix: ${diff}.`,
    `About 75% "quiz" questions with exactly 4 options and 25% "tf" questions with options ${tf}.`,
    opt.tricky
      ? "Distractors must be plausible near-misses a hurried player could pick: similar numbers, neighbouring dates, related names, swapped terms. Same style and length as the correct option."
      : "Distractors should be clearly wrong to someone who read the material.",
    opt.allOfAbove && count >= 3
      ? [
          `About 1 in 6 "quiz" questions (at least 1 when writing 3 or more) must use "${opt.language === "pt" ? "Todas as anteriores" : "All of the above"}" as the LAST (4th) option.`,
          "Use it when the knowledge is a list (pillars, priorities, routine steps, features). In about 60% of these it is the correct answer (the other 3 options are all true items from the same list);",
          "in the other 40% it is a trap: exactly one of the first 3 options is correct and at least one is a plausible but false item.",
          "Phrase these questions to fit: e.g. 'Which of these is a core principle of the onboarding program?' — never 'Which is NOT…' for these.",
        ].join("\n")
      : "Do not use 'all of the above' options.",
    "Rules: question max 120 characters, each option max 75 characters, no 'none of the above', vary correctIndex positions evenly (except 'all of the above' which is always last).",
    "timerSec: 10 for one-glance facts, 20 normally, 30 when the question or options are long.",
    "topic: a 1-3 word label for the subject area the fact comes from (reuse the same labels across questions).",
    "explanation: one short sentence stating the fact that makes the answer correct, as plain knowledge (again, never mention slides or images).",
    avoid.length ? `Do NOT repeat these existing questions:\n${avoid.map((a) => `- ${a}`).join("\n")}` : "",
    'Output ONLY a JSON array, no prose: [{"question":"...","options":["..."],"correctIndex":0,"type":"quiz","difficulty":2,"topic":"...","timerSec":20,"explanation":"...","file":"01-name.png"}]',
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Run one batch with one silent retry on parse problems. */
export async function generateBatch(files: string[], dir: string, count: number, opt: GenOptions, avoid: string[], signal?: AbortSignal) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = await runClaude(buildPrompt(files, count, opt, avoid), dir, signal);
      const res = extractQuestions(text);
      // Top up questions that were dropped for referring to the slide/image.
      if (res.meta > 0 && attempt === 0) {
        try {
          const more = extractQuestions(
            await runClaude(buildPrompt(files, res.meta, opt, [...avoid, ...res.ok.map((q) => q.question)]), dir, signal),
          );
          res.ok.push(...more.ok.slice(0, res.meta));
          res.dropped += more.dropped;
        } catch {
          /* keep what we have */
        }
      }
      if (res.ok.length) return { ok: res.ok, dropped: res.dropped };
      lastErr = new ClaudeError("Claude returned no usable questions.", "parse");
    } catch (e) {
      lastErr = e;
      if (e instanceof ClaudeError && (e.kind === "auth" || e.kind === "missing")) throw e;
    }
  }
  throw lastErr;
}
