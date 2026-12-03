import type { PhysicsEvent } from '@cuesports/physics';
import type { Attr, Ratings } from './attributes';
import type { ShotRecord } from './record';

/**
 * Shots worth more than a plain pot, for career XP: escaping a snooker, a kick (the cue ball off a
 * cushion before it reaches a ball, and a legal hit), a double (a bank in pool:
 * the potted ball off a cushion first), a combination, a plant, a cannon (the cue ball off one ball
 * and into another that drops), and leaving the other player snookered.
 */

export interface Spot {
  id: string;
  x: number;
  y: number;
}

/** Is a ball centred `p` within `r` of the segment a → b (not counting the ends)? */
function nearSegment(p: Spot, a: { x: number; y: number }, b: { x: number; y: number }, r: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return false;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  if (t <= 0 || t >= 1) return false;
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < r;
}

/**
 * Snookered: the cue ball can't reach any part of any ball on in a straight line. Each target is
 * tried full-ball and at both thin edges (the cue ball's centre two radii out to either side);
 * each path must be clear of every other ball by two radii. `targets` empty (any ball) is never
 * a snooker.
 */
export function snookered(
  balls: readonly Spot[],
  cueId: string,
  targets: readonly string[],
  R: number,
): boolean {
  const cue = balls.find((b) => b.id === cueId);
  const on = balls.filter((b) => targets.includes(b.id));
  if (!cue || !on.length) return false;
  // A touch short of two radii, so balls just kissing the line don't count as in the way.
  const clear = 2 * R * 0.98;
  for (const t of on) {
    const dx = t.x - cue.x;
    const dy = t.y - cue.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-9) return false;
    const ux = dx / d;
    const uy = dy / d;
    const others = balls.filter((b) => b.id !== cue.id && b.id !== t.id);
    // Where the cue ball's centre is at contact: full ball, and grazing either side.
    // (-uy, ux) is square to the line of aim.
    const ends = [
      { x: t.x - 2 * R * ux, y: t.y - 2 * R * uy },
      { x: t.x - 2 * R * uy, y: t.y + 2 * R * ux },
      { x: t.x + 2 * R * uy, y: t.y - 2 * R * ux },
    ];
    for (const end of ends) if (!others.some((o) => nearSegment(o, cue, end, clear))) return false;
  }
  return true;
}

/**
 * The ball to point the cue at to start a shot: of the balls on, those the cue ball can hit full
 * ball in a straight line, worth the most first (snooker: the black, then the pink...), then the
 * nearest. With none in a straight line, the nearest of the most valuable.
 */
export function defaultTarget(
  balls: readonly Spot[],
  cueId: string,
  targets: readonly string[],
  R: number,
  value: (id: string) => number = () => 0,
): string | null {
  const cue = balls.find((b) => b.id === cueId);
  const on = balls.filter((b) => targets.includes(b.id));
  if (!cue || !on.length) return null;
  const clear = 2 * R * 0.98;
  const dist = (b: Spot) => Math.hypot(b.x - cue.x, b.y - cue.y);
  const full = (t: Spot): boolean => {
    const d = dist(t);
    if (d < 1e-9) return false;
    const end = { x: t.x - (2 * R * (t.x - cue.x)) / d, y: t.y - (2 * R * (t.y - cue.y)) / d };
    return !balls.some((o) => o.id !== cue.id && o.id !== t.id && nearSegment(o, cue, end, clear));
  };
  const best = (list: Spot[]) =>
    list.reduce((a, b) => {
      const dv = value(b.id) - value(a.id);
      return dv > 0 || (dv === 0 && dist(b) < dist(a)) ? b : a;
    });
  const open = on.filter(full);
  return best(open.length ? open : on).id;
}

export interface ShotContext {
  /** You were snookered before the shot. */
  snookeredBefore: boolean;
  /** The other player comes to the table snookered (and without ball in hand). */
  leftSnookered: boolean;
  /** Ball radius. */
  R: number;
  /** Where the pockets drop (for telling a real bank or kick from a ball brushing the cushion by a pocket). */
  pockets?: readonly Spot[];
  /** What a ball potted off a cushion is called: a double (snooker, English pool) or a bank (default). */
  bankWord?: 'Double' | 'Bank shot';
}

export interface Feats {
  /** In words, for the HUD: "Plant!", "Escaped the snooker". */
  names: string[];
  xp: Partial<Ratings>;
}

export type CushionHit = Extract<PhysicsEvent, { type: 'cushion' }>;

/** A cushion contact that counts as playing off the cushion: a real rebound, not a brush. */
const MIN_CUSHION_SPEED = 0.15;
/** Shallower than this into the cushion (degrees) is a ball running along it, not off it. */
const MIN_CUSHION_ANGLE = 12;
/** Within this many ball radii of a pocket, the cushion is "the pocket's own": no bank, no kick. */
const NEAR_POCKET_R = 8;

/**
 * Whether a rail contact is one you played off: hit with some pace and at a real angle (not
 * running along it), well
 * away from the pocket `pocket` (if given), and away from each of `awayFrom` (the ball's own
 * start, the ball it goes on to hit), so a ball sitting on the cushion, or a cue ball that clips
 * the cushion on the way into a ball tight on it, doesn't count.
 */
