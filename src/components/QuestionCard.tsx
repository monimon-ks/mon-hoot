import type { ReactNode } from "react";
import type { Question } from "../game/types";
import { Shape, TILE_COLORS } from "./Shape";
import { cx } from "../lib/util";

const DIFF = ["", "Easy", "Medium", "Hard"];
const POINTS = ["No points", "Standard", "Double points"];

export function QuestionCard({ q, index, actions }: { q: Question; index: number; actions?: ReactNode }) {
  return (
    <div className="card animate-rise p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="text-xs font-bold uppercase tracking-wider text-white/45">
          Q{index + 1} · {q.topic} · {DIFF[q.difficulty]} · {q.timerSec}s{q.points !== 1 && ` · ${POINTS[q.points]}`}
        </div>
        {actions && <div className="flex shrink-0 gap-1">{actions}</div>}
      </div>
      <div className="mt-1 font-bold">{q.question}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {q.options.map((o, i) => (
          <div
            key={i}
            className={cx(
              "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm",
              TILE_COLORS[i],
              i === q.correctIndex ? "ring-2 ring-white" : "opacity-55",
            )}
          >
            <Shape index={i} size={14} />
            <span className="flex-1 truncate">{o}</span>
            {i === q.correctIndex && <span>✓</span>}
          </div>
        ))}
      </div>
      {q.explanation && <div className="mt-2 text-xs text-white/50">{q.explanation}</div>}
    </div>
  );
}
