import type { PocketSpec, Vec2 } from '@cuesports/shared';
import {
  BufferGeometry,
  BoxGeometry,
  CurvePath,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineCurve3,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { leatherBump, leatherTexture, netTexture } from './textures';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** The shadow under the table, seen through the net round the back of a hole. */
const behindNet = new MeshStandardMaterial({ color: '#0d0c0b', roughness: 1, side: DoubleSide });

/** Distance from p to an open polyline. */
function distanceToLine(line: readonly Vec2[], p: Vec2): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return best;
}

/** Balls the wire runners under a snooker pocket hold before the net starts to fill. */
export const RUNNER_BALLS = 6;

/** Distance from (cx, cy) along a unit direction to the first crossing of a closed outline. */
function rayToOutline(o: readonly Vec2[], cx: number, cy: number, dx: number, dy: number): number {
  let best = Infinity;
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!;
    const b = o[(i + 1) % o.length]!;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a.x - cx) * ey - (a.y - cy) * ex) / den;
    const u = ((a.x - cx) * dy - (a.y - cy) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

/** A surface from a grid of points (rows × cols), with UVs in tiles of `tile` metres. */
export function gridMesh(grid: Vector3[][], tile: number): BufferGeometry {
  const rows = grid.length;
  const cols = grid[0]!.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  // u runs along the rows (arc length down the middle column), v across each row.
  const uRow: number[] = [0];
  const mid = cols >> 1;
  for (let i = 1; i < rows; i++) uRow.push(uRow[i - 1]! + grid[i]![mid]!.distanceTo(grid[i - 1]![mid]!));
  for (let i = 0; i < rows; i++) {
    let v = 0;
    for (let j = 0; j < cols; j++) {
      const p = grid[i]![j]!;
      if (j > 0) v += p.distanceTo(grid[i]![j - 1]!);
      pos.push(p.x, p.y, p.z);
      uv.push(uRow[i]! / tile, v / tile);
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + cols;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A polyline as a curve, for tubes. */
function polyCurve(pts: readonly Vec3[]): CurvePath<Vector3> {
  const c = new CurvePath<Vector3>();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    c.add(new LineCurve3(new Vector3(a.x, a.y, a.z), new Vector3(b.x, b.y, b.z)));
  }
  return c;
}

/** Point a distance s along a polyline. */
export function alongPath(path: readonly Vec3[], s: number): Vec3 {
  let left = Math.max(0, s);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (left <= l || i === path.length - 1) {
      const k = l > 0 ? Math.min(1, left / l) : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
    }
    left -= l;
  }
  return { ...path[0]! };
}

/**
 * Where the balls on a runner sit, as distances along it: the first against the end stop, each
 * next one touching the one before (measured straight, so balls on a bend never overlap).
 */
export function runnerSlots(path: readonly Vec3[], ballRadius: number): number[] {
  const L = pathLength(path);
  const gap = 2.01 * ballRadius;
  const out = [L];
  for (let k = 1; k < RUNNER_BALLS; k++) {
    const prev = alongPath(path, out[k - 1]!);
    // Step back until a full ball's width away in a straight line, then refine.
    let lo = out[k - 1]!;
    let hi = lo;
    const far = (s: number) => {
      const q = alongPath(path, s);
      return Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z) >= gap;
    };
    while (hi > 0 && !far(hi)) hi = Math.max(0, hi - gap * 0.25);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (far(mid)) hi = mid;
      else lo = mid;
    }
    out.push(hi);
  }
  return out;
}

export function pathLength(path: readonly Vec3[]): number {
  let l = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    l += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return l;
}

export interface SnookerPocketMaterials {
  leather: MeshStandardMaterial;
  stitch: MeshStandardMaterial;
  brass: MeshStandardMaterial;
  /** The ring the net hangs from: black-coated metal. */
  ring: MeshStandardMaterial;
  net: MeshStandardMaterial;
  wire: MeshStandardMaterial;
  strap: MeshStandardMaterial;
}

