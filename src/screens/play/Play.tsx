import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../../store/app";
import { buildRecord, prepareGame, scoreAnswer, type PlayerAnswer } from "../../game/engine";
import type { AnswerRecord, GameRecord } from "../../game/types";
import { sfx, startLoop, stopLoop } from "../../lib/sound";
import { TILE_KEYS } from "../../components/Shape";
import { Lobby, Podium } from "./LobbyPodium";
import { AnswerView, PreviewView } from "./QuestionViews";
import { Reveal, Scoreboard } from "./RevealBoard";
import { PhoneAnswer, PhonePreview, PhoneReveal } from "./PhoneViews";

export type Phase = "lobby" | "preview" | "answer" | "reveal" | "board" | "podium";

export default function Play() {
  const { playing, settings, stopPlaying, addGame, showResult } = useApp();
  const set = playing!;
  const [seed, setSeed] = useState(() => (Date.now() ^ (Math.random() * 1e9)) >>> 0);
  const game = useMemo(() => prepareGame(set.questions, settings, seed), [set, settings, seed]);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [qi, setQi] = useState(0);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [answer, setAnswer] = useState<PlayerAnswer | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<GameRecord | null>(null);
  const t0 = useRef(0);
  const raf = useRef(0);
  const lastTick = useRef(-1);
  const q = game.questions[qi];
  const limitMs = q.timerSec * 1000;

  // Kahoot ends the question once everyone has answered (or time runs out).
  const lastBotMs = useMemo(() => {
    const times = game.botAnswers[qi].filter((a) => a.choice !== null).map((a) => a.timeMs);
    const afk = game.botAnswers[qi].some((a) => a.choice === null);
    return afk ? limitMs : Math.max(0, ...times);
  }, [game, qi, limitMs]);

  const finishQuestion = useCallback(
    (ans: PlayerAnswer) => {
      cancelAnimationFrame(raf.current);
      stopLoop();
      const rec = scoreAnswer(game, qi, ans, records);
      setRecords((r) => [...r, rec]);
      if (ans.choice === null) sfx.timeUp();
      else rec.correct ? sfx.correct() : sfx.wrong();
      setPhase("reveal");
    },
    [game, qi, records],
  );

  // Answer-phase clock.
  useEffect(() => {
    if (phase !== "answer") return;
    t0.current = performance.now();
    lastTick.current = -1;
    setElapsed(0);
    startLoop("question");
    const loop = () => {
      const e = performance.now() - t0.current;
      setElapsed(e);
      const left = Math.ceil((limitMs - e) / 1000);
      if (left <= 5 && left !== lastTick.current && left > 0) {
        lastTick.current = left;
        sfx.tick(true);
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf.current);
      stopLoop();
    };
  }, [phase, limitMs]);

  // End conditions: time up, or player answered and every bot has answered.
  useEffect(() => {
    if (phase !== "answer") return;
    if (elapsed >= limitMs) finishQuestion(answer ?? { choice: null, timeMs: limitMs });
    else if (answer && elapsed >= Math.max(lastBotMs, answer.timeMs) + 400) finishQuestion(answer);
  }, [elapsed, phase, answer, limitMs, lastBotMs, finishQuestion]);

  // Preview countdown.
  useEffect(() => {
    if (phase !== "preview") return;
    const id = setTimeout(() => setPhase("answer"), settings.previewSec * 1000 + 50);
    return () => clearTimeout(id);
  }, [phase, settings.previewSec, qi]);

  useEffect(() => {
    if (phase === "lobby") startLoop("lobby");
    return () => {
      if (phase === "lobby") stopLoop();
    };
  }, [phase]);

  const choose = useCallback(
    (i: number) => {
      if (phase !== "answer" || answer || i >= q.options.length) return;
      sfx.click();
      setAnswer({ choice: i, timeMs: performance.now() - t0.current });
    },
    [phase, answer, q],
  );

  const startQuestion = (i: number) => {
    setQi(i);
    setAnswer(null);
    setPhase(settings.previewSec > 0 ? "preview" : "answer");
  };

  const next = useCallback(() => {
    if (phase === "lobby") startQuestion(0);
    else if (phase === "reveal") setPhase("board");
    else if (phase === "board") {
      if (qi + 1 < game.questions.length) startQuestion(qi + 1);
      else {
        const rec = buildRecord(game, set.id, set.name, records);
        addGame(rec);
        setResult(rec);
        setPhase("podium");
      }
    } else if (phase === "answer" && answer) finishQuestion(answer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi, game, records, answer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const idx = TILE_KEYS.findIndex((ks) => ks.includes(k));
      if (idx >= 0) return choose(idx);
      if (k === " " || k === "enter") {
        e.preventDefault();
        next();
      }
      if (k === "escape") exit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const exit = () => {
    if (phase === "podium" || phase === "lobby" || confirm("Leave this game? It won't be saved.")) {
      stopLoop();
      stopPlaying();
    }
  };

  const playAgain = () => {
    setRecords([]);
    setResult(null);
    setSeed((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    setPhase("lobby");
  };

  const phone = settings.layout !== "classic";
  const score = records.length ? records[records.length - 1].totalAfter : 0;
  const answeredCount = game.botAnswers[qi].filter((a) => a.choice !== null && a.timeMs <= elapsed).length + (answer ? 1 : 0);

  return (
    <div className="texture fixed inset-0 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 text-sm font-bold">
        <button className="btn-ghost !py-1.5" onClick={exit}>
          ✕ Exit
        </button>
        {phase !== "lobby" && phase !== "podium" && (
          <span className="rounded-full bg-black/30 px-3 py-1.5">
            {qi + 1} of {game.questions.length}
          </span>
        )}
        <span className="rounded-full bg-black/30 px-3 py-1.5">{settings.nickname}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {phase === "lobby" && <Lobby game={game} setName={set.name} onStart={next} />}
        {phone && phase === "preview" && (
          <PhonePreview q={q} qi={qi} total={game.questions.length} previewSec={settings.previewSec} nickname={settings.nickname} score={score} />
        )}
        {phone && phase === "answer" && (
          <PhoneAnswer
            q={q}
            elapsed={elapsed}
            answer={answer}
            answered={answeredCount}
            players={game.bots.length + 1}
            nickname={settings.nickname}
            score={score}
            onChoose={choose}
            onSkip={next}
          />
        )}
        {phone && phase === "reveal" && <PhoneReveal game={game} qi={qi} rec={records[qi]} nickname={settings.nickname} onNext={next} />}
        {!phone && phase === "preview" && <PreviewView q={q} qi={qi} total={game.questions.length} previewSec={settings.previewSec} />}
        {!phone && phase === "answer" && (
          <AnswerView q={q} elapsed={elapsed} answer={answer} answered={answeredCount} players={game.bots.length + 1} onChoose={choose} onSkip={next} />
        )}
        {!phone && phase === "reveal" && <Reveal game={game} qi={qi} rec={records[qi]} records={records} onNext={next} />}
        {phase === "board" && (
          <Scoreboard game={game} qi={qi} records={records} nickname={settings.nickname} last={qi + 1 === game.questions.length} onNext={next} />
        )}
        {phase === "podium" && result && <Podium game={game} record={result} onInsights={() => showResult(result.id)} onAgain={playAgain} />}
      </div>
    </div>
  );
}
