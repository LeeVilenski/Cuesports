import type { PhysicsEvent } from '@cuesports/physics';

/**
 * The Position ring (career only): a dark ring on the cloth around where the cue ball will stop.
 * The shot is simulated exactly, so the ring is about what you are shown, not about luck: it is
 * never smaller than RING.min, and the true spot is never at its centre, only somewhere inside it.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface PositionRing {
  centre: Vec2;
  radius: number;
}

/** The numbers to tune the ring by (metres, and multipliers). */
export const RING = {
  /** Radius at Position 1 on a slow, simple shot. */
  worst: 0.45,
  /** Radius at Position 99 on a slow, simple shot: also the smallest the ring ever gets. */
  min: 0.1,
  /** The ring never grows past this. */
  max: 0.9,
  /** At full power the ring is this much wider (×1 + pace). */
  pace: 1.2,
  /** Each ball the cue ball hits after the first (a cannon or kiss). */
  contact: 0.45,
  /** Each cushion the cue ball meets. */
  cushion: 0.12,
  /** The true spot sits this far from the centre, as a share of the radius (from, to). */
  offset: [0.3, 0.7] as const,
};

export interface RingShot {
  /** Your Position rating on this shot, 1–99. */
  rating: number;
  /** Cue speed at impact over the game's top speed, 0–1. */
  pace: number;
  /** Where the cue ball comes to rest (or drops). */
  end: Vec2;
  /** Events of the simulated shot. */
  events: readonly PhysicsEvent[];
  /** The cue ball's id. */
  cue: string;
  /** Fixed for the turn, so the ring moves smoothly with the shot rather than jumping about. */
  seed: number;
  /** Half the playfield: the ring's centre stays on the cloth. */
  half: Vec2;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Two numbers in [0, 1) from a seed. */
function rand2(seed: number): [number, number] {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return [next(), next()];
}

/** How wide the ring is: Position, then pace, cannons and cushions widen it. */
export function ringRadius(rating: number, pace: number, contacts: number, cushions: number): number {
  const x = clamp((rating - 1) / 98, 0, 1);
  const base = RING.worst + (RING.min - RING.worst) * x;
  const r =
    base *
    (1 + RING.pace * clamp(pace, 0, 1)) *
    (1 + RING.contact * Math.min(3, contacts)) *
    (1 + RING.cushion * Math.min(4, cushions));
  return clamp(r, RING.min, RING.max);
}

/** Balls the cue ball hits after the first one, and cushions it meets. */
export function ringEvents(
  events: readonly PhysicsEvent[],
  cue: string,
): { contacts: number; cushions: number } {
  let hits = 0;
  let cushions = 0;
  for (const e of events) {
    if (e.type === 'ball' && (e.a === cue || e.b === cue)) hits++;
    else if (e.type === 'cushion' && e.kind === 'rail' && e.ball === cue) cushions++;
  }
  return { contacts: Math.max(0, hits - 1), cushions };
}

/** The ring for a shot: its size, and a centre set off from the true spot. */
export function positionRing(s: RingShot): PositionRing {
  const { contacts, cushions } = ringEvents(s.events, s.cue);
  const radius = ringRadius(s.rating, s.pace, contacts, cushions);
  const [u, v] = rand2(s.seed);
  const d = radius * (RING.offset[0] + (RING.offset[1] - RING.offset[0]) * u);
  const a = v * Math.PI * 2;
  let ox = Math.cos(a) * d;
  let oy = Math.sin(a) * d;
  // Off the cloth? Turn the offset back the other way: the spot stays the same distance inside.
  if (Math.abs(s.end.x + ox) > s.half.x) ox = -ox;
  if (Math.abs(s.end.y + oy) > s.half.y) oy = -oy;
  return {
    centre: {
      x: clamp(s.end.x + ox, -s.half.x, s.half.x),
      y: clamp(s.end.y + oy, -s.half.y, s.half.y),
    },
    radius,
  };
}

/** A seed from a layout of the balls (the same all turn while you aim). */
export function layoutSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The ring's outline cut off at the cushions: `n` points round the circle at radius `r` (a share
 * of the ring's radius), each held inside the cloth. Along a cushion the outer and inner edges of
 * the rim meet, so the rim stops there and the disc runs straight along the cushion.
 */
export function clippedCircle(ring: PositionRing, scale: number, half: Vec2, n: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    pts.push({
      x: clamp(ring.centre.x + Math.cos(a) * ring.radius * scale, -half.x, half.x),
      y: clamp(ring.centre.y + Math.sin(a) * ring.radius * scale, -half.y, half.y),
    });
  }
  return pts;
}
