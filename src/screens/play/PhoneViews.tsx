import type { ReactNode } from "react";
import type { Question } from "../../game/types";
import { answerDistribution, type PlayerAnswer, type PreparedGame } from "../../game/engine";
import type { AnswerRecord } from "../../game/types";
import { Shape, TILE_COLORS, TILE_KEYS } from "../../components/Shape";
import { cx, fmtNum } from "../../lib/util";
import { gapLine } from "./RevealBoard";

/** Event layout: question + answer texts on the big screen, only colors/shapes on your phone. */

export function PhoneFrame({ children, nickname, score }: { children: ReactNode; nickname: string; score: number }) {
  return (
    <div className="relative mx-auto aspect-[9/19] h-[min(680px,calc(100vh-110px))] shrink-0 rounded-[2.8rem] bg-black p-2.5 shadow-2xl ring-1 ring-white/25">
      <div className="absolute left-1/2 top-4 z-10 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />
      <div className="flex h-full flex-col overflow-hidden rounded-[2.2rem] bg-[#ecebf2] text-ink">
        <div className="flex items-center justify-between bg-white px-5 pb-2 pt-10 text-sm font-black shadow-sm">
          <span className="truncate">{nickname}</span>
          <span className="rounded-md bg-ink px-2 py-0.5 text-white">{fmtNum(score)}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

export function BigScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl bg-black/50 p-2 shadow-2xl ring-1 ring-white/10">
      <div className="texture flex min-h-0 flex-1 flex-col gap-4 overflow-hidden rounded-xl bg-plum/70 p-4">{children}</div>
      <div className="pt-1.5 text-center text-[10px] font-bold uppercase tracking-[0.3em] text-white/30">Big screen</div>
    </div>
  );
}

function TimerRing({ q, elapsed }: { q: Question; elapsed: number }) {
  const left = Math.max(0, Math.ceil((q.timerSec * 1000 - elapsed) / 1000));
  const frac = Math.max(0, 1 - elapsed / (q.timerSec * 1000));
  const C = 2 * Math.PI * 44;
  return (
    <div className="relative grid h-24 w-24 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r="44" fill="#1d0b40" />
        <circle cx="50" cy="50" r="44" fill="none" stroke={left <= 5 ? "#f04e5e" : "#ffb627"} strokeWidth="8" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} strokeLinecap="round" />
      </svg>
      <span className={cx("relative text-3xl font-black", left <= 5 && "text-bad")}>{left}</span>
    </div>
  );
}

const Layout = ({ screen, phone }: { screen: ReactNode; phone: ReactNode }) => (
  <div className="flex min-h-0 flex-1 items-stretch gap-6 px-4 pb-4">
    {screen}
    <div className="flex items-center">{phone}</div>
  </div>
);

export function PhonePreview({ q, qi, total, previewSec, nickname, score }: { q: Question; qi: number; total: number; previewSec: number; nickname: string; score: number }) {
  return (
    <Layout
      screen={
        <BigScreen>
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
            <div className="font-bold text-white/70">
              Question {qi + 1} of {total}
            </div>
            {q.points === 2 && <span className="rounded-full bg-beak px-4 py-1.5 text-sm font-black text-ink">×2 Double points</span>}
            <div className="animate-pop max-w-3xl rounded-2xl bg-white px-8 py-8 text-3xl font-black text-ink shadow-2xl md:text-4xl">{q.question}</div>
            <div className="h-3 w-full max-w-xl overflow-hidden rounded-full bg-white/15">
              <div key={q.id} className="h-full bg-beak" style={{ animation: `shrink ${previewSec}s linear forwards` }} />
            </div>
            <style>{`@keyframes shrink { from { width: 100% } to { width: 0% } }`}</style>
          </div>
        </BigScreen>
      }
      phone={
        <PhoneFrame nickname={nickname} score={score}>
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="text-sm font-bold text-ink/50">Question {qi + 1}</div>
            <div className="h-14 w-14 animate-spin rounded-full border-[6px] border-ink/15 border-t-grape" />
            <div className="text-2xl font-black">Get ready!</div>
            <div className="px-6 text-sm text-ink/55">Look at the big screen</div>
          </div>
        </PhoneFrame>
      }
    />
  );
}

