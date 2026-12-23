import { makeBall, simulate, type BallState } from '@cuesports/physics';
import { AMERICAN_POOL_9FT } from '@cuesports/shared';
import { describe, expect, it } from 'vitest';
import { Crowd, endReaction, shotReactions, type CrowdShot } from './crowd';

const T = AMERICAN_POOL_9FT;
const corner = T.pockets.find((p) => p.position.x > 0.5 && p.position.y > 0.3)!.position;

/** A straight pot of the 1 into a corner: `far` metres from the pocket, the cue ball `back` behind it. */
function straight(far: number, back: number, o: { speed?: number; off?: number } = {}): CrowdShot {
  const a = Math.atan2(corner.y, corner.x);
  const at = (d: number) => ({ x: corner.x - Math.cos(a) * d, y: corner.y - Math.sin(a) * d });
  const before: BallState[] = [
    makeBall('cue', T.balls.cue, at(far + back)),
    makeBall('1', T.balls.object, at(far)),
  ];
  const { events } = simulate(
    T,
    before,
    { ball: 'cue', aim: a + (o.off ?? 0), elevation: 0, tip: { a: 0, b: -0.3 }, speed: o.speed ?? 3 },
    { sampleRate: 0 },
  );
  return {
    before,
    events,
    cue: 'cue',
    targets: ['1'],
    isBreak: false,
    stakes: 0,
    pockets: T.pockets.map((p) => ({ id: p.id, ...p.position })),
    length: T.playfield.length,
    inOffs: false,
  };
}

const drops = (s: CrowdShot) => s.events.filter((e) => e.type === 'pocket').map((e) => e.ball);

describe('the crowd during a shot', () => {
  it('claps a long pot as it drops, and lets an easy one go', () => {
    const long = straight(1.2, 1.2);
    expect(drops(long)).toEqual(['1']);
    const [r] = shotReactions(long);
    expect(r!.clap).toBeGreaterThan(0.5);
    expect(r!.t).toBeGreaterThan(long.events.find((e) => e.type === 'pocket')!.t);
    const easy = straight(0.3, 0.3);
    expect(drops(easy)).toEqual(['1']);
    expect(shotReactions(easy)).toEqual([]);
  });

  it('claps an easy pot when the frame rides on it', () => {
    expect(shotReactions({ ...straight(0.3, 0.3), stakes: 1 })[0]!.clap).toBeGreaterThan(0.4);
  });

  it('keeps quiet for a foul and a break', () => {
    const long = straight(1.2, 1.2);
    expect(shotReactions({ ...long, targets: ['2'] })).toEqual([]);
    expect(shotReactions({ ...long, isBreak: true })).toEqual([]);
    const scratch = { type: 'pocket' as const, t: 9, ball: 'cue', pocket: 'x' };
    expect(shotReactions({ ...long, events: [...long.events, scratch] })).toEqual([]);
  });

  it('gasps when a big ball rattles and stays out', () => {
    const miss = [0.002, 0.003, 0.004, 0.005, 0.006, -0.003, -0.005]
      .map((off) => straight(1, 0.6, { off, speed: 4 }))
      .find((s) => !drops(s).length && s.events.some((e) => e.type === 'cushion' && e.kind === 'jaw'));
    expect(miss).toBeDefined();
    const [r] = shotReactions({ ...miss!, stakes: 1 });
    expect(r!.gasp).toBeGreaterThan(0.5);
    expect(r!.clap).toBe(0);
  });
});

describe('the crowd after a shot', () => {
  const none = { frameWon: false, matchWon: false, foul: false };
  it('stands for a match, claps a frame, and is polite about a foul', () => {
    expect(endReaction({ ...none, frameWon: true, matchWon: true })!.rise).toBe(1);
    expect(endReaction({ ...none, frameWon: true })!.rise).toBeLessThan(0.5);
    expect(endReaction({ ...none, frameWon: true, matchWon: true, foul: true })!.rise).toBe(0);
    expect(endReaction(none)).toBeNull();
  });

  it('marks a fifty and a century as they are reached, once', () => {
    expect(endReaction({ ...none, run: [48, 55] })).not.toBeNull();
    expect(endReaction({ ...none, run: [55, 56] })).toBeNull();
    expect(endReaction({ ...none, run: [96, 103] })!.rise).toBeGreaterThan(0.5);
  });
});

describe('Crowd', () => {
  it('builds up, keeps going, and falls still', () => {
    const c = new Crowd();
    expect(c.update(0.1)).toBe(false);
    c.react({ t: 0.5, clap: 0.8, rise: 0, gasp: 0, hold: 1 });
    c.update(0.4);
    expect(c.pose.clap).toBe(0);
    for (let i = 0; i < 10; i++) c.update(0.1);
    expect(c.pose.clap).toBeCloseTo(0.8);
    let frames = 0;
    while (c.update(0.1)) if (++frames > 100) throw new Error('never stops');
    expect(c.pose).toEqual({ clap: 0, rise: 0, gasp: 0 });
  });
});
