import type { Question } from "../../game/types";
import type { PlayerAnswer } from "../../game/engine";
import { Shape, TILE_COLORS, TILE_KEYS } from "../../components/Shape";
import { cx } from "../../lib/util";

function PointsBadge({ q }: { q: Question }) {
  if (q.points === 1) return null;
  return (
    <span className={cx("rounded-full px-4 py-1.5 text-sm font-black", q.points === 2 ? "bg-beak text-ink" : "bg-white/20")}>
      {q.points === 2 ? "×2 Double points" : "No points"}
    </span>
  );
}

export function PreviewView({ q, qi, total, previewSec }: { q: Question; qi: number; total: number; previewSec: number }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="text-lg font-bold text-white/70">
        Question {qi + 1} of {total}
      </div>
      <PointsBadge q={q} />
      <div className="animate-pop max-w-4xl rounded-2xl bg-white px-8 py-10 text-3xl font-black text-ink shadow-2xl md:text-5xl">{q.question}</div>
      <div className="h-3 w-full max-w-2xl overflow-hidden rounded-full bg-white/15">
        <div key={q.id} className="h-full bg-beak" style={{ animation: `shrink ${previewSec}s linear forwards` }} />
      </div>
      <style>{`@keyframes shrink { from { width: 100% } to { width: 0% } }`}</style>
    </div>
  );
}

export function AnswerView({
  q,
  elapsed,
  answer,
  answered,
  players,
  onChoose,
  onSkip,
}: {
  q: Question;
  elapsed: number;
  answer: PlayerAnswer | null;
  answered: number;
  players: number;
  onChoose: (i: number) => void;
  onSkip: () => void;
}) {
  const left = Math.max(0, Math.ceil((q.timerSec * 1000 - elapsed) / 1000));
  const frac = Math.max(0, 1 - elapsed / (q.timerSec * 1000));
  return (
    <div className="flex flex-1 flex-col gap-4 px-4 pb-4">
      <div className="rounded-xl bg-white px-6 py-4 text-center text-2xl font-black text-ink shadow-lg md:text-3xl">{q.question}</div>

      <div className="flex flex-1 items-center justify-between gap-4 px-2">
        <div className="relative grid h-28 w-28 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r="44" fill="#1d0b40" />
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke={left <= 5 ? "#f04e5e" : "#ffb627"}
              strokeWidth="8"
              strokeDasharray={2 * Math.PI * 44}
              strokeDashoffset={2 * Math.PI * 44 * (1 - frac)}
              strokeLinecap="round"
            />
          </svg>
          <span className={cx("relative text-4xl font-black", left <= 5 && "text-bad")}>{left}</span>
        </div>

        <div className="flex flex-col items-center gap-3 text-center">
          <PointsBadge q={q} />
          {answer ? (
            <div className="animate-pop space-y-2">
              <div className="text-3xl font-black">Answer locked in</div>
              <div className="text-white/70">{(answer.timeMs / 1000).toFixed(2)}s · waiting for the others…</div>
              <button className="btn-ghost !py-1.5 text-sm" onClick={onSkip}>
                Skip wait (Space)
              </button>
            </div>
          ) : (
            <div className="text-white/50">Press 1–4 or Q / W / A / S</div>
          )}
        </div>

        <div className="grid h-28 w-28 place-items-center rounded-full bg-black/30 text-center">
          <div>
            <div className="text-4xl font-black">{answered}</div>
            <div className="text-xs font-bold text-white/60">of {players} answers</div>
          </div>
        </div>
      </div>

      <div className="grid min-h-[38vh] grid-cols-2 gap-3">
        {q.options.map((o, i) => (
          <button
            key={i}
            onClick={() => onChoose(i)}
            disabled={!!answer}
            className={cx(
              "relative flex items-center gap-4 rounded-xl px-6 text-left text-xl font-black shadow-[0_6px_0_rgba(0,0,0,.25)] transition md:text-3xl",
              TILE_COLORS[i],
              !answer && "hover:brightness-110 active:translate-y-1",
              answer && answer.choice !== i && "opacity-30",
              answer?.choice === i && "ring-4 ring-white",
              q.options.length === 2 && "row-span-2",
            )}
          >
            <Shape index={i} size={44} />
            <span className="flex-1">{o}</span>
            <span className="absolute bottom-2 right-3 text-xs font-bold text-white/50">{TILE_KEYS[i][0]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
