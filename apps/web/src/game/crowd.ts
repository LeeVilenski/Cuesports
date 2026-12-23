import type { BallState, PhysicsEvent } from '@cuesports/physics';
import { offCushion, type Spot } from './feats';

/**
 * What the crowd makes of a shot. Hard pots, doubles, plants and frame balls get a hand as the ball
 * drops, a big ball that rattles gets a gasp, and winning a frame or a match brings people to their
 * feet. An easy pot gets nothing: a crowd that claps everything means nothing.
 */

export interface Reaction {
  /** When, in seconds: into the shot, or from now. */
  t: number;
  /** Shares of the crowd, 0 … 1: clapping, on their feet, and starting out of their seats at a near miss. */
  clap: number;
  rise: number;
  gasp: number;
  /** How long it is kept up, seconds. */
  hold: number;
}

export interface CrowdShot {
  before: readonly BallState[];
  events: readonly PhysicsEvent[];
  /** The ball struck by the cue. */
  cue: string;
  /** The balls on: another hit first is a foul. Empty: any, or not known (a replay). */
  targets: readonly string[];
  isBreak: boolean;
  /** How much rides on it, 0 … 1 (pressure.ts). */
  stakes: number;
  pockets: readonly Spot[];
  /** Length of the table, metres. */
  length: number;
  /** Going in off is a score, not a foul (billiards and its cousins). */
  inOffs: boolean;
}

/** Less than this and the crowd sits still. */
const WORTH_A_HAND = 0.4;

/**
 * How hard a pot was, 0 … 1: how finely the cue ball had to be aimed, from both distances and the
 * cut; at least 0.7 for one played off a cushion or another ball.
 */
export function potDifficulty(s: CrowdShot, ball: string, pocket: Spot): number {
  const spot = (id: string) => s.before.find((b) => b.id === id && b.state !== 'pocketed');
  const cue = spot(s.cue);
  const from = spot(ball);
  if (!cue || !from) return 0;
  const hit = s.events.find((e) => e.type === 'ball' && (e.a === ball || e.b === ball));
  if (hit?.type !== 'ball') return 0;
  const drop = s.events.find((e) => e.type === 'pocket' && e.ball === ball)?.t ?? Infinity;
  const start = { id: ball, ...from.pos };
  const indirect =
    (hit.a !== s.cue && hit.b !== s.cue) ||
    s.events.some(
      (e) =>
        e.type === 'cushion' &&
        e.ball === ball &&
        e.t > hit.t &&
        e.t < drop &&
        offCushion(e, from.radius, pocket, [start], 2),
    );
  const ax = from.pos.x - cue.pos.x;
  const ay = from.pos.y - cue.pos.y;
  const bx = pocket.x - from.pos.x;
  const by = pocket.y - from.pos.y;
  const a = Math.hypot(ax, ay);
  const b = Math.hypot(bx, by);
  const cos = Math.max(0.25, (ax * bx + ay * by) / Math.max(1e-6, a * b));
  // Half a table to the ball and half to the pocket, straight, comes to 0.25.
  const fine = (a * b) / (cos * s.length * s.length);
  const direct = Math.min(1, Math.max(0, (fine - 0.03) / 0.22));
  return indirect ? Math.max(0.7, direct) : direct;
}

