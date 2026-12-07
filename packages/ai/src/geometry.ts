import type { BallState } from '@cuesports/physics';
import type { PocketSpec, TableSpec, Vec2 } from '@cuesports/shared';

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);
export const unit = (a: Vec2): Vec2 => {
  const l = len(a);
  return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
};

function segmentDistance(a: Vec2, b: Vec2, p: Vec2): number {
  const e = sub(b, a);
  const l2 = e.x * e.x + e.y * e.y;
  let u = l2 > 0 ? ((p.x - a.x) * e.x + (p.y - a.y) * e.y) / l2 : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  return Math.hypot(a.x + e.x * u - p.x, a.y + e.y * u - p.y);
}

/** Whether a ball of radius r can travel from a to b without touching any ball except those in `ignore`. */
export function pathClear(
  balls: readonly BallState[],
  a: Vec2,
  b: Vec2,
  r: number,
  ignore: readonly string[],
): boolean {
  for (const o of balls) {
    if (o.state === 'pocketed' || ignore.includes(o.id)) continue;
    if (segmentDistance(a, b, o.pos) < r + o.radius - 1e-6) return false;
  }
  return true;
}

/** The point an object ball should be sent at to drop in a pocket (a little inside the mouth). */
export function pocketAim(p: PocketSpec): Vec2 {
  const back = p.shelfDepth + p.fallRadius - 0.01;
  return { x: p.position.x - p.axis.x * back, y: p.position.y - p.axis.y * back };
}

export interface PotLine {
  target: string;
  pocket: string;
  /** Where the cue ball's centre must be at contact. */
  ghost: Vec2;
  /** Cut angle in radians (0 = straight). */
  cut: number;
  /** Cue ball to ghost, and object ball to pocket, distances. */
  d1: number;
  d2: number;
}

/** Straight-line pot of `target` into `pocket` from the cue ball, or null if blocked or too thin. */
export function potLine(
  table: TableSpec,
  balls: readonly BallState[],
  cue: BallState,
  target: BallState,
  pocket: PocketSpec,
  maxCut = (78 * Math.PI) / 180,
): PotLine | null {
  const aimAt = pocketAim(pocket);
  const toPocket = unit(sub(aimAt, target.pos));
  // The object ball must be heading into the mouth, not across it.
  if (toPocket.x * pocket.axis.x + toPocket.y * pocket.axis.y < 0.35) return null;
  const D = cue.radius + target.radius;
  const ghost = { x: target.pos.x - toPocket.x * D, y: target.pos.y - toPocket.y * D };
  const toGhost = sub(ghost, cue.pos);
  const d1 = len(toGhost);
  if (d1 < 1e-4) return null;
  const cosCut = (toGhost.x * toPocket.x + toGhost.y * toPocket.y) / d1;
  const cut = Math.acos(Math.max(-1, Math.min(1, cosCut)));
  if (cut > maxCut) return null;
  if (!pathClear(balls, cue.pos, ghost, cue.radius, [cue.id, target.id])) return null;
  if (!pathClear(balls, target.pos, aimAt, target.radius, [cue.id, target.id])) return null;
  void table;
  return { target: target.id, pocket: pocket.id, ghost, cut, d1, d2: len(sub(aimAt, target.pos)) };
}

/** 0–1: how easy a pot is (straighter and shorter is easier). */
export const potEase = (l: PotLine): number => Math.cos(l.cut) ** 2 * Math.exp(-(l.d1 + 1.5 * l.d2) / 2.2);

/**
 * The balls on: `targets`, or when it's empty (any ball, as in straight pool), every object ball on
 * the table.
 */
export function ballsOn(balls: readonly BallState[], targets: readonly string[], cueId = 'cue'): string[] {
  if (targets.length) return [...targets];
  return balls.filter((b) => b.state !== 'pocketed' && b.id !== cueId && b.id !== 'cue').map((b) => b.id);
}

/** The easiest pot available from the cue ball's position on any of `targets` (0 if none). */
export function bestPotEase(
  table: TableSpec,
  balls: readonly BallState[],
  targets: readonly string[],
  cueId = 'cue',
): number {
  const cue = balls.find((b) => b.id === cueId && b.state !== 'pocketed');
  if (!cue) return 0.6; // ball in hand: usually a good chance
  const best = bestLines(table, balls, cue, ballsOn(balls, targets, cueId))[0]?.ease ?? 0;
  return best * cushionFactor(table, cue);
}

/**
 * How hard a pot is to execute, as a multiple of a player's ordinary errors (1 = a routine pot).
 * Straight, short pots are easier than the average shot; thin cuts, long pots, a cue ball tight on
 * a cushion and a ball cut along the rail are all harder. A real player's aim is less reliable on
 * those, beyond what the geometry alone makes of the same error.
 */
export function shotDifficulty(table: TableSpec, cue: BallState, target: BallState, line: PotLine): number {
  const hl = table.playfield.length / 2;
  const hw = table.playfield.width / 2;
  const r = target.radius;
  const cut = Math.min(1, line.cut / ((78 * Math.PI) / 180));
  let f = 0.8 + 0.75 * cut ** 3 + 0.15 * Math.max(0, line.d1 + line.d2 - 1.2);
  const gap = Math.min(hl - Math.abs(cue.pos.x), hw - Math.abs(cue.pos.y)) - cue.radius;
  if (gap < 0.01) f += 0.35;
  else if (gap < 0.04) f += 0.15;
  // Along the rail: the object ball on a cushion, running down it to the pocket.
  const dir = unit(sub(pocketAim(table.pockets.find((p) => p.id === line.pocket)!), target.pos));
  const onSide = hw - Math.abs(target.pos.y) - r < 1.2 * r && Math.abs(dir.x) > 0.95;
  const onEnd = hl - Math.abs(target.pos.x) - r < 1.2 * r && Math.abs(dir.y) > 0.95;
  if ((onSide || onEnd) && line.cut > (25 * Math.PI) / 180) f += 0.3;
  return f;
}

