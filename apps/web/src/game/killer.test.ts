import { describe, expect, it } from 'vitest';
import { makeBall, type PhysicsEvent, type ShotResult } from '@cuesports/physics';
import { ENGLISH_POOL_7FT } from '@cuesports/shared';
import { judgeKiller, newKiller, type KillerState } from './killer';

const spec = ENGLISH_POOL_7FT.balls.object;

/** A shot that hits the first ball (unless `miss`) and pots `down`, with `left` still up. */
function shot(down: string[], left = ['r2'], miss = false): ShotResult {
  const events = [
    ...(miss ? [] : [{ type: 'ball', t: 0.1, a: 'cue', b: 'r1', pos: { x: 0, y: 0 }, speed: 1 }]),
    ...down.map((ball) => ({ type: 'pocket', t: 1, ball, pocket: 'p' })),
  ] as unknown as PhysicsEvent[];
  return { events, final: ['cue', ...left].map((id) => makeBall(id, spec, { x: 0, y: 0 })) } as ShotResult;
}

const open = (lives = 3, names = ['Ann', 'Bob', 'Cat']): KillerState => ({
  ...newKiller({ names, lives, table: 'english' }),
  isBreak: false,
});

describe('killer', () => {
  it('keeps your lives when you pot', () => {
    const v = judgeKiller(open(), shot(['r1']));
    expect(v.lost).toBe(false);
    expect(v.state.players[0]!.lives).toBe(3);
    expect(v.state.turn).toBe(1);
  });

  it('takes a life for a miss, for hitting nothing and for a scratch', () => {
    for (const r of [shot([]), shot([], ['r2'], true), shot(['r1', 'cue'])]) {
      const v = judgeKiller(open(), r);
      expect(v.state.players[0]!.lives).toBe(2);
    }
    expect(judgeKiller(open(), shot(['cue'])).inHand).toBe(true);
  });

  it('forgives a dry break, not a scratch on it', () => {
    const s = newKiller({ names: ['Ann', 'Bob'], lives: 3, table: 'english' });
    expect(judgeKiller(s, shot([])).lost).toBe(false);
    expect(judgeKiller(s, shot(['cue'])).lost).toBe(true);
  });

  it('skips players who are out and finds the winner', () => {
    let s = open(1);
    s = judgeKiller(s, shot(['r1'])).state;
    s = judgeKiller(s, shot([])).state;
    expect(s.players[1]!.lives).toBe(0);
    expect(s.winner).toBeNull();
    s = judgeKiller(s, shot(['r1'])).state;
    expect(s.turn).toBe(0);
    expect(judgeKiller(s, shot([])).state.winner).toBe(2);
  });

  it('racks again when the table is clear', () => {
    const v = judgeKiller(open(), shot(['r1'], []));
    expect(v.rerack).toBe(true);
    expect(v.state.isBreak).toBe(true);
  });
});
