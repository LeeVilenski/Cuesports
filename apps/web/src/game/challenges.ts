import type { ShotResult } from '@cuesports/physics';
import { AMERICAN_POOL_9FT, Rng, SNOOKER_12FT, type TableSpec, type Vec2 } from '@cuesports/shared';
import { offCushion } from './feats';
import { firstContact, type BallAt } from './record';

/**
 * Challenges: hand-made positions with an objective and star thresholds (the plan's
 * ChallengeSpec). Three kinds:
 *
 * - pot: pot `ball` (as a bank off a cushion, or a combination off `via`, if asked). One shot an
 *   attempt; stars for how few attempts it took.
 * - position: pot `ball` and stop the cue ball inside the target ring; stars for how close.
 * - clear: pot every object ball, playing on from where they stop; stars for how few shots.
 * - safety: hit `ball` first, pot nothing, and bring the cue ball back behind a line across the
 *   table (the baulk line); stars for how close to the bottom cushion it stops.
 *
 * Scratching (or fouling the cue ball off) always ends the attempt.
 */

export type ChallengeKind = 'pot' | 'position' | 'clear' | 'safety';

export interface ChallengeSpec {
  id: string;
  title: string;
  /** What to do, in one line. */
  goal: string;
  /** GameDef id of the table: 'nine-ball' (9ft pool) or 'snooker'. */
  table: 'nine-ball' | 'snooker';
  /** Starting layout; the cue ball is 'cue'. */
  balls: BallAt[];
  kind: ChallengeKind;
  /** pot / position: the ball to pot. safety: the ball to hit first. */
  ball?: string;
  /** pot / position: the pocket it has to go in (any, if not given). */
  pocket?: string;
  /** pot: it must reach a cushion before it drops. */
  bank?: boolean;
  /** pot: the cue ball must hit this ball first (a combination). */
  via?: string;
  /** position: where the cue ball should stop, and the ring radii for 3, 2 and 1 stars (metres). */
  target?: { x: number; y: number; r: [number, number, number] };
  /** pot / position: attempts allowed. clear: shots allowed. */
  limit: number;
  /** clear: most shots for 3 and 2 stars (1 star is anything within `limit`). */
  shots?: [number, number];
  /**
   * safety: the cue ball has to finish behind the line x = `x` (towards the bottom cushion, −x);
   * 3 and 2 stars within `r` metres of that cushion, 1 star anywhere behind the line.
   */
  behind?: { x: number; r: [number, number] };
  /** Played as pressure shots (0–1): in career training, Composure sets your guide. */
  pressure?: { level: number; kind: string };
}

const POOL = AMERICAN_POOL_9FT;
const R = POOL.balls.object.radius;
const SNOOKER = SNOOKER_12FT;
/** The snooker baulk line (its marking). */
const BAULK_X = (() => {
  const m = SNOOKER.markings.find((x) => x.type === 'line' && x.id === 'baulk');
  return m && m.type === 'line' ? m.a.x : -SNOOKER.playfield.length / 2 + 0.737;
})();
/** A ball's centre when it rests against a cushion (just off the nose, so it isn't touching). */
const tight = (half: number, r: number): number => half - r - 0.0005;

const pocketAt = (table: TableSpec, id: string): Vec2 => {
  const p = table.pockets.find((x) => x.id === id)!;
  return { ...p.position };
};
const unit = (a: Vec2, b: Vec2): Vec2 => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};
const along = (p: Vec2, d: Vec2, t: number): Vec2 => ({ x: p.x + d.x * t, y: p.y + d.y * t });
const rot = (d: Vec2, deg: number): Vec2 => {
  const a = (deg * Math.PI) / 180;
  return { x: d.x * Math.cos(a) - d.y * Math.sin(a), y: d.x * Math.sin(a) + d.y * Math.cos(a) };
};
const at = (id: string, p: Vec2): BallAt => [id, p.x, p.y];

/** The 1 on a straight line between the cue ball and the top-right corner. */
function straight(): BallAt[] {
  const cue = { x: -0.5, y: -0.25 };
  const d = unit(cue, pocketAt(POOL, 'top-right'));
  return [at('cue', cue), at('1', along(cue, d, 0.95))];
}

