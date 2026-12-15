import { generateBatch, runClaude, type GenOptions, type GenQuestion } from "./claude";

export interface Tagged extends GenQuestion {
  sid: string;
  file?: string;
}

export interface ReviewResult {
  removed: string[]; // sids dropped as duplicates
  added: { replaces: string; item: Tagged }[]; // fresh questions from the same image
  pairs: { id: string; of: string }[];
}

const STOP = new Set("a an the of to in on for and or is are was were be by with what which who how when where does do did this that these from at as its it".split(" "));

function tokens(q: GenQuestion): Set<string> {
  const text = `${q.question} ${q.options[q.correctIndex] ?? ""}`.toLowerCase();
  return new Set(text.split(/[^\p{L}\p{N}%$.]+/u).filter((w) => w.length > 1 && !STOP.has(w)));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

/** Cheap first pass: near-identical wording + same correct answer. Later item is the duplicate. */
export function localDuplicates(items: GenQuestion[]): { i: number; of: number }[] {
  const toks = items.map(tokens);
  const out: { i: number; of: number }[] = [];
  const dup = new Set<number>();
  for (let i = 1; i < items.length; i++) {
    for (let j = 0; j < i; j++) {
      if (dup.has(j)) continue;
      const sameAnswer =
        (items[i].options[items[i].correctIndex] ?? "").trim().toLowerCase() === (items[j].options[items[j].correctIndex] ?? "").trim().toLowerCase();
      const sim = jaccard(toks[i], toks[j]);
      if (sim >= 0.7 || (sameAnswer && sim >= 0.45 && items[i].type === "quiz")) {
        out.push({ i, of: j });
        dup.add(i);
        break;
      }
    }
  }
  return out;
}

/** Second pass: ask the model which questions test the same fact in different words. */
async function semanticDuplicates(items: Tagged[], dir: string, signal?: AbortSignal): Promise<{ id: string; of: string }[]> {
  const list = items.map((q) => `${q.sid}: ${q.question} → ${q.options[q.correctIndex]}`).join("\n");
  const prompt = [
    "Below are quiz questions with their correct answers. Find DUPLICATES: questions that test the same fact or knowledge as an earlier question, even if worded differently or phrased as true/false vs multiple choice.",
    "Questions about different facts of the same topic are NOT duplicates.",
    "For each duplicate, give its id and the id of the earlier question it repeats (keep the earlier one).",
    'Output ONLY JSON: {"duplicates":[{"id":"b1q2","of":"b0q0"}]} or {"duplicates":[]}',
    "",
    list,
  ].join("\n");
  const text = await runClaude(prompt, dir, signal);
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return [];
  try {
    const parsed = JSON.parse(m[0]) as { duplicates?: { id: string; of: string }[] };
    const ids = new Set(items.map((q) => q.sid));
    return (parsed.duplicates ?? []).filter((d) => ids.has(d.id) && ids.has(d.of) && d.id !== d.of);
  } catch {
    return [];
  }
}

/** Find duplicates, then try to replace each with a different fact from the same image. */
export async function reviewDuplicates(items: Tagged[], dir: string, opt: GenOptions, signal?: AbortSignal): Promise<ReviewResult> {
  const pairs = localDuplicates(items).map(({ i, of }) => ({ id: items[i].sid, of: items[of].sid }));
  const removedSet = new Set(pairs.map((p) => p.id));
  const remaining = items.filter((q) => !removedSet.has(q.sid));
  try {
    for (const d of await semanticDuplicates(remaining, dir, signal)) {
      if (!removedSet.has(d.of) && !removedSet.has(d.id)) {
        removedSet.add(d.id);
        pairs.push(d);
      }
    }
  } catch {
    /* review is best-effort: keep the local pass result */
  }

  const removed = [...removedSet];
  const kept = items.filter((q) => !removedSet.has(q.sid));
  const added: ReviewResult["added"] = [];
  const dups = items.filter((q) => removedSet.has(q.sid) && q.file);
  // Replace in groups of up to 4 images per call, avoiding every kept question.
  for (let i = 0; i < dups.length && !signal?.aborted; i += 4) {
    const group = dups.slice(i, i + 4);
    const files = group.map((q) => q.file!);
    try {
      const res = await generateBatch(files, dir, files.length, { ...opt, perImage: true }, [...kept, ...added.map((a) => a.item)].map((q) => q.question), signal);
      res.ok.forEach((q, k) => {
        const target = group.find((g) => g.file === q.file) ?? group[k];
        if (!target || added.some((a) => a.replaces === target.sid)) return;
        const pool = [...kept, ...added.map((a) => a.item), q];
        if (localDuplicates(pool).some((d) => d.i === pool.length - 1)) return; // still a repeat: skip
        added.push({ replaces: target.sid, item: { ...q, sid: `${target.sid}r`, file: target.file } });
      });
    } catch {
      /* no replacement: the duplicate is simply removed */
    }
  }
  return { removed, added, pairs };
}

