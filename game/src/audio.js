// Synthesised sound for Lantern Bay GP — no audio files, everything is
// WebAudio: engine hum that follows speed, item chimes, drift squeal,
// countdown beeps and a little gamelan-flavoured pluck loop.

let ctx = null, master = null, engine = null, engineGain = null;
let muted = false, musicTimer = 0, step = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(master);
    engine.start();
  } catch { ctx = null; }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol, freqFrom, freqTo) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(freqFrom, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(freqTo, ctx.currentTime + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start();
}

export const sfx = {
  count(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, { type: 'square', vol: 0.16 }); },
  pickup() { [660, 880, 1320].forEach((f, i) => tone(f, 0.14, { vol: 0.16, delay: i * 0.06 })); },
  boost() { noise(0.55, 0.22, 400, 2400); tone(220, 0.5, { type: 'sawtooth', vol: 0.08, slide: 520 }); },
  shield() { tone(520, 0.35, { vol: 0.14, slide: 380 }); },
  drop() { tone(300, 0.2, { type: 'triangle', vol: 0.18, slide: -160 }); },
  star() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, { vol: 0.15, delay: i * 0.07 })); },
  bump() { tone(90, 0.16, { type: 'triangle', vol: 0.3, slide: -40 }); noise(0.1, 0.1, 300, 120); },
  spin() { tone(700, 0.7, { type: 'sawtooth', vol: 0.1, slide: -560 }); },
  blocked() { tone(980, 0.2, { vol: 0.16 }); tone(1470, 0.28, { vol: 0.12, delay: 0.08 }); },
  lap(final) {
    const notes = final ? [784, 988, 1175, 1568] : [659, 880];
    notes.forEach((f, i) => tone(f, 0.24, { type: 'triangle', vol: 0.18, delay: i * 0.09 }));
  },
  finish(win) {
    const notes = win ? [523, 659, 784, 1046, 784, 1046, 1318] : [392, 494, 587, 784];
    notes.forEach((f, i) => tone(f, 0.34, { type: 'triangle', vol: 0.2, delay: i * 0.13 }));
    noise(0.8, 0.05, 1200, 2600);
  },
  click() { tone(740, 0.07, { type: 'triangle', vol: 0.12 }); },
};

// Per-frame: engine pitch from player speed, plus the pluck loop
// (pelog-ish scale) while racing or on the title.
export function updateAudio(dt, speedRatio, racing, drifting) {
  if (!ctx) return;
  const target = racing ? 0.035 + speedRatio * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  engine.frequency.setTargetAtTime(65 + speedRatio * 210 + (drifting ? 26 : 0),
    ctx.currentTime, 0.05);
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.21;
    const scale = [262, 311, 349, 392, 466, 523, 622, 698];
    const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];
    const note = scale[pattern[step % pattern.length]];
    tone(note, 0.32, { type: 'triangle', vol: racing ? 0.045 : 0.07 });
    if (step % 8 === 0) tone(131, 0.7, { type: 'sine', vol: 0.09 });
    if (step % 16 === 8) tone(196, 0.7, { type: 'sine', vol: 0.07 });
    step++;
  }
}
