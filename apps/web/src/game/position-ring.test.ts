import { describe, expect, it } from 'vitest';
import type { PhysicsEvent } from '@cuesports/physics';
import { clippedCircle, layoutSeed, positionRing, RING, ringEvents, ringRadius } from './position-ring';

const half = { x: 1.78, y: 0.89 };

describe('the Position ring', () => {
  it('tightens with Position but never gets smaller than the floor', () => {
    expect(ringRadius(1, 0, 0, 0)).toBeCloseTo(RING.worst);
    expect(ringRadius(50, 0, 0, 0)).toBeLessThan(ringRadius(1, 0, 0, 0));
    expect(ringRadius(99, 0, 0, 0)).toBeCloseTo(RING.min);
    expect(ringRadius(99, 0, 0, 0)).toBeGreaterThanOrEqual(RING.min);
  });

  it('widens with pace, cannons and cushions, up to a limit', () => {
    const slow = ringRadius(60, 0.1, 0, 0);
    expect(ringRadius(60, 0.8, 0, 0)).toBeGreaterThan(slow);
    expect(ringRadius(60, 0.1, 1, 0)).toBeGreaterThan(slow);
    expect(ringRadius(60, 0.1, 0, 2)).toBeGreaterThan(slow);
    expect(ringRadius(1, 1, 3, 4)).toBe(RING.max);
  });

  it('counts the balls the cue ball hits after the first, and its cushions', () => {
    const events: PhysicsEvent[] = [
      { type: 'ball', t: 0.1, a: 'cue', b: 'red1', speed: 1 },
      { type: 'ball', t: 0.2, a: 'red1', b: 'red2', speed: 1 },
      { type: 'cushion', t: 0.3, ball: 'cue', segment: 's', kind: 'rail', speed: 1 },
      { type: 'ball', t: 0.4, a: 'blue', b: 'cue', speed: 1 },
    ];
    expect(ringEvents(events, 'cue')).toEqual({ contacts: 1, cushions: 1 });
  });

  it('always holds the true spot, never at the centre', () => {
    for (let seed = 1; seed < 200; seed++) {
      for (const end of [
        { x: 0.2, y: -0.1 },
        { x: 1.75, y: 0.86 },
        { x: -1.7, y: -0.8 },
      ]) {
        const r = positionRing({ rating: 99, pace: 0, end, events: [], cue: 'cue', seed, half });
        const d = Math.hypot(r.centre.x - end.x, r.centre.y - end.y);
        expect(d).toBeLessThan(r.radius);
        expect(d).toBeGreaterThan(r.radius * 0.25);
        expect(Math.abs(r.centre.x)).toBeLessThanOrEqual(half.x);
        expect(Math.abs(r.centre.y)).toBeLessThanOrEqual(half.y);
      }
    }
  });

  it('keeps the same offset for a layout, so the ring moves smoothly as you aim', () => {
    const seed = layoutSeed('cue0.1,0.2;red1.0,0.0');
    const a = positionRing({
      rating: 40,
      pace: 0.2,
      end: { x: 0, y: 0 },
      events: [],
      cue: 'cue',
      seed,
      half,
    });
    const b = positionRing({
      rating: 40,
      pace: 0.2,
      end: { x: 0.1, y: 0 },
      events: [],
      cue: 'cue',
      seed,
      half,
    });
    expect(b.centre.x - a.centre.x).toBeCloseTo(0.1);
    expect(b.centre.y).toBeCloseTo(a.centre.y);
  });

  it('is cut off at the cushions', () => {
    const ring = { centre: { x: 1.6, y: 0.8 }, radius: 0.4 };
    const pts = clippedCircle(ring, 1, half, 64);
    for (const p of pts) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(half.x);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(half.y);
    }
    // Away from the cushions it is still a circle.
    const left = pts[32]!;
    expect(left.x).toBeCloseTo(1.2);
    expect(left.y).toBeCloseTo(0.8);
  });
});
