import { useEffect, useRef, useState } from "react";
import { useApp } from "../store/app";
import { db, type ImageMeta } from "../store/db";
import { api, type GenOptions, type GenQuestion } from "../lib/api";
import type { QSet, Question } from "../game/types";
import { QuestionCard } from "../components/QuestionCard";
import { cx, fmtDate, uid } from "../lib/util";

interface Batch {
  index: number;
  files: string[];
  count: number;
  status: "waiting" | "reading" | "done" | "failed";
  found?: number;
  message?: string;
}

interface Gen {
  running: boolean;
  set: QSet | null;
  batches: Batch[];
  dropped: number;
  error?: string;
  warning?: string;
  done: boolean;
  review?: { status: "checking" | "done"; removed: number; replaced: number };
}

const toQuestion = (g: GenQuestion): Question => ({
  id: uid(),
  type: g.options.length === 2 ? "tf" : "quiz",
  question: g.question,
  options: g.options,
  correctIndex: g.correctIndex,
  timerSec: g.timerSec || 20,
  points: 1,
  difficulty: (Math.min(3, Math.max(1, g.difficulty)) as 1 | 2 | 3) || 2,
  topic: g.topic || "General",
  explanation: g.explanation,
});

const IDLE: Gen = { running: false, set: null, batches: [], dropped: 0, done: false };

