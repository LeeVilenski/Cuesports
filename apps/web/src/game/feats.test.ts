import { describe, expect, it } from 'vitest';
import type { PhysicsEvent } from '@cuesports/physics';
import {
  defaultTarget,
  ENGLISH_TERMS,
  POOL_TERMS,
  shotFeats,
  SNOOKER_TERMS,
  snookered,
  termsFor,
  type Spot,
} from './feats';
import type { ShotRecord } from './record';

const R = 0.028;
const spot = (id: string, x: number, y: number): Spot => ({ id, x, y });

describe('snookered', () => {
  it('sees a wall of balls in the way, and a clear line round it', () => {
    const wall = [-2, -1, 0, 1, 2].map((k) => spot(`w${k}`, 0, k * 2.05 * R));
    const balls = [spot('cue', -0.5, 0), spot('1', 0.5, 0), ...wall];
    expect(snookered(balls, 'cue', ['1'], R)).toBe(true);
    // A ball half across the line blocks the full ball, but the far edge is still on.
    expect(snookered([spot('cue', -0.5, 0), spot('1', 0.5, 0), spot('2', 0, 1.5 * R)], 'cue', ['1'], R)).toBe(
      false,
    );
    // Dead in the middle, a ball the same size covers both edges: snookered.
    expect(snookered([spot('cue', -0.5, 0), spot('1', 0.5, 0), spot('2', 0, 0)], 'cue', ['1'], R)).toBe(true);
    // Any ball on that's in sight means no snooker.
    expect(snookered([...balls, spot('3', -0.5, 0.4)], 'cue', ['1', '3'], R)).toBe(false);
    expect(snookered(balls, 'cue', [], R)).toBe(false);
  });
});

const rec = (o: Partial<ShotRecord>): ShotRecord =>
  ({
    player: 0,
    before: [],
    shot: { ball: 'cue', aim: 0, elevation: 0, tip: { a: 0, b: 0 }, speed: 2 },
    decl: {},
    firstHit: '1',
    potted: [],
    fouls: [],
    scored: 0,
    isBreak: false,
    ...o,
  }) as ShotRecord;
const ctx = { snookeredBefore: false, leftSnookered: false, R };
const baseCtx = ctx;
const ball = (t: number, a: string, b: string): PhysicsEvent => ({ type: 'ball', t, a, b, speed: 1 });
const pocket = (t: number, id: string): PhysicsEvent =>
  ({ type: 'pocket', t, ball: id, pocket: 'p' }) as never;