/** A cue ball on (or very near) a cushion is harder to cue: the bridge is awkward and spin is limited. */
function cushionFactor(table: TableSpec, cue: BallState): number {
  const hl = table.playfield.length / 2;
  const hw = table.playfield.width / 2;
  const gap = Math.min(hl - Math.abs(cue.pos.x), hw - Math.abs(cue.pos.y)) - cue.radius;
  return gap < 0.01 ? 0.65 : gap < 0.04 ? 0.85 : 1;
}

/** The easiest pot on each of `targets` from the cue ball, easiest first. */
function bestLines(
  table: TableSpec,
  balls: readonly BallState[],
  cue: BallState,
  targets: readonly string[],
): { line: PotLine; ease: number }[] {
  const out: { line: PotLine; ease: number }[] = [];
  for (const id of targets) {
    const t = balls.find((b) => b.id === id && b.state !== 'pocketed');
    if (!t || t.id === cue.id) continue;
    let best: { line: PotLine; ease: number } | null = null;
    for (const p of table.pockets) {
      const l = potLine(table, balls, cue, t, p);
      if (!l) continue;
      const ease = potEase(l);
      if (!best || ease > best.ease) best = { line: l, ease };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.ease - a.ease);
}

export interface PositionValue {
  /** The easiest pot from here (0: no pot on). */
  first: number;
  /** The easiest pot after that one, from where the cue ball can be sent playing it. */
  second: number;
  /** The next easiest pot on another ball: a choice, if the first goes wrong. */
  alt: number;
}

/**
 * How good a position is, looking two balls ahead without simulating: the easiest pot or two from
 * the cue ball, and for each, the best pot after it from the places a cue ball can be sent by
 * stopping, following, drawing or running along the tangent line. `next` names the balls on once a
 * ball has been potted (null when it isn't known, which counts as an ordinary next shot).
 */
export function positionValue(
  table: TableSpec,
  balls: readonly BallState[],
  targets: readonly string[],
  cueId: string,
  next: (potted: string) => readonly string[] | null,
): PositionValue {
  const cue = balls.find((b) => b.id === cueId && b.state !== 'pocketed');
  if (!cue) return { first: 0.6, second: 0.5, alt: 0.3 };
  const k = cushionFactor(table, cue);
  const lines = bestLines(table, balls, cue, ballsOn(balls, targets, cueId));
  if (!lines.length) return { first: 0, second: 0, alt: 0 };
  const hl = table.playfield.length / 2 - cue.radius;
  const hw = table.playfield.width / 2 - cue.radius;
  const inside = (p: Vec2) => ({ x: Math.max(-hl, Math.min(hl, p.x)), y: Math.max(-hw, Math.min(hw, p.y)) });
  let best = -1;
  let first = 0;
  let second = 0;
  for (const { line, ease } of lines.slice(0, 2)) {
    const t = balls.find((b) => b.id === line.target)!;
    const ids = next(line.target);
    let after = 0.5;
    if (ids) {
      // Where the cue ball can go: stopped at the contact point, followed through, drawn back, or
      // carried along the tangent line (both ways: side spin and pace choose).
      const u = unit(sub(t.pos, line.ghost));
      const v = unit(sub(line.ghost, cue.pos));
      const along = v.x * u.x + v.y * u.y;
      const tg = { x: v.x - along * u.x, y: v.y - along * u.y };
      const tl = len(tg);
      const tang = tl > 0.05 ? { x: tg.x / tl, y: tg.y / tl } : { x: -u.y, y: u.x };
      const g = line.ghost;
      const spots = [
        g,
        { x: g.x + u.x * 0.3, y: g.y + u.y * 0.3 },
        { x: g.x - v.x * 0.35, y: g.y - v.y * 0.35 },
        { x: g.x + tang.x * 0.3, y: g.y + tang.y * 0.3 },
        { x: g.x + tang.x * 0.7, y: g.y + tang.y * 0.7 },
        { x: g.x - tang.x * 0.3, y: g.y - tang.y * 0.3 },
      ].map(inside);
      const rest = balls.filter((b) => b.id !== t.id);
      after = 0;
      for (const p of spots) {
        const c = { ...cue, pos: p };
        const here = rest.map((b) => (b.id === cue.id ? c : b));
        if (
          here.some((b) => b.id !== cue.id && b.state !== 'pocketed' && len(sub(b.pos, p)) < 2 * cue.radius)
        )
          continue;
        const l = bestLines(table, here, c, ids)[0];
        if (l) after = Math.max(after, l.ease * cushionFactor(table, c));
      }
    }
    const value = ease + 0.6 * after;
    if (value > best) {
      best = value;
      first = ease;
      second = after;
    }
  }
  return { first: first * k, second, alt: (lines[1]?.ease ?? 0) * k };
}
