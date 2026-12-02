import { dropOutline, type Segment, type TableGeometry } from '@cuesports/physics';
import type { PocketSpec, Vec2 } from '@cuesports/shared';

/**
 * The plan of a snooker table's top, built the way the tables are:
 * - six cushion rails, each a separate length of timber carrying its own rubber cushion, running
 *   from one pocket to the next (two on each long side, one at each end);
 * - the rubber of each cushion is cut off at the pocket along the line of its jaw facing, rounded at
 *   the knuckle, so the cloth-covered end faces into the pocket;
 * - each pocket is a separate block fitted between the square-cut ends of its two rails: a
 *   leather moulded over the pocket iron, from the back of the opening out to the outside of the
 *   table, wrapped down the outside to a stitched seam and a scalloped skirt, with the net hung
 *   underneath. The corner blocks form the corners of the table.
 *
 * Everything is derived from the physics nose line, so what the balls hit is unchanged.
 * Coordinates are the physics ones (metres, origin at the table's centre, z up).
 */

export interface JawPlan {
  /** Where the knuckle meets the nose line, and where it meets the straight facing. */
  t1: Vec2;
  t2: Vec2;
  /** The knuckle, from t1 to t2. */
  knuckle: Vec2[];
  /** The deep end of the jaw facing, where the back of the pocket starts. */
  end: Vec2;
  /** Where the facing line crosses the back of the cushion: the rubber is cut along t2 → cut. */
  cut: Vec2;
  /** Along the rail towards the pocket, and the rail's outward normal. */
  u: Vec2;
  out: Vec2;
}

export interface PocketPlan {
  pocket: PocketSpec;
  /** The leather in plan, a closed outline (for checks and drawings). */
  top: Vec2[];
  /**
   * The hole cut in the cloth and lined down through the slate, where the net hangs from: the
   * physics drop area, opened on back to the leather (where no ball can reach).
   */
  hole: Vec2[];
  leather: PocketLeather;
}

/**
 * A pocket's leather, in plan: a band behind the hole, from one rail's end to the other, given as
 * its two edges point by point (`inside` along the back of the hole, `outside` along the outside of
 * the table), with the distance along it. At a corner it is a quarter ring about `centre`; at a
 * middle pocket it runs straight across between the rails' ends, its inside the back of the round
 * hole (so it is deepest at the ends) and its outside bulging a little past the rails.
 * The hole opens on back to it: `inner` about `centre`, from angle a0 through `sweep`.
 */
export interface PocketLeather {
  centre: Vec2;
  inner: number;
  a0: number;
  sweep: number;
  /** How far along each rail from the centre the rails stop. */
  stop: number;
  inside: Vec2[];
  outside: Vec2[];
  along: number[];
}

export interface RailPlan {
  /** The wooden rail, a closed outline. */
  timber: Vec2[];
  /** The cushion rubber under its cloth, a closed outline (its back runs under the timber). */
  cushion: Vec2[];
  /** The rail's outside face, end to end, and its outward normal. */
  face: [Vec2, Vec2];
  out: Vec2;
}

export interface SnookerPlan {
  /** Radius of the table's rounded corners (about the corner pockets). */
  cornerRadius: number;
  pockets: PocketPlan[];
  rails: RailPlan[];
}

export interface SnookerPlanDims {
  /** Half-length and half-width of the playfield (to the cushion nose). */
  hl: number;
  hw: number;
  cushionWidth: number;
  railWidth: number;
}

/** Gap between a rail's end and the pocket block, so the joint reads. */
export const JOINT_GAP = 0.0015;
/**
 * Smallest outer radius of a corner pocket's leather, which is the table's corner. The leather is
 * a band round the back of the hole, narrower than a rail, so the inner part of each rail's end
 * faces into the hole.
 */
export const CORNER_RING = 0.13;
/** Width of a corner pocket's leather band. */
export const CORNER_LEATHER = 0.05;
/** A middle pocket's hole radius (WPBSA: 2.094 in), and how far its leather bulges past the rails. */
export const MIDDLE_HOLE = 0.053;
export const MIDDLE_BULGE = 0.008;
/** How far the back of the cushion rubber runs in under the rail. */
const CUSHION_UNDER = 0.004;

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
const len = (a: Vec2) => Math.hypot(a.x, a.y);
const unit = (a: Vec2): Vec2 => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
const near = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-7;

