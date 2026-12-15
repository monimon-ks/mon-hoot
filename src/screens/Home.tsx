import { useMemo, useState } from "react";
import { useApp } from "../store/app";
import { Logo } from "../components/Logo";
import { Shape, TILE_COLORS } from "../components/Shape";
import { Stat } from "../components/ui";
import { SAMPLE_SET } from "../game/sample";
import { computeTrend, percentile } from "../game/insights";
import { PRESET_LABELS } from "../game/bots";
import { ordinal } from "../lib/util";

export default function Home() {
  const { sets, games, settings, play, go } = useApp();
  const choices = useMemo(() => [...sets.filter((s) => s.questions.length), SAMPLE_SET], [sets]);
  const [setId, setSetId] = useState(choices[0]?.id);
  const chosen = choices.find((s) => s.id === setId) ?? choices[0];
  const trend = computeTrend(games);
  const last = games[games.length - 1];

  return (
    <div className="space-y-8">
      <section className="card relative overflow-hidden p-8 md:p-12">
        <div className="pointer-events-none absolute -right-10 -top-10 grid grid-cols-2 gap-3 opacity-25 rotate-12">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${TILE_COLORS[i]} grid h-28 w-28 place-items-center rounded-2xl`}>
              <Shape index={i} size={52} />
            </div>
          ))}
        </div>
        <Logo big />
        <p className="mt-4 max-w-xl text-lg text-white/75">
          Practice arena for your live quiz. Real speed scoring, {settings.botCount} simulated rivals, and insights on exactly what's costing you the #1 spot.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <select className="input !w-auto min-w-64 !py-3 font-bold" value={chosen?.id} onChange={(e) => setSetId(e.target.value)}>
            {choices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.questions.length} questions
              </option>
            ))}
          </select>
          <button className="btn-gold !px-10 !py-4 text-xl" onClick={() => chosen && play(chosen)}>
            ▶ Play
          </button>
          <button className="btn-ghost !py-4" onClick={() => go("context")}>
            + Make questions from images
          </button>
        </div>
        <div className="mt-3 text-sm text-white/50">
          Bots: {PRESET_LABELS[settings.preset]} · Streak bonus {settings.streakBonus ? "on" : "off"} · change in Settings
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Practice games" value={games.length} />
        <Stat label="Last rank" value={last ? ordinal(last.finalRank) : "—"} sub={last ? `of ${last.players} · top ${100 - percentile(last.finalRank, last.players) + 1}%` : "play your first game"} />
        <Stat label="Best rank" value={trend ? ordinal(trend.bestRank) : "—"} tone="gold" />
        <Stat label="Wins" value={trend?.wins ?? 0} sub={trend ? `top-10 in ${Math.round(trend.top10Rate * 100)}% of games` : undefined} tone="ok" />
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["Speed scoring", "A correct answer earns 500–1000 points depending on how fast you answer. Under 0.5 s = full 1000. Wrong = 0."],
          ["300 rivals", "Bots have realistic skill and reaction times. About 5% are 'sharks' who answer right in ~1.5 s. They're who you beat for #1."],
          ["Insights", "After each game: points lost to slowness vs mistakes, weak topics, and how much faster you'd need to be to win."],
        ].map(([t, d]) => (
          <div key={t} className="card p-5">
            <div className="font-black text-beak">{t}</div>
            <p className="mt-1 text-sm text-white/70">{d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
