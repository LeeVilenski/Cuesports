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
  /** The leather-covered pocket top in plan, a closed outline. */
  top: Vec2[];
  /** The outside of the table round the pocket, from the end of one rail to the other: the flap. */
  edge: Vec2[];
  /** The top's outer boundary (joint, edge, joint), for the stitching. */
  rim: Vec2[];
  /** The back of the pocket opening (the leather lining it). */
  back: Vec2[];
  /**
   * The hole cut in the cloth and lined down through the slate, where the net hangs from. For a
   * middle pocket it is the physics drop area; a corner pocket's opens on back to its leather.
   */
  hole: Vec2[];
  /** A corner pocket's leather: a quarter ring about `centre`, from angle a0 to a1. */
  ring?: CornerRing;
}

export interface CornerRing {
  centre: Vec2;
  inner: number;
  outer: number;
  a0: number;
  a1: number;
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
 * Outer radius of a corner pocket's leather, which is the table's corner. The rails run on to it;
 * the leather is a band round the back of the hole, narrower than a rail, so the inner part of each
 * rail's end faces into the hole.
 */
export const CORNER_RING = 0.13;
/** Width of a corner pocket's leather band. */
export const CORNER_LEATHER = 0.05;
/** How far short of the start of the knuckle (or the cushion's cut end) the rails stop. */
const JOINT_MARGIN = 0.012;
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

/** Points on the circle about c from a to b, the short way round, both ends included. */
function arc(c: Vec2, r: number, a: Vec2, b: Vec2, step = 0.004): Vec2[] {
  const a0 = Math.atan2(a.y - c.y, a.x - c.x);
  let d = Math.atan2(b.y - c.y, b.x - c.x) - a0;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const n = Math.max(2, Math.ceil((Math.abs(d) * r) / step));
  const pts: Vec2[] = [a];
  for (let k = 1; k < n; k++) {
    const t = a0 + (d * k) / n;
    pts.push({ x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) });
  }
  pts.push(b);
  return pts;
}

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
  ring?: CornerRing,
): { back: Vec2; edge: Vec2 } {
  const l = lines(j, dims);
  // At a corner the rail runs on to where the leather ring starts, level with its centre.
  const s = (ring ? dot(ring.centre, j.u) : Math.min(dot(j.t1, j.u), dot(j.cut, j.u)) - JOINT_MARGIN) - gap;
  const at = (q: Vec2) => add(q, j.u, s - dot(q, j.u));
  return { back: at(l.back), edge: at(l.edge) };
}