/** The cue ball at (x, y) and the 1 `dist` along the line from it to the top-right corner. */
function lineToCorner(x: number, y: number, dist: number): BallAt[] {
  const cue = { x, y };
  return [at('cue', cue), at('1', along(cue, unit(cue, pocketAt(POOL, 'top-right')), dist))];
}

/** A point `t` along the same line (negative: behind the cue ball's start). */
function ringOnLine(x: number, y: number, t: number): Vec2 {
  const cue = { x, y };
  return along(cue, unit(cue, pocketAt(POOL, 'top-right')), t);
}

/** Where a firm screw shot brings the cue ball back to, along the line (measured in the physics). */
const SCREW_BACK_STOP = -0.3;

/** A cut of `deg` degrees into `pocket`, the cue ball `dist` back from the object ball. */
function cut(ball: Vec2, pocket: string, deg: number, dist: number, table = POOL, id = '1'): BallAt[] {
  const toPocket = unit(ball, pocketAt(table, pocket));
  const r = table.balls.object.radius;
  const ghost = along(ball, toPocket, -2 * r);
  const back = rot({ x: -toPocket.x, y: -toPocket.y }, deg);
  return [at('cue', along(ghost, back, dist)), at(id, ball)];
}

/** Ball 2 just short of the corner, the 1 lined up behind it, the cue ball at a slight angle. */
function combination(): BallAt[] {
  const pocket = pocketAt(POOL, 'top-right');
  const two = { x: 0.85, y: 0.3 };
  const d = unit(two, pocket);
  const ghost2 = along(two, d, -2 * R);
  const one = along(ghost2, d, -0.18);
  const d1 = unit(one, ghost2);
  const ghost1 = along(one, d1, -2 * R);
  const cue = along(ghost1, rot({ x: -d1.x, y: -d1.y }, 8), 0.6);
  return [at('cue', cue), at('1', one), at('2', two)];
}

