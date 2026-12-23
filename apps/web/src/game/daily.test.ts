import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeBall, simulate } from '@cuesports/physics';
import { AMERICAN_POOL_9FT } from '@cuesports/shared';
import { judgeChallenge, newRun } from './challenges';
import { dailyChallenge, dayBefore, dayKey, loadDaily, recordDaily, streak } from './daily';

const days = (n: number): string[] =>
  Array.from({ length: n }, (_, i) => dayKey(new Date(2026, 11, 1 + i, 12)));

describe('the daily challenge', () => {
  it('is the same for everyone on a day, and changes from day to day', () => {
    expect(dailyChallenge('2026-12-23')).toEqual(dailyChallenge('2026-12-23'));
    const set = new Set(days(20).map((d) => JSON.stringify(dailyChallenge(d).spec.balls)));
    expect(set.size).toBe(20);
  });

  it('can be done every day', () => {
    const t = AMERICAN_POOL_9FT;
    const kinds = new Set<string>();
    for (const day of days(120)) {
      const { spec, answer } = dailyChallenge(day);
      kinds.add(spec.kind);
      const balls = spec.balls.map(([id, x, y]) =>
        makeBall(id, id === 'cue' ? t.balls.cue : t.balls.object, { x: x!, y: y! }),
      );
      for (const b of balls) {
        expect(Math.abs(b.pos.x)).toBeLessThan(t.playfield.length / 2 - b.radius);
        expect(Math.abs(b.pos.y)).toBeLessThan(t.playfield.width / 2 - b.radius);
      }
      if (!answer) {
        expect(spec.kind).toBe('clear');
        continue;
      }
      const v = judgeChallenge(spec, newRun(), simulate(t, balls, answer, { sampleRate: 0 }));
      expect(v.status, `${day} ${spec.title}`).toBe('won');
    }
    expect(kinds).toEqual(new Set(['pot', 'position', 'clear']));
  });
});

describe('the daily record', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => kept.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('steps back over months and years', () => {
    expect(dayBefore('2026-03-01')).toBe('2026-02-28');
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
  });

  it('counts days in a row, with today still to play', () => {
    const all = { '2026-12-20': 1, '2026-12-21': 3, '2026-12-22': 2, '2026-12-18': 3 };
    expect(streak(all, '2026-12-23')).toBe(3);
    expect(streak({ ...all, '2026-12-23': 1 }, '2026-12-23')).toBe(4);
    expect(streak(all, '2026-12-24')).toBe(0);
  });

  it('keeps the best stars', () => {
    expect(recordDaily('2026-12-23', 2)).toBe(true);
    expect(recordDaily('2026-12-23', 1)).toBe(false);
    expect(loadDaily()['2026-12-23']).toBe(2);
  });
});
