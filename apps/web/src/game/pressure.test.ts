import { describe, expect, it } from 'vitest';
import { ballStakes, pressureKind, pressureLabel, situation, stakes, type PressureInput } from './pressure';
import { newPlayer, shotTuning } from './attributes';

const nine = (over: Partial<PressureInput> = {}): PressureInput => ({
  game: 'nine-ball',
  targets: ['3'],
  onTable: ['3', '5', '7', '9'],
  score: [0, 0],
  raceTo: 3,
  ...over,
});

describe('pressure badge', () => {
  it('only calls the ball that settles it the money ball', () => {
    // The screenshot: the 6 on, two balls before the 9, on the hill in a race to 4.
    const six = nine({ targets: ['6'], onTable: ['6', '7', '9'], score: [3, 1], raceTo: 4 });
    expect(pressureKind(six)).toBe('Closing out the match');
    expect(pressureKind({ ...six, score: [1, 1] })).toBe('Closing out the rack');
    expect(pressureKind(nine({ targets: ['9'], onTable: ['9'] }))).toBe('Money ball');
    expect(pressureKind(nine({ targets: ['9'], onTable: ['9'], score: [2, 0] }))).toBe('Match ball');
    expect(pressureKind(nine({ score: [2, 2] }))).toBe('Decider');
    expect(pressureKind(nine({ score: [2, 0] }))).toBe('On the hill');
  });

  it('says frame ball in snooker', () => {
    const p: PressureInput = {
      game: 'snooker',
      targets: ['black'],
      onTable: ['black'],
      score: [0, 0],
      raceTo: 3,
      points: [60, 60],
      remaining: 7,
    };
    expect(pressureKind(p)).toBe('Frame ball');
  });
});

describe('pressure balls', () => {
  it('knows the money ball in 9-ball, 10-ball and eight-ball', () => {
    expect(ballStakes(nine())).toBe(0);
    expect(ballStakes(nine({ targets: ['9'], onTable: ['9'] }))).toBe(1);
    expect(ballStakes(nine({ targets: ['8'], onTable: ['8', '9'] }))).toBe(0.5);
    expect(ballStakes(nine({ game: 'ten-ball', targets: ['10'], onTable: ['10'] }))).toBe(1);
    expect(ballStakes(nine({ game: 'english', targets: ['8'], onTable: ['8', 'r1'] }))).toBe(1);
  });

  it('knows a snooker frame ball', () => {
    const s = (me: number, them: number, remaining: number, targets: string[]): PressureInput => ({
      game: 'snooker',
      targets,
      onTable: [],
      score: [0, 0],
      raceTo: 2,
      points: [me, them],
      remaining,
    });
    // 10 ahead with the pink and black left (13): the pink makes it safe.
    expect(ballStakes(s(50, 40, 13, ['pink']))).toBe(1);
    // Already out of reach: no pressure.
    expect(ballStakes(s(60, 20, 13, ['pink']))).toBe(0);
    // The screenshot: 48–17 with the last red and all the colours left (35). The red is the frame
    // ball: once it's down she needs snookers whether or not the colour goes.
    const colours = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];
    expect(pressureKind({ ...s(48, 17, 35, ['red15']), raceTo: 3 })).toBe('Frame ball');
    // ...and the colour after it is nothing.
    expect(ballStakes(s(49, 17, 34, colours))).toBe(0);
    // A red that only gets within reach isn't the frame ball; the colour after it is.
    expect(ballStakes(s(40, 17, 35, ['red15']))).toBeLessThan(1);
    expect(ballStakes(s(41, 17, 34, colours))).toBe(1);
    // Early in the frame: nothing on it.
    expect(ballStakes(s(10, 8, 120, ['red1', 'red2']))).toBe(0);
  });

  it('knows the last points of a points game', () => {
    const c = (me: number): PressureInput => ({
      game: 'three-cushion',
      targets: [],
      onTable: [],
      score: [0, 0],
      raceTo: 1,
      points: [me, 3],
      target: 10,
    });
    expect(ballStakes(c(9))).toBe(1);
    expect(ballStakes(c(8))).toBe(0.5);
    expect(ballStakes(c(2))).toBe(0);
  });

  it('is biggest on the hill and for the match', () => {
    const money = nine({ targets: ['9'], onTable: ['9'] });
    const early = situation(money);
    const hill = situation({ ...money, score: [2, 0] });
    const decider = situation({ ...money, score: [2, 2] });
    expect(early).toBeGreaterThan(0);
    expect(hill).toBeGreaterThan(early);
    expect(decider).toBe(1);
    // Hill-hill, even on an ordinary ball, is a little nervy.
    expect(situation(nine({ score: [2, 2] }))).toBeGreaterThan(0);
  });

  it('scales with the stakes', () => {
    expect(stakes(0, 2)).toBeLessThan(stakes(0, 1));
    expect(stakes(3, 1)).toBe(1);
    expect(pressureLabel(0.05)).toBeNull();
    expect(pressureLabel(0.8)).toBe('Big pressure');
  });

  it('hands the guide to Composure on a money ball', () => {
    const p = newPlayer();
    p.ratings.vision = 50;
    const calm = shotTuning(p, 'nine-ball', { pressure: 0 });
    const tense = shotTuning(p, 'nine-ball', { pressure: 0.8 });
    expect(calm.lines).toBe('vision');
    expect(tense.lines).toBe('nerve');
    // A new player's Composure is 1: no lines after contact on a money ball.
    expect(tense.vision).toEqual({ object: 0, cue: 0, spinAware: false, rebound: false });
    p.ratings.nerve = 40;
    expect(shotTuning(p, 'nine-ball', { pressure: 0.8 }).vision.object).toBeGreaterThan(0);
    // A little pressure isn't a money ball.
    expect(shotTuning(p, 'nine-ball', { pressure: 0.1 }).lines).toBe('vision');
  });
});
