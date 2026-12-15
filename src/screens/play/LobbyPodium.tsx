import { useEffect, useMemo, useState } from "react";
import type { PreparedGame } from "../../game/engine";
import type { GameRecord } from "../../game/types";
import { Logo } from "../../components/Logo";
import { percentile } from "../../game/insights";
import { sfx, stopLoop } from "../../lib/sound";
import { cx, fmtNum, ordinal } from "../../lib/util";

export function Lobby({ game, setName, onStart }: { game: PreparedGame; setName: string; onStart: () => void }) {
  const total = game.bots.length;
  const [joined, setJoined] = useState(0);
  const pin = useMemo(() => String(game.seed % 900000 + 100000), [game.seed]);

  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => {
      const n = Math.min(total, Math.round(((performance.now() - start) / 3500) ** 0.7 * total));
      setJoined((prev) => {
        if (n > prev && n % 7 === 0) sfx.join();
        return n;
      });
      if (n >= total) clearInterval(id);
    }, 60);
    return () => clearInterval(id);
  }, [total]);

  const names = game.bots.slice(0, joined).slice(-48).reverse();
  const ready = joined >= total;

  return (
    <div className="flex flex-1 flex-col items-center gap-6 overflow-hidden px-6 pb-8">
      <div className="flex items-center gap-6 rounded-2xl bg-white px-8 py-4 text-ink shadow-xl">
        <div className="text-left">
          <div className="text-sm font-bold text-ink/60">Game PIN</div>
          <div className="text-5xl font-black tracking-widest">{pin.slice(0, 3)} {pin.slice(3)}</div>
        </div>
        <div className="h-14 w-px bg-ink/15" />
        <div className="text-left text-sm font-bold text-ink/60">
          Practice room
          <div className="max-w-56 truncate text-lg font-black text-ink">{setName}</div>
        </div>
      </div>
      <Logo big />
      <div className="flex items-center gap-4">
        <div className="rounded-xl bg-black/30 px-5 py-3 text-center">
          <div className="text-4xl font-black">{joined + 1}</div>
          <div className="text-xs font-bold uppercase text-white/60">players</div>
        </div>
        <button className="btn-gold !px-12 !py-4 text-2xl" disabled={!ready} onClick={onStart} autoFocus>
          {ready ? "Start (Space)" : "Players joining…"}
        </button>
      </div>
      <div className="flex max-w-5xl flex-wrap justify-center gap-2 overflow-hidden">
        <span className="animate-pop rounded-lg bg-beak px-3 py-1.5 font-black text-ink">You</span>
        {names.map((b) => (
          <span key={b.id} className="animate-pop rounded-lg bg-white/15 px-3 py-1.5 font-bold">
            {b.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Podium({ game, record, onInsights, onAgain }: { game: PreparedGame; record: GameRecord; onInsights: () => void; onAgain: () => void }) {
  const [stage, setStage] = useState(0); // 0 drumroll, 1 third, 2 second, 3 first
  const last = game.questions.length - 1;
  const top = useMemo(() => {
    const rows = game.bots.map((b, i) => ({ name: b.name, total: game.botTotals[last][i], me: false }));
    rows.push({ name: record.settings.nickname, total: record.finalScore, me: true });
    return rows.sort((a, b) => b.total - a.total || Number(b.me) - Number(a.me)).slice(0, 3);
  }, [game, record, last]);

  useEffect(() => {
    stopLoop();
    sfx.drumroll(1.4);
    const t = [setTimeout(() => setStage(1), 1500), setTimeout(() => setStage(2), 2600), setTimeout(() => (setStage(3), sfx.fanfare()), 3900)];
    return () => t.forEach(clearTimeout);
  }, []);

  const order = [1, 0, 2]; // 2nd, 1st, 3rd
  const heights = ["h-64", "h-48", "h-36"];
  const showAt = [3, 2, 1];
  const medal = ["🥇", "🥈", "🥉"];
  const pct = percentile(record.finalRank, record.players);

  return (
    <div className="flex flex-1 flex-col items-center gap-6 overflow-y-auto px-4 pb-6">
      <div className="rounded-xl bg-white px-10 py-3 text-3xl font-black text-ink">Podium</div>
      <div className="flex items-end gap-4">
        {order.map((pos) => {
          const r = top[pos];
          const visible = stage >= showAt[pos];
          return (
            <div key={pos} className="flex w-40 flex-col items-center gap-2 md:w-52">
              <div className={cx("text-center transition-opacity duration-500", visible ? "opacity-100" : "opacity-0")}>
                <div className="text-4xl">{medal[pos]}</div>
                <div className={cx("max-w-full truncate text-xl font-black", r?.me && "text-beak")}>{r?.name}</div>
                <div className="font-bold text-white/70">{r && fmtNum(r.total)}</div>
              </div>
              <div
                className={cx(
                  "w-full rounded-t-xl shadow-xl transition-transform duration-700",
                  heights[pos],
                  r?.me ? "bg-beak" : "bg-grape",
                  visible ? "scale-y-100" : "scale-y-0",
                )}
                style={{ transformOrigin: "bottom" }}
              />
            </div>
          );
        })}
      </div>
      {stage >= 3 && (
        <div className="animate-pop card max-w-xl p-6 text-center">
          <div className="text-sm font-bold uppercase tracking-wider text-white/60">Your final rank</div>
          <div className={cx("text-6xl font-black", record.finalRank === 1 ? "text-beak" : "")}>
            {ordinal(record.finalRank)} <span className="text-2xl text-white/60">of {record.players}</span>
          </div>
          <div className="mt-1 text-white/75">
            {fmtNum(record.finalScore)} pts · better than {pct}% of players
            {record.finalRank > 1 && ` · ${fmtNum(record.winnerScore - record.finalScore)} pts behind ${record.winnerName}`}
          </div>
          <div className="mt-5 flex justify-center gap-3">
            <button className="btn-gold" onClick={onInsights} autoFocus>
              See insights
            </button>
            <button className="btn-ghost" onClick={onAgain}>
              Play again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
