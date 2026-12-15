export const uid = () => crypto.randomUUID().slice(0, 8) + Date.now().toString(36).slice(-4);
export const fmtSec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
export const fmtNum = (n: number) => Math.round(n).toLocaleString();
export const fmtDate = (t: number) =>
  new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
