import { AMERICAN_POOL_9FT as T } from '@cuesports/shared';
import { describe, expect, it } from 'vitest';
import { cueClearElevation, cueClears, drawnCueElevation } from './cue-clearance';
import { makeBall } from './layouts';
import type { ShotInput } from './types';

const R = T.balls.cue.radius;
const hl = T.playfield.length / 2;
const toDeg = (r: number) => (r * 180) / Math.PI;
const shot = (aim: number, b = 0, elevation = 0): ShotInput => ({
  ball: 'cue',
  aim,
  elevation,
  tip: { a: 0, b },
  speed: 2,
});

describe('cue clearance', () => {
  it('leaves the cue level on an open table', () => {
    const balls = [makeBall('cue', T.balls.cue, { x: 0, y: 0 })];
    expect(cueClearElevation(T, balls, shot(0))).toBe(0);
    expect(cueClearElevation(T, balls, shot(0, 0, 0.2))).toBe(0.2);
  });

  it('raises the cue over the cushion when the cue ball is frozen to it; hitting higher needs less', () => {
    // Cue ball touching the right-hand cushion, shot towards the left (the cue comes over the rail).
    const balls = [makeBall('cue', T.balls.cue, { x: hl - R, y: 0 })];
    const centre = toDeg(cueClearElevation(T, balls, shot(Math.PI)));
    const high = toDeg(cueClearElevation(T, balls, shot(Math.PI, 0.5)));
    expect(centre).toBeGreaterThan(25);
    expect(high).toBeGreaterThan(3);
    expect(high).toBeLessThan(centre - 10);
    // Shooting away from the cushion is unaffected.
    expect(cueClearElevation(T, balls, shot(0))).toBe(0);
  });

  it('needs a little elevation near the cushion and none further out', () => {
    const near = [makeBall('cue', T.balls.cue, { x: hl - R - 0.03, y: 0 })];
    const far = [makeBall('cue', T.balls.cue, { x: hl - R - 0.6, y: 0 })];
    expect(toDeg(cueClearElevation(T, near, shot(Math.PI)))).toBeGreaterThan(1);
    expect(cueClearElevation(T, far, shot(Math.PI))).toBe(0);
  });

  it('raises the cue over a ball behind the cue ball', () => {
    const close = [
      makeBall('cue', T.balls.cue, { x: 0, y: 0 }),
      makeBall('3', T.balls.object, { x: -2.05 * R, y: 0 }),
    ];
    const away = [
      makeBall('cue', T.balls.cue, { x: 0, y: 0 }),
      makeBall('3', T.balls.object, { x: -0.2, y: 0 }),
    ];
    const aside = [
      makeBall('cue', T.balls.cue, { x: 0, y: 0 }),
      makeBall('3', T.balls.object, { x: -0.3, y: 0.1 }),
    ];
    const c = toDeg(cueClearElevation(T, close, shot(0)));
    const a = toDeg(cueClearElevation(T, away, shot(0)));
    expect(c).toBeGreaterThan(30);
    expect(a).toBeGreaterThan(1);
    expect(a).toBeLessThan(c);
    expect(cueClearElevation(T, aside, shot(0))).toBe(0);
    // Far back, the cue's natural lift is enough (or nearly).
    const beyond = [
      makeBall('cue', T.balls.cue, { x: 0, y: 0 }),
      makeBall('3', T.balls.object, { x: -0.6, y: 0 }),
    ];
    expect(toDeg(cueClearElevation(T, beyond, shot(0)))).toBeLessThan(1);
  });
});

describe('the drawn cue', () => {
  // The cue is drawn at the cleared elevation plus the natural lift: it must touch nothing.
  const drawn = (balls: ReturnType<typeof makeBall>[], s: ShotInput): ShotInput => {
    const cleared = { ...s, elevation: cueClearElevation(T, balls, s) };
    return { ...cleared, elevation: drawnCueElevation(cleared) };
  };

  it('clears the cushion and rail with the cue ball frozen to it or near it', () => {
    for (const off of [0, 0.01, 0.03, 0.1, 0.3]) {
      for (const b of [-0.5, 0, 0.5]) {
        const balls = [makeBall('cue', T.balls.cue, { x: hl - R - off, y: 0.1 })];
        for (const aim of [Math.PI, Math.PI * 0.8, Math.PI * 1.2]) {
          expect(cueClears(T, balls, drawn(balls, shot(aim, b)))).toBe(true);
        }
      }
    }
  });

  it('clears a ball close behind the cue ball', () => {
    for (const gap of [2.05, 2.5, 4, 10, 25]) {
      const balls = [
        makeBall('cue', T.balls.cue, { x: 0, y: 0 }),
        makeBall('3', T.balls.object, { x: -gap * R, y: 0.3 * R }),
      ];
      expect(cueClears(T, balls, drawn(balls, shot(0)))).toBe(true);
    }
  });

  it('a level cue at ball height would run through the cushion and a ball behind', () => {
    const frozen = [makeBall('cue', T.balls.cue, { x: hl - R, y: 0 })];
    expect(cueClears(T, frozen, shot(Math.PI))).toBe(false);
    const behind = [
      makeBall('cue', T.balls.cue, { x: 0, y: 0 }),
      makeBall('3', T.balls.object, { x: -0.4, y: 0 }),
    ];
    expect(cueClears(T, behind, shot(0))).toBe(false);
  });
});
