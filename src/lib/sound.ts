/** Original synthesized sound effects (WebAudio, no audio assets). */
let ctx: AudioContext | null = null;
let enabled = true;
let loop: { stop: () => void } | null = null;

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (!on) stopLoop();
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.12) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = c.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(start: number, dur: number, gain = 0.05) {
  const c = ac();
  if (!c) return;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource();
  const g = c.createGain();
  g.gain.value = gain;
  s.buffer = buf;
  s.connect(g).connect(c.destination);
  s.start(c.currentTime + start);
}

export const sfx = {
  click: () => tone(660, 0, 0.08, "triangle", 0.08),
  tick: (urgent = false) => tone(urgent ? 1046 : 784, 0, 0.06, "square", urgent ? 0.05 : 0.025),
  correct: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.35, "triangle", 0.12)),
  wrong: () => {
    tone(311, 0, 0.25, "sawtooth", 0.06);
    tone(233, 0.18, 0.45, "sawtooth", 0.06);
  },
  timeUp: () => {
    tone(196, 0, 0.9, "sine", 0.18);
    tone(392, 0, 0.6, "triangle", 0.06);
  },
  drumroll: (sec = 1.6) => {
    for (let t = 0; t < sec; t += 0.06) noise(t, 0.05, 0.03 + (t / sec) * 0.05);
  },
  fanfare: () => [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.4, "triangle", 0.1)),
  join: () => tone(880 + Math.random() * 300, 0, 0.05, "sine", 0.02),
};

/** Looping background pulse. Lobby = relaxed arpeggio, question = driving pulse. */
export function startLoop(kind: "lobby" | "question") {
  stopLoop();
  const c = ac();
  if (!c) return;
  const notes = kind === "lobby" ? [262, 330, 392, 494, 440, 392, 330, 294] : [220, 220, 330, 220, 247, 220, 330, 294];
  const step = kind === "lobby" ? 0.28 : 0.2;
  let i = 0;
  const id = setInterval(() => {
    tone(notes[i % notes.length], 0, step * 0.9, kind === "lobby" ? "triangle" : "square", kind === "lobby" ? 0.04 : 0.025);
    if (kind === "question" && i % 2 === 0) tone(110, 0, 0.12, "sine", 0.08);
    i++;
  }, step * 1000);
  loop = { stop: () => clearInterval(id) };
}

export function stopLoop() {
  loop?.stop();
  loop = null;
}
