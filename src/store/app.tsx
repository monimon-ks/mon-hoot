import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { GameRecord, QSet, Settings } from "../game/types";
import { DEFAULT_SETTINGS } from "../game/types";
import { db } from "./db";
import { setSoundEnabled } from "../lib/sound";

export type Tab = "home" | "context" | "bank" | "results" | "history" | "settings";

interface AppState {
  ready: boolean;
  tab: Tab;
  go: (t: Tab) => void;
  sets: QSet[];
  upsertSet: (s: QSet) => void;
  deleteSet: (id: string) => void;
  games: GameRecord[];
  addGame: (g: GameRecord) => void;
  clearGames: () => void;
  settings: Settings;
  saveSettings: (s: Settings) => void;
  playing: QSet | null;
  play: (s: QSet) => void;
  stopPlaying: () => void;
  resultId: string | null;
  showResult: (id: string) => void;
  bankFocus: string | null;
  focusSet: (id: string) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("home");
  const [sets, setSets] = useState<QSet[]>([]);
  const [games, setGames] = useState<GameRecord[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [playing, setPlaying] = useState<QSet | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [bankFocus, setBankFocus] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([db.sets(), db.games(), db.settings()]).then(([s, g, st]) => {
      setSets(s);
      setGames(g);
      setSettings(st);
      setSoundEnabled(st.sounds);
      setReady(true);
    });
  }, []);

  const upsertSet = useCallback((s: QSet) => {
    setSets((prev) => {
      const next = prev.some((p) => p.id === s.id) ? prev.map((p) => (p.id === s.id ? s : p)) : [s, ...prev];
      db.saveSets(next);
      return next;
    });
  }, []);

  const deleteSet = useCallback((id: string) => {
    setSets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      db.saveSets(next);
      return next;
    });
  }, []);

  const addGame = useCallback((g: GameRecord) => {
    setGames((prev) => {
      const next = [...prev, g];
      db.saveGames(next);
      return next;
    });
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      tab,
      go: (t) => {
        setTab(t);
        window.scrollTo(0, 0);
      },
      sets,
      upsertSet,
      deleteSet,
      games,
      addGame,
      clearGames: () => {
        setGames([]);
        db.saveGames([]);
      },
      settings,
      saveSettings: (s) => {
        setSettings(s);
        setSoundEnabled(s.sounds);
        db.saveSettings(s);
      },
      playing,
      play: (s) => setPlaying(s),
      stopPlaying: () => setPlaying(null),
      resultId,
      showResult: (id) => {
        setResultId(id);
        setPlaying(null);
        setTab("results");
      },
      bankFocus,
      focusSet: (id) => {
        setBankFocus(id);
        setTab("bank");
      },
    }),
    [ready, tab, sets, upsertSet, deleteSet, games, addGame, settings, playing, resultId, bankFocus],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside provider");
  return v;
}