export const CHALLENGES: ChallengeSpec[] = [
  {
    id: 'straight-in',
    title: 'Straight in',
    goal: 'Pot the 1 in the top corner.',
    table: 'nine-ball',
    balls: straight(),
    kind: 'pot',
    ball: '1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'thin-cut',
    title: 'The cut',
    goal: 'Cut the 1 into the top corner.',
    table: 'nine-ball',
    balls: cut({ x: 0.75, y: 0.35 }, 'top-right', 35, 0.7),
    kind: 'pot',
    ball: '1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'stop-shot',
    title: 'Stop shot',
    goal: 'Pot the 1 in the top corner and stop the cue ball dead, in the ring.',
    table: 'nine-ball',
    balls: lineToCorner(-0.1, -0.3, 0.55),
    kind: 'position',
    ball: '1',
    target: { ...ringOnLine(-0.1, -0.3, 0.55 - 2 * R), r: [0.05, 0.1, 0.18] },
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'screw-back',
    title: 'Screw back',
    goal: 'Pot the 1 in the top corner and draw the cue ball back into the ring.',
    table: 'nine-ball',
    balls: lineToCorner(-0.1, -0.3, 0.55),
    kind: 'position',
    ball: '1',
    target: { ...ringOnLine(-0.1, -0.3, SCREW_BACK_STOP), r: [0.1, 0.18, 0.28] },
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'bank',
    title: 'Bank shot',
    goal: 'Bank the 1 off a cushion and into a pocket.',
    table: 'nine-ball',
    balls: [
      ['cue', -0.35, 0.15],
      ['1', 0.15, 0.42],
    ],
    kind: 'pot',
    ball: '1',
    bank: true,
    limit: 3,
  },
  {
    id: 'combination',
    title: 'Combination',
    goal: 'Hit the 1 first and pot the 2 with it in the top corner.',
    table: 'nine-ball',
    balls: combination(),
    kind: 'pot',
    ball: '2',
    via: '1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'three-balls',
    title: 'Three in a row',
    goal: 'Pot all three balls. Fewer shots, more stars.',
    table: 'nine-ball',
    balls: [
      ['cue', -0.6, 0],
      ['1', 0.95, 0.45],
      ['2', 0.95, -0.45],
      ['3', 0, 0.5],
    ],
    kind: 'clear',
    limit: 6,
    shots: [3, 4],
  },
  {
    id: 'long-red',
    title: 'Long red',
    goal: 'Pot the red in the top corner, the length of a snooker table.',
    table: 'snooker',
    balls: (() => {
      const cue = { x: -1.15, y: -0.45 };
      const d = unit(cue, pocketAt(SNOOKER_12FT, 'top-right'));
      return [at('cue', cue), at('red1', along(cue, d, 2.3))];
    })(),
    kind: 'pot',
    ball: 'red1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'fine-cut',
    title: 'The fine cut',
    goal: 'A thin one: cut the 1 into the top corner.',
    table: 'nine-ball',
    balls: cut({ x: 0.5, y: 0.35 }, 'top-right', 65, 0.85),
    kind: 'pot',
    ball: '1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'rail-cut',
    title: 'Off the cushion',
    goal: 'The cue ball is tight on the cushion: cut the 1 into the top corner.',
    table: 'nine-ball',
    balls: [
      ['cue', -1.0, tight(POOL.playfield.width / 2, POOL.balls.cue.radius)],
      ['1', 0.45, 0.3],
    ],
    kind: 'pot',
    ball: '1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'baulk-safety',
    title: 'Safety from baulk',
    goal: 'Cue ball tight on the baulk cushion: hit the red, pot nothing, and bring the cue ball back behind the baulk line.',
    table: 'snooker',
    balls: [
      ['cue', -tight(SNOOKER.playfield.length / 2, SNOOKER.balls.cue.radius), -0.25],
      ['red1', 0.9, 0.3],
    ],
    kind: 'safety',
    ball: 'red1',
    behind: { x: BAULK_X, r: [0.08, 0.25] },
    limit: 3,
  },
  {
    id: 'rest-cut',
    title: 'On the rest',
    goal: 'Out of reach in the middle of the table: cut the red into the top corner on the rest.',
    table: 'snooker',
    balls: [
      ['cue', -0.1, 0.05],
      ['red1', 1.25, 0.5],
    ],
    kind: 'pot',
    ball: 'red1',
    pocket: 'top-right',
    limit: 3,
  },
  {
    id: 'pressure-run',
    title: 'Close it out',
    goal: 'The match on the last three balls: pot them all. Every shot is a pressure shot.',
    table: 'nine-ball',
    balls: [
      ['cue', -0.55, -0.1],
      ['7', 0.9, -0.42],
      ['8', 0.35, 0.45],
      ['9', -0.85, 0.45],
    ],
    kind: 'clear',
    limit: 4,
    shots: [3, 4],
    pressure: { level: 0.6, kind: 'Closing out the rack' },
  },
];

// ---------------------------------------------------------------------------------------------
// Training: the same drills, a different layout each week, and harder as you get better

/** Every ball on the cloth and clear of the others (a layout worth playing). */
function playable(spec: ChallengeSpec): boolean {
  const t = spec.table === 'snooker' ? SNOOKER : POOL;
  const r = t.balls.object.radius;
  const hl = t.playfield.length / 2 - r;
  const hw = t.playfield.width / 2 - r;
  const b = spec.balls.flatMap((x) => (x.length === 3 ? [x] : []));
  for (let i = 0; i < b.length; i++) {
    const [, x, y] = b[i]!;
    if (Math.abs(x) > hl + 1e-4 || Math.abs(y) > hw + 1e-4) return false;
    for (let j = 0; j < i; j++) if (Math.hypot(x - b[j]![1], y - b[j]![2]) < 2 * r + 0.01) return false;
  }
  return true;
}