export function snookerPocketMaterials(): SnookerPocketMaterials {
  const leatherMap = leatherTexture('#c48d62');
  const grain = leatherBump();
  leatherMap.wrapS = leatherMap.wrapT = grain.wrapS = grain.wrapT = RepeatWrapping;
  const net = netTexture();
  net.wrapS = net.wrapT = RepeatWrapping;
  // Below the rails these are lit by the room rather than the canopy, so they take more of it.
  return {
    leather: new MeshStandardMaterial({
      map: leatherMap,
      // Polished hide: a soft sheen, the grain catching the light.
      bumpMap: grain,
      bumpScale: 0.6,
      roughness: 0.48,
      metalness: 0,
      side: DoubleSide,
      envMapIntensity: 3,
    }),
    stitch: new MeshStandardMaterial({ color: '#f6f3ec', roughness: 0.8, envMapIntensity: 3 }),
    brass: new MeshStandardMaterial({
      color: '#c99a3e',
      roughness: 0.28,
      metalness: 0.95,
      envMapIntensity: 4,
    }),
    ring: new MeshStandardMaterial({
      color: '#111111',
      roughness: 0.35,
      metalness: 0.4,
      envMapIntensity: 4,
    }),
    net: new MeshStandardMaterial({
      map: net,
      alphaTest: 0.35,
      roughness: 0.95,
      side: DoubleSide,
      envMapIntensity: 4,
    }),
    wire: new MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.3, metalness: 0.1, envMapIntensity: 4 }),
    strap: new MeshStandardMaterial({ color: '#4a2a1a', roughness: 0.6, envMapIntensity: 4 }),
  };
}

export interface SnookerPocketParams {
  pocket: PocketSpec;
  /** The hole's outline (slate edge, jaws, back), as cut out of the cloth. */
  outline: readonly Vec2[];
  /** Middle of the hole, where balls drop. */
  centre: Vec2;
  /** Thickness of the slate: the cloth lines the hole this far down before the net. */
  slate: number;
  /** Distance from the table's centre line out to the line the runners run along. */
  runnerOut: number;
  ballRadius: number;
  /** Depth below the slate of the centre of a ball sitting on the runners under the ring. */
  wellDepth: number;
  /** Cloth, for the lining of the hole's front edge. */
  cloth: MeshStandardMaterial;
  /** The slate's front edge round the hole, where the cloth wraps over into it. */
  slateEdge: readonly Vec2[];
  /** The cushions' jaws at this pocket: their cloth carries on down the hole's sides below them. */
  jaws: readonly (readonly Vec2[])[];
  /** Height the net hangs from (default: just under the slate). */
  netTop?: number;
}

/** A flat bar (width w, thickness t) from a to b, with its face turned towards `face`. */
function bar(a: Vector3, b: Vector3, w: number, t: number, face: Vector3, mat: MeshStandardMaterial): Mesh {
  const along = b.clone().sub(a);
  const len = along.length();
  along.normalize();
  const n = face
    .clone()
    .sub(along.clone().multiplyScalar(face.dot(along)))
    .normalize();
  const side = new Vector3().crossVectors(n, along);
  const m = new Mesh(new BoxGeometry(len, w, t), mat);
  m.matrixAutoUpdate = false;
  m.matrix.makeBasis(along, side, n).setPosition(a.clone().add(b).multiplyScalar(0.5));
  return m;
}

/**
 * Below a snooker pocket (its leather-covered top is built with the rails, in snooker-table.ts): the
 * cloth lining the hole down through the slate; a knotted string net hanging to a black ring; and the ball
 * rails, hung from the ring and strapped to the frieze at the far end, that potted balls roll out
 * along. Returns the meshes and the path a ball's centre takes along the rails, from under the ring
 * to the end stop.
 */
