import { Rng } from '@cuesports/shared';

/**
 * The sound of a crowd, made from scratch like synth.ts: applause is many pairs of hands, each with
 * a pitch, a pace and a place of its own, and a cheer or an "ooh" is many voices. How many is up to
 * the room, so a pub sounds like a few people and an arena like an arena. The applause and the
 * cheer are loops (whatever runs past the end comes in again at the start); their loudness follows
 * the crowd on screen (game/crowd.ts).
 */

export type Stereo = [Float32Array, Float32Array];

export interface CrowdSounds {
  /** Loops. */
  applause: Stereo;
  /** Null for a handful of people: they don't roar. */
  cheer: Stereo | null;
  /** Once through, for a near miss. */
  ooh: Stereo;
}

/** Seconds in a loop. */
export const LOOP = 5;
/** Beyond this many, more hands only make it louder. */
const MOST_HANDS = 110;
const MOST_VOICES = 22;
const FEWEST_TO_CHEER = 12;

/** Crowds this big or smaller sound alike: a sound is made once for each size. */
const SIZES = [2, 5, 10, 20, 45, 100, 250] as const;

/** The size a room's crowd is played as, or 0 for an empty room. */
export function crowdSize(people: number): number {
  if (people <= 0) return 0;
  return SIZES.find((n) => people <= n) ?? SIZES.at(-1)!;
}

/** How loud a crowd of a size is, 0 … 1: ten times the people sound about twice as loud. */
export const crowdLevel = (size: number): number =>
  size ? Math.min(1, 0.32 * 2 ** (Math.log10(size) * 0.75)) : 0;

/** A resonance (a band-pass filter) at f Hz: takes a sample, gives a sample. */
function resonance(f: number, q: number, rate: number): (x: number) => number {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Scales both sides together: all but the loudest `share` of samples well under `level`, and none over it. */
function settle(s: Stereo, level: number, share = 0.0005): Stereo {
  const all = new Float32Array(s[0].length + s[1].length);
  all.set(s[0]);
  all.set(s[1], s[0].length);
  for (let i = 0; i < all.length; i++) all[i] = Math.abs(all[i]!);
  all.sort();
  const top = all[Math.floor(all.length * (1 - share))] || 1;
  for (const side of s)
    for (let i = 0; i < side.length; i++) {
      // The few peaks over the top are rounded off, not cut.
      side[i] = Math.tanh((side[i]! / top) * 0.9) * level;
    }
  return s;
}

const stereo = (n: number): Stereo => [new Float32Array(n), new Float32Array(n)];

/** Left and right gains for a place from -1 (left) to 1 (right). */
const pan = (p: number): [number, number] => [
  Math.cos(((p + 1) * Math.PI) / 4),
  Math.sin(((p + 1) * Math.PI) / 4),
];

function applause(size: number, rate: number, rng: Rng): Stereo {
  const n = Math.round(LOOP * rate);
  const out = stereo(n);
  const hands = Math.min(MOST_HANDS, size);
  const len = Math.round(0.045 * rate);
  for (let h = 0; h < hands; h++) {
    // Cupped hands are low and round, flat ones high and sharp.
    const tone = rng.range(750, 2300);
    const tau = rng.range(0.003, 0.0075);
    const body = resonance(tone, rng.range(1.2, 2.4), rate);
    const slap = resonance(tone * rng.range(2.2, 2.9), 1.1, rate);
    // Further back: quieter, and duller.
    const far = hands > 6 ? rng.range(0, 1) : rng.range(0, 0.3);
    const dull = 1 - 0.7 * far;
    const [l, r] = pan(rng.range(-0.85, 0.85));
    // Three to four and a half claps a second, a whole number of them in the loop.
    const claps = Math.round(rng.range(3.1, 4.5) * LOOP);
    const start = rng.next();
    for (let c = 0; c < claps; c++) {
      const at = Math.floor((((c + start + rng.range(-0.09, 0.09)) / claps + 1) % 1) * n);
      const amp = (1 - 0.65 * far) * rng.range(0.6, 1);
      let y = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (tau * rate));
        const x = i < 6 * tau * rate ? rng.range(-1, 1) * env : 0;
        y += dull * (body(x) * 2 + slap(x) * 0.8 - y);
        const k = (at + i) % n;
        out[0][k]! += amp * l * y;
        out[1][k]! += amp * r * y;
      }
    }
  }
  return settle(out, 0.95);
}