/** The same drill on the other side of the table: top and bottom swapped. */
function mirrored(spec: ChallengeSpec): ChallengeSpec {
  const flip = (id: string) =>
    id.startsWith('top-') ? `bottom-${id.slice(4)}` : id.startsWith('bottom-') ? `top-${id.slice(7)}` : id;
  const out: ChallengeSpec = {
    ...spec,
    goal: spec.goal.replace(/\btop corner\b/g, 'bottom corner'),
    balls: spec.balls.map((b): BallAt => (b.length === 3 ? [b[0], b[1], -b[2]] : b)),
  };
  if (spec.pocket) out.pocket = flip(spec.pocket);
  if (spec.target) out.target = { ...spec.target, y: -spec.target.y };
  return out;
}

const shrink = <T extends number[]>(r: T, k: number): T => r.map((v) => v * k) as T;

/**
 * A training drill for this week: the drill's layout moved about (and sometimes mirrored), and
 * tougher with `skill` (0 a beginner, 1 the best there is) in the attributes it trains: a thinner
 * cut, a longer pot, a smaller ring, fewer shots. The same `seed` gives the same layout, so every
 * attempt in a session is the same shot.
 */
export function trainingDrill(id: string, seed: number, skill: number): ChallengeSpec | undefined {
  const base = CHALLENGES.find((c) => c.id === id);
  if (!base) return undefined;
  const k = Math.max(0, Math.min(1, skill));
  for (let tries = 0; tries < 40; tries++) {
    const rng = new Rng(seed * 7919 + tries);
    const spec = varied(base, rng, k);
    if (playable(spec)) return rng.next() < 0.5 ? mirrored(spec) : spec;
  }
  return base;
}

/** This week's version of a career training drill, for a player with these ratings. */
export function weeklyDrill(
  t: { id: string; attrs: readonly string[] },
  career: { seed: number; season: number; week: number; player: { ratings: Record<string, number> } },
): ChallengeSpec | undefined {
  const skill = t.attrs.reduce((a, x) => a + (career.player.ratings[x] ?? 0), 0) / t.attrs.length / 90;
  return trainingDrill(t.id, career.seed + career.season * 61 + career.week, skill);
}

function jitter(balls: BallAt[], rng: Rng, by: number): BallAt[] {
  return balls.map((b): BallAt =>
    b.length === 3 ? [b[0], b[1] + rng.range(-by, by), b[2] + rng.range(-by, by)] : b,
  );
}

