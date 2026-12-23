import { simulate, type ShotInput } from '@cuesports/physics';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH, Match } from './match';
import { compactBalls, reelOfHighlight, reelOfMatch, specsOf, type Highlight } from './record';
import { matchLink, mergeRecord, pack, readLink, shotCount, shotLink } from './share';

const BASE = 'https://example.test/';
const hash = (url: string): string => url.slice(BASE.length);

const breakShot = (m: Match): ShotInput => {
  const cue = m.balls.find((b) => b.id === 'cue')!;
  const one = m.balls.find((b) => b.id === '1')!;
  return {
    ball: 'cue',
    aim: Math.atan2(one.pos.y - cue.pos.y, one.pos.x - cue.pos.x),
    elevation: 0,
    tip: { a: 0, b: 0 },
    speed: 8,
  };
};

/** Plays a gentle shot that pots nothing, so the turn passes. */
function dab(m: Match): void {
  const before = m.balls;
  const shot = { ...breakShot(m), speed: 0.4 };
  m.judge({}, before, simulate(m.table, before, shot), shot);
  if (m.turn.decision) m.decide(m.turn.decision.choices[0]!.id);
}

const highlight = (): Highlight => {
  const m = new Match(DEFAULT_MATCH, 3);
  return {
    id: 'x',
    date: 5,
    title: 'Ann: a shot',
    game: 'nine-ball',
    cloth: 'medium',
    players: ['Ann', 'Bo'],
    specs: specsOf(m.balls),
    shot: {
      player: 0,
      before: compactBalls(m.balls),
      shot: breakShot(m),
      decl: {},
      firstHit: '1',
      potted: [],
      fouls: [],
      scored: 0,
      isBreak: true,
    },
  };
};

describe('a shared shot', () => {
  it('comes out of its link as it went in', async () => {
    const h = highlight();
    const url = await shotLink(h, BASE);
    expect(url.length).toBeLessThan(2000);
    const got = await readLink(hash(url));
    if (got?.kind !== 'shot') throw new Error('not a shot');
    expect(got.highlight.shot).toEqual(h.shot);
    expect(got.highlight.players).toEqual(h.players);
    expect(reelOfHighlight(got.highlight).shots).toHaveLength(1);
  });

  it('turns away links that are broken or made up', async () => {
    const h = highlight();
    const bad: unknown[] = [
      null,
      [],
      { v: 2, h },
      { v: 1, h: { ...h, shot: { ...h.shot, shot: { ...h.shot.shot, speed: 1e9 } } } },
      { v: 1, h: { ...h, shot: { ...h.shot, shot: { ...h.shot.shot, aim: null } } } },
      { v: 1, h: { ...h, shot: { ...h.shot, before: Array(500).fill(['cue', 0, 0]) } } },
      { v: 1, h: { ...h, shot: { ...h.shot, before: [['1', 0, 0]] } } },
      { v: 1, h: { ...h, specs: { cue: [50, 1] } } },
    ];
    for (const b of bad) await expect(readLink(`#shot=${await pack(b)}`)).rejects.toThrow();
    await expect(readLink('#shot=zAAAA')).rejects.toThrow();
    await expect(readLink(`#shot=${await pack('x'.repeat(5_000_000))}`)).rejects.toThrow();
    expect(await readLink('')).toBeNull();
    expect(await readLink('#other')).toBeNull();
  });
});

describe('a match by link', () => {
  it('goes back and forth, each player with the whole match', async () => {
    const config = { ...DEFAULT_MATCH, ai: null, players: ['Ann', 'Bo'] as [string, string] };
    const ann = new Match({ ...config, firstBreak: 0, link: { id: 'm1', seat: 0, from: 0 } }, 3);
    dab(ann);
    expect(ann.turn.player).toBe(1);

    const first = await readLink(hash(await matchLink(ann.snapshot(), BASE)));
    if (first?.kind !== 'match') throw new Error('not a match');
    expect(first.turn.snap.config.link).toEqual({ id: 'm1', seat: 1, from: 1 });
    expect(reelOfMatch(first.turn.snap.record).shots).toHaveLength(1);
    const bo = Match.restore(first.turn.snap);
    expect(bo.balls.map((b) => [b.id, b.pos, b.state])).toEqual(ann.balls.map((b) => [b.id, b.pos, b.state]));
    expect(bo.turn.player).toBe(1);
    dab(bo);

    const url = await matchLink(bo.snapshot(), BASE);
    const second = await readLink(hash(url));
    if (second?.kind !== 'match') throw new Error('not a match');
    const { snap, shots } = second.turn;
    expect(snap.config.link).toEqual({ id: 'm1', seat: 0, from: 2 });
    expect(shots).toBe(2);
    // Only Bo's shot travels; Ann's own copy has the rest.
    expect(shotCount(snap.record)).toBe(1);
    const whole = mergeRecord(ann.snapshot().record, snap.record);
    expect(shotCount(whole)).toBe(2);
    expect(Match.restore({ ...snap, record: whole }).turn).toEqual(bo.turn);
  });

  it('turns away a match that has been tampered with', async () => {
    const m = new Match({ ...DEFAULT_MATCH, ai: null, link: { id: 'm1', seat: 0, from: 0 } }, 3);
    const s = m.snapshot();
    const bad = [
      { ...s, config: { ...s.config, game: 'chess' } },
      { ...s, config: { ...s.config, link: undefined } },
      { ...s, turn: { ...s.turn, player: 4 } },
      { ...s, balls: [{ ...s.balls[0], pos: { x: 'a', y: 0 } }] },
    ];
    for (const snap of bad)
      await expect(readLink(`#match=${await pack({ v: 1, snap, shots: 0 })}`)).rejects.toThrow();
  });
});