describe('shotFeats', () => {
  it('tells a plant from a combination', () => {
    const ctx = { ...baseCtx, terms: ENGLISH_TERMS };
    const events = [ball(0.2, 'cue', '1'), ball(0.3, '1', '2'), pocket(0.8, '2')];
    const plant = shotFeats(
      rec({
        potted: ['2'],
        before: [
          ['cue', -0.5, 0],
          ['1', 0, 0],
          ['2', 2.1 * R, 0],
        ],
      }),
      events,
      ctx,
    );
    expect(plant.names).toEqual(['Plant!']);
    expect(plant.xp.vision).toBeGreaterThan(0);
    const combo = shotFeats(
      rec({
        potted: ['2'],
        before: [
          ['cue', -0.5, 0],
          ['1', 0, 0],
          ['2', 0.4, 0],
        ],
      }),
      events,
      ctx,
    );
    expect(combo.names).toEqual(['Plant!']);
    // In 9-ball both are a combination.
    expect(
      shotFeats(
        rec({
          potted: ['2'],
          before: [
            ['cue', -0.5, 0],
            ['1', 0, 0],
            ['2', 0.4, 0],
          ],
        }),
        events,
        baseCtx,
      ).names,
    ).toEqual(['Combination!']);
  });

  it('spots a cannon, a snooker escaped off the cushion, and a snooker left', () => {
    const ctx = { ...baseCtx, terms: SNOOKER_TERMS };
    const cannon = shotFeats(
      rec({ potted: ['2'] }),
      [ball(0.2, 'cue', '1'), ball(0.5, 'cue', '2'), pocket(0.9, '2')],
      ctx,
    );
    expect(cannon.names).toEqual(['Cannon!']);
    const kick: PhysicsEvent = {
      type: 'cushion',
      t: 0.3,
      ball: 'cue',
      segment: 's',
      kind: 'rail',
      speed: 1,
    } as never;
    const escape = shotFeats(rec({}), [kick, ball(0.6, 'cue', '1')], { ...ctx, snookeredBefore: true });
    expect(escape.names).toEqual(['Escaped the snooker']);
    expect(escape.xp.cushion).toBe(12);
    expect(shotFeats(rec({}), [ball(0.2, 'cue', '1')], { ...ctx, leftSnookered: true }).names).toEqual([
      'Left them snookered',
    ]);
  });

  it('speaks American in pool: a carom, a kick out of a hook, a hook left', () => {
    const ctx = baseCtx;
    expect(
      shotFeats(rec({ potted: ['2'] }), [ball(0.2, 'cue', '1'), ball(0.5, 'cue', '2'), pocket(0.9, '2')], ctx)
        .names,
    ).toEqual(['Carom!']);
    const kick = { type: 'cushion', t: 0.3, ball: 'cue', segment: 's', kind: 'rail', speed: 1 } as never;
    expect(
      shotFeats(rec({}), [kick, ball(0.6, 'cue', '1')], { ...ctx, snookeredBefore: true }).names,
    ).toEqual(['Kicked out of the hook']);
    expect(shotFeats(rec({}), [ball(0.2, 'cue', '1')], { ...ctx, leftSnookered: true }).names).toEqual([
      'Left them hooked',
    ]);
    expect(termsFor('snooker').kick).toBe('Off the cushion!');
    expect(termsFor('nine-ball')).toBe(POOL_TERMS);
  });

  it('spots a double (a bank in pool), not a ball that was on the cushion before it was hit', () => {
    const rail = (t: number, b: string): PhysicsEvent =>
      ({ type: 'cushion', t, ball: b, segment: 's', kind: 'rail', speed: 1 }) as never;
    const events = [ball(0.2, 'cue', '1'), rail(0.5, '1'), pocket(0.9, '1')];
    const bank = shotFeats(rec({ potted: ['1'] }), events, ctx);
    expect(bank.names).toEqual(['Bank shot!']);
    expect(bank.xp).toMatchObject({ cushion: 5, vision: 3 });
    expect(shotFeats(rec({ potted: ['1'] }), events, { ...ctx, terms: termsFor('english') }).names).toEqual([
      'Double!',
    ]);
    // Touching the cushion before the cue ball reached it isn't a double.
    expect(
      shotFeats(rec({ potted: ['1'] }), [rail(0.1, '1'), ball(0.2, 'cue', '1'), pocket(0.9, '1')], ctx).names,
    ).toEqual([]);
  });

  it('spots a kick shot, worth more when it pots', () => {
    const rail = { type: 'cushion', t: 0.2, ball: 'cue', segment: 's', kind: 'rail', speed: 1 } as never;
    const safe = shotFeats(rec({}), [rail, ball(0.5, 'cue', '1')], ctx);
    expect(safe.names).toEqual(['Kick shot!']);
    expect(safe.xp.cushion).toBe(4);
    const potted = shotFeats(rec({ potted: ['1'] }), [rail, ball(0.5, 'cue', '1'), pocket(0.9, '1')], ctx);
    expect(potted.names).toEqual(['Kick shot!']);
    expect(potted.xp.cushion).toBe(8);
    // No legal hit, no kick.
    expect(shotFeats(rec({ firstHit: null }), [rail], ctx).names).toEqual([]);
  });

  describe('off the cushion, not just touching it', () => {
    const pockets = [spot('tr', 1.3, 0.66)];
    const c2 = { ...ctx, pockets };
    const rail = (t: number, b: string, x: number, y: number, speed = 1): PhysicsEvent =>
      ({ type: 'cushion', t, ball: b, segment: 's', kind: 'rail', speed, x, y }) as never;
    const into = (t: number, id: string): PhysicsEvent => ({ type: 'pocket', t, ball: id, pocket: 'tr' });
    const before = (o: [string, number, number][]) => o as ShotRecord['before'];

    it('no bank for a ball that brushes the cushion by its pocket', () => {
      const r = rec({
        potted: ['1'],
        before: before([
          ['cue', 0, 0],
          ['1', 0.9, 0.5],
        ]),
      });
      const brush = [ball(0.1, 'cue', '1'), rail(0.4, '1', 1.2, 0.6), into(0.6, '1')];
      expect(shotFeats(r, brush, c2).names).toEqual([]);
      // Off the far side cushion and back to the corner: a bank.
      const bank = [ball(0.1, 'cue', '1'), rail(0.4, '1', 0.6, -0.6), into(0.9, '1')];
      expect(shotFeats(r, bank, c2).names).toEqual(['Bank shot!']);
      // Rolling along the cushion (no pace into it) is no bank.
      const roll = [ball(0.1, 'cue', '1'), rail(0.4, '1', 0.6, -0.6, 0.05), into(0.9, '1')];
      expect(shotFeats(r, roll, c2).names).toEqual([]);
    });

    it('no bank for a ball glancing along the cushion, or one that rattled another pocket first', () => {
      const r = rec({
        potted: ['1'],
        before: before([
          ['cue', 0, 0],
          ['1', 0.5, 0.58],
        ]),
      });
      // 5° into the cushion: running along it.
      const glance = { ...(rail(0.3, '1', 0.8, 0.6, 0.2) as object), incoming: 2.3 } as PhysicsEvent;
      expect(shotFeats(r, [ball(0.1, 'cue', '1'), glance, into(0.6, '1')], c2).names).toEqual([]);
      // Into the jaws of the far pocket, out, off the cushion and the length of the table: a fluke.
      const jaw = { type: 'cushion', t: 0.4, ball: '1', segment: 'j', kind: 'jaw', pocket: 'bl', speed: 2 };
      const fluke = [ball(0.1, 'cue', '1'), jaw as PhysicsEvent, rail(0.6, '1', 0.4, -0.6), into(2, '1')];
      expect(shotFeats(r, fluke, c2).names).toEqual([]);
    });

    it('no kick for a cue ball that clips the cushion into a ball tight on it, or by its pocket', () => {
      const r = rec({
        potted: ['1'],
        before: before([
          ['cue', 0, 0.3],
          ['1', 1.0, 0.6],
        ]),
      });
      // The cue ball touches the cushion a ball's width from the 1: not a kick.
      const clip = [rail(0.3, 'cue', 0.95, 0.6), ball(0.31, 'cue', '1'), into(0.5, '1')];
      expect(shotFeats(r, clip, c2).names).toEqual([]);
      // Off the cushion right by the pocket the 1 goes in: not a kick either.
      const r2 = rec({
        potted: ['1'],
        before: before([
          ['cue', 0, 0.3],
          ['1', 0.9, 0.3],
        ]),
      });
      const byPocket = [rail(0.3, 'cue', 1.15, 0.6), ball(0.5, 'cue', '1'), into(0.8, '1')];
      expect(shotFeats(r2, byPocket, c2).names).toEqual([]);
      // Off the far cushion and back into the 1: a kick.
      const kick = [rail(0.3, 'cue', 0.4, -0.6), ball(0.6, 'cue', '1'), into(0.9, '1')];
      expect(shotFeats(r2, kick, c2).names).toEqual(['Kick shot!']);
    });
  });

  it('gives nothing for a foul or a plain pot', () => {
    expect(shotFeats(rec({ fouls: ['x'] }), [], { ...ctx, leftSnookered: true }).names).toEqual([]);
    expect(shotFeats(rec({ potted: ['1'] }), [ball(0.2, 'cue', '1'), pocket(0.6, '1')], ctx).names).toEqual(
      [],
    );
  });
});

describe('defaultTarget', () => {
  const R = 0.026;
  it('points at the nearest red it can hit full ball', () => {
    const b = [
      { id: 'cue', x: 0, y: 0 },
      { id: 'red1', x: 1, y: 0 },
      { id: 'red2', x: 0.3, y: 0.3 },
      { id: 'red3', x: 0.2, y: 0 },
      // Right in front of red3.
      { id: 'yellow', x: 0.1, y: 0 },
    ];
    expect(defaultTarget(b, 'cue', ['red1', 'red2', 'red3'], R)).toBe('red2');
  });

  it('on a colour, the most valuable one in a straight line', () => {
    const v: Record<string, number> = { yellow: 2, pink: 6, black: 7 };
    const b = [
      { id: 'cue', x: 0, y: 0 },
      { id: 'yellow', x: 0.2, y: -0.1 },
      { id: 'pink', x: 0.8, y: 0.4 },
      { id: 'black', x: 1, y: 0 },
      { id: 'red1', x: 0.5, y: 0 },
    ];
    expect(defaultTarget(b, 'cue', ['yellow', 'pink', 'black'], R, (id) => v[id] ?? 0)).toBe('pink');
  });
});