/** Two resonances of the mouth and one of the throat for each vowel, Hz. */
const VOWELS = { oh: [440, 820, 2500], ah: [720, 1180, 2650] } as const;

/** Adds one voice holding a vowel, from `at` for `secs`, its pitch gliding from f0 to f1 Hz. */
function voice(
  out: Stereo,
  rate: number,
  rng: Rng,
  o: { vowel: keyof typeof VOWELS; at: number; secs: number; f0: number; f1: number; amp: number },
): void {
  const n = out[0].length;
  const size = rng.range(0.92, 1.16);
  const mouth = VOWELS[o.vowel].map((f, i) => resonance(f * size, [5, 7, 8][i]!, rate));
  const loud = [1, 0.6, 0.16];
  const [l, r] = pan(rng.range(-0.8, 0.8));
  const len = Math.round(o.secs * rate);
  const from = Math.round(o.at * rate);
  const shake = rng.range(4, 6.5);
  let phase = rng.next();
  let soft = 0;
  for (let i = 0; i < len; i++) {
    const u = i / len;
    const t = i / rate;
    const f = (o.f0 + (o.f1 - o.f0) * u) * (1 + 0.012 * Math.sin(2 * Math.PI * shake * t));
    phase += f / rate;
    if (phase >= 1) phase -= 1;
    // The voice: a buzz with its edge taken off, and breath.
    soft += 0.35 * (1 - 2 * phase - soft);
    const x = soft + rng.range(-0.35, 0.35);
    let y = 0;
    for (let k = 0; k < mouth.length; k++) y += loud[k]! * mouth[k]!(x);
    const env = Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.55);
    const k = (from + i) % n;
    out[0][k]! += o.amp * env * l * y;
    out[1][k]! += o.amp * env * r * y;
  }
}

/** A speaking pitch: some low, some high. */
const pitch = (rng: Rng): number => (rng.next() < 0.6 ? rng.range(105, 165) : rng.range(185, 260));

function cheer(size: number, rate: number, rng: Rng): Stereo {
  const out = stereo(Math.round(LOOP * rate));
  const voices = Math.min(MOST_VOICES, Math.ceil(size / 2));
  for (let v = 0; v < voices; v++) {
    const f = pitch(rng) * 1.45;
    for (let at = rng.range(0, 1); at < LOOP; at += rng.range(1.1, 2)) {
      const secs = rng.range(0.7, 1.4);
      voice(out, rate, rng, { vowel: 'ah', at, secs, f0: f * 1.08, f1: f * 0.9, amp: rng.range(0.4, 1) });
    }
  }
  return settle(out, 0.75);
}

function ooh(size: number, rate: number, rng: Rng): Stereo {
  const out = stereo(Math.round(1.6 * rate));
  const voices = Math.max(1, Math.min(MOST_VOICES, Math.ceil(size * 0.6)));
  for (let v = 0; v < voices; v++) {
    const f = pitch(rng) * 1.1;
    voice(out, rate, rng, {
      vowel: 'oh',
      at: rng.range(0, 0.16),
      secs: rng.range(0.8, 1.35),
      f0: f * 1.12,
      f1: f * 0.82,
      amp: rng.range(0.4, 1),
    });
  }
  // A few people murmur; only a crowd groans.
  return settle(out, size < FEWEST_TO_CHEER ? 0.5 : 0.85);
}

/** Everything a crowd of a size (crowdSize) does, at a sample rate. The same each time. */
export function crowdSounds(size: number, rate: number): CrowdSounds {
  const rng = new Rng(size * 7919);
  return {
    applause: applause(size, rate, rng),
    cheer: size >= FEWEST_TO_CHEER ? cheer(size, rate, rng) : null,
    ooh: ooh(size, rate, rng),
  };
}
