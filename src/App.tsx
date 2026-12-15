import { AppProvider, useApp, type Tab } from "./store/app";
import { Logo } from "./components/Logo";
import { AuthPill } from "./components/AuthPill";
import { cx } from "./lib/util";
import Home from "./screens/Home";
import Context from "./screens/Context";
import Bank from "./screens/Bank";
import Results from "./screens/Results";
import History from "./screens/History";
import SettingsScreen from "./screens/Settings";
import Play from "./screens/play/Play";

const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "context", label: "Context" },
  { id: "bank", label: "Question Bank" },
  { id: "results", label: "Insights" },
  { id: "history", label: "History" },
  { id: "settings", label: "Settings" },
];

function Shell() {
  const { ready, tab, go, playing } = useApp();
  if (!ready) return <div className="grid h-full place-items-center text-white/60">Loading…</div>;
  if (playing) return <Play />;
  return (
    <div className="texture min-h-full">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-night/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3">
          <button onClick={() => go("home")} aria-label="Home">
            <Logo />
          </button>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                className={cx(
                  "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold transition",
                  tab === t.id ? "bg-white text-ink" : "text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <AuthPill />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        {tab === "home" && <Home />}
        {tab === "context" && <Context />}
        {tab === "bank" && <Bank />}
        {tab === "results" && <Results />}
        {tab === "history" && <History />}
        {tab === "settings" && <SettingsScreen />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