function jawPlan(geo: TableGeometry, pocket: PocketSpec, i: number, dims: SnookerPlanDims): JawPlan {
  const segs = geo.segments.filter((s) => s.id.startsWith(`jaw:${pocket.id}:${i}:`));
  const facing = segs.find((s) => s.id.endsWith(':facing'))!;
  const arcs = segs.filter((s) => s !== facing);
  const t1 = arcs[0]!.a;
  const t2 = facing.a;
  // The rail the jaw belongs to: a long rail if its knuckle starts on the long nose line.
  const onLong = Math.abs(Math.abs(t1.y) - dims.hw) < 1e-6;
  const out = onLong ? { x: 0, y: Math.sign(t1.y) } : { x: Math.sign(t1.x), y: 0 };
  const u = unit(sub(t2, t1));
  const along = { x: Math.abs(out.y) * Math.sign(u.x), y: Math.abs(out.x) * Math.sign(u.y) };
  const f = unit(sub(facing.b, facing.a));
  const backLine = (onLong ? dims.hw : dims.hl) + dims.cushionWidth;
  const s = (backLine - dot(t2, out)) / dot(f, out);
  return {
    t1,
    t2,
    knuckle: [t1, ...arcs.map((a) => a.b)],
    end: facing.b,
    cut: add(t2, f, s),
    u: along,
    out,
  };
}

/** The pocket's two jaws' rails, as lines: the back of the cushion and the outside of the table. */
function lines(j: JawPlan, dims: SnookerPlanDims) {
  const nose = Math.abs(j.out.y) > 0 ? dims.hw : dims.hl;
  const at = (off: number) => ({ x: j.out.x * (nose + off), y: j.out.y * (nose + off) });
  const onLine = (off: number): Vec2 => {
    const o = at(off);
    // A point on the line level with the jaw tip along the rail.
    return Math.abs(j.out.y) > 0 ? { x: j.t1.x, y: o.y } : { x: o.x, y: j.t1.y };
  };
  return {
    back: onLine(dims.cushionWidth),
    edge: onLine(dims.cushionWidth + dims.railWidth),
  };
}

/**
 * A straight joint across the rail on jaw j's side of its pocket: where it meets the back of the
 * cushion and the outside. `gap` moves it that much further from the pocket.
 */
function joint(
  j: JawPlan,
  dims: SnookerPlanDims,
  gap: number,
  leather: PocketLeather,
): { back: Vec2; edge: Vec2 } {
  const l = lines(j, dims);
  // Every rail ends where its cushion is cut off at the pocket, so the cushion's cloth meets the
  // wood there.
  void leather;
  const s = dot(j.cut, j.u) - gap;
  const at = (q: Vec2) => add(q, j.u, s - dot(q, j.u));
  return { back: at(l.back), edge: at(l.edge) };
}