export function snookerPlan(geo: TableGeometry, dims: SnookerPlanDims): SnookerPlan {
  const hx = dims.hl + dims.cushionWidth + dims.railWidth;
  const hy = dims.hw + dims.cushionWidth + dims.railWidth;
  // The corners are the corner pockets' leathers.
  const cornerRadius = CORNER_RING;
  const ringOf = (p: PocketSpec): CornerRing | undefined => {
    if (p.kind !== 'corner') return undefined;
    const sx = Math.sign(p.position.x);
    const sy = Math.sign(p.position.y);
    return {
      centre: { x: sx * (hx - CORNER_RING), y: sy * (hy - CORNER_RING) },
      inner: CORNER_RING - CORNER_LEATHER,
      outer: CORNER_RING,
      a0: Math.atan2(0, sx),
      a1: Math.atan2(sy, 0),
    };
  };

  const jaws = new Map<string, [JawPlan, JawPlan]>();
  const pockets: PocketPlan[] = [];
  for (const p of geo.pockets) {
    const j: [JawPlan, JawPlan] = [jawPlan(geo, p, 0, dims), jawPlan(geo, p, 1, dims)];
    jaws.set(p.id, j);
    // The joints with the rails: straight cuts across the rail, just short of where the cushion
    // starts to turn into the pocket.
    const ring = ringOf(p);
    const ends = j.map((jj) => joint(jj, dims, 0, ring));
    const P = p.position;
    const backSegs = geo.segments.filter((s) => s.id.startsWith(`back:${p.id}:`));
    const back = [backSegs[0]!.a, ...backSegs.map((s) => s.b)];
    // The outside between the two rails' joints: straight for a middle pocket, round the rounded
    // corner for a corner pocket.
    let edge: Vec2[];
    if (p.kind === 'corner') {
      const sx = Math.sign(P.x);
      const sy = Math.sign(P.y);
      const c = { x: sx * (hx - cornerRadius), y: sy * (hy - cornerRadius) };
      // Jaw 0 is on the long rail, jaw 1 on the end rail.
      const e0 = ends[0]!.edge;
      const e1 = ends[1]!.edge;
      edge = [e0, ...arc(c, cornerRadius, { x: c.x, y: sy * hy }, { x: sx * hx, y: c.y }), e1].filter(
        (q, k, all) => k === 0 || !near(q, all[k - 1]!),
      );
    } else {
      edge = [ends[0]!.edge, ends[1]!.edge];
    }
    // Walk round the top: in along jaw 0's cut, round the back of the opening (which runs from jaw
    // 0's facing to jaw 1's), out along jaw 1's cut, along its joint to the outside, back round the
    // outside and in along jaw 0's joint.
    const joint0 = [ends[0]!.back, ends[0]!.edge];
    const joint1 = [ends[1]!.edge, ends[1]!.back];
    // At a corner the facings stop short of the back of the cushion, and the back of the opening
    // starts off nearly along the cut line: keep only what is clear of both cushions' cut ends.
    // At a middle pocket the facings run on past the back of the cushion to the back of the opening.
    const side = (jj: JawPlan, q: Vec2) => {
      const f = unit(sub(jj.cut, jj.t2));
      const cr = (v: Vec2) => f.x * v.y - f.y * v.x;
      return cr(sub(q, jj.t2)) * Math.sign(cr(sub(jj.t1, jj.t2)));
    };
    const beyond = (jj: JawPlan) => len(sub(jj.end, jj.t2)) > len(sub(jj.cut, jj.t2)) + 1e-6;
    const opening = [
      ...(beyond(j[0]) ? [j[0].end] : []),
      ...back.slice(1, -1).filter((q) => side(j[0], q) < -5e-4 && side(j[1], q) < -5e-4),
      ...(beyond(j[1]) ? [j[1].end] : []),
    ];
    const top: Vec2[] = [
      ends[0]!.back,
      j[0].cut,
      ...opening,
      j[1].cut,
      ...joint1.slice().reverse(),
      ...edge.slice().reverse().slice(1, -1),
      ...joint0.slice().reverse().slice(0, -1),
    ];
    // A corner's leather is the quarter ring itself.
    const ringTop = ring
      ? [
          ...arc(
            ring.centre,
            ring.outer,
            ringPoint(ring, ring.a0, ring.outer),
            ringPoint(ring, ring.a1, ring.outer),
          ),
          ...arc(
            ring.centre,
            ring.inner,
            ringPoint(ring, ring.a1, ring.inner),
            ringPoint(ring, ring.a0, ring.inner),
          ),
        ]
      : null;
    pockets.push({
      pocket: p,
      top: ringTop ? dedupe(ringTop) : dedupe(top),
      edge,
      rim: dedupe([...joint0, ...edge, ...joint1]),
      back,
      hole: ring ? openHole(dropOutline(geo, p.id), ring) : dropOutline(geo, p.id),
      ...(ring ? { ring } : {}),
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
    const ja = joint(a.jj, dims, JOINT_GAP, ringOf(pa));
    const jb = joint(b.jj, dims, JOINT_GAP, ringOf(pb));
    const timber = [ja.edge, ja.back, jb.back, jb.edge];

    // The rubber: cut end at a, its knuckle, the nose to b, b's knuckle and cut end, and back
    // along the back of the cushion (a little under the timber).
    const under = (j: JawPlan): Vec2 => {
      const f = unit(sub(j.cut, j.t2));
      const s = CUSHION_UNDER / Math.max(0.2, dot(f, j.out));
      return add(j.cut, f, s);
    };
    const cushion = dedupe([under(a.jj), ...a.jj.knuckle.slice().reverse(), ...b.jj.knuckle, under(b.jj)]);
    rails.push({ timber, cushion, face: [ja.edge, jb.edge], out: a.jj.out });
  }
  return { cornerRadius, pockets, rails };
}

const ringPoint = (r: CornerRing, a: number, radius: number): Vec2 => ({
  x: r.centre.x + Math.cos(a) * radius,
  y: r.centre.y + Math.sin(a) * radius,
});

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
 * A corner pocket's hole: the physics drop area, opened on back to the inside of the leather ring
 * (behind the drop, where no ball can reach, so nothing about potting changes).
 */
function openHole(drop: readonly Vec2[], ring: CornerRing): Vec2[] {
  const c = ring.centre;
  const steps = 240;
  let sweep = ring.a1 - ring.a0;
  sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep));
  const inRing = (a: number) => {
    let d = a - ring.a0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return sweep > 0 ? d >= -1e-9 && d <= sweep + 1e-9 : d <= 1e-9 && d >= sweep - 1e-9;
  };
  const at = (a: number, r: number): Vec2 => ({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
  const dropAt = (a: number) => rayToOutline(drop, c, { x: Math.cos(a), y: Math.sin(a) });
  // Angles all round, plus the ring's two ends, where the outline steps out to the ring and back.
  const angles = Array.from({ length: steps }, (_, k) => -Math.PI + (2 * Math.PI * k) / steps);
  angles.push(ring.a0, ring.a1);
  angles.sort((a, b) => a - b);
  const out: Vec2[] = [];
  for (const a of angles) {
    const rd = dropAt(a);
    const isEnd = Math.abs(a - ring.a0) < 1e-12 || Math.abs(a - ring.a1) < 1e-12;
    if (isEnd) {
      // Going anticlockwise: into the ring at its first end, out of it at its last.
      const first = Math.abs(a - (sweep > 0 ? ring.a0 : ring.a1)) < 1e-12;
      const r = Math.max(rd, ring.inner);
      out.push(...(first ? [at(a, rd), at(a, r)] : [at(a, r), at(a, rd)]));
    } else out.push(at(a, inRing(a) ? Math.max(rd, ring.inner) : rd));
  }
  return dedupe(out);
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