export function PhoneAnswer({
  q,
  elapsed,
  answer,
  answered,
  players,
  nickname,
  score,
  onChoose,
  onSkip,
}: {
  q: Question;
  elapsed: number;
  answer: PlayerAnswer | null;
  answered: number;
  players: number;
  nickname: string;
  score: number;
  onChoose: (i: number) => void;
  onSkip: () => void;
}) {
  const tf = q.options.length === 2;
  return (
    <Layout
      screen={
        <BigScreen>
          <div className="rounded-xl bg-white px-6 py-4 text-center text-2xl font-black text-ink shadow-lg md:text-3xl">{q.question}</div>
          <div className="flex flex-1 items-center justify-between gap-4 px-2">
            <TimerRing q={q} elapsed={elapsed} />
            {q.points === 2 && <span className="rounded-full bg-beak px-4 py-1.5 text-sm font-black text-ink">×2 Double points</span>}
            <div className="grid h-24 w-24 place-items-center rounded-full bg-black/30 text-center">
              <div>
                <div className="text-3xl font-black">{answered}</div>
                <div className="text-[10px] font-bold text-white/60">of {players} answers</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {q.options.map((o, i) => (
              <div key={i} className={cx("flex min-h-24 items-center gap-4 rounded-xl px-5 py-4 text-xl font-black shadow-[0_5px_0_rgba(0,0,0,.25)] md:text-2xl", TILE_COLORS[i])}>
                <Shape index={i} size={38} />
                <span className="flex-1">{o}</span>
              </div>
            ))}
          </div>
        </BigScreen>
      }
      phone={
        <PhoneFrame nickname={nickname} score={score}>
          {answer ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
              <div className={cx("grid h-20 w-20 place-items-center rounded-2xl", TILE_COLORS[answer.choice!])}>
                <Shape index={answer.choice!} size={44} />
              </div>
              <div className="text-2xl font-black">Answer sent</div>
              <div className="text-sm text-ink/55">{(answer.timeMs / 1000).toFixed(2)}s · waiting for the others…</div>
              <button className="rounded-lg bg-ink/10 px-3 py-1.5 text-xs font-bold" onClick={onSkip}>
                Skip wait (Space)
              </button>
            </div>
          ) : (
            <div className={cx("grid flex-1 gap-2.5 p-2.5", tf ? "grid-rows-2" : "grid-cols-2 grid-rows-2")}>
              {q.options.map((_, i) => (
                <button
                  key={i}
                  onClick={() => onChoose(i)}
                  aria-label={`Answer ${i + 1}`}
                  className={cx("relative grid place-items-center rounded-xl shadow-[0_5px_0_rgba(0,0,0,.22)] transition active:translate-y-1 active:shadow-none hover:brightness-110", TILE_COLORS[i])}
                >
                  <Shape index={i} size={tf ? 72 : 58} />
                  <span className="absolute bottom-1.5 right-2.5 text-[10px] font-bold text-white/60">{TILE_KEYS[i][0]}</span>
                </button>
              ))}
            </div>
          )}
        </PhoneFrame>
      }
    />
  );
}

export function PhoneReveal({ game, qi, rec, nickname, onNext }: { game: PreparedGame; qi: number; rec: AnswerRecord; nickname: string; onNext: () => void }) {
  const q = game.questions[qi];
  const dist = answerDistribution(game, qi, rec.choice);
  const maxCount = Math.max(1, ...dist);
  const timedOut = rec.choice === null;
  return (
    <Layout
      screen={
        <BigScreen>
          <div className="rounded-xl bg-white px-6 py-3 text-center text-xl font-black text-ink md:text-2xl">{q.question}</div>
          <div className="flex flex-1 items-end justify-center gap-6">
            {dist.map((c, i) => (
              <div key={i} className="flex w-24 flex-col items-center gap-1">
                <div className="text-lg font-black">{c}</div>
                <div
                  className={cx("animate-grow w-full rounded-t-lg", TILE_COLORS[i], i !== q.correctIndex && "opacity-40")}
                  style={{ height: `${(c / maxCount) * 150 + 6}px`, animationDelay: `${i * 80}ms` }}
                />
                <div className={cx("flex h-9 w-full items-center justify-center gap-1 rounded-b-lg", TILE_COLORS[i], i !== q.correctIndex && "opacity-40")}>
                  <Shape index={i} size={18} />
                  {i === q.correctIndex && <span className="font-black">✓</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {q.options.map((o, i) => (
              <div key={i} className={cx("flex items-center gap-3 rounded-lg px-4 py-3 text-lg font-black", TILE_COLORS[i], i !== q.correctIndex && "opacity-35")}>
                <Shape index={i} size={22} />
                <span className="flex-1">{o}</span>
                {i === q.correctIndex && "✓"}
              </div>
            ))}
          </div>
          {q.explanation && <div className="text-center text-white/75">💡 {q.explanation}</div>}
          <div className="text-center">
            <button className="btn-primary !px-10" onClick={onNext} autoFocus>
              Next (Space)
            </button>
          </div>
        </BigScreen>
      }
      phone={
        <PhoneFrame nickname={nickname} score={rec.totalAfter}>
          <div className={cx("flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center text-white", rec.correct ? "bg-ok" : "bg-bad")}>
            <div className="animate-pop text-6xl">{rec.correct ? "✓" : timedOut ? "⏱" : "✕"}</div>
            <div className="text-3xl font-black">{rec.correct ? "Correct" : timedOut ? "Time's up" : "Incorrect"}</div>
            {rec.correct && rec.streak >= 2 && <div className="font-bold">🔥 Answer streak {rec.streak}</div>}
            <div className="rounded-lg bg-black/25 px-4 py-1.5 text-2xl font-black">+ {fmtNum(rec.points)}</div>
            {rec.choice !== null && !rec.correct && (
              <div className="flex items-center gap-2 text-sm font-bold">
                You tapped <span className={cx("grid h-7 w-7 place-items-center rounded-md", TILE_COLORS[rec.choice])}><Shape index={rec.choice} size={16} /></span>
              </div>
            )}
            {rec.correct && rec.points < rec.maxPoints && <div className="text-xs font-bold text-white/85">{(rec.timeMs / 1000).toFixed(2)}s · {fmtNum(rec.maxPoints - rec.points)} pts lost to time</div>}
            <div className="mt-2 rounded-lg bg-black/20 px-3 py-2 text-sm font-bold">{gapLine(game, qi, rec)}</div>
          </div>
        </PhoneFrame>
      }
    />
  );
}