export default function Context() {
  const { upsertSet, play, focusSet } = useApp();
  const [images, setImages] = useState<(ImageMeta & { url: string })[]>([]);
  const [drag, setDrag] = useState(false);
  const [more, setMore] = useState(false);
  const [opts, setOpts] = useState<GenOptions>({ count: 15, language: "en", difficulty: "mixed", tricky: true, perImage: true, allOfAbove: true });
  const sidMap = useRef(new Map<string, string>()); // server sid -> question id
  const [gen, setGen] = useState<Gen>(IDLE);
  const [regen, setRegen] = useState<string | null>(null);
  const [converting, setConverting] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const setRef = useRef<QSet | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let urls: string[] = [];
    db.images().then(async (metas) => {
      const withUrls = await Promise.all(
        metas.map(async (m) => {
          const blob = await db.imageBlob(m.id);
          const url = blob ? URL.createObjectURL(blob) : "";
          urls.push(url);
          return { ...m, url };
        }),
      );
      setImages(withUrls.filter((m) => m.url));
    });
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const addFiles = async (files: FileList | File[]) => {
    const isHeic = (f: File) => /\.(heic|heif)$/i.test(f.name) || /image\/hei[cf]/.test(f.type);
    const list = [...files].filter((f) => isHeic(f) || f.type.startsWith("image/") || f.type === "application/pdf");
    setConverting((c) => c + list.filter(isHeic).length);
    for (const original of list) {
      let f = original;
      if (isHeic(original)) {
        try {
          f = await api.convertHeic(original);
        } catch (e) {
          setGen((g) => ({ ...g, error: `${original.name}: ${(e as Error).message}` }));
          continue;
        } finally {
          setConverting((c) => c - 1);
        }
      }
      const meta = await db.addImage(f);
      setImages((prev) => [...prev, { ...meta, url: URL.createObjectURL(f) }]);
    }
  };

  const remove = async (id: string) => {
    await db.removeImage(id);
    setImages((prev) => prev.filter((m) => m.id !== id));
  };

  const saveSet = (s: QSet) => {
    setRef.current = s;
    upsertSet(s);
    setGen((g) => ({ ...g, set: s }));
  };

  const generate = async () => {
    const set: QSet = { id: uid(), name: `Practice · ${fmtDate(Date.now())}`, createdAt: Date.now(), questions: [], imageIds: images.map((i) => i.id) };
    setRef.current = set;
    sidMap.current.clear();
    setGen({ ...IDLE, running: true, set });
    abort.current = new AbortController();
    try {
      const files = await Promise.all(images.map(async (m) => ({ blob: (await db.imageBlob(m.id))!, name: m.name })));
      await api.generate(
        set.id,
        files.filter((f) => f.blob),
        opts,
        (ev, data) => {
          if (ev === "start") setGen((g) => ({ ...g, batches: data.batches.map((b: Batch) => ({ ...b, status: "waiting" })) }));
          else if (ev === "batch") setGen((g) => ({ ...g, batches: g.batches.map((b) => (b.index === data.index ? { ...b, ...data } : b)) }));
          else if (ev === "questions") {
            const cur = setRef.current!;
            const fresh = data.items.map((g: GenQuestion) => {
              const q = toQuestion(g);
              if (g.sid) sidMap.current.set(g.sid, q.id);
              return q;
            });
            saveSet({ ...cur, questions: [...cur.questions, ...fresh] });
            setGen((g) => ({ ...g, dropped: g.dropped + data.dropped }));
          } else if (ev === "warning") setGen((g) => ({ ...g, warning: data.message }));
          else if (ev === "error") setGen((g) => ({ ...g, error: data.message }));
          else if (ev === "review" && data.status === "checking") setGen((g) => ({ ...g, review: { status: "checking", removed: 0, replaced: 0 } }));
          else if (ev === "review" && data.status === "done") {
            const removedIds = new Set<string>((data.removed as string[]).map((sid) => sidMap.current.get(sid)!).filter(Boolean));
            const repl = new Map<string, Question>();
            for (const a of data.added as { replaces: string; item: GenQuestion }[]) {
              const id = sidMap.current.get(a.replaces);
              if (id) repl.set(id, toQuestion(a.item));
            }
            const cur = setRef.current!;
            const questions = cur.questions.flatMap((q) => (repl.has(q.id) ? [repl.get(q.id)!] : removedIds.has(q.id) ? [] : [q]));
            saveSet({ ...cur, questions });
            setGen((g) => ({ ...g, review: { status: "done", removed: data.removed.length, replaced: data.added.length } }));
          } else if (ev === "done") setGen((g) => ({ ...g, done: true }));
        },
        abort.current.signal,
      );
    } catch (e) {
      if ((e as Error).name !== "AbortError") setGen((g) => ({ ...g, error: (e as Error).message || "Couldn't reach the app server." }));
    } finally {
      setGen((g) => ({ ...g, running: false, done: true }));
    }
  };

  const regenerate = async (q: Question) => {
    const cur = setRef.current;
    if (!cur) return;
    setRegen(q.id);
    try {
      const fresh = toQuestion(await api.regenerate(cur.id, cur.questions.map((x) => x.question), opts));
      saveSet({ ...setRef.current!, questions: setRef.current!.questions.map((x) => (x.id === q.id ? fresh : x)) });
    } catch (e) {
      setGen((g) => ({ ...g, error: (e as Error).message }));
    } finally {
      setRegen(null);
    }
  };

  const found = gen.set?.questions.length ?? 0;
  const doneBatches = gen.batches.filter((b) => b.status === "done" || b.status === "failed").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Context</h1>
        <p className="text-white/65">Drop slides, screenshots or photos of the material your event quiz is about. Then press Generate.</p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => input.current?.click()}
        className={cx(
          "card grid cursor-pointer place-items-center border-2 border-dashed p-10 text-center transition",
          drag ? "border-beak bg-beak/10" : "border-white/20 hover:border-white/40",
        )}
      >
        <input ref={input} type="file" multiple accept="image/*,.heic,.heif,application/pdf" hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
        <div className="text-5xl">🖼️</div>
        <div className="mt-2 text-xl font-black">Drop images here or click to choose</div>
        <div className="text-sm text-white/55">{converting > 0 ? `Converting ${converting} iPhone photo${converting > 1 ? "s" : ""}…` : "PNG, JPG, HEIC (iPhone), WEBP, GIF or PDF · as many as you like"}</div>
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {images.map((m) => (
            <div key={m.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-black/30 ring-1 ring-white/10">
              {m.type === "application/pdf" ? (
                <div className="grid h-full place-items-center p-2 text-center text-xs font-bold">📄 {m.name}</div>
              ) : (
                <img src={m.url} alt={m.name} className="h-full w-full object-cover" />
              )}
              <button
                onClick={() => remove(m.id)}
                disabled={gen.running}
                className="absolute right-1 top-1 hidden h-7 w-7 rounded-full bg-black/70 text-sm font-black group-hover:block"
                aria-label={`Remove ${m.name}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="card flex flex-wrap items-center gap-4 p-5">
        <button className="btn-gold !px-8 !py-4 text-lg" disabled={!images.length || gen.running || converting > 0} onClick={generate}>
          {gen.running ? "Generating…" : `✨ Generate questions`}
        </button>
        {gen.running && (
          <button className="btn-ghost" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        )}
        <div className="text-white/60">
          {images.length ? `${images.length} image${images.length > 1 ? "s" : ""} ready · ${opts.perImage ? `${images.length} question${images.length > 1 ? "s" : ""} (one per image)` : `${opts.count} questions`}` : "Add at least one image"}
        </div>
        <button className="ml-auto text-sm font-bold text-white/60 underline" onClick={() => setMore(!more)}>
          {more ? "Hide options" : "More options"}
        </button>
        {more && (
          <div className="grid w-full gap-4 border-t border-white/10 pt-4 sm:grid-cols-5">
            <label>
              <span className="flex items-center justify-between text-sm font-bold text-white/70">
                Questions
                <span className="flex items-center gap-1.5">
                  <input type="checkbox" checked={opts.perImage} onChange={(e) => setOpts({ ...opts, perImage: e.target.checked })} className="h-4 w-4 accent-[#ffb627]" />
                  one per image
                </span>
              </span>
              <input type="number" min={1} max={60} className="input mt-1 disabled:opacity-40" disabled={opts.perImage} value={opts.perImage ? images.length || 1 : opts.count} onChange={(e) => setOpts({ ...opts, count: Math.min(60, Math.max(1, Number(e.target.value))) })} />
            </label>
            <label>
              <span className="text-sm font-bold text-white/70">Difficulty</span>
              <select className="input mt-1" value={opts.difficulty} onChange={(e) => setOpts({ ...opts, difficulty: e.target.value as GenOptions["difficulty"] })}>
                <option value="mixed">Mixed</option>
                <option value="easy">Mostly easy</option>
                <option value="hard">Mostly hard</option>
              </select>
            </label>
            <label>
              <span className="text-sm font-bold text-white/70">Language</span>
              <select className="input mt-1" value={opts.language} onChange={(e) => setOpts({ ...opts, language: e.target.value as GenOptions["language"] })}>
                <option value="en">English</option>
                <option value="pt">Português</option>
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2">
              <input type="checkbox" checked={opts.tricky} onChange={(e) => setOpts({ ...opts, tricky: e.target.checked })} className="h-5 w-5 accent-[#ffb627]" />
              <span className="font-bold">Tricky distractors</span>
            </label>
            <label className="flex items-end gap-2 pb-2">
              <input type="checkbox" checked={opts.allOfAbove} onChange={(e) => setOpts({ ...opts, allOfAbove: e.target.checked })} className="h-5 w-5 accent-[#ffb627]" />
              <span className="font-bold">Some “All of the above”</span>
            </label>
          </div>
        )}
      </div>

      {(gen.running || gen.batches.length > 0 || gen.error) && (
        <div className="card space-y-3 p-5" aria-live="polite">
          <div className="flex items-center justify-between">
            <div className="font-black">
              {gen.running && gen.review?.status === "checking" ? "Reviewing for duplicates…" : gen.running ? "Claude is reading your images…" : gen.error && !found ? "Generation stopped" : "Done"}
            </div>
            <div className="text-2xl font-black text-beak">{found} questions</div>
          </div>
          {gen.batches.length > 0 && (
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-beak transition-all" style={{ width: `${(doneBatches / gen.batches.length) * 100}%` }} />
            </div>
          )}
          <ul className="space-y-1 text-sm">
            {gen.batches.map((b) => (
              <li key={b.index} className="flex gap-2">
                <span>{{ waiting: "⏳", reading: "🔎", done: "✅", failed: "⚠️" }[b.status]}</span>
                <span className="text-white/75">
                  {b.status === "reading" && `Reading images ${b.index * 4 + 1}–${b.index * 4 + b.files.length} of ${images.length}…`}
                  {b.status === "waiting" && `Images ${b.index * 4 + 1}–${b.index * 4 + b.files.length}: queued`}
                  {b.status === "done" && `Images ${b.index * 4 + 1}–${b.index * 4 + b.files.length}: ${b.found} questions`}
                  {b.status === "failed" && `Images ${b.index * 4 + 1}–${b.index * 4 + b.files.length}: ${b.message}`}
                </span>
              </li>
            ))}
          </ul>
          {gen.review?.status === "checking" && <div className="text-sm text-white/75">🔁 Checking {found} questions for repeats…</div>}
          {gen.review?.status === "done" && (
            <div className="text-sm text-white/75">
              🔁 Duplicate review: {gen.review.removed === 0 ? "no repeats found" : `${gen.review.removed} repeat${gen.review.removed > 1 ? "s" : ""} found, ${gen.review.replaced} replaced with a different fact from the same image`}
            </div>
          )}
          {gen.dropped > 0 && <div className="text-sm text-white/50">{gen.dropped} malformed question(s) were dropped.</div>}
          {gen.warning && <div className="text-sm text-beak">{gen.warning}</div>}
          {gen.error && (
            <div className="flex items-center gap-3 rounded-lg bg-bad/15 p-3 text-sm text-bad ring-1 ring-bad/30">
              <span className="flex-1">{gen.error}</span>
              <button className="btn-ghost !py-1.5 text-white" onClick={generate} disabled={gen.running || !images.length}>
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      {gen.set && found > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-black">{gen.set.name}</h2>
            <span className="text-white/50">saved to your Question Bank</span>
            <div className="ml-auto flex gap-2">
              <button className="btn-ghost" onClick={() => focusSet(gen.set!.id)}>
                Edit set
              </button>
              <button className="btn-gold" disabled={gen.running} onClick={() => play(setRef.current!)}>
                ▶ Play now
              </button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {gen.set.questions.map((q, i) => (
              <QuestionCard
                key={q.id}
                q={q}
                index={i}
                actions={
                  <>
                    <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => focusSet(gen.set!.id)}>
                      Edit
                    </button>
                    <button className="btn-ghost !px-2 !py-1 text-xs" disabled={!!regen || gen.running} onClick={() => regenerate(q)}>
                      {regen === q.id ? "…" : "Regenerate"}
                    </button>
                  </>
                }
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