export function buildSnookerPocket(
  q: SnookerPocketParams,
  m: SnookerPocketMaterials,
): { group: Group; runner: Vec3[] } {
  const g = new Group();
  const p = q.pocket;
  const R = q.ballRadius;
  // ---- The hole's walls down through the slate.
  const wall = (pick: (a: Vec2, b: Vec2) => boolean, mat: MeshStandardMaterial) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const o = q.outline;
    let along = 0;
    // Netting tiles in diamonds about 2 cm across, like the net below.
    const tu = 0.02;
    const tv = 0.018;
    for (let i = 0; i < o.length; i++) {
      const a = o[i]!;
      const b = o[(i + 1) % o.length]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (pick(a, b)) {
        const u0 = along / tu;
        const u1 = (along + l) / tu;
        const v0 = 0;
        const v1 = q.slate / tv;
        pos.push(a.x, a.y, -q.slate, b.x, b.y, -q.slate, b.x, b.y, 0);
        uv.push(u0, v0, u1, v0, u1, v1);
        pos.push(a.x, a.y, -q.slate, b.x, b.y, 0, a.x, a.y, 0);
        uv.push(u0, v0, u1, v1, u0, v1);
      }
      along += l;
    }
    if (pos.length === 0) return;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    g.add(new Mesh(geo, mat));
  };
  const mid = (a: Vec2, b: Vec2) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  // Cloth over the slate's front edge and down the sides below the cushions' jaws; round the back,
  // the net, laced on just under the leather's lip and hanging on down into the bag below.
  const clothed = (a: Vec2, b: Vec2) =>
    distanceToLine(q.slateEdge, mid(a, b)) < 0.002 ||
    q.jaws.some((j) => distanceToLine(j, mid(a, b)) < 0.006);
  const liningMat = q.cloth.clone();
  liningMat.side = DoubleSide;
  wall(clothed, liningMat);
  wall((a, b) => !clothed(a, b), m.net);
  // Behind the net it is dark under the table, as it is round the bag below.
  const back: number[] = [];
  const o = q.outline;
  const away = (v: Vec2) => {
    const dx = v.x - q.centre.x;
    const dy = v.y - q.centre.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: v.x + (dx / l) * 0.004, y: v.y + (dy / l) * 0.004 };
  };
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!;
    const b = o[(i + 1) % o.length]!;
    if (clothed(a, b)) continue;
    const a2 = away(a);
    const b2 = away(b);
    back.push(a2.x, a2.y, -q.slate - 0.02, b2.x, b2.y, -q.slate - 0.02, b2.x, b2.y, 0);
    back.push(a2.x, a2.y, -q.slate - 0.02, b2.x, b2.y, 0, a2.x, a2.y, 0);
  }
  if (back.length) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(back, 3));
    geo.computeVertexNormals();
    g.add(new Mesh(geo, behindNet));
  }

  // ---- Net: from under the slate round the hole down to a black ring a little wider than a ball.
  const floorZ = -q.wellDepth + R;
  const ringR = R * 1.12;
  const ringZ = floorZ + R * 0.35;
  const netTop = q.netTop ?? -q.slate - 0.002;
  const around = 48;
  const down = 16;
  const rim: Vec2[] = [];
  for (let k = 0; k < around; k++) {
    const th = (2 * Math.PI * k) / around;
    const d = rayToOutline(q.outline, q.centre.x, q.centre.y, Math.cos(th), Math.sin(th));
    rim.push({
      x: q.centre.x + Math.cos(th) * (Number.isFinite(d) ? d - 0.002 : ringR),
      y: q.centre.y + Math.sin(th) * (Number.isFinite(d) ? d - 0.002 : ringR),
    });
  }
  let perimeter = 0;
  for (let k = 0; k < around; k++)
    perimeter += Math.hypot(rim[(k + 1) % around]!.x - rim[k]!.x, rim[(k + 1) % around]!.y - rim[k]!.y);
  const netGrid: Vector3[][] = [];
  for (let k = 0; k <= around; k++) {
    const th = (2 * Math.PI * k) / around;
    const top0 = rim[k % around]!;
    const col: Vector3[] = [];
    for (let j = 0; j <= down; j++) {
      const t = j / down;
      // The bag sags outward a little between the rim and the ring.
      const bulge = 0.014 * Math.sin(Math.PI * Math.pow(t, 0.8));
      const bx = q.centre.x + Math.cos(th) * ringR;
      const by = q.centre.y + Math.sin(th) * ringR;
      const x = top0.x + (bx - top0.x) * t + Math.cos(th) * bulge;
      const y = top0.y + (by - top0.y) * t + Math.sin(th) * bulge;
      const z = netTop + (ringZ + 0.002 - netTop) * t;
      col.push(new Vector3(x, y, z));
    }
    netGrid.push(col);
  }
  // Mesh holes about 2cm across; a whole number round the bag so the pattern meets itself.
  const netGeo = gridMesh(netGrid, 1);
  const uvs = netGeo.getAttribute('uv');
  const reps = Math.max(8, Math.round(perimeter / 0.02));
  const depthReps = Math.max(4, Math.round((netTop - ringZ) / 0.018));
  for (let k = 0; k <= around; k++)
    for (let j = 0; j <= down; j++)
      uvs.setXY(k * (down + 1) + j, (k / around) * reps, (j / down) * depthReps);
  g.add(new Mesh(netGeo, m.net));
  const ring = new Mesh(new TorusGeometry(ringR, 0.004, 10, 40), m.ring);
  ring.position.set(q.centre.x, q.centre.y, ringZ);
  g.add(ring);

  // ---- Ball rails: out from under the ring past the frieze, then along the side of the table.
  const sy = Math.sign(p.position.y) || 1;
  const along = p.kind === 'corner' ? -Math.sign(p.position.x) || -1 : 1;
  const slot = 2.02 * R;
  // A little longer than six balls end to end, so they still fit round the bend.
  const total = (RUNNER_BALLS - 1) * slot + 0.012;
  const out = q.runnerOut - Math.abs(q.centre.y);
  const turn = 0.035;
  const raw: Vec3[] = [{ x: q.centre.x, y: q.centre.y, z: floorZ }];
  const straight = Math.max(0.01, out - turn);
  raw.push({ x: q.centre.x, y: q.centre.y + sy * straight, z: floorZ - 0.006 });
  for (let k = 1; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    raw.push({
      x: q.centre.x + along * turn * (1 - Math.cos(a)),
      y: q.centre.y + sy * (straight + turn * Math.sin(a)),
      z: floorZ - 0.006 - 0.004 * (k / 6),
    });
  }
  const last = raw[raw.length - 1]!;
  raw.push({ x: last.x + along * 0.5, y: last.y, z: last.z - 0.04 });
  // Cut to length: the last of the six balls sits right under the ring.
  const runner: Vec3[] = [raw[0]!];
  let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1]!;
    const b = raw[i]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (acc + l >= total) {
      runner.push(alongPath([a, b], total - acc));
      break;
    }
    runner.push(b);
    acc += l;
  }

  // Two coated wires the balls sit between, hung from the ring, with a turned-up end stop.
  const w = 0.55 * R;
  const drop = Math.sqrt(R * R - w * w);
  const ends: Vector3[] = [];
  for (const s of [-1, 1]) {
    const pts: Vec3[] = [];
    runner.forEach((c, i) => {
      const a = runner[Math.max(0, i - 1)]!;
      const b = runner[Math.min(runner.length - 1, i + 1)]!;
      let tx = b.x - a.x;
      let ty = b.y - a.y;
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      pts.push({ x: c.x - ty * w * s, y: c.y + tx * w * s, z: c.z - drop });
    });
    const first = pts[0]!;
    const end = pts[pts.length - 1]!;
    const prev = pts[pts.length - 2]!;
    const ex = end.x - prev.x;
    const ey = end.y - prev.y;
    const el = Math.hypot(ex, ey) || 1;
    const stop = { x: end.x + (ex / el) * 0.016, y: end.y + (ey / el) * 0.016, z: end.z + R * 1.3 };
    const wire = [
      { x: first.x, y: first.y, z: ringZ - 0.003 },
      ...pts,
      { x: end.x + (ex / el) * 0.012, y: end.y + (ey / el) * 0.012, z: end.z + 0.008 },
      stop,
    ];
    g.add(new Mesh(new TubeGeometry(polyCurve(wire), wire.length * 6, 0.0028, 8, false), m.wire));
    ends.push(new Vector3(stop.x, stop.y, stop.z));
  }
  // The far end hangs from a leather strap screwed to the underside of the rail.
  const e = ends[0]!.clone().add(ends[1]!).multiplyScalar(0.5);
  const anchor = new Vector3(e.x, e.y, -q.slate - 0.002);
  g.add(bar(e, anchor, 0.014, 0.003, new Vector3(0, sy, 0), m.strap));
  const cross = bar(ends[0]!, ends[1]!, 0.006, 0.006, new Vector3(0, 0, 1), m.wire);
  g.add(cross);
  const screw = new Mesh(new CylinderGeometry(0.004, 0.004, 0.003, 14), m.brass);
  screw.position.set(anchor.x, anchor.y + sy * 0.003, anchor.z - 0.008);
  screw.rotation.x = Math.PI / 2;
  g.add(screw);
  return { group: g, runner };
}
