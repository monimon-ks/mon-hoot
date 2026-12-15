import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "../store/app";
import { prepareGame } from "../game/engine";
import { computeInsights, percentile } from "../game/insights";
import { Empty, Section, Stat } from "../components/ui";
import { cx, fmtDate, fmtNum, fmtSec, ordinal } from "../lib/util";

const axis = { stroke: "rgba(255,255,255,.45)", fontSize: 12 };
const tip = { contentStyle: { background: "#1d0b40", border: "1px solid rgba(255,255,255,.15)", borderRadius: 10 }, labelStyle: { color: "#fff" } };

export default function Results() {
  const { games, resultId, showResult, sets, play } = useApp();
  const record = games.find((g) => g.id === resultId) ?? games[games.length - 1];

  const insights = useMemo(() => {
    if (!record) return null;
    const qs = record.questions ?? sets.find((s) => s.id === record.setId)?.questions;
    const game = qs && qs.length === record.answers.length ? prepareGame(qs, record.settings, record.seed) : null;
    return computeInsights(record, game);
  }, [record, sets]);

  if (!record || !insights) return <Empty title="No games yet">Play a game and your insights will show up here.</Empty>;
  const i = insights;
  const wp = i.winPath;
  const pct = percentile(record.finalRank, record.players);
  const replaySet = sets.find((s) => s.id === record.setId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <div className="text-sm font-bold text-white/50">
            {record.setName} · {fmtDate(record.playedAt)} · {record.players} players
          </div>
          <h1 className="text-4xl font-black">
            {ordinal(record.finalRank)} place <span className="text-white/50">· better than {pct}%</span>
          </h1>
        </div>
        {games.length > 1 && (
          <select className="input !w-auto" value={record.id} onChange={(e) => showResult(e.target.value)}>
            {[...games].reverse().map((g) => (
              <option key={g.id} value={g.id}>
                {fmtDate(g.playedAt)} · {ordinal(g.finalRank)} · {g.setName}
              </option>
            ))}
          </select>
        )}
        {replaySet && (
          <button className="btn-gold" onClick={() => play(replaySet)}>
            ▶ Play this set again
          </button>
        )}
      </div>

      {wp && (
        <div className={cx("card p-5 ring-2", wp.alreadyWon ? "ring-ok" : "ring-beak")}>
          <div className="text-sm font-bold uppercase tracking-wider text-white/60">What it takes to win</div>
          <div className="mt-1 text-2xl font-black">
            {wp.alreadyWon && "You took #1 🏆"}
            {!wp.alreadyWon && wp.fasterBySec != null && `Same answers, ${wp.fasterBySec}s faster per question → #1`}
            {!wp.alreadyWon && wp.fasterBySec == null && wp.extraCorrect != null && wp.thenFasterBySec == null &&
              `You needed ${wp.extraCorrect} more correct answer${wp.extraCorrect > 1 ? "s" : ""} to win`}
            {!wp.alreadyWon && wp.fasterBySec == null && wp.thenFasterBySec != null &&
              `All ${record.answers.length} correct AND ${wp.thenFasterBySec}s faster per question → #1`}
            {!wp.alreadyWon && wp.fasterBySec == null && wp.extraCorrect == null && "No path to #1 found for this game."}
          </div>
          {!wp.alreadyWon && wp.fasterBySec == null && (
            <div className="mt-1 text-white/65">Even answering instantly, your rank would have been {ordinal(wp.maxRankWithInstantAnswers)}. Accuracy is the bottleneck.</div>
          )}
          <div className="mt-1 text-white/65">
            Winner: {record.winnerName} with {fmtNum(record.winnerScore)} pts ({fmtNum(record.winnerScore - record.finalScore)} ahead of you).
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Accuracy" value={`${Math.round(i.accuracy * 100)}%`} sub={`${record.answers.filter((a) => a.correct).length} of ${record.answers.length} correct`} tone={i.accuracy >= 0.9 ? "ok" : undefined} />
        <Stat
          label="Avg answer time"
          value={fmtSec(i.avgTimeMs)}
          sub={`Top 10 average: ${fmtSec(i.top10AvgTimeMs)}`}
          tone={i.avgTimeMs > i.top10AvgTimeMs * 1.2 ? "bad" : "ok"}
        />
        <Stat label="Lost to slowness" value={fmtNum(i.lostToSlowness)} sub="points, on correct answers" tone="gold" />
        <Stat label="Lost to mistakes" value={fmtNum(i.lostToWrong)} sub="points, wrong or no answer" tone="bad" />
      </div>

      <Section title="What to work on">
        <ol className="space-y-2">
          {i.tips.map((t, k) => (
            <li key={k} className="flex gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-beak font-black text-ink">{k + 1}</span>
              <span className="pt-0.5 text-white/85">{t}</span>
            </li>
          ))}
        </ol>
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Your rank after each question">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={i.rankTrajectory}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" />
              <XAxis dataKey="q" {...axis} />
              <YAxis reversed allowDecimals={false} domain={[1, "auto"]} {...axis} />
              <Tooltip {...tip} formatter={(v) => [ordinal(Number(v)), "Rank"]} labelFormatter={(l) => `Question ${l}`} />
              <Line type="monotone" dataKey="rank" stroke="#ffb627" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </Section>
        <Section title="Accuracy by topic">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={i.byTopic.map((t) => ({ ...t, pct: Math.round(t.accuracy * 100) }))} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" />
              <XAxis type="number" domain={[0, 100]} unit="%" {...axis} />
              <YAxis type="category" dataKey="key" width={110} {...axis} />
              <Tooltip {...tip} formatter={(v, _n, p) => [`${v}% (${p.payload.correct}/${p.payload.total})`, "Correct"]} />
              <Bar dataKey="pct" radius={[0, 6, 6, 0]}>
                {i.byTopic.map((t) => (
                  <Cell key={t.key} fill={t.accuracy >= 0.8 ? "#33c26b" : t.accuracy >= 0.5 ? "#ffb627" : "#f04e5e"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Section>
      </div>

      <Section title="Question by question">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-white/50">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="pr-3">Question</th>
                <th className="pr-3">Result</th>
                <th className="pr-3 text-right">Time</th>
                <th className="pr-3 text-right">Points</th>
                <th className="pr-3 text-right">Lost</th>
                <th className="text-right">Rank</th>
              </tr>
            </thead>
            <tbody>
              {record.answers.map((a, k) => (
                <tr key={k} className="border-t border-white/5">
                  <td className="py-2 pr-3 text-white/50">{k + 1}</td>
                  <td className="max-w-md truncate pr-3">{a.question}</td>
                  <td className={cx("pr-3 font-bold", a.correct ? "text-ok" : "text-bad")}>
                    {a.correct ? "✓" : a.choice === null ? "time out" : "✕"}
                    {i.hesitations.includes(a) && <span className="ml-1 text-xs text-beak">hesitated</span>}
                  </td>
                  <td className="pr-3 text-right">{a.choice === null ? "—" : fmtSec(a.timeMs)}</td>
                  <td className="pr-3 text-right font-bold">{fmtNum(a.points)}</td>
                  <td className="pr-3 text-right text-white/50">{fmtNum(Math.max(0, a.maxPoints - a.points))}</td>
                  <td className="text-right">{ordinal(a.rankAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
