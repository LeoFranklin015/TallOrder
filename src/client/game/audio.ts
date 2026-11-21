// Tiny synthesized sound kit: no audio files to license or download.
let ctx: AudioContext | null = null;
let muted =
  typeof localStorage !== 'undefined' &&
  localStorage.getItem('to-muted') === '1';

const ac = (): AudioContext | null => {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
};

export const isMuted = () => muted;
export const setMuted = (m: boolean) => {
  muted = m;
  localStorage.setItem('to-muted', m ? '1' : '0');
};

const tone = (
  freq: number,
  dur: number,
  opts: {
    type?: OscillatorType;
    vol?: number;
    slide?: number;
    delay?: number;
  } = {}
) => {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + (opts.delay ?? 0);
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (opts.slide)
    o.frequency.exponentialRampToValueAtTime(
      Math.max(30, freq * opts.slide),
      t0 + dur
    );
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.2, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
};

const noise = (
  dur: number,
  opts: { vol?: number; freq?: number; q?: number; delay?: number } = {}
) => {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + (opts.delay ?? 0);
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = opts.freq ?? 800;
  f.Q.value = opts.q ?? 1;
  const g = a.createGain();
  g.gain.value = opts.vol ?? 0.3;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
};

let clop = 0;
export const sfx = {
  step: () => {
    clop ^= 1;
    tone(clop ? 520 : 440, 0.06, { type: 'triangle', vol: 0.12, slide: 0.6 });
    noise(0.04, { freq: 2200, vol: 0.08 });
  },
  pickup: (level: number) =>
    tone(523.25 * 2 ** (level / 12), 0.12, {
      type: 'sine',
      vol: 0.25,
      slide: 1.5,
    }),
  bonk: () => {
    tone(140, 0.18, { type: 'square', vol: 0.18, slide: 0.5 });
    tone(320, 0.35, { type: 'sine', vol: 0.15, slide: 2.2, delay: 0.05 });
  },
  splash: () => noise(0.35, { freq: 1200, q: 0.6, vol: 0.25 }),
  honk: () => {
    tone(330, 0.16, { type: 'sawtooth', vol: 0.12, slide: 0.8 });
    tone(300, 0.2, { type: 'sawtooth', vol: 0.12, slide: 0.75, delay: 0.17 });
  },
  bird: () => {
    tone(1800, 0.08, { type: 'triangle', vol: 0.12, slide: 1.4 });
    tone(2200, 0.08, { type: 'triangle', vol: 0.1, slide: 0.7, delay: 0.09 });
    noise(0.2, { freq: 600, vol: 0.12, delay: 0.05 });
  },
  mud: () => noise(0.25, { freq: 300, q: 2, vol: 0.35 }),
  thunk: () => tone(110, 0.1, { type: 'sine', vol: 0.25, slide: 0.7 }),
  home: () => {
    [523.25, 659.25, 783.99].forEach((f, i) =>
      tone(f, 0.22, { type: 'triangle', vol: 0.18, delay: i * 0.12 })
    );
  },
  star: (i: number) =>
    tone([659.25, 783.99, 1046.5][i] ?? 1046.5, 0.3, {
      type: 'sine',
      vol: 0.2,
    }),
  fanfare: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(f, 0.3, { type: 'triangle', vol: 0.16, delay: i * 0.1 })
    );
    tone(700, 0.25, { type: 'sawtooth', vol: 0.08, slide: 1.6, delay: 0.5 });
    tone(500, 0.35, { type: 'sawtooth', vol: 0.08, slide: 0.6, delay: 0.75 });
  },
  sunset: () => {
    [261.63, 329.63, 392].forEach((f) =>
      tone(f, 1.2, { type: 'sine', vol: 0.08 })
    );
  },
  tap: () => tone(880, 0.05, { type: 'sine', vol: 0.08 }),
};

export const buzz = (pattern: number | number[]) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* unsupported */
    }
  }
};