function varied(base: ChallengeSpec, rng: Rng, k: number): ChallengeSpec {
  const spec: ChallengeSpec = { ...base };
  switch (base.id) {
    case 'fine-cut':
      spec.balls = cut(
        { x: rng.range(0.2, 0.7), y: rng.range(0.15, 0.4) },
        'top-right',
        rng.range(63, 68) + 8 * k,
        rng.range(0.75, 1.1),
      );
      break;
    case 'combination': {
      const pocket = pocketAt(POOL, 'top-right');
      const two = { x: rng.range(0.7, 0.92), y: rng.range(0.18, 0.38) };
      const d = unit(two, pocket);
      const one = along(along(two, d, -2 * R), d, -rng.range(0.15, 0.3 + 0.15 * k));
      const d1 = unit(one, along(two, d, -2 * R));
      const ghost1 = along(one, d1, -2 * R);
      const side = rng.next() < 0.5 ? -1 : 1;
      const cue = along(
        ghost1,
        rot({ x: -d1.x, y: -d1.y }, side * rng.range(6, 10 + 10 * k)),
        rng.range(0.5, 0.9),
      );
      spec.balls = [at('cue', cue), at('1', one), at('2', two)];
      break;
    }
    case 'long-red':
      spec.balls = cut(
        { x: rng.range(0.9, 1.35), y: rng.range(0.25, 0.65) },
        'top-right',
        rng.range(0, 6 + 14 * k),
        rng.range(2.1, 2.5),
        SNOOKER,
        'red1',
      );
      break;
    case 'stop-shot':
    case 'screw-back': {
      const x = rng.range(-0.4, 0.15);
      const y = rng.range(-0.42, -0.15);
      const screw = base.id === 'screw-back';
      const dist = screw ? rng.range(0.45, 0.58) : rng.range(0.45, 0.7);
      spec.balls = lineToCorner(x, y, dist);
      // How far a firm screw comes back drops with the distance to the object ball.
      const stop = screw ? SCREW_BACK_STOP * rng.range(0.8, 1.1) : dist - 2 * R;
      spec.target = { ...ringOnLine(x, y, stop), r: shrink(base.target!.r, 1 - (screw ? 0.25 : 0.35) * k) };
      break;
    }
    case 'three-balls':
      spec.balls = jitter(base.balls, rng, 0.12);
      spec.limit = k > 0.5 ? 5 : 6;
      break;
    case 'rail-cut':
      spec.balls = [
        ['cue', rng.range(-1.1, -0.65), tight(POOL.playfield.width / 2, POOL.balls.cue.radius)],
        ['1', rng.range(0.3, 0.65), rng.range(0.18, 0.34 - 0.1 * k)],
      ];
      break;
    case 'baulk-safety':
      spec.balls = [
        ['cue', -tight(SNOOKER.playfield.length / 2, SNOOKER.balls.cue.radius), rng.range(-0.45, 0.45)],
        ['red1', rng.range(0.6, 1.3), rng.range(-0.55, 0.55)],
      ];
      spec.behind = { ...base.behind!, r: shrink(base.behind!.r, 1 - 0.35 * k) };
      break;
    case 'rest-cut':
      spec.balls = [
        ['cue', rng.range(-0.25, 0.05), rng.range(-0.06, 0.08)],
        ['red1', rng.range(1.05, 1.4), rng.range(0.3, 0.62)],
      ];
      break;
    case 'pressure-run':
      spec.balls = jitter(base.balls, rng, 0.12);
      spec.pressure = { ...base.pressure!, level: 0.6 + 0.3 * k };
      spec.shots = k > 0.5 ? [3, 3] : base.shots!;
      break;
    default:
      spec.balls = jitter(base.balls, rng, 0.08);
  }
  // A tad harder for everyone than the free-play version: one attempt fewer once you're decent.
  if (spec.kind !== 'clear' && k > 0.4) spec.limit = Math.max(2, base.limit - 1);
  return spec;
}

// ---------------------------------------------------------------------------------------------
// Playing one

export interface ChallengeRun {
  /** Attempts started (pot, position) and shots played (clear). */
  attempt: number;
  shots: number;
}

export type Verdict =
  | { status: 'continue'; message: string }
  /** The attempt failed but there are more: the table is set up again. */
  | { status: 'retry'; message: string }
  | { status: 'won'; stars: 1 | 2 | 3; message: string }
  | { status: 'failed'; message: string };

const potted = (result: ShotResult): string[] =>
  result.events.flatMap((e) => (e.type === 'pocket' ? [e.ball] : []));

/** Whether `ball` was played off a cushion (feats.ts: not one by its pocket or one it sat on). */
function banked(spec: ChallengeSpec, result: ShotResult, ball: string): boolean {
  const t = spec.table === 'snooker' ? SNOOKER : POOL;
  const into = result.events.find((e) => e.type === 'pocket' && e.ball === ball);
  if (into?.type !== 'pocket') return false;
  const p = t.pockets.find((x) => x.id === into.pocket);
  const pocket = p ? { id: p.id, ...p.position } : undefined;
  const start = spec.balls.find(([id]) => id === ball);
  const from = start ? { id: ball, x: start[1] as number, y: start[2] as number } : null;
  const hit = result.events.find((e) => e.type === 'ball' && (e.a === ball || e.b === ball))?.t ?? 0;
  return result.events.some(
    (e) =>
      e.type === 'cushion' &&
      e.ball === ball &&
      e.t > hit &&
      e.t < into.t &&
      offCushion(e, t.balls.object.radius, pocket, [from], 2),
  );
}

const starsFor = (value: number, limits: readonly number[]): 0 | 1 | 2 | 3 =>
  value <= limits[0]! ? 3 : value <= limits[1]! ? 2 : value <= limits[2]! ? 1 : 0;