export function offCushion(
  e: CushionHit,
  R: number,
  pocket: Spot | undefined,
  awayFrom: readonly (Spot | null)[],
  awayR: number,
): boolean {
  if (e.kind !== 'rail' || e.speed < MIN_CUSHION_SPEED) return false;
  // Into the cushion at a real angle, not glancing along it.
  if (e.incoming && e.speed < e.incoming * Math.sin((MIN_CUSHION_ANGLE * Math.PI) / 180)) return false;
  if (e.x === undefined || e.y === undefined) return true;
  const p = { x: e.x, y: e.y };
  if (pocket && Math.hypot(p.x - pocket.x, p.y - pocket.y) < NEAR_POCKET_R * R) return false;
  return awayFrom.every((a) => !a || Math.hypot(p.x - a.x, p.y - a.y) > awayR * R);
}

/** The fancy parts of one of your shots, and the XP they earn on top of shotXp's. */
export function shotFeats(rec: ShotRecord, events: readonly PhysicsEvent[], ctx: ShotContext): Feats {
  const names: string[] = [];
  const xp: Partial<Ratings> = {};
  const add = (a: Attr, n: number) => (xp[a] = (xp[a] ?? 0) + n);
  if (rec.fouls.length || rec.isBreak) return { names, xp };
  const cue = rec.shot.ball;
  const at = (id: string): Spot | null => {
    const b = rec.before.find(([x]) => x === id);
    return b && b.length === 3 ? { id, x: b[1], y: b[2] } : null;
  };

  const firstBall = events.find((e) => e.type === 'ball')?.t ?? Infinity;
  const pocketOf = (id: string): Spot | undefined => {
    const into = events.find((e) => e.type === 'pocket' && e.ball === id);
    return into?.type === 'pocket' ? ctx.pockets?.find((p) => p.id === into.pocket) : undefined;
  };
  // A kick: off a cushion before the first ball, away from where the cue ball started, the ball it
  // hits, and the pocket that ball goes in.
  const first = rec.firstHit;
  const kicked =
    !!first &&
    events.some(
      (e) =>
        e.type === 'cushion' &&
        e.ball === cue &&
        e.t < firstBall &&
        offCushion(e, ctx.R, pocketOf(first), [at(cue), at(first)], 4),
    );
  if (kicked) add('cushion', 4);
  if (ctx.snookeredBefore && rec.firstHit) {
    names.push('Escaped the snooker');
    add('vision', 4);
    // Off the cushion, or bent round the ball in the way.
    add(kicked ? 'cushion' : 'spin', 8);
  } else if (kicked) {
    names.push('Kick shot!');
    // More if it potted something too.
    if (rec.potted.length) add('cushion', 4);
  }

  // How each potted ball got there: the first ball to touch it.
  let combo = false;
  let plant = false;
  let cannon = false;
  let banks = 0;
  for (const id of rec.potted) {
    const drop = events.find((e) => e.type === 'pocket' && e.ball === id)?.t ?? Infinity;
    const hit = events.find((e) => e.type === 'ball' && (e.a === id || e.b === id) && e.t < drop);
    if (!hit || hit.type !== 'ball') continue;
    // Off a cushion after it was struck, and then into the pocket: a double.
    // Off a cushion after it was struck (not one it was sitting on), and not the one by its pocket.
    // A ball that rattled in another pocket's jaws first is a fluke, not a bank.
    const into = events.find((e) => e.type === 'pocket' && e.ball === id);
    const rattled = events.some(
      (e) =>
        e.type === 'cushion' &&
        e.ball === id &&
        e.kind === 'jaw' &&
        e.t < drop &&
        into?.type === 'pocket' &&
        e.pocket !== into.pocket,
    );
    if (
      !rattled &&
      events.some(
        (e) =>
          e.type === 'cushion' &&
          e.ball === id &&
          e.t > hit.t &&
          e.t < drop &&
          offCushion(e, ctx.R, pocketOf(id), [at(id)], 2),
      )
    )
      banks++;
    const by = hit.a === id ? hit.b : hit.a;
    if (by === cue) {
      // The cue ball reached it only after another ball: a cannon (carom) into the pocket.
      if (id !== rec.firstHit) cannon = true;
      continue;
    }
    // Struck by an object ball. Touching (or nearly) before the shot: a plant; else a combination.
    const a = at(id);
    const b = at(by);
    const close = a && b ? Math.hypot(a.x - b.x, a.y - b.y) < 2 * ctx.R * 1.25 : false;
    if (close) plant = true;
    else combo = true;
  }
  if (banks) {
    names.push(`${ctx.bankWord ?? 'Bank shot'}!${banks > 1 ? ` ×${banks}` : ''}`);
    add('cushion', 5 * banks);
    add('vision', 3 * banks);
  }
  if (combo) {
    names.push('Combination!');
    add('vision', 6);
    add('cueing', 2);
  }
  if (plant) {
    names.push('Plant!');
    add('vision', 5);
    add('touch', 3);
  }
  if (cannon) {
    names.push('Cannon!');
    add('vision', 4);
    add('touch', 4);
  }

  if (ctx.leftSnookered) {
    names.push('Left them snookered');
    add('touch', 8);
    add('vision', 3);
    add('position', 6);
  }
  return { names, xp };
}
