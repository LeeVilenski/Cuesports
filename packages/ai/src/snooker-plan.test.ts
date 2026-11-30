import { makeBall, simulate, type BallState, type ShotInput } from '@cuesports/physics';
import { shotFacts, SNOOKER, spotOf, type Ruleset, type SnookerState, type Turn } from '@cuesports/rules';
import { describe, expect, it } from 'vitest';
import { chooseShot } from './ai';
import { shouldConcedeSnooker, snookerGrit, snookerSituation } from './snooker-plan';

const t = SNOOKER.table;
const ball = (id: string, x: number, y: number) =>
  makeBall(id, id === 'cue' ? t.balls.cue : t.balls.object, { x, y });
const colours = () =>
  ['yellow', 'green', 'brown', 'blue', 'pink', 'black'].map((c) => {
    const p = spotOf(t, c)!;
    return ball(c, p.x, p.y);
  });
const state = (over: Partial<SnookerState> = {}): SnookerState => ({
  phase: 'play',
  shooter: 1,
  scores: [0, 0],
  break: 0,
  on: 'red',
  freeBall: false,
  ballInHand: 'none',
  misses: [0, 0],
  respottedBlack: false,
  pending: null,
  ...over,
});
const turn = (targets: string[]): Turn => ({
  player: 1,
  ballInHand: 'none',
  targets,
  canPushOut: false,
  mustCall: false,
  mustNominate: false,
  decision: null,
  isBreak: false,
  fouls: 0,
});

describe('snookers needed', () => {
  it('counts the points left and what a snooker is worth', () => {
    // Two reds and all the colours: 16 + 27 = 43 left.
    const balls = [ball('cue', 0, 0), ball('red1', 1, 0.3), ball('red2', 1, -0.3), ...colours()];
    expect(snookerSituation(state({ scores: [60, 10] }), balls, 1)).toMatchObject({
      deficit: 50,
      remaining: 43,
      snookerValue: 4,
      snookersNeeded: 2,
    });
    expect(snookerSituation(state({ scores: [50, 10] }), balls, 1).snookersNeeded).toBe(0);
  });

  it('values a snooker at the ball on in the colours', () => {
    const balls = [ball('cue', 0, 0), ...colours().slice(3)]; // blue, pink, black: 18 left
    expect(snookerSituation(state({ on: 'blue', scores: [40, 12] }), balls, 1)).toMatchObject({
      remaining: 18,
      snookerValue: 5,
      snookersNeeded: 2,
    });
  });

  it('gives up when it needs more snookers than it will play on for', () => {
    const balls = [ball('cue', 0, 0), ...colours().slice(4)]; // pink and black: 13 left
    const s = state({ on: 'pink', scores: [40, 15] }); // 25 behind: two snookers on the pink
    expect(shouldConcedeSnooker(s, balls, 1, snookerGrit(2))).toBe(true);
    expect(shouldConcedeSnooker(s, balls, 1, snookerGrit(5))).toBe(false);
    expect(shouldConcedeSnooker(state({ on: 'pink', scores: [20, 15] }), balls, 1, 0)).toBe(false);
  });

  it('plays on for at most three snookers, and only the best in the biggest events', () => {
    expect(snookerGrit(1, 2)).toBe(0);
    expect(snookerGrit(3, 2)).toBe(1);
    expect(snookerGrit(4, 0)).toBe(1);
    expect(snookerGrit(4, 2)).toBe(2);
    expect(snookerGrit(5, 0)).toBe(2);
    expect(snookerGrit(5, 2)).toBe(3);
  });
});

describe('AI escaping from a snooker', () => {
  // Tucked up behind the brown in baulk, reds up the table.
  const brown = spotOf(t, 'brown')!;
  const hooked = (): BallState[] => [
    ball('cue', brown.x - 0.08, 0),
    ...colours(),
    ball('red1', 1.2, 0.02),
    ball('red2', 1.4, -0.3),
    ball('red3', 0.6, 0.03),
  ];
  const input = (seed: number, failed: ShotInput[] = []) => ({
    ruleset: SNOOKER as Ruleset<unknown, unknown>,
    options: SNOOKER.defaults,
    state: state(),
    turn: turn(['red1', 'red2', 'red3']),
    balls: hooked(),
    me: 1,
    level: 3,
    seed,
    budgetMs: 1500,
    // A clock that never moves: the whole search runs, however busy the machine is.
    now: () => 0,
    failed,
  });

  it('gets out reliably', () => {
    let hits = 0;
    for (const seed of [1, 2, 3]) {
      const ai = chooseShot(input(seed));
      if (shotFacts(simulate(t, hooked(), ai.shot, { sampleRate: 0 })).firstContact?.startsWith('red'))
        hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it('tries a different escape after one has failed from the same position', () => {
    const first = chooseShot(input(1));
    const second = chooseShot(input(1, [first.intended]));
    const deg = (Math.abs(second.intended.aim - first.intended.aim) * 180) / Math.PI;
    const ratio = second.intended.speed / first.intended.speed;
    expect(deg > 0.8 || ratio < 0.7 || ratio > 1.45).toBe(true);
  }, 60_000);
});
