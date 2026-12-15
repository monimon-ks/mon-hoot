import { useCallback, useEffect, useRef, useState } from "react";
import { api, type AuthStatus } from "../lib/api";
import { cx } from "../lib/util";

/** Header pill: shows whether Claude (subscription) is connected; connects it in-app. */
export function AuthPill({ onChange }: { onChange?: (s: AuthStatus | null) => void }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const opened = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const s = await api.authStatus();
      setStatus(s);
      setOffline(false);
      onChange?.(s);
      return s;
    } catch {
      setOffline(true);
      onChange?.(null);
      return null;
    }
  }, [onChange]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, busy ? 2000 : 30000);
    return () => clearInterval(id);
  }, [refresh, busy]);

  useEffect(() => {
    if (status?.loggedIn) setBusy(false);
  }, [status?.loggedIn]);

  const connect = async () => {
    setBusy(true);
    opened.current = false;
    const s = await api.login().catch(() => null);
    if (s) setStatus(s);
    if (s?.loginUrl && !opened.current) {
      opened.current = true;
      window.open(s.loginUrl, "_blank");
    }
  };

  if (offline)
    return <span className="rounded-full bg-bad/20 px-3 py-1.5 text-sm font-bold text-bad ring-1 ring-bad/40">App server offline</span>;
  if (!status) return <span className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold text-white/60">Checking Claude…</span>;
  if (!status.installed)
    return <span className="rounded-full bg-bad/20 px-3 py-1.5 text-sm font-bold text-bad">Claude Code not installed</span>;
  if (status.loggedIn)
    return (
      <span className="flex items-center gap-2 rounded-full bg-ok/15 px-3 py-1.5 text-sm font-bold text-ok ring-1 ring-ok/40">
        <span className="h-2 w-2 rounded-full bg-ok" /> Claude connected
      </span>
    );
  return (
    <button onClick={connect} disabled={busy} className={cx("btn-gold !py-1.5 text-sm", busy && "animate-pulse")}>
      {busy ? "Finish sign-in in the browser tab…" : "Connect Claude"}
      {busy && status.loginUrl && (
        <a className="underline" href={status.loginUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          reopen
        </a>
      )}
    </button>
  );
}
