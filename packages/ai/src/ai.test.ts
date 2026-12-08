import { makeBall, simulate, type BallState } from '@cuesports/physics';
import {
  canPlaceCueBall,
  headStringX,
  ENGLISH_POOL,
  INTERNATIONAL_RULES,
  NINE_BALL,
  RUSSIAN_PYRAMID,
  shotFacts,
  SNOOKER,
  STRAIGHT_POOL,
  TEN_BALL,
  theD,
  type Ruleset,
  type RotationState,
  type SnookerState,
} from '@cuesports/rules';
import { Rng } from '@cuesports/shared';
import { describe, expect, it } from 'vitest';
import { chooseDecision, chooseShot, hiddenFraction, withErrors, type AiInput } from './ai';
import { skill } from './skill';

const nineTable = NINE_BALL.table;
const spec = nineTable.balls.object;
const position = (balls: Record<string, [number, number]>): BallState[] =>
  Object.entries(balls).map(([id, [x, y]]) =>
    makeBall(id, id === 'cue' ? nineTable.balls.cue : spec, { x, y }),
  );

const rotationState = (over: Partial<RotationState> = {}): RotationState => ({
  phase: 'play',
  shooter: 1,
  fouls: [0, 0],
  ballInHand: 'none',
  ...over,
});

function nineInput(balls: BallState[], level: number, seed: number, over: Partial<AiInput> = {}): AiInput {
  const state = rotationState();
  const turn = {
    player: 1,
    ballInHand: 'none' as const,
    targets: ['1'],
    canPushOut: false,
    mustCall: false,
    decision: null,
    isBreak: false,
    fouls: 0,
  };
  return {
    ruleset: NINE_BALL as Ruleset<unknown, unknown>,
    options: NINE_BALL.defaults,
    state,
    turn,
    balls,
    me: 1,
    level,
    seed,
    budgetMs: 400,
    ...over,
  };
}

/** Plays the AI's chosen shot for real and reports whether the 1 went in. */
function potsTheOne(level: number, seed: number): boolean {
  const balls = position({ cue: [0.3, 0.1], '1': [0.9, 0.35], '9': [-0.8, -0.3] });
  const ai = chooseShot(nineInput(balls, level, seed));
  const r = simulate(nineTable, balls, ai.shot, { sampleRate: 0 });
  return r.events.some((e) => e.type === 'pocket' && e.ball === '1');
}

