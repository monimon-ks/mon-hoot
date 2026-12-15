import { useEffect, useState } from "react";
import { useApp } from "../store/app";
import type { PointsMode, QSet, Question } from "../game/types";
import { TIMER_OPTIONS } from "../game/types";
import { QuestionCard } from "../components/QuestionCard";
import { Shape, TILE_COLORS } from "../components/Shape";
import { Empty } from "../components/ui";
import { cx, fmtDate, uid } from "../lib/util";

const blank = (): Question => ({
  id: uid(),
  type: "quiz",
  question: "",
  options: ["", "", "", ""],
  correctIndex: 0,
  timerSec: 20,
  points: 1,
  difficulty: 2,
  topic: "General",
});

function Editor({ q, onSave, onCancel }: { q: Question; onSave: (q: Question) => void; onCancel: () => void }) {
  const [d, setD] = useState<Question>(q);
  const valid = d.question.trim() && d.options.every((o) => o.trim()) && d.correctIndex < d.options.length;
  const setType = (type: Question["type"]) =>
    setD({ ...d, type, options: type === "tf" ? ["True", "False"] : [...d.options, "", "", ""].slice(0, 4), correctIndex: Math.min(d.correctIndex, type === "tf" ? 1 : 3) });

  return (
    <div className="card space-y-3 p-4 ring-2 ring-beak">
      <div className="flex gap-2">
        {(["quiz", "tf"] as const).map((t) => (
          <button key={t} onClick={() => setType(t)} className={cx("rounded-lg px-3 py-1 text-sm font-bold", d.type === t ? "bg-white text-ink" : "bg-white/10")}>
            {t === "quiz" ? "Quiz" : "True / False"}
          </button>
        ))}
      </div>
      <textarea className="input min-h-16 text-lg font-bold" maxLength={120} placeholder="Question (max 120 characters)" value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} />
      <div className="grid gap-2 sm:grid-cols-2">
        {d.options.map((o, i) => (
          <div key={i} className={cx("flex items-center gap-2 rounded-lg p-2", TILE_COLORS[i])}>
            <Shape index={i} size={18} />
            <input
              className="min-w-0 flex-1 bg-transparent font-bold text-white placeholder-white/60 outline-none"
              maxLength={75}
              value={o}
              placeholder={`Answer ${i + 1}`}
              readOnly={d.type === "tf"}
              onChange={(e) => setD({ ...d, options: d.options.map((x, j) => (j === i ? e.target.value : x)) })}
            />
            <button
              onClick={() => setD({ ...d, correctIndex: i })}
              className={cx("h-7 w-7 shrink-0 rounded-full border-2 border-white font-black", d.correctIndex === i ? "bg-white text-ok" : "")}
              aria-label="Mark correct"
            >
              {d.correctIndex === i ? "✓" : ""}
            </button>
          </div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="text-sm">
          <span className="font-bold text-white/70">Timer</span>
          <select className="input mt-1" value={d.timerSec} onChange={(e) => setD({ ...d, timerSec: Number(e.target.value) })}>
            {TIMER_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t} sec
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-bold text-white/70">Points</span>
          <select className="input mt-1" value={d.points} onChange={(e) => setD({ ...d, points: Number(e.target.value) as PointsMode })}>
            <option value={1}>Standard</option>
            <option value={2}>Double points</option>
            <option value={0}>No points</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="font-bold text-white/70">Difficulty</span>
          <select className="input mt-1" value={d.difficulty} onChange={(e) => setD({ ...d, difficulty: Number(e.target.value) as 1 | 2 | 3 })}>
            <option value={1}>Easy</option>
            <option value={2}>Medium</option>
            <option value={3}>Hard</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="font-bold text-white/70">Topic</span>
          <input className="input mt-1" value={d.topic} onChange={(e) => setD({ ...d, topic: e.target.value })} />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn-primary" disabled={!valid} onClick={() => onSave(d)}>
          Save question
        </button>
      </div>
    </div>
  );
}

export default function Bank() {
  const { sets, upsertSet, deleteSet, play, bankFocus } = useApp();
  const [selId, setSelId] = useState<string | null>(bankFocus ?? sets[0]?.id ?? null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Question | null>(null);
  const sel = sets.find((s) => s.id === selId) ?? null;

  useEffect(() => {
    if (bankFocus) setSelId(bankFocus);
  }, [bankFocus]);

  const update = (s: QSet) => upsertSet(s);
  const saveQ = (q: Question) => {
    if (!sel) return;
    const exists = sel.questions.some((x) => x.id === q.id);
    update({ ...sel, questions: exists ? sel.questions.map((x) => (x.id === q.id ? q : x)) : [...sel.questions, q] });
    setEditing(null);
    setDraft(null);
  };
  const move = (i: number, dir: -1 | 1) => {
    if (!sel) return;
    const qs = [...sel.questions];
    const j = i + dir;
    if (j < 0 || j >= qs.length) return;
    [qs[i], qs[j]] = [qs[j], qs[i]];
    update({ ...sel, questions: qs });
  };

  const exportSet = () => {
    if (!sel) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(sel, null, 2)], { type: "application/json" }));
    a.download = `${sel.name.replace(/[^\w-]+/g, "_")}.json`;
    a.click();
  };
  const importSet = (file: File) =>
    file.text().then((t) => {
      try {
        const s = JSON.parse(t) as QSet;
        if (!Array.isArray(s.questions)) throw new Error();
        const fresh = { ...s, id: uid(), createdAt: Date.now(), questions: s.questions.map((q) => ({ ...q, id: uid() })) };
        upsertSet(fresh);
        setSelId(fresh.id);
      } catch {
        alert("That file isn't a mon-hoot question set.");
      }
    });
  const newSet = () => {
    const s: QSet = { id: uid(), name: "New set", createdAt: Date.now(), questions: [] };
    upsertSet(s);
    setSelId(s.id);
    setDraft(blank());
  };

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr]">
      <aside className="space-y-2">
        <div className="flex gap-2">
          <button className="btn-primary flex-1 !py-2 text-sm" onClick={newSet}>
            + New set
          </button>
          <label className="btn-ghost cursor-pointer !py-2 text-sm">
            Import
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importSet(e.target.files[0])} />
          </label>
        </div>
        {sets.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelId(s.id)}
            className={cx("block w-full rounded-xl p-3 text-left transition", s.id === selId ? "bg-white text-ink" : "bg-white/5 hover:bg-white/10")}
          >
            <div className="truncate font-black">{s.name}</div>
            <div className={cx("text-xs", s.id === selId ? "text-ink/60" : "text-white/50")}>
              {s.questions.length} questions · {fmtDate(s.createdAt)}
            </div>
          </button>
        ))}
      </aside>

      <section className="space-y-4">
        {!sel ? (
          <Empty title="No question sets yet">Generate one from images in the Context tab, or create one by hand with “New set”.</Empty>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <input className="input !w-auto min-w-72 flex-1 text-2xl font-black" value={sel.name} onChange={(e) => update({ ...sel, name: e.target.value })} />
              <button className="btn-ghost" onClick={exportSet}>
                Export
              </button>
              <button className="btn-ghost !text-bad" onClick={() => confirm(`Delete “${sel.name}”?`) && (deleteSet(sel.id), setSelId(null))}>
                Delete
              </button>
              <button className="btn-gold" disabled={!sel.questions.length} onClick={() => play(sel)}>
                ▶ Play
              </button>
            </div>
            {sel.questions.map((q, i) =>
              editing === q.id ? (
                <Editor key={q.id} q={q} onSave={saveQ} onCancel={() => setEditing(null)} />
              ) : (
                <QuestionCard
                  key={q.id}
                  q={q}
                  index={i}
                  actions={
                    <>
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => move(i, -1)} aria-label="Move up">
                        ↑
                      </button>
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => move(i, 1)} aria-label="Move down">
                        ↓
                      </button>
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setEditing(q.id)}>
                        Edit
                      </button>
                      <button className="btn-ghost !px-2 !py-1 text-xs !text-bad" onClick={() => update({ ...sel, questions: sel.questions.filter((x) => x.id !== q.id) })}>
                        Delete
                      </button>
                    </>
                  }
                />
              ),
            )}
            {draft ? (
              <Editor q={draft} onSave={saveQ} onCancel={() => setDraft(null)} />
            ) : (
              <button className="btn-ghost w-full !py-4" onClick={() => setDraft(blank())}>
                + Add question
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