/** What the crowd does during a shot, in time order. */
export function shotReactions(s: CrowdShot): Reaction[] {
  if (s.isBreak) return [];
  const first = s.events.find((e) => e.type === 'ball' && (e.a === s.cue || e.b === s.cue));
  const hit = first?.type === 'ball' ? (first.a === s.cue ? first.b : first.a) : null;
  const down = s.events.filter((e) => e.type === 'pocket');
  const foul =
    hit === null ||
    (s.targets.length > 0 && !s.targets.includes(hit)) ||
    s.events.some((e) => e.type === 'off-table') ||
    (!s.inOffs && down.some((e) => e.ball === s.cue));
  const potted = down.filter((e) => e.ball !== s.cue);
  if (!foul && potted.length) {
    // One hand for the shot, as its best ball drops.
    let best: Reaction | null = null;
    for (const e of potted) {
      const pocket = s.pockets.find((p) => p.id === e.pocket);
      if (!pocket) continue;
      const worth = 0.8 * potDifficulty(s, e.ball, pocket) + 0.5 * s.stakes;
      if (worth < WORTH_A_HAND || (best && worth <= best.clap)) continue;
      const clap = Math.min(1, worth);
      best = { t: e.t + 0.25, clap, rise: Math.max(0, clap - 0.8), gasp: 0, hold: 1 + 1.6 * clap };
    }
    return best ? [best] : [];
  }
  // Nothing went in. A ball that mattered, or a long one, caught in the jaws: so close.
  if (potted.length || hit === null) return [];
  const jaw = s.events.find((e) => e.type === 'cushion' && e.kind === 'jaw' && e.ball === hit);
  const pocket = jaw?.type === 'cushion' ? s.pockets.find((p) => p.id === jaw.pocket) : undefined;
  if (!jaw || !pocket) return [];
  const gasp = Math.min(1, 0.6 * potDifficulty(s, hit, pocket) + 0.7 * s.stakes);
  return gasp < WORTH_A_HAND ? [] : [{ t: jaw.t + 0.1, clap: 0, rise: 0, gasp, hold: 0.25 }];
}

/** Breaks that get a hand on the way: at each, everyone who saw it start. */
const MILESTONES = [50, 100];

/** The crowd once the balls have stopped: a frame or match won, or a break reaching 50 or 100. */
export function endReaction(o: {
  frameWon: boolean;
  matchWon: boolean;
  /** It ended on a foul (or was given up): the winner gets a hand, not an ovation. */
  foul: boolean;
  /** The break before and after the shot, in games with breaks. */
  run?: readonly [number, number];
}): Reaction | null {
  if (o.frameWon) {
    if (o.foul) return { t: 0.3, clap: 0.6, rise: 0, gasp: 0, hold: 2 };
    return o.matchWon
      ? { t: 0, clap: 1, rise: 1, gasp: 0, hold: 7 }
      : { t: 0, clap: 0.95, rise: 0.25, gasp: 0, hold: 3.5 };
  }
  if (o.run) {
    const [a, b] = o.run;
    const at = MILESTONES.filter((m) => a < m && b >= m).at(-1);
    if (at) return { t: 0, clap: 0.95, rise: at >= 100 ? 0.8 : 0.1, gasp: 0, hold: at >= 100 ? 5 : 3 };
  }
  return null;
}

export type CrowdPose = Pick<Reaction, 'clap' | 'rise' | 'gasp'>;

/** Seconds a reaction takes to build and to die away. */
const BUILD = 0.5;
const FADE = 1.6;

/** The crowd between reactions: each builds, is kept up, and dies away; the strongest one shows. */
export class Crowd {
  readonly pose: CrowdPose = { clap: 0, rise: 0, gasp: 0 };
  /** Seconds, for the clapping hands. */
  time = 0;
  private going: { r: Reaction; age: number }[] = [];

  react(r: Reaction): void {
    this.going.push({ r, age: -r.t });
  }

  clear(): void {
    this.going = [];
  }

  /** Moves on by dt. True while the crowd has to be redrawn, the last time as it falls still. */
  update(dt: number): boolean {
    const { pose } = this;
    const moving = pose.clap + pose.rise + pose.gasp > 0;
    if (!this.going.length && !moving) return false;
    this.time = moving ? this.time + dt : 0;
    pose.clap = pose.rise = pose.gasp = 0;
    this.going = this.going.filter((g) => {
      g.age += dt;
      const { r, age } = g;
      if (age < 0) return true;
      // A gasp comes and goes in a moment.
      const quick = r.gasp ? 0.35 : 1;
      const left = (BUILD * quick + r.hold + FADE * quick - age) / (FADE * quick);
      if (left <= 0) return false;
      const k = Math.min(1, age / (BUILD * quick), left);
      pose.clap = Math.max(pose.clap, r.clap * k);
      pose.rise = Math.max(pose.rise, r.rise * k);
      pose.gasp = Math.max(pose.gasp, r.gasp * k);
      return true;
    });
    return moving || pose.clap + pose.rise + pose.gasp > 0;
  }
}
