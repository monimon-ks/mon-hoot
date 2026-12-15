import type { ReactNode } from "react";
import { cx } from "../lib/util";

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "ok" | "bad" | "gold" }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-bold uppercase tracking-wider text-white/50">{label}</div>
      <div className={cx("mt-1 text-3xl font-black", tone === "ok" && "text-ok", tone === "bad" && "text-bad", tone === "gold" && "text-beak")}>{value}</div>
      {sub && <div className="mt-1 text-sm text-white/60">{sub}</div>}
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-lg font-black">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card grid place-items-center gap-3 p-12 text-center">
      <div className="text-xl font-black">{title}</div>
      <div className="max-w-md text-white/60">{children}</div>
    </div>
  );
}

export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition", on ? "bg-ok" : "bg-white/20")}
      >
        <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all", on ? "left-5.5" : "left-0.5")} />
      </button>
      <span>
        <span className="font-bold">{label}</span>
        {hint && <span className="block text-sm text-white/55">{hint}</span>}
      </span>
    </label>
  );
}
