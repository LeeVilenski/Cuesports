import { describe, expect, it } from 'vitest';
import { crowdLevel, crowdSize, crowdSounds, LOOP, type Stereo } from './crowd';

const RATE = 22050;
const rms = (x: Float32Array, a = 0, b = x.length): number => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i]! ** 2;
  return Math.sqrt(s / (b - a));
};
const peak = (s: Stereo): number =>
  Math.max(...s.map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));

describe('crowd sounds', () => {
  it('sizes a crowd by the room, up to a full house', () => {
    expect(crowdSize(0)).toBe(0);
    expect(crowdSize(3)).toBe(5);
    expect(crowdSize(5000)).toBe(crowdSize(260));
    expect(crowdLevel(0)).toBe(0);
    expect(crowdLevel(250)).toBeGreaterThan(crowdLevel(5) * 1.5);
    expect(crowdLevel(250)).toBeLessThanOrEqual(1);
  });

  it('are clean and never clip, whatever the size', () => {
    for (const size of [2, 20, 250]) {
      const s = crowdSounds(size, RATE);
      for (const x of [s.applause, s.ooh, ...(s.cheer ? [s.cheer] : [])]) {
        expect(x[0].every(Number.isFinite) && x[1].every(Number.isFinite)).toBe(true);
        expect(peak(x)).toBeGreaterThan(0.3);
        expect(peak(x)).toBeLessThanOrEqual(1);
      }
      expect(s.applause[0].length).toBe(LOOP * RATE);
    }
  });

  it('is separate claps from a few people and a steady wash from many', () => {
    /** How uneven the loudness is from one 20 ms to the next. */
    const uneven = (size: number) => {
      const x = crowdSounds(size, RATE).applause[0];
      const w = RATE / 50;
      const e = Array.from({ length: Math.floor(x.length / w) }, (_, i) => rms(x, i * w, (i + 1) * w));
      const mean = e.reduce((a, b) => a + b) / e.length;
      return Math.sqrt(e.reduce((a, b) => a + (b - mean) ** 2, 0) / e.length) / mean;
    };
    expect(uneven(2)).toBeGreaterThan(1);
    expect(uneven(250)).toBeLessThan(0.35);
  });

  it('loops without a gap or a jump', () => {
    const { applause, cheer } = crowdSounds(250, RATE);
    for (const [x] of [applause, cheer!]) {
      const w = RATE / 10;
      const all = rms(x);
      expect(rms(x, 0, w)).toBeGreaterThan(all * 0.5);
      expect(rms(x, x.length - w)).toBeGreaterThan(all * 0.5);
      let step = 0;
      for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i]! - x[i - 1]!));
      expect(Math.abs(x[0]! - x.at(-1)!)).toBeLessThanOrEqual(step);
    }
  });

  it('only a real crowd cheers, and the ooh dies away', () => {
    expect(crowdSounds(5, RATE).cheer).toBeNull();
    const [x] = crowdSounds(100, RATE).ooh;
    expect(rms(x, x.length - 500)).toBeLessThan(rms(x) * 0.05);
  });
});