export function snookerPlan(geo: TableGeometry, dims: SnookerPlanDims): SnookerPlan {
  const hx = dims.hl + dims.cushionWidth + dims.railWidth;
  const hy = dims.hw + dims.cushionWidth + dims.railWidth;
  // The corners are the corner pockets' leathers. Each rail ends square where its cushion is cut off
  // (so no wood overhangs the opening), and the corner leather starts there.
  const ringRadius = Math.max(
    CORNER_RING,
    ...geo.pockets
      .filter((p) => p.kind === 'corner')
      .flatMap((p) =>
        [0, 1].map((i) => {
          const j = jawPlan(geo, p, i, dims);
          // From the cut to the outside of the table, along the rail.
          return Math.abs(j.u.x) > 0 ? hx - Math.abs(j.cut.x) : hy - Math.abs(j.cut.y);
        }),
      ),
  );
  const cornerRadius = ringRadius;
  const leathers = new Map<string, PocketLeather>();
  for (const p of geo.pockets) leathers.set(p.id, leatherOf(p, hx, hy, ringRadius));

  const jaws = new Map<string, [JawPlan, JawPlan]>();
  const pockets: PocketPlan[] = [];
  for (const p of geo.pockets) {
    jaws.set(p.id, [jawPlan(geo, p, 0, dims), jawPlan(geo, p, 1, dims)]);
    const leather = leathers.get(p.id)!;
    pockets.push({
      pocket: p,
      top: dedupe([...leather.inside, ...leather.outside.slice().reverse()]),
      hole: openHole(dropOutline(geo, p.id), leather),
      leather,
    });
  }

  // The six rails: one for each straight run of nose between two pockets.
  const rails: RailPlan[] = [];
  const all = [...jaws.entries()].flatMap(([id, js]) => js.map((jj) => ({ id, jj })));
  for (const seg of geo.segments.filter((s: Segment) => s.kind === 'rail')) {
    const a = all.find((x) => near(x.jj.t1, seg.a));
    const b = all.find((x) => near(x.jj.t1, seg.b));
    if (!a || !b) continue;
    // From a's joint to b's, a little short of each so the joints read.
    const pa = geo.pockets.find((p) => p.id === a.id)!;
    const pb = geo.pockets.find((p) => p.id === b.id)!;
    const ja = joint(a.jj, dims, JOINT_GAP, leathers.get(pa.id)!);
    const jb = joint(b.jj, dims, JOINT_GAP, leathers.get(pb.id)!);
    const timber = [ja.edge, ja.back, jb.back, jb.edge];

    // The rubber: cut end at a, its knuckle, the nose to b, b's knuckle and cut end, and back
    // along the back of the cushion (a little under the timber).
    const under = (j: JawPlan): Vec2 => {
      const f = unit(sub(j.cut, j.t2));
      const s = CUSHION_UNDER / Math.max(0.2, dot(f, j.out));
      return add(j.cut, f, s);
    };
    const cushion = dedupe([
      under(a.jj),
      ...jawFace(a.jj, pa.position).reverse(),
      ...a.jj.knuckle.slice().reverse(),
      ...b.jj.knuckle,
      ...jawFace(b.jj, pb.position),
      under(b.jj),
    ]);
    rails.push({ timber, cushion, face: [ja.edge, jb.edge], out: a.jj.out });
  }
  return { cornerRadius, pockets, rails };
}

/** The leather for a pocket: a quarter ring at a corner, straight across a middle pocket. */
function leatherOf(p: PocketSpec, hx: number, hy: number, ring: number): PocketLeather {
  const sx = Math.sign(p.position.x) || 1;
  const sy = Math.sign(p.position.y) || 1;
  const inside: Vec2[] = [];
  const outside: Vec2[] = [];
  const step = 0.002;
  let centre: Vec2;
  let inner: number;
  let a0: number;
  let sweep: number;
  let stop: number;
  if (p.kind === 'corner') {
    centre = { x: sx * (hx - ring), y: sy * (hy - ring) };
    inner = ring - CORNER_LEATHER;
    a0 = Math.atan2(0, sx);
    sweep = Math.atan2(Math.sin(Math.atan2(sy, 0) - a0), Math.cos(Math.atan2(sy, 0) - a0));
    stop = 0;
    const n = Math.ceil((Math.abs(sweep) * ring) / step);
    for (let k = 0; k <= n; k++) {
      const a = a0 + (sweep * k) / n;
      const d = { x: Math.cos(a), y: Math.sin(a) };
      inside.push(add(centre, d, inner));
      outside.push(add(centre, d, ring));
    }
  } else {
    centre = { x: p.position.x, y: p.position.y };
    inner = MIDDLE_HOLE;
    a0 = 0;
    sweep = sy * Math.PI;
    stop = MIDDLE_HOLE;
    const n = Math.ceil((2 * MIDDLE_HOLE) / step);
    for (let k = 0; k <= n; k++) {
      // Across from one rail's end to the other; the inside follows the hole's back, rounding
      // steeply towards the rails, so the leather is thin in the middle and deep at its ends.
      const u = -1 + (2 * k) / n;
      const x = centre.x + u * MIDDLE_HOLE;
      const back = Math.sqrt(Math.max(0, 1 - u * u)) * MIDDLE_HOLE;
      inside.push({ x, y: centre.y + sy * back });
      outside.push({ x, y: sy * (hy + MIDDLE_BULGE * (1 - u * u)) });
    }
  }
  const along = [0];
  for (let i = 1; i < inside.length; i++) {
    const m0 = add(inside[i - 1]!, sub(outside[i - 1]!, inside[i - 1]!), 0.5);
    const m1 = add(inside[i]!, sub(outside[i]!, inside[i]!), 0.5);
    along.push(along[i - 1]! + len(sub(m1, m0)));
  }
  return { centre, inner, a0, sweep, stop, inside, outside, along };
}