describe('AI shot choice', () => {
  it('a strong AI pots a simple ball reliably; a beginner less so', () => {
    const pro = Array.from({ length: 8 }, (_, i) => potsTheOne(5, 100 + i)).filter(Boolean).length;
    const beginner = Array.from({ length: 8 }, (_, i) => potsTheOne(1, 100 + i)).filter(Boolean).length;
    expect(pro).toBeGreaterThanOrEqual(7);
    expect(pro).toBeGreaterThan(beginner);
  });

  it('is deterministic for a given seed', () => {
    const balls = position({ cue: [0.3, 0.1], '1': [0.9, 0.35], '9': [-0.8, -0.3] });
    // A frozen clock: the search stops on a thinking budget, which on a slow machine could cut
    // the two runs off at different points.
    const now = () => 0;
    const a = chooseShot({ ...nineInput(balls, 4, 7), now });
    const b = chooseShot({ ...nineInput(balls, 4, 7), now });
    expect(a.shot).toEqual(b.shot);
    expect(a.label).toBe(b.label);
  });

  it('plays a legal 9-ball break at the 1', () => {
    const { balls, state, turn } = NINE_BALL.newFrame(NINE_BALL.defaults, new Rng(3), 1);
    const ai = chooseShot({ ...nineInput(balls, 3, 2), state, turn: { ...turn, player: 1 } });
    expect(ai.label).toBe('break');
    const r = simulate(nineTable, balls, ai.shot, { sampleRate: 0 });
    expect(shotFacts(r).firstContact).toBe('1');
  });

  it('calls its shot in 10-ball', () => {
    const balls = position({ cue: [0.3, 0.1], '1': [0.9, 0.35], '10': [-0.8, -0.3] });
    const ai = chooseShot({
      ...nineInput(balls, 4, 1),
      ruleset: TEN_BALL as Ruleset<unknown, unknown>,
      turn: {
        player: 1,
        ballInHand: 'none',
        targets: ['1'],
        canPushOut: false,
        mustCall: true,
        decision: null,
        isBreak: false,
        fouls: 0,
      },
    });
    expect(ai.decl.call?.ball ?? (ai.decl.safety ? 'safety' : null)).toBeTruthy();
    if (ai.decl.call) expect(ai.decl.call.ball).toBe('1');
  });

  it('places the cue ball legally with ball in hand', () => {
    const balls = position({ cue: [0, 0], '1': [0.9, 0.35], '9': [-0.8, -0.3] });
    const ai = chooseShot({
      ...nineInput(balls, 3, 4),
      turn: {
        player: 1,
        ballInHand: 'anywhere',
        targets: ['1'],
        canPushOut: false,
        mustCall: false,
        decision: null,
        isBreak: false,
        fouls: 0,
      },
    });
    expect(ai.place).toBeDefined();
    expect(canPlaceCueBall(nineTable, balls, 'anywhere', ai.place!)).toBe(true);
  });

  it('with ball in hand, finds a legal hit on a ball on tied up in a cluster', () => {
    // After a scratch on the break: the 1 sits in what is left of the rack, blocked from every pot.
    const balls = position({
      '1': [0.696, 0],
      '5': [0.646, 0.028],
      '6': [0.696, 0.057],
      '2': [0.746, 0.028],
      '3': [0.773, -0.022],
      '9': [0.75, -0.075],
      '8': [0.729, -0.199],
      '4': [-0.674, 0.343],
      cue: [-0.3, -0.3],
    });
    const state = rotationState({ ballInHand: 'anywhere' });
    for (const seed of [1, 2, 3]) {
      const ai = chooseShot({
        ...nineInput(balls, 4, seed),
        state,
        turn: { ...nineInput(balls, 4, seed).turn, ballInHand: 'anywhere' },
        perfect: true,
      });
      const before = balls.map((b) => (b.id === 'cue' ? { ...b, pos: ai.place! } : b));
      const r = simulate(nineTable, before, ai.shot, { sampleRate: 0 });
      const j = NINE_BALL.judge(state, ai.decl, before, r, NINE_BALL.defaults);
      expect(j.fouls).toEqual([]);
    }
  }, 20000);

  it('respects its thinking budget', () => {
    const { balls, state, turn } = NINE_BALL.newFrame(NINE_BALL.defaults, new Rng(3), 1);
    // A clock that moves on 5 ms each time it is read, so the check doesn't depend on how busy the
    // machine is (a real-time limit failed now and then with the test files running in parallel).
    let t = 0;
    const now = () => (t += 5);
    chooseShot({
      ...nineInput(balls, 5, 2),
      state,
      turn: { ...turn, isBreak: false, ballInHand: 'anywhere', player: 1 },
      budgetMs: 200,
      now,
    });
    // It stops close to its budget: a last few checks may run past it, but not far.
    expect(t).toBeLessThan(400);
  });
});

