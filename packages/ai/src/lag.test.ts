import { makeBall, simulate } from '@cuesports/physics';
import { headStringX, NINE_BALL } from '@cuesports/rules';
import { describe, expect, it } from 'vitest';
import { judgeLag, lagShot, lagSpot, lagWinner } from './lag';

const table = NINE_BALL.table;

describe('the lag', () => {
  it('a strong player lags close to the head cushion, fairly', () => {
    const ball = makeBall('cue', table.balls.cue, lagSpot(table, 0, headStringX(table)));
    for (const seed of [1, 2, 3]) {
      const r = simulate(table, [ball], lagShot(table, ball, 6, seed), { sampleRate: 0 });
      const o = judgeLag(table, r, 'cue');
      expect(o.ok).toBe(true);
      expect(o.distance).toBeLessThan(0.25);
    }
  });

  it('loses a lag that never reaches the far cushion', () => {
    const ball = makeBall('cue', table.balls.cue, lagSpot(table, 1, headStringX(table)));
    const r = simulate(
      table,
      [ball],
      { ball: 'cue', aim: 0, elevation: 0, tip: { a: 0, b: 0 }, speed: 0.4 },
      { sampleRate: 0 },
    );
    expect(judgeLag(table, r, 'cue')).toMatchObject({ ok: false, fault: 'never reached the far cushion' });
  });

  it('picks the closer fair lag, and lags again when neither counts', () => {
    expect(lagWinner({ ok: true, distance: 0.1 }, { ok: true, distance: 0.3 })).toBe(0);
    expect(lagWinner({ ok: false, distance: 0 }, { ok: true, distance: 0.3 })).toBe(1);
    expect(lagWinner({ ok: false, distance: 0 }, { ok: false, distance: 0.3 })).toBeNull();
    expect(lagWinner({ ok: true, distance: 0.2 }, { ok: true, distance: 0.201 })).toBeNull();
  });
});
