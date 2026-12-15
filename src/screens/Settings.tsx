import { useApp } from "../store/app";
import { PRESETS, PRESET_LABELS } from "../game/bots";
import type { BotPreset } from "../game/types";
import { Section, Toggle } from "../components/ui";
import { cx } from "../lib/util";

const PRESET_HINT: Record<BotPreset, string> = {
  office: "Relaxed crowd, few sharks. Good for learning the content.",
  competitive: "Typical engaged company event. Default.",
  final: "Lots of fast, accurate players. Train here before the real thing.",
};

export default function SettingsScreen() {
  const { settings, saveSettings, clearGames, games } = useApp();
  const set = <K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) => saveSettings({ ...settings, [k]: v });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-black">Settings</h1>
      <Section title="You">
        <label className="block max-w-sm">
          <span className="text-sm font-bold text-white/70">Nickname on the scoreboard</span>
          <input className="input mt-1" maxLength={15} value={settings.nickname} onChange={(e) => set("nickname", e.target.value || "You")} />
        </label>
      </Section>

      <Section title="Rivals">
        <label className="block">
          <span className="text-sm font-bold text-white/70">Number of bots: {settings.botCount}</span>
          <input type="range" min={10} max={500} step={10} value={settings.botCount} onChange={(e) => set("botCount", Number(e.target.value))} className="mt-2 w-full accent-[#ffb627]" />
        </label>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {(Object.keys(PRESETS) as BotPreset[]).map((p) => (
            <button
              key={p}
              onClick={() => set("preset", p)}
              className={cx("rounded-xl p-4 text-left ring-2 transition", settings.preset === p ? "bg-white/15 ring-beak" : "bg-white/5 ring-transparent hover:bg-white/10")}
            >
              <div className="font-black">{PRESET_LABELS[p]}</div>
              <div className="mt-1 text-sm text-white/60">{PRESET_HINT[p]}</div>
              <div className="mt-2 text-xs text-white/45">{Math.round(PRESETS[p].shark * 100)}% sharks · {Math.round(PRESETS[p].strong * 100)}% strong</div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Screen layout">
        <div className="grid gap-3 md:grid-cols-2">
          {([
            ["phone", "Phone + big screen", "Like the real event: the question and answer texts are on the big screen, your phone shows only the colored shapes. Trains you to map text → shape fast."],
            ["classic", "Classic", "Answer texts printed on the tiles you click. Easier, but less like the event."],
          ] as const).map(([id, title, hint]) => (
            <button
              key={id}
              onClick={() => set("layout", id)}
              className={cx("rounded-xl p-4 text-left ring-2 transition", settings.layout === id ? "bg-white/15 ring-beak" : "bg-white/5 ring-transparent hover:bg-white/10")}
            >
              <div className="font-black">{title}{id === "phone" && " (recommended)"}</div>
              <div className="mt-1 text-sm text-white/60">{hint}</div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Game rules">
        <div className="space-y-4">
          <Toggle
            on={settings.streakBonus}
            onChange={(v) => set("streakBonus", v)}
            label="Answer streak bonus"
            hint="Legacy rule: +100 per streak level from 2 in a row, up to +500. Kahoot's current help docs say streaks add no points; turn this on only if your event uses it."
          />
          <label className="block max-w-sm">
            <span className="text-sm font-bold text-white/70">Question preview before answers appear: {settings.previewSec}s</span>
            <input type="range" min={0} max={8} value={settings.previewSec} onChange={(e) => set("previewSec", Number(e.target.value))} className="mt-2 w-full accent-[#ffb627]" />
          </label>
          <Toggle on={settings.sounds} onChange={(v) => set("sounds", v)} label="Sounds" />
        </div>
      </Section>

      <Section title="Data">
        <button
          className="btn-ghost !text-bad"
          disabled={!games.length}
          onClick={() => confirm(`Delete all ${games.length} saved games? This can't be undone.`) && clearGames()}
        >
          Clear game history
        </button>
      </Section>
    </div>
  );
}