describe('AI in snooker', () => {
  it('breaks off from the D and hits a red', () => {
    const { balls, state, turn } = SNOOKER.newFrame(SNOOKER.defaults, new Rng(2), 1);
    const ai = chooseShot({
      ruleset: SNOOKER as Ruleset<unknown, unknown>,
      options: SNOOKER.defaults,
      state,
      turn,
      balls,
      me: 1,
      level: 4,
      seed: 3,
      budgetMs: 1500,
    });
    expect(ai.label).toBe('break off');
    expect(canPlaceCueBall(SNOOKER.table, balls, 'in-d', ai.place!)).toBe(true);
    const before = balls.map((b) => (b.id === 'cue' ? { ...b, pos: ai.place! } : b));
    const r = simulate(SNOOKER.table, before, ai.shot, { sampleRate: 0 });
    expect(shotFacts(r).firstContact).toMatch(/^red/);
  });

  it('breaks off softly: a few reds off the pack and the cue ball back in baulk', { timeout: 60000 }, () => {
    for (const seed of [1, 2]) {
      const { balls, state, turn } = SNOOKER.newFrame(SNOOKER.defaults, new Rng(seed), 1);
      const ai = chooseShot({
        ruleset: SNOOKER as Ruleset<unknown, unknown>,
        options: SNOOKER.defaults,
        state,
        turn,
        balls,
        me: 1,
        level: 7,
        seed,
        now: () => 0,
      });
      expect(ai.label).toBe('break off');
      const before = balls.map((b) => (b.id === 'cue' ? { ...b, pos: ai.place! } : b));
      const r = simulate(SNOOKER.table, before, ai.intended, { sampleRate: 0 });
      expect(shotFacts(r).firstContact).toMatch(/^red/);
      const moved = r.final.filter((b) => {
        const o = before.find((x) => x.id === b.id)!;
        return b.id.startsWith('red') && Math.hypot(b.pos.x - o.pos.x, b.pos.y - o.pos.y) > 0.05;
      });
      expect(moved.length).toBeLessThanOrEqual(6);
      expect(r.final.some((b) => b.state === 'pocketed')).toBe(false);
      const cue = r.final.find((b) => b.id === 'cue')!;
      expect(cue.pos.x).toBeLessThan(theD(SNOOKER.table)!.centre.x);
    }
  });

  it('does not blast the pack open for a fluke from behind it', { timeout: 120000 }, () => {
    // The pack still tight, one red loose on the baulk cushion, the cue ball behind the pack by the
    // black: the shot is a safety (or the loose red), not a smash into the reds hoping one drops.
    for (const seed of [1, 2, 3]) {
      const frame = SNOOKER.newFrame(SNOOKER.defaults, new Rng(seed), 1);
      const black = frame.balls.find((b) => b.id === 'black')!;
      const reds = frame.balls.filter((b) => b.id.startsWith('red'));
      const back = Math.max(...reds.map((r) => r.pos.x));
      const loose = reds[0]!;
      const balls = frame.balls.map((b) => {
        if (b.id === 'cue') return { ...b, pos: { x: (back + black.pos.x) / 2 + 0.03, y: 0.12 } };
        if (b.id === loose.id) return { ...b, pos: { x: -1.65, y: 0.7 } };
        return b;
      });
      const state = { ...(frame.state as SnookerState), phase: 'play' as const, shooter: 1 };
      const input: AiInput = {
        ruleset: SNOOKER as Ruleset<unknown, unknown>,
        options: SNOOKER.defaults,
        state,
        turn: {
          ...frame.turn,
          player: 1,
          ballInHand: 'none',
          isBreak: false,
          targets: reds.map((r) => r.id),
        },
        balls,
        me: 1,
        level: 6,
        seed,
        now: () => 0,
      };
      const ai = chooseShot(input);
      const r = simulate(SNOOKER.table, balls, ai.intended, { sampleRate: 0 });
      const moved = r.final.filter((b) => {
        const o = balls.find((x) => x.id === b.id)!;
        return (
          b.id.startsWith('red') &&
          b.id !== loose.id &&
          Math.hypot(b.pos.x - o.pos.x, b.pos.y - o.pos.y) > 0.05
        );
      });
      expect(moved.length, `${seed}: ${ai.label}`).toBeLessThanOrEqual(5);
    }
  });

  it('nominates the colour it plays at', () => {
    const t = SNOOKER.table;
    const balls = [
      makeBall('cue', t.balls.cue, { x: 1.2, y: 0.2 }),
      makeBall('black', t.balls.object, { x: 1.5, y: 0.5 }),
      makeBall('pink', t.balls.object, { x: 0.9, y: 0 }),
      makeBall('red1', t.balls.object, { x: -1, y: 0.4 }),
    ];
    const state: SnookerState = {
      phase: 'play',
      shooter: 1,
      scores: [0, 1],
      break: 1,
      on: 'colour',
      freeBall: false,
      ballInHand: 'none',
      misses: [0, 0],
      respottedBlack: false,
      pending: null,
    };
    const ai = chooseShot({
      ruleset: SNOOKER as Ruleset<unknown, unknown>,
      options: SNOOKER.defaults,
      state,
      turn: {
        player: 1,
        ballInHand: 'none',
        targets: ['pink', 'black'],
        canPushOut: false,
        mustCall: false,
        mustNominate: true,
        decision: null,
        isBreak: false,
        fouls: 0,
      },
      balls,
      me: 1,
      level: 4,
      seed: 1,
      budgetMs: 600,
    });
    expect(['pink', 'black']).toContain(ai.decl.nominate);
  });
});

