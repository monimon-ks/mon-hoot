import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "../store/app";
import { computeTrend, percentile } from "../game/insights";
import { Empty, Section, Stat } from "../components/ui";
import { PRESET_LABELS } from "../game/bots";
import { cx, fmtDate, fmtNum, fmtSec, ordinal } from "../lib/util";

const axis = { stroke: "rgba(255,255,255,.45)", fontSize: 12 };
const tip = { contentStyle: { background: "#1d0b40", border: "1px solid rgba(255,255,255,.15)", borderRadius: 10 }, labelStyle: { color: "#fff" } };

export default function History() {
  const { games, showResult } = useApp();
  const trend = computeTrend(games);
  if (!trend) return <Empty title="No history yet">Every game you finish is saved here so you can watch your rank climb.</Empty>;

  const sorted = [...games].sort((a, b) => a.playedAt - b.playedAt);
  const data = sorted.map((g, i) => {
    const answered = g.answers.filter((a) => a.choice !== null);
    return {
      n: i + 1,
      rank: g.finalRank,
      pct: percentile(g.finalRank, g.players),
      accuracy: Math.round((g.answers.filter((a) => a.correct).length / g.answers.length) * 100),
      avgTime: answered.length ? +(answered.reduce((s, a) => s + a.timeMs, 0) / answered.length / 1000).toFixed(2) : 0,
      top10Time: +(g.top10AvgTimeMs / 1000).toFixed(2),
    };
  });

  const verdict =
    trend.games < 3
      ? "Play a few more games to see a trend."
      : trend.slopePerGame < -0.5
        ? `Improving: about ${Math.abs(trend.slopePerGame).toFixed(1)} places better per game recently.`
        : trend.slopePerGame > 0.5
          ? `Slipping: about ${trend.slopePerGame.toFixed(1)} places worse per game recently. Check the insights for why.`
          : "Holding steady. To break through, work on the top tip from your last game.";

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">History</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Games" value={trend.games} />
        <Stat label="Best rank" value={ordinal(trend.bestRank)} tone="gold" />
        <Stat label="Average rank" value={ordinal(Math.round(trend.avgRank))} sub={`± ${trend.rankStdDev.toFixed(1)} consistency`} />
        <Stat label="Wins" value={trend.wins} tone="ok" />
        <Stat label="Top-10 rate" value={`${Math.round(trend.top10Rate * 100)}%`} />
      </div>
      <div className={cx("card p-4 font-bold", trend.slopePerGame < -0.5 ? "text-ok" : trend.slopePerGame > 0.5 ? "text-bad" : "text-white/80")}>{verdict}</div>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Final rank per game">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" />
              <XAxis dataKey="n" {...axis} />
              <YAxis reversed allowDecimals={false} domain={[1, "auto"]} {...axis} />
              <Tooltip {...tip} formatter={(v) => [ordinal(Number(v)), "Rank"]} labelFormatter={(l) => `Game ${l}`} />
              <Line type="monotone" dataKey="rank" stroke="#ffb627" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </Section>
        <Section title="Percentile and accuracy">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" />
              <XAxis dataKey="n" {...axis} />
              <YAxis domain={[0, 100]} unit="%" {...axis} />
              <Tooltip {...tip} />
              <Legend />
              <Line name="Percentile" type="monotone" dataKey="pct" stroke="#33c26b" strokeWidth={3} />
              <Line name="Accuracy" type="monotone" dataKey="accuracy" stroke="#2f6fdb" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </Section>
        <Section title="Your speed vs the top 10">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" />
              <XAxis dataKey="n" {...axis} />
              <YAxis unit="s" {...axis} />
              <Tooltip {...tip} />
              <Legend />
              <Line name="You (avg)" type="monotone" dataKey="avgTime" stroke="#ffb627" strokeWidth={3} />
              <Line name="Top 10 (avg)" type="monotone" dataKey="top10Time" stroke="#e5384f" strokeWidth={2} strokeDasharray="5 4" />
            </LineChart>
          </ResponsiveContainer>
        </Section>
      </div>

      <Section title="All games">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-white/50">
              <tr>
                <th className="py-2 pr-3">When</th>
                <th className="pr-3">Set</th>
                <th className="pr-3">Bots</th>
                <th className="pr-3 text-right">Rank</th>
                <th className="pr-3 text-right">Score</th>
                <th className="pr-3 text-right">Winner</th>
                <th className="pr-3 text-right">Avg time</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...sorted].reverse().map((g) => {
                const answered = g.answers.filter((a) => a.choice !== null);
                return (
                  <tr key={g.id} className="cursor-pointer border-t border-white/5 hover:bg-white/5" onClick={() => showResult(g.id)}>
                    <td className="py-2 pr-3 text-white/60">{fmtDate(g.playedAt)}</td>
                    <td className="max-w-xs truncate pr-3">{g.setName}</td>
                    <td className="pr-3 text-white/60">{PRESET_LABELS[g.settings.preset]}</td>
                    <td className={cx("pr-3 text-right font-black", g.finalRank === 1 && "text-beak")}>
                      {ordinal(g.finalRank)} / {g.players}
                    </td>
                    <td className="pr-3 text-right">{fmtNum(g.finalScore)}</td>
                    <td className="pr-3 text-right text-white/60">{fmtNum(g.winnerScore)}</td>
                    <td className="pr-3 text-right">{answered.length ? fmtSec(answered.reduce((s, a) => s + a.timeMs, 0) / answered.length) : "—"}</td>
                    <td className="text-right text-beak">Insights →</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