/** Distance from c along a unit direction to the first crossing of a closed outline. */
function rayToOutline(o: readonly Vec2[], c: Vec2, d: Vec2): number {
  let best = Infinity;
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!;
    const b = o[(i + 1) % o.length]!;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a.x - c.x) * ey - (a.y - c.y) * ex) / den;
    const u = ((a.x - c.x) * d.y - (a.y - c.y) * d.x) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

/**
 * A pocket's hole: the physics drop area, opened on back to the inside of the leather (behind the
 * drop, where no ball can reach, so nothing about potting changes).
 */
function openHole(drop: readonly Vec2[], ring: PocketLeather): Vec2[] {
  const c = ring.centre;
  const steps = 240;
  const sweep = ring.sweep;
  const a1 = ring.a0 + sweep;
  const inRing = (a: number) => {
    let d = a - ring.a0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // Measured the sweep's way round, so a half turn is not ambiguous.
    const k = sweep > 0 ? (d < -1e-9 ? d + 2 * Math.PI : d) : d > 1e-9 ? d - 2 * Math.PI : d;
    return Math.abs(k) <= Math.abs(sweep) + 1e-9;
  };
  const at = (a: number, r: number): Vec2 => ({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
  const dropAt = (a: number) => rayToOutline(drop, c, { x: Math.cos(a), y: Math.sin(a) });
  // Angles all round, plus the ring's two ends, where the outline steps out to the ring and back.
  const angles = Array.from({ length: steps }, (_, k) => -Math.PI + (2 * Math.PI * k) / steps);
  const end1 = Math.atan2(Math.sin(a1), Math.cos(a1));
  angles.push(ring.a0, end1);
  angles.sort((a, b) => a - b);
  const out: Vec2[] = [];
  for (const a of angles) {
    const rd = dropAt(a);
    const isEnd = Math.abs(a - ring.a0) < 1e-12 || Math.abs(a - end1) < 1e-12;
    if (isEnd) {
      // Going anticlockwise: into the ring at its first end, out of it at its last.
      const first = Math.abs(a - (sweep > 0 ? ring.a0 : end1)) < 1e-12;
      const r = Math.max(rd, ring.inner);
      out.push(...(first ? [at(a, rd), at(a, r)] : [at(a, r), at(a, rd)]));
    } else out.push(at(a, inRing(a) ? Math.max(rd, ring.inner) : rd));
  }
  return dedupe(out);
}

/** How far the cushion's face inside the pocket bows out, so it curves rather than runs straight. */
const FACE_BOW = 0.003;

/**
 * The cushion's cloth-covered face inside the pocket, from the end of its rounded jaw to where it
 * meets the wood: a gentle curve carrying on the jaw's line, bowing at most FACE_BOW into the
 * opening, rather than a straight cut. (The balls play off the physics facing, which it follows to
 * within those few millimetres, deep in the pocket.)
 */
function jawFace(j: JawPlan, pocket: Vec2): Vec2[] {
  const d = sub(j.cut, j.t2);
  const l = len(d);
  if (l < 1e-6) return [j.t2];
  const f = { x: d.x / l, y: d.y / l };
  let n = { x: -f.y, y: f.x };
  if (dot(n, sub(pocket, j.t2)) < 0) n = { x: -n.x, y: -n.y };
  const steps = Math.max(2, Math.ceil(l / 0.004));
  const pts: Vec2[] = [];
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    pts.push(add(add(j.t2, f, l * u), n, FACE_BOW * 4 * u * (1 - u)));
  }
  return pts;
}

function dedupe(pts: Vec2[]): Vec2[] {
  return pts.filter((q, k) => !near(q, pts[(k + pts.length - 1) % pts.length]!));
}

/** Twice the signed area of a closed outline (positive anticlockwise). */
export function signedArea(pts: readonly Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s;
}

/** Whether a closed outline crosses itself (any two non-adjacent edges intersect). */
export function selfIntersects(pts: readonly Vec2[]): boolean {
  const n = pts.length;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    for (let k = i + 2; k < n; k++) {
      if (i === 0 && k === n - 1) continue;
      const c = pts[k]!;
      const d = pts[(k + 1) % n]!;
      const d1 = cross(a, b, c);
      const d2 = cross(a, b, d);
      const d3 = cross(c, d, a);
      const d4 = cross(c, d, b);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  }
  return false;
}
