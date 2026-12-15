# mon-hoot

A local, single-player Kahoot-style practice arena. Upload images of the material your quiz will cover, generate practice questions from them, and play against 300 simulated competitors with real Kahoot-style speed scoring. After each game you get insights on where you lost points, and your rank history is tracked over time.

Runs only on `localhost`. Images, question sets and game history stay in your browser (IndexedDB).

## Features

- **Context tab**: drop PNG/JPG/HEIC (iPhone)/WEBP/PDF, press *Generate questions*. One question per image by default, with an automatic duplicate review. An optional mix of "All of the above" questions.
- **Scoring**: `round(max × (1 − (t/T)/2))`, full points under 0.5 s, Double points, optional legacy streak bonus.
- **Bots**: 300 seeded bots (sharks, strong, average, casual) with Beta skill and lognormal reaction times. Presets: office, competitive, event final.
- **Play**: phone layout (only colors and shapes on the phone, text on the big screen) or classic. Keyboard 1–4 / Q W A S.
- **Insights**: points lost to speed vs. errors, the "what it takes to win" solver, weak topics, rank trajectory, trends and tips.
- **History**: rank, percentile, accuracy and response-time charts across games.

## Requirements

- [Bun](https://bun.sh) ≥ 1.3
- [Claude Code](https://docs.claude.com/claude-code) CLI signed in with a Claude subscription (`claude auth login`). Question generation calls `claude -p` headlessly, so no API key is needed. The model defaults to `haiku` (override with `MONHOOT_MODEL`).
- macOS for HEIC conversion (`sips`) and for the optional launchd/app installer.

## Run

```sh
bun install
bun run dev        # Vite on :5174 + API on :8787
bun run build && bun run start   # production on 127.0.0.1:5173
bun test
bun run install-app   # macOS: launchd agent + ~/Applications/mon-hoot.app
```

Uploaded images for generation are written to `.uploads/` (git-ignored).