describe('AI decisions', () => {
  const base = (choices: string[], extra: Partial<AiInput['turn']> = {}): AiInput => ({
    ...nineInput(position({ cue: [0, 0], '1': [0.9, 0.35] }), 3, 1),
    turn: {
      player: 1,
      ballInHand: 'none',
      targets: ['1'],
      canPushOut: false,
      mustCall: false,
      isBreak: false,
      fouls: 0,
      decision: { prompt: '', choices: choices.map((id) => ({ id, label: id })) },
      ...extra,
    },
  });

  it('chooses a colour, takes the break, and plays on with a free ball', () => {
    expect(['red', 'yellow']).toContain(
      chooseDecision({
        ...base(['red', 'yellow']),
        ruleset: ENGLISH_POOL as Ruleset<unknown, unknown>,
        options: INTERNATIONAL_RULES,
      }),
    );
    expect(chooseDecision(base(['break', 'pass']))).toBe('break');
    expect(chooseDecision(base(['play', 'again', 'replace'], { freeBall: true }))).toBe('play');
  });
});

describe('AI labels', () => {
  it('names numbered balls by number and snooker/English balls by colour', () => {
    const balls = position({ cue: [0.3, 0.1], '1': [0.9, 0.35], '9': [-0.8, -0.3] });
    const ai = chooseShot(nineInput(balls, 5, 3));
    expect(ai.label).toMatch(/the 1 /);
  });
});

describe('AI spin choice', () => {
  it('does not follow in-off on a straight pot near the corner (stun or draw instead)', () => {
    // The 1 a short way from the top-right corner on the diagonal; the cue ball straight behind it.
    const balls = position({ cue: [0.82, 0.185], '1': [1.07, 0.435], '2': [-0.5, 0.2], '9': [-0.9, -0.4] });
    for (const seed of [1, 2, 3]) {
      const ai = chooseShot({ ...nineInput(balls, 5, seed), budgetMs: 3000 });
      expect(ai.label).toMatch(/pot the 1/);
      expect(ai.shot.tip.b).toBeLessThan(0.15);
    }
  });
});

