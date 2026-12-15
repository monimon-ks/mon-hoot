import { answerDistribution, leaderboard, type PreparedGame } from "../../game/engine";
import type { AnswerRecord } from "../../game/types";
import { Shape, TILE_COLORS } from "../../components/Shape";
import { cx, fmtNum, ordinal } from "../../lib/util";

export function gapLine(game: PreparedGame, qi: number, rec: AnswerRecord) {
  if (rec.rankAfter === 1) return "You're in 1st place!";
  // Find the bot directly ahead of the player.
  const totals = game.botTotals[qi];
  let aheadIdx = -1;
  totals.forEach((t, i) => {
    if (t > rec.totalAfter && (aheadIdx < 0 || t < totals[aheadIdx])) aheadIdx = i;
  });
  const behind = aheadIdx >= 0 ? `${fmtNum(totals[aheadIdx] - rec.totalAfter)} pts behind ${game.bots[aheadIdx].name}` : "";
  return `You're in ${ordinal(rec.rankAfter)} place${behind ? `, ${behind}` : ""}`;
}

export function Reveal({ game, qi, rec, onNext }: { game: PreparedGame; qi: number; rec: AnswerRecord; records: AnswerRecord[]; onNext: () => void }) {
  const q = game.questions[qi];
  const dist = answerDistribution(game, qi, rec.choice);
  const maxCount = Math.max(1, ...dist);
  const timedOut = rec.choice === null;
  return (
    <div className="flex flex-1 flex-col items-center gap-5 overflow-y-auto px-4 pb-6">
      <div
        className={cx(
          "animate-pop w-full max-w-3xl rounded-2xl px-6 py-5 text-center shadow-xl",
          rec.correct ? "bg-ok" : "bg-bad",
        )}
      >
        <div className="text-4xl font-black">{rec.correct ? "Correct" : timedOut ? "Time's up" : "Incorrect"}</div>
        {rec.correct && rec.streak >= 2 && <div className="mt-1 font-bold">🔥 Answer streak {rec.streak}</div>}
        <div className="mt-2 inline-block rounded-lg bg-black/25 px-4 py-1.5 text-2xl font-black">+ {fmtNum(rec.points)}</div>
        {rec.correct && rec.points < rec.maxPoints && (
          <div className="mt-1 text-sm font-bold text-white/85">
            {(rec.timeMs / 1000).toFixed(2)}s · {fmtNum(rec.maxPoints - rec.points)} pts lost to time
          </div>
        )}
        <div className="mt-2 font-bold">{gapLine(game, qi, rec)}</div>
      </div>

      <div className="w-full max-w-3xl rounded-xl bg-white px-6 py-3 text-center text-xl font-black text-ink">{q.question}</div>

      <div className="flex h-48 w-full max-w-3xl items-end justify-center gap-6">
        {dist.map((c, i) => (
          <div key={i} className="flex w-24 flex-col items-center gap-1">
            <div className="text-lg font-black">{c}</div>
            <div
              className={cx("animate-grow w-full rounded-t-lg", TILE_COLORS[i], i !== q.correctIndex && "opacity-40")}
              style={{ height: `${(c / maxCount) * 140 + 6}px`, animationDelay: `${i * 80}ms` }}
            />
            <div className={cx("flex h-9 w-full items-center justify-center gap-1 rounded-b-lg", TILE_COLORS[i], i !== q.correctIndex && "opacity-40")}>
              <Shape index={i} size={18} />
              {i === q.correctIndex && <span className="font-black">✓</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="grid w-full max-w-3xl grid-cols-2 gap-2">
        {q.options.map((o, i) => (
          <div
            key={i}
            className={cx(
              "flex items-center gap-3 rounded-lg px-4 py-3 font-black",
              TILE_COLORS[i],
              i !== q.correctIndex && "opacity-35",
              rec.choice === i && "ring-4 ring-white",
            )}
          >
            <Shape index={i} size={22} />
            <span className="flex-1">{o}</span>
            {i === q.correctIndex ? "✓" : rec.choice === i ? "✕" : ""}
          </div>
        ))}
      </div>
      {q.explanation && <div className="max-w-3xl text-center text-white/70">💡 {q.explanation}</div>}
      <button className="btn-primary !px-10" onClick={onNext} autoFocus>
        Next (Space)
      </button>
    </div>
  );
}

export function Scoreboard({
  game,
  qi,
  records,
  nickname,
  last,
  onNext,
}: {
  game: PreparedGame;
  qi: number;
  records: AnswerRecord[];
  nickname: string;
  last: boolean;
  onNext: () => void;
}) {
  const rows = leaderboard(game, qi, records, nickname, 5);
  const me = records[qi];
  const inTop = rows.some((r) => r.isPlayer);
  const prevRank = qi > 0 ? records[qi - 1].rankAfter : null;
  const moved = prevRank ? prevRank - me.rankAfter : 0;
  return (
    <div className="flex flex-1 flex-col items-center gap-4 overflow-y-auto px-4 pb-6">
      <div className="rounded-xl bg-white px-10 py-3 text-3xl font-black text-ink">Scoreboard</div>
      <div className="w-full max-w-2xl space-y-2">
        {rows.map((r, i) => (
          <div
            key={r.name + r.rank}
            className={cx(
              "animate-rise flex items-center gap-4 rounded-xl px-5 py-3.5 text-xl font-black shadow",
              r.isPlayer ? "bg-beak text-ink" : "bg-white/90 text-ink",
            )}
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <span className="w-12">{r.rank}</span>
            <span className="flex-1 truncate">{r.name}</span>
            <span className="text-base font-bold opacity-50">+{fmtNum(r.delta)}</span>
            <span>{fmtNum(r.total)}</span>
          </div>
        ))}
        {!inTop && (
          <>
            <div className="text-center text-2xl font-black text-white/40">⋮</div>
            <div className="animate-rise flex items-center gap-4 rounded-xl bg-beak px-5 py-3.5 text-xl font-black text-ink shadow">
              <span className="w-12">{me.rankAfter}</span>
              <span className="flex-1 truncate">{nickname}</span>
              <span className="text-base font-bold opacity-50">+{fmtNum(me.points)}</span>
              <span>{fmtNum(me.totalAfter)}</span>
            </div>
          </>
        )}
      </div>
      <div className="text-center font-bold text-white/75">
        {moved > 0 && <span className="text-ok">▲ up {moved} place{moved > 1 ? "s" : ""} · </span>}
        {moved < 0 && <span className="text-bad">▼ down {-moved} place{moved < -1 ? "s" : ""} · </span>}
        {me.rankAfter > 1 ? `${fmtNum(me.leaderTotalAfter - me.totalAfter)} pts behind the leader` : "You're leading!"}
      </div>
      <button className="btn-primary !px-10" onClick={onNext}>
        {last ? "Final results (Space)" : "Next question (Space)"}
      </button>
    </div>
  );
}
