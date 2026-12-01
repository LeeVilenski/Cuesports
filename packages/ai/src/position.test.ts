import { makeBall, type BallState } from '@cuesports/physics';
import { NINE_BALL } from '@cuesports/rules';
import { describe, expect, it } from 'vitest';
import { ballsOn, bestPotEase, positionValue } from './geometry';
import { MAX_LEVEL, thinkMs } from './skill';

const table = NINE_BALL.table;
const at = (balls: Record<string, [number, number]>): BallState[] =>
  Object.entries(balls).map(([id, [x, y]]) =>
    makeBall(id, id === 'cue' ? table.balls.cue : table.balls.object, { x, y }),
  );

describe('balls on', () => {
  it('means every object ball when the rules say any ball (straight pool)', () => {
    const balls = at({ cue: [0, 0], '3': [0.5, 0.2], '7': [-0.4, -0.1] });
    expect(ballsOn(balls, [])).toEqual(['3', '7']);
    expect(ballsOn(balls, ['7'])).toEqual(['7']);
    // So an any-ball game sees the pots on the table.
    expect(bestPotEase(table, balls, [])).toBeGreaterThan(0);
  });
});

describe('position value', () => {
  it('looks a ball ahead: the same first pot is worth more with the next one on', () => {
    // The 1 an easy pot into the top-right corner either way; the 2 next.
    const open = at({ cue: [0.6, 0.15], '1': [0.9, 0.3], '2': [0.3, 0.25] });
    // The 2 tucked up behind a wall of balls.
    const blocked = at({
      cue: [0.6, 0.15],
      '1': [0.9, 0.3],
      '2': [-1.1, -0.54],
      '8': [-1.0, -0.45],
      '9': [-1.04, -0.38],
      '7': [-0.95, -0.52],
    });
    const next = () => ['2'];
    const a = positionValue(table, open, ['1'], 'cue', next);
    const b = positionValue(table, blocked, ['1'], 'cue', next);
    expect(a.first).toBeCloseTo(b.first, 5);
    expect(a.second).toBeGreaterThan(b.second);
  });

  it('is nothing with no pot on', () => {
    const balls = at({ cue: [0, 0], '1': [0.3, 0], '2': [0.6, 0] });
    // The 2 is behind the 1 and only the 2 is on... and the 1 blocks every line to it.
    const v = positionValue(table, balls, ['2'], 'cue', () => null);
    expect(v.first).toBe(0);
  });
});

describe('levels', () => {
  it('go up to World-class, and the best take a little longer', () => {
    expect(MAX_LEVEL).toBe(7);
    expect(thinkMs(3)).toBe(1500);
    expect(thinkMs(7)).toBeGreaterThan(thinkMs(6));
  });
});