/** Judges one shot of a challenge. `run` is updated: the shot (and a new attempt) are counted. */
export function judgeChallenge(spec: ChallengeSpec, run: ChallengeRun, result: ShotResult): Verdict {
  run.shots++;
  const down = potted(result);
  const scratched =
    down.includes('cue') || result.final.some((b) => b.id === 'cue' && b.state === 'pocketed');
  const again = (why: string): Verdict => {
    if (spec.kind === 'clear' || run.attempt >= spec.limit)
      return { status: 'failed', message: `${why} Out of ${spec.kind === 'clear' ? 'shots' : 'attempts'}.` };
    run.attempt++;
    return { status: 'retry', message: `${why} Attempt ${run.attempt} of ${spec.limit}.` };
  };
  if (scratched)
    return spec.kind === 'clear'
      ? { status: 'failed', message: 'Scratch: the cue ball went in.' }
      : again('Scratch.');

  if (spec.kind === 'clear') {
    const left = result.final.filter((b) => b.id !== 'cue' && b.state !== 'pocketed').length;
    if (left === 0) {
      const [three, two] = spec.shots ?? [spec.limit, spec.limit];
      const stars = run.shots <= three ? 3 : run.shots <= two ? 2 : 1;
      return { status: 'won', stars, message: `Cleared in ${run.shots} shot${run.shots === 1 ? '' : 's'}.` };
    }
    if (run.shots >= spec.limit) return { status: 'failed', message: `Out of shots: ${left} left.` };
    return { status: 'continue', message: `${left} to go · shot ${run.shots + 1} of ${spec.limit}.` };
  }

  const ball = spec.ball!;
  const name = ball.replace(/\d+$/, '');
  if (spec.kind === 'safety') {
    if (firstContact(result, 'cue') !== ball) return again(`Hit the ${name} first.`);
    if (down.length) return again('Nothing goes in on a safety.');
    const cue = result.final.find((b) => b.id === 'cue')!;
    const b = spec.behind!;
    if (cue.pos.x >= b.x) return again('The cue ball has to come back behind the line.');
    const t = spec.table === 'snooker' ? SNOOKER : POOL;
    const off = Math.max(0, cue.pos.x + t.playfield.length / 2 - cue.radius);
    const stars = off <= b.r[0] ? 3 : off <= b.r[1] ? 2 : 1;
    return { status: 'won', stars, message: `${Math.round(off * 100)}cm off the cushion.` };
  }
  if (!down.includes(ball)) return again(`Missed the ${name}.`);
  if (spec.pocket) {
    const into = result.events.find((e) => e.type === 'pocket' && e.ball === ball);
    if (into?.type === 'pocket' && into.pocket !== spec.pocket) return again('Wrong pocket.');
  }
  if (spec.via && firstContact(result, 'cue') !== spec.via) return again(`Hit the ${spec.via} first.`);
  if (spec.bank && !banked(spec, result, ball)) return again('It has to come off a cushion.');

  if (spec.kind === 'pot') {
    const stars = (4 - Math.min(3, run.attempt)) as 1 | 2 | 3;
    return {
      status: 'won',
      stars,
      message: run.attempt === 1 ? 'First time!' : `Done on attempt ${run.attempt}.`,
    };
  }
  const cue = result.final.find((b) => b.id === 'cue')!;
  const t = spec.target!;
  const miss = Math.hypot(cue.pos.x - t.x, cue.pos.y - t.y);
  const stars = starsFor(miss, t.r);
  if (!stars) return again(`Potted, but ${Math.round(miss * 100)}cm from the ring.`);
  return { status: 'won', stars, message: `${Math.round(miss * 100)}cm from the centre.` };
}

export const newRun = (): ChallengeRun => ({ attempt: 1, shots: 0 });

// ---------------------------------------------------------------------------------------------
// Stars

const STARS_KEY = 'cuesports.challengeStars';

export function loadStars(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/** Keeps the best stars for a challenge; returns true if this improved on them. */
export function recordStars(id: string, stars: number): boolean {
  const all = loadStars();
  if (stars <= (all[id] ?? 0)) return false;
  all[id] = stars;
  try {
    localStorage.setItem(STARS_KEY, JSON.stringify(all));
  } catch {
    // Not kept; fine for this session.
  }
  return true;
}

export const starText = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);
