/** Tiny synthesized sound effects (Web Audio), so the game ships no audio files. */

let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(start: number, dur: number, gain: number, freq: number) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + start;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export const sound = {
  setMuted(m: boolean) {
    muted = m;
  },
  click() {
    tone(880, 0, 0.06, 'triangle', 0.05);
  },
  chips() {
    for (let i = 0; i < 3; i++) {
      tone(2400 + Math.random() * 900, i * 0.05, 0.05, 'square', 0.02);
      tone(1500 + Math.random() * 500, i * 0.05 + 0.01, 0.07, 'sine', 0.04);
    }
  },
  card() {
    noise(0, 0.18, 0.25, 2200);
  },
  turn() {
    tone(660, 0, 0.18, 'sine', 0.07);
    tone(990, 0.12, 0.25, 'sine', 0.06);
  },
  start() {
    tone(523, 0, 0.2, 'triangle', 0.06);
    tone(659, 0.12, 0.2, 'triangle', 0.06);
    tone(784, 0.24, 0.35, 'triangle', 0.06);
  },
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.3, 'triangle', 0.05));
  },
};