describe('AI plants and kicks', () => {
  it('plays a plant when the ball on is lined up with another ball and a pocket', () => {
    // The 1 directly behind the 5, both on the line to the top-right corner.
    const balls = position({ cue: [0.2, 0.08], '1': [0.68, 0.31], '5': [0.95, 0.44], '9': [-0.8, -0.4] });
    const ai = chooseShot({ ...nineInput(balls, 4, 2), budgetMs: 3000 });
    // Either the explicit plant or a contact on the 1 that it has found pots the 5.
    expect(ai.label).toMatch(/plant the 1 into the 5|play off the 1 to pot/);
    const r = simulate(nineTable, balls, ai.shot, { sampleRate: 0 });
    expect(shotFacts(r).firstContact).toBe('1');
    expect(r.events.some((e) => e.type === 'pocket' && e.ball === '5')).toBe(true);
  });

  it('kicks off a cushion when snookered instead of running into the ball in front', () => {
    // A wall of balls between the cue ball and the 1.
    const balls = position({
      cue: [-0.8, 0],
      '1': [0.7, 0],
      '2': [0, 0],
      '3': [0, 0.058],
      '4': [0, -0.058],
      '5': [0, 0.116],
      '6': [0, -0.116],
      '9': [0.9, -0.4],
    });
    let hits = 0;
    for (const seed of [1, 2, 3]) {
      // A clock that never moves: the whole search runs, however busy the machine is, so the
      // shot it picks doesn't depend on the machine's speed.
      const ai = chooseShot({ ...nineInput(balls, 3, seed), budgetMs: 3000, now: () => 0 });
      expect(ai.label).toMatch(/kick/);
      if (shotFacts(simulate(nineTable, balls, ai.shot, { sampleRate: 0 })).firstContact === '1') hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(2);
    // Three full searches, about 1.5 s each on an idle machine; more with the suite in parallel.
  }, 20_000);
});

describe('skill levels', () => {
  it('blends in-between levels and starts safeties at 2.5', async () => {
    const { skill } = await import('./skill');
    const a = skill(2);
    const b = skill(3);
    const m = skill(2.5);
    expect(m.aimSigma).toBeCloseTo((a.aimSigma + b.aimSigma) / 2);
    expect(skill(2.4).safeties).toBe(false);
    expect(m.safeties).toBe(true);
    expect(skill(3)).toBe(b);
    expect(skill(9)).toBe(skill(7));
    expect(skill(6).aimSigma).toBeLessThan(skill(5).aimSigma);
    expect(skill(7).aimSigma).toBeLessThan(skill(6).aimSigma);
  });
});

describe('AI at English Billiards', () => {
  const billiards = async (place?: (balls: BallState[]) => void, seed = 3) => {
    const { ENGLISH_BILLIARDS } = await import('@cuesports/rules');
    const { cloneBall, cueClearElevation } = await import('@cuesports/physics');
    const R = ENGLISH_BILLIARDS;
    const f = R.newFrame(R.defaults, new Rng(1), 0);
    place?.(f.balls);
    const ai = chooseShot({
      ruleset: R as never,
      options: R.defaults,
      state: f.state,
      turn: f.turn,
      balls: f.balls,
      me: 0,
      level: 4,
      seed,
      perfect: true,
      budgetMs: 1e9,
      now: () => 0,
    });
    expect(ai.place).toBeDefined();
    const before = f.balls.map(cloneBall);
    const cue = before.find((b) => b.id === 'cue')!;
    Object.assign(cue, { pos: ai.place, state: 'stationary' });
    // The game raises the butt over balls in the way, as the AI did when it chose the shot.
    const played = { ...ai.shot, elevation: cueClearElevation(R.table, before, ai.shot) };
    const result = simulate(R.table, before, played, { sampleRate: 0, maxTime: 40 });
    return R.judge(f.state, ai.decl, before, result, R.defaults);
  };

  it('opens with a legal shot off the red from the D', async () => {
    // The opening has no easy score with the tight snooker-table pockets, but it never fouls.
    expect((await billiards()).points![1]).toBe(0);
  });

  it('scores from hand when the red is over a middle pocket', async () => {
    const j = await billiards((balls) => {
      const red = balls.find((b) => b.id === 'red')!;
      red.pos = { x: -0.5, y: 0.6 };
    });
    expect(j.points![0]).toBeGreaterThan(0);
  });
});

describe('AI in Free pyramid', () => {
  it('strikes whichever ball gives the pot, not just the coloured one', () => {
    const t = RUSSIAN_PYRAMID.table;
    const R = t.balls.object.radius;
    const hl = t.playfield.length / 2;
    const hw = t.playfield.width / 2;
    // The coloured ball is tucked away on the bottom cushion; a white ball sits straight behind
    // another, lined up on the top-right corner.
    const pk = t.pockets.find((p) => p.id === 'top-right')!;
    const along = (d: number) => ({ x: pk.position.x - pk.axis.x * d, y: pk.position.y - pk.axis.y * d });
    const balls = [
      makeBall('pcue', t.balls.cue, { x: -hl + 0.3, y: -hw + R + 0.001 }),
      makeBall('p1', t.balls.object, along(0.5)),
      makeBall('p2', t.balls.object, along(0.9)),
    ];
    const f = RUSSIAN_PYRAMID.newFrame(RUSSIAN_PYRAMID.defaults, new Rng(1), 1);
    const state = { ...f.state, opening: false, inHand: false };
    const turn = RUSSIAN_PYRAMID.decide(state, '', balls, RUSSIAN_PYRAMID.defaults).turn;
    expect(turn.cueBallChoices).toHaveLength(3);
    const ai = chooseShot({
      ruleset: RUSSIAN_PYRAMID as Ruleset<unknown, unknown>,
      options: RUSSIAN_PYRAMID.defaults,
      state,
      turn,
      balls,
      me: 1,
      level: 5,
      seed: 3,
      budgetMs: 600,
      perfect: true,
    });
    expect(ai.shot.ball).not.toBe('pcue');
    const r = simulate(t, balls, ai.shot, { sampleRate: 0 });
    expect(r.events.some((e) => e.type === 'pocket')).toBe(true);
  });
});

describe('AI shot difficulty', () => {
  it('takes a straightforward pot rather than a cut down the rail', () => {
    const T = STRAIGHT_POOL.table;
    const hw = T.playfield.width / 2;
    const r = T.balls.object.radius;
    const balls = [
      makeBall('cue', T.balls.cue, { x: 0.3, y: -0.1 }),
      // Frozen to the top rail, a cut down it into the corner…
      makeBall('3', T.balls.object, { x: 0.75, y: hw - r - 0.003 }),
      // …or plain pots on the 5 and the 9.
      makeBall('5', T.balls.object, { x: -0.6, y: -0.25 }),
      makeBall('9', T.balls.object, { x: -0.9, y: 0.4 }),
    ];
    const f = STRAIGHT_POOL.newFrame(STRAIGHT_POOL.defaults, new Rng(1), 0);
    for (const level of [3, 7])
      for (const seed of [1, 2]) {
        const ai = chooseShot({
          ruleset: STRAIGHT_POOL as Ruleset<unknown, unknown>,
          options: STRAIGHT_POOL.defaults,
          state: { ...f.state, opening: false, inHand: false },
          turn: { ...f.turn, ballInHand: 'none', isBreak: false, player: 0 },
          balls,
          me: 0,
          level,
          seed,
          budgetMs: 1500,
          now: () => 0,
        });
        expect(ai.label).toMatch(/^pot the (5|9)/);
      }
  });

  it('keeps errors within bounds and makes hard shots less accurate', () => {
    const sk = skill(4);
    const base = { ball: 'cue', aim: 0, elevation: 0, tip: { a: 0, b: 0 }, speed: 3 };
    const spread = (difficulty: number) => {
      const rng = new Rng(7);
      let worst = 0;
      let sq = 0;
      for (let i = 0; i < 2000; i++) {
        const e = (withErrors(base, sk, rng, difficulty).aim * 180) / Math.PI;
        worst = Math.max(worst, Math.abs(e));
        sq += e * e;
      }
      return { worst, sd: Math.sqrt(sq / 2000) };
    };
    const easy = spread(0.8);
    const hard = spread(1.6);
    expect(easy.worst).toBeLessThanOrEqual(2.2 * sk.aimSigma * 0.8 + 1e-9);
    expect(hard.sd).toBeGreaterThan(1.8 * easy.sd);
  });
});

describe('AI needing snookers', () => {
  it('lays a snooker on the colour on rather than an ordinary safety', () => {
    const f = SNOOKER.newFrame(SNOOKER.defaults, new Rng(1), 1);
    const hw = SNOOKER.table.playfield.width / 2;
    const r = SNOOKER.table.balls.object.radius;
    // The colours, the yellow tight on the side cushion, 33 behind with 27 left: two snookers needed.
    const balls = f.balls
      .filter((b) => !b.id.startsWith('red'))
      .map((b) =>
        b.id === 'cue'
          ? { ...b, pos: { x: 0.6, y: -0.3 } }
          : b.id === 'yellow'
            ? { ...b, pos: { x: 0.45, y: hw - r - 0.002 } }
            : b,
      );
    const state: SnookerState = {
      ...(f.state as SnookerState),
      shooter: 1,
      scores: [57, 24],
      break: 0,
      on: 'yellow' as SnookerState['on'],
      ballInHand: 'none',
    };
    let hidden = 0;
    for (const seed of [1, 2, 3]) {
      const ai = chooseShot({
        ruleset: SNOOKER as Ruleset<unknown, unknown>,
        options: SNOOKER.defaults,
        state,
        turn: { ...f.turn, player: 1, ballInHand: 'none', targets: ['yellow'], isBreak: false },
        balls,
        me: 1,
        level: 6,
        seed,
        budgetMs: 1500,
        now: () => 0,
      });
      const after = simulate(SNOOKER.table, balls, ai.intended, { sampleRate: 0 }).final;
      if (hiddenFraction(after, 'cue', ['yellow']) >= 0.5) hidden++;
    }
    expect(hidden).toBeGreaterThanOrEqual(2);
  });
});

describe('AI safe breaks', () => {
  it(
    'opens straight pool with a legal safe break that leaves the cue ball up the head end',
    { timeout: 60000 },
    () => {
      const R = STRAIGHT_POOL as Ruleset<unknown, unknown>;
      for (const seed of [1, 2]) {
        const { balls, state, turn } = R.newFrame(R.defaults, new Rng(seed), 0);
        const ai = chooseShot({
          ruleset: R,
          options: R.defaults,
          state,
          turn,
          balls,
          me: 0,
          level: 6,
          seed,
          now: () => 0,
        });
        expect(ai.label).toBe('break off');
        const before = balls.map((b) => (b.id === 'cue' ? { ...b, pos: ai.place! } : b));
        const r = simulate(R.table, before, ai.intended, { sampleRate: 0 });
        const j = R.judge(state, ai.decl, before, r, R.defaults);
        expect(j.fouls).toEqual([]);
        expect(j.balls.find((b) => b.id === 'cue')!.pos.x).toBeLessThan(headStringX(R.table));
      }
    },
  );
});
