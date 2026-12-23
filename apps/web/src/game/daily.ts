import { makeBall, simulate, type BallState, type ShotInput } from '@cuesports/physics';
import { AMERICAN_POOL_9FT, Rng, type Vec2 } from '@cuesports/shared';
import { judgeChallenge, newRun, type ChallengeSpec } from './challenges';
import type { BallAt } from './record';

/**
 * The daily challenge: one position a day, the same for everyone, made from the date. A shot at it
 * is found by simulation first, so every day's challenge can be done.
 */

const TABLE = AMERICAN_POOL_9FT;
const R = TABLE.balls.object.radius;
const HL = TABLE.playfield.length / 2;
const HW = TABLE.playfield.width / 2;

/** The day a date falls on where the player is, as "2026-12-23". */
export function dayKey(d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** The day before a day key. */
export function dayBefore(key: string): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  // Midday, so a clock change can't skip or repeat a day.
  return dayKey(new Date(y, m - 1, d - 1, 12));
}

const hash = (s: string): number =>
  [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

const dist = (a: Vec2, b: Vec2): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const onTable = (p: Vec2, margin: number): boolean =>
  Math.abs(p.x) < HL - margin && Math.abs(p.y) < HW - margin;

/** How near the segment a–b comes to p. */
function passes(a: Vec2, b: Vec2, p: Vec2): number {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x * d.x + d.y * d.y)));
  return dist({ x: a.x + d.x * t, y: a.y + d.y * t }, p);
}

const at = (id: string, p: Vec2): BallAt => [id, p.x, p.y];
const ballsOf = (list: readonly BallAt[]): BallState[] =>
  list.map(([id, x, y]) =>
    makeBall(id, id === 'cue' ? TABLE.balls.cue : TABLE.balls.object, { x: x ?? 0, y: y ?? 0 }),
  );

/** A pot of the 1, with the cue ball `back` metres from it at `deg` degrees off straight. */
function pot(rng: Rng): { balls: BallAt[]; pocket: string; aim: number; cut: number } | null {
  const corners = TABLE.pockets.filter((p) => Math.abs(p.position.x) > 0.1);
  const pocket = corners[rng.int(corners.length)]!;
  const one = { x: rng.range(-HL + 0.3, HL - 0.3), y: rng.range(-HW + 0.2, HW - 0.2) };
  const far = dist(one, pocket.position);
  if (far < 0.35 || far > 1.5) return null;
  const to = { x: (pocket.position.x - one.x) / far, y: (pocket.position.y - one.y) / far };
  const ghost = { x: one.x - to.x * 2 * R, y: one.y - to.y * 2 * R };
  const cut = rng.range(6, 42) * (rng.next() < 0.5 ? -1 : 1);
  const a = (cut * Math.PI) / 180;
  const back = rng.range(0.4, 0.95);
  const cue = {
    x: ghost.x - (to.x * Math.cos(a) - to.y * Math.sin(a)) * back,
    y: ghost.y - (to.x * Math.sin(a) + to.y * Math.cos(a)) * back,
  };
  if (!onTable(cue, 0.12)) return null;
  return {
    balls: [at('cue', cue), at('1', one)],
    pocket: pocket.id,
    aim: Math.atan2(ghost.y - cue.y, ghost.x - cue.x),
    cut: Math.abs(cut),
  };
}

/** The strokes tried to show a pot can be done: the plain aim and a hair either side of it. */
function strokes(aim: number, speed: number, b: number): ShotInput[] {
  return [0, 0.25, -0.25, 0.6, -0.6].map((deg) => ({
    ball: 'cue',
    aim: aim + (deg * Math.PI) / 180,
    elevation: 0,
    tip: { a: 0, b },
    speed,
  }));
}

/** Three balls in the open, each with a clear way to a corner. */
function clearance(rng: Rng): BallAt[] | null {
  const spots: Vec2[] = [];
  for (let i = 0; i < 4; i++)
    spots.push({ x: rng.range(-HL + 0.25, HL - 0.25), y: rng.range(-HW + 0.2, HW - 0.2) });
  for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) if (dist(spots[i]!, spots[j]!) < 0.35) return null;
  const objects = spots.slice(1);
  const open = objects.every((o) =>
    TABLE.pockets.some(
      (p) => dist(o, p.position) < 1.1 && spots.every((q) => q === o || passes(o, p.position, q) > 2.4 * R),
    ),
  );
  if (!open) return null;
  return [at('cue', spots[0]!), ...objects.map((o, i) => at(String(i + 1), o))];
}

export interface DailyChallenge {
  spec: ChallengeSpec;
  /** The stroke that does it, for the tests (none for a clearance, which has many ways). */
  answer: ShotInput | null;
}

/** The challenge for a day. */
export function dailyChallenge(key: string): DailyChallenge {
  const rng = new Rng(hash(`cuesports ${key}`));
  const kind = (['position', 'clear', 'position', 'pot'] as const)[rng.int(4)]!;
  const base = { id: `daily:${key}`, table: 'nine-ball' as const };
  if (kind === 'clear')
    for (;;) {
      const balls = clearance(rng);
      if (!balls) continue;
      const spec: ChallengeSpec = {
        ...base,
        title: 'Daily: three-ball clearance',
        goal: 'Pot all three balls in any order.',
        balls,
        kind,
        limit: 7,
        shots: [3, 5],
      };
      return { spec, answer: null };
    }
  for (;;) {
    const p = pot(rng);
    if (!p || (kind === 'pot' && p.cut < 28)) continue;
    const speed = rng.range(1.3, 3);
    const b = [-0.3, 0, 0, 0.3][rng.int(4)]!;
    for (const answer of strokes(p.aim, speed, b)) {
      const result = simulate(TABLE, ballsOf(p.balls), answer, { sampleRate: 0 });
      const cue = result.final.find((q) => q.id === 'cue')!;
      if (cue.state === 'pocketed') continue;
      const spec: ChallengeSpec = {
        ...base,
        title: kind === 'pot' ? 'Daily: the cut' : 'Daily: position',
        goal: kind === 'pot' ? 'Cut the 1 into its corner.' : 'Pot the 1 and stop the cue ball in the ring.',
        balls: p.balls,
        kind,
        ball: '1',
        pocket: p.pocket,
        limit: kind === 'pot' ? 3 : 4,
      };
      if (kind === 'position') {
        // Where the cue ball goes on a shot that works, if that is a journey worth playing for.
        const [, x, y] = p.balls[0]!;
        if (dist(cue.pos, { x: x!, y: y! }) < 0.3 || !onTable(cue.pos, 0.15)) continue;
        spec.target = { x: cue.pos.x, y: cue.pos.y, r: [0.12, 0.24, 0.4] };
      }
      const v = judgeChallenge(spec, newRun(), result);
      if (v.status === 'won') return { spec, answer };
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The record: stars by day, and the streak

const KEY = 'cuesports.daily';

export type DailyRecord = Record<string, number>;

export function loadDaily(): DailyRecord {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as DailyRecord | null) ?? {};
  } catch {
    return {};
  }
}

/** Keeps the best stars for a day; true if this improved on them. */
export function recordDaily(key: string, stars: number): boolean {
  const all = loadDaily();
  if (stars <= (all[key] ?? 0)) return false;
  all[key] = stars;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Not kept; fine for this session.
  }
  return true;
}

/** Days in a row done up to today, or up to yesterday while today's is still to play. */
export function streak(all: DailyRecord, today: string): number {
  let day = all[today] ? today : dayBefore(today);
  let n = 0;
  while (all[day]) {
    n++;
    day = dayBefore(day);
  }
  return n;
}
