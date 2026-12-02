import type { PocketSpec, TableSpec, TableTrim, Vec2 } from '@cuesports/shared';
import {
  BoxGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  type Texture,
  Vector2,
  Vector3,
} from 'three';
import {
  buildSnookerPocket,
  gridMesh,
  snookerPocketMaterials,
  type SnookerPocketMaterials,
  type Vec3,
} from './snooker-pocket';
import type { PocketLeather, SnookerPlan } from './snooker-rails';

/**
 * A full-size snooker table, after match tables such as the Riley Aristocrat:
 * - 3569 x 1778mm playing area, about 136mm of cushion and rail each side (3.84 x 2.05m overall);
 * - six cushion rails, each timber carrying its own cushion, joined at the pockets by the
 *   leather-covered pocket tops, which also round off the corners (see snooker-rails.ts);
 * - 851–876mm from the floor to the top of the cushion (WPBSA);
 * - a 45mm slate bed, under mahogany rails with rounded edges and a moulding beneath;
 * - a deep panelled frieze, recessed round each pocket so the net and ball rails hang free;
 * - eight turned legs on square blocks, with brass castor cups.
 */
export const SNOOKER_BODY = {
  /** Floor to the top of the cushion. */
  height: 0.865,
  slate: 0.045,
  /** The rail comes down just over the slate's edge, no further. */
  railBottom: -0.047,
  mouldingBottom: -0.047,
  /** How far the frieze is set in from the outside of the rails. */
  friezeInset: 0.19,
  friezeBottom: -0.3,
  /** Recesses in the frieze: square at the corners, and at the middle pockets. */
  // Set back this far, the frieze clears the nets: no recesses needed.
  cornerRecess: 0,
  middleRecessHalfWidth: 0,
  middleRecessDepth: 0,
  /** Centre of a ball on the ball rails under the ring, below the cloth. */
  wellDepth: 0.21,
};

/** The frieze's plan: a rectangle with recesses cut at the corners and the middle of the long sides. */
function friezePlan(hx: number, hy: number, n: number, mw: number, md: number): Vec2[] {
  n = Math.max(0, n);
  mw = Math.max(0, mw);
  md = Math.max(0, md);
  // Without recesses some of these points coincide, which the triangulator mishandles.
  const pts: Vec2[] = [
    { x: -hx + n, y: -hy },
    { x: -mw, y: -hy },
    { x: -mw, y: -hy + md },
    { x: mw, y: -hy + md },
    { x: mw, y: -hy },
    { x: hx - n, y: -hy },
    { x: hx - n, y: -hy + n },
    { x: hx, y: -hy + n },
    { x: hx, y: hy - n },
    { x: hx - n, y: hy - n },
    { x: hx - n, y: hy },
    { x: mw, y: hy },
    { x: mw, y: hy - md },
    { x: -mw, y: hy - md },
    { x: -mw, y: hy },
    { x: -hx + n, y: hy },
    { x: -hx + n, y: hy - n },
    { x: -hx, y: hy - n },
    { x: -hx, y: -hy + n },
    { x: -hx + n, y: -hy + n },
  ];
  return pts.filter((p, i) => {
    const q = pts[(i + pts.length - 1) % pts.length]!;
    return Math.hypot(p.x - q.x, p.y - q.y) > 1e-6;
  });
}

/** A rectangle with rounded corners, centred on the origin. */
export function roundedRect(hx: number, hy: number, r: number): Shape {
  const s = new Shape();
  s.moveTo(-hx + r, -hy);
  s.lineTo(hx - r, -hy);
  s.absarc(hx - r, -hy + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hx, hy - r);
  s.absarc(hx - r, hy - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hx + r, hy);
  s.absarc(-hx + r, hy - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hx, -hy + r);
  s.absarc(-hx + r, -hy + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}

const toShape = (pts: readonly Vec2[]): Shape => new Shape(pts.map((p) => new Vector2(p.x, p.y)));

/** A solid from a plan, between two heights, with its top and bottom edges rounded by `round`. */
export function slab(shape: Shape, z0: number, z1: number, round: number, mat: MeshStandardMaterial): Mesh {
  const r = Math.min(round, (z1 - z0) / 2 - 1e-4);
  const geo = new ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * Math.max(0, r),
    bevelEnabled: r > 0,
    bevelThickness: r,
    bevelSize: r,
    bevelOffset: -r,
    bevelSegments: 4,
    curveSegments: 16,
  });
  const m = new Mesh(geo, mat);
  m.position.z = z0 + Math.max(0, r);
  return m;
}

/**
 * A turned leg's profile, (radius, height) from the floor up: a brass castor cup, a bun foot, a
 * swelling urn with a ring below and a collar above, and a neck up to the square block.
 */
const LEG_PROFILE: [number, number][] = [
  [0.0001, 0.035],
  [0.062, 0.035],
  [0.067, 0.048],
  [0.064, 0.064],
  [0.052, 0.078],
  [0.06, 0.088],
  [0.061, 0.096],
  [0.05, 0.106],
  [0.064, 0.135],
  [0.079, 0.175],
  [0.085, 0.215],
  [0.08, 0.255],
  [0.066, 0.29],
  [0.053, 0.315],
  [0.061, 0.327],
  [0.066, 0.338],
  [0.06, 0.35],
  [0.052, 0.36],
  [0.052, 0.378],
  [0.068, 0.388],
  [0.072, 0.4],
  [0.072, 0.405],
  [0.0001, 0.405],
];

function turnedLeg(height: number, wood: MeshStandardMaterial, brass: MeshStandardMaterial): Group {
  const g = new Group();
  const k = height / 0.405;
  const wood2 = new LatheGeometry(
    LEG_PROFILE.map(([r, h]) => new Vector2(r, h * k)),
    40,
  );
  const leg = new Mesh(wood2, wood);
  leg.rotation.x = Math.PI / 2;
  const cup = new Mesh(
    new LatheGeometry(
      [
        [0.0001, 0],
        [0.055, 0],
        [0.06, 0.006],
        [0.064, 0.03],
        [0.063, 0.036 * k],
        [0.0001, 0.036 * k],
      ].map(([r, h]) => new Vector2(r!, h!)),
      40,
    ),
    brass,
  );
  cup.rotation.x = Math.PI / 2;
  g.add(leg, cup);
  return g;
}

export interface SnookerBodyParams {
  table: TableSpec;
  trim: TableTrim;
  railTop: number;
  cushionTop: number;
  /** Outer half-sizes of the rails. */
  hx: number;
  hy: number;
  /** The six rails, their cushions and the pocket tops, in plan. */
  plan: SnookerPlan;
  pockets: readonly {
    pocket: PocketSpec;
    outline: readonly Vec2[];
    centre: Vec2;
    slateEdge: readonly Vec2[];
    jaws: readonly (readonly Vec2[])[];
  }[];
  wood: MeshStandardMaterial;
  cloth: MeshStandardMaterial;
  /** The cushions' cloth. */
  cushion: MeshStandardMaterial;
  /** The room's environment map, for the parts below the rails. */
  env: Texture | null;
}

export function buildSnookerBody(q: SnookerBodyParams): {
  group: Group;
  runners: Map<string, Vec3[]>;
  floorZ: number;
} {
  const B = SNOOKER_BODY;
  const g = new Group();
  const { hx, hy } = q;
  const wood = q.wood;
  // The frieze and legs are a shade darker than the polished rail tops.
  const dark = wood.clone();
  dark.color.multiplyScalar(0.9);
  dark.roughness = 0.42;
  // The canopy lights the cloth from above; the sides of the table are lit by the room.
  const roomLit = (mat: MeshStandardMaterial, k: number) => {
    if (!q.env) return;
    mat.envMap = q.env;
    mat.envMapIntensity = k;
  };
  roomLit(wood, 0.6);
  roomLit(dark, 0.8);

  // The six rails, each its timber and its own cushion. The cushions' noses are rounded back from the
  // nose line (which stays where the physics has it); their backs run in under the timber.
  const mats = snookerPocketMaterials();
  for (const mat of Object.values(mats)) roomLit(mat, mat.envMapIntensity * 0.2);
  const nose = 0.005;
  const below = 0.01;
  for (const r of q.plan.rails) {
    g.add(slab(toShape(r.timber), B.railBottom, q.railTop, 0.01, wood));
    // A bead moulding along the rail's outside, just above its bottom edge.
    const [a, b] = r.face;
    const o = r.out;
    const bead = [
      { x: a.x - o.x * 0.02, y: a.y - o.y * 0.02 },
      { x: b.x - o.x * 0.02, y: b.y - o.y * 0.02 },
      { x: b.x + o.x * 0.006, y: b.y + o.y * 0.006 },
      { x: a.x + o.x * 0.006, y: a.y + o.y * 0.006 },
    ];
    g.add(slab(toShape(bead), B.railBottom - 0.004, B.railBottom + 0.018, 0.0055, wood));
    const cushion = new Mesh(
      new ExtrudeGeometry(toShape(r.cushion), {
        depth: q.cushionTop + below - 2 * nose,
        bevelEnabled: true,
        bevelThickness: nose,
        bevelSize: nose,
        bevelOffset: -nose,
        bevelSegments: 4,
      }),
      q.cushion,
    );
    cushion.position.z = -below + nose;
    g.add(cushion);
  }
  // The pockets' leather tops, joining the rails.
  for (const pk of q.plan.pockets) g.add(pocketLeather(pk.leather, q.cushionTop, mats));

  // The frieze, set well back under the rails (so the corner nets and ball rails hang clear of it),
  // with small recesses where the nets need room.
  const fx = hx - B.friezeInset;
  const fy = hy - B.friezeInset;
  const n = B.cornerRecess;
  const mw = B.middleRecessHalfWidth;
  const md = B.middleRecessDepth;
  g.add(slab(toShape(friezePlan(fx, fy, n, mw, md)), B.friezeBottom, B.mouldingBottom, 0, dark));
  // Base moulding, standing proud of the frieze.
  const lip = 0.012;
  g.add(
    slab(
      toShape(friezePlan(fx + lip, fy + lip, n - lip, mw - lip, md - lip)),
      B.friezeBottom - 0.028,
      B.friezeBottom,
      0.007,
      dark,
    ),
  );

  // Raised panel frames on the frieze between the recesses.
  const frameT = 0.004;
  const frameW = 0.012;
  const pz0 = B.friezeBottom + 0.04;
  const pz1 = B.mouldingBottom - 0.04;
  const frame = (a: Vec2, b: Vec2, out: Vec2) => {
    // A rectangle of four thin strips on the face from a to b (plan), standing out along `out`.
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const cx = (a.x + b.x) / 2 + out.x * frameT * 0.5;
    const cy = (a.y + b.y) / 2 + out.y * frameT * 0.5;
    const rot = Math.atan2(uy, ux);
    const strip = (l: number, h: number, ox: number, z: number) => {
      const m = new Mesh(new BoxGeometry(l, frameT, h), dark);
      m.position.set(cx + ux * ox, cy + uy * ox, z);
      m.rotation.z = rot;
      g.add(m);
    };
    strip(len, frameW, 0, pz0 + frameW / 2);
    strip(len, frameW, 0, pz1 - frameW / 2);
    strip(frameW, pz1 - pz0, -len / 2 + frameW / 2, (pz0 + pz1) / 2);
    strip(frameW, pz1 - pz0, len / 2 - frameW / 2, (pz0 + pz1) / 2);
  };
  const gap = 0.05;
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const x0 = sx * (mw + gap);
      const x1 = sx * (fx - n - gap);
      frame({ x: Math.min(x0, x1), y: sy * fy }, { x: Math.max(x0, x1), y: sy * fy }, { x: 0, y: sy });
    }
  }
  for (const sx of [-1, 1])
    frame({ x: sx * fx, y: -(fy - n - gap) }, { x: sx * fx, y: fy - n - gap }, { x: sx, y: 0 });

  // Legs: four along each long side, under the corners and a third of the way in from them. Each
  // has a square block under the frieze, then the turned leg down to the floor.
  const floorZ = q.cushionTop - B.height;
  const blockTop = B.friezeBottom - 0.028;
  const blockBottom = blockTop - 0.11;
  const brass = mats.brass;
  const legAt: { x: number; y: number; w: number; d: number }[] = [];
  // Evenly spaced along the sides: corner legs at ±cornerX, the others a third of the way in.
  const cornerX = fx + lip - 0.085;
  const innerX = cornerX / 3;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      // Under the corner, flush with the outside of the frieze.
      const cw = 0.17;
      legAt.push({ x: sx * (fx + lip - cw / 2), y: sy * (fy + lip - cw / 2), w: cw, d: cw });
      legAt.push({ x: sx * innerX, y: sy * (fy + lip - 0.085), w: 0.17, d: 0.17 });
    }
  for (const l of legAt) {
    const block = slab(
      toShape([
        { x: l.x - l.w / 2, y: l.y - l.d / 2 },
        { x: l.x + l.w / 2, y: l.y - l.d / 2 },
        { x: l.x + l.w / 2, y: l.y + l.d / 2 },
        { x: l.x - l.w / 2, y: l.y + l.d / 2 },
      ]),
      blockBottom,
      blockTop,
      0.006,
      dark,
    );
    g.add(block);
    const leg = turnedLeg(blockBottom - floorZ, dark, brass);
    leg.position.set(l.x, l.y, floorZ);
    g.add(leg);
  }

  // Pockets.
  const runners = new Map<string, Vec3[]>();
  for (const pk of q.pockets) {
    const built = buildSnookerPocket(
      {
        pocket: pk.pocket,
        outline: pk.outline,
        centre: pk.centre,
        slateEdge: pk.slateEdge,
        jaws: pk.jaws,
        slate: B.slate,
        // Just inside the rail edge, under its overhang, well clear of the frieze.
        runnerOut: hy - 0.03,
        ballRadius: q.table.balls.object.radius,
        wellDepth: B.wellDepth,
        cloth: q.cloth,
        netTop: NET_TOP,
      },
      mats,
    );
    g.add(built.group);
    runners.set(pk.pocket.id, built.runner);
  }
  return { group: g, runners, floorZ };
}

/** The net hangs from just under the leather's lip, all round the hole. */
const NET_TOP = -0.006;

/** Leather tiles for the grain: UVs in tiles of this many metres. */
const LEATHER_TILE = 0.12;

/**
 * A pocket's leather: a rounded band behind the hole from one rail's end to the other (at a corner
 * a quarter ring making the corner of the table; at a middle pocket straight across, deep at its
 * ends and thin in the middle where the hole's back comes closest to the outside). Its top is level with the cushions, below the wooden rails, rolled over into the
 * hole on the inside and down the outside to a short apron with a stitched seam near the top and a
 * scalloped hem. Like moulded leathers it flares at its ends. Inside, its lip turns down a little
 * way into the hole, and the net hangs from just under it.
 */
function pocketLeather(lt: PocketLeather, cushionTop: number, m: SnookerPocketMaterials): Group {
  const g = new Group();
  const B = SNOOKER_BODY;
  // The profile is drawn for a band of nominal width; `at` fits it to the band's real width.
  const ri = 0;
  const ro = 0.024;
  const top = cushionTop + 0.001;
  const seam = top - 0.016;
  const hem = B.railBottom - 0.006;
  // The cross-section, (radius, height), from the bottom of the lining in the hole, over the top,
  // and down the outside to the hem.
  const prof: [number, number][] = [
    // Just inside the hole's lining, so the leather is what shows, its bottom edge tucked back
    // against the lining so there is no gap to see down between them.
    [ri + 0.001, NET_TOP - 0.004],
    [ri - 0.0015, NET_TOP + 0.002],
    [ri - 0.0015, top - 0.012],
    [ri + 0.0015, top - 0.006],
    [ri + 0.005, top - 0.0018],
    [ri + 0.011, top - 0.0003],
    [(ri + ro) / 2, top],
    [ro - 0.011, top - 0.0003],
    [ro - 0.005, top - 0.0018],
    [ro - 0.0005, top - 0.006],
    [ro + 0.0015, top - 0.011],
    [ro + 0.002, seam + 0.002],
    [ro + 0.0012, seam],
    [ro + 0.002, seam - 0.002],
    [ro + 0.002, hem + 0.004],
    [ro + 0.001, hem],
    [ro - 0.003, hem],
  ];
  const mid = (ri + ro) / 2;
  const total = lt.along[lt.along.length - 1]!;
  // A point across the band at profile "radius" r and height z, at point i along it: the inner half
  // of the profile measured from the band's inside edge, the outer half from its outside edge, so
  // the rolls keep their shape however wide the band is.
  const at = (i: number, r: number, z: number) => {
    const a = lt.inside[i]!;
    const b = lt.outside[i]!;
    const w = Math.hypot(b.x - a.x, b.y - a.y);
    const n = { x: (b.x - a.x) / w, y: (b.y - a.y) / w };
    const o = r < mid ? r - ri : w - (ro - r);
    return new Vector3(a.x + n.x * o, a.y + n.y * o, z);
  };
  const normalAt = (i: number) => {
    const a = lt.inside[i]!;
    const b = lt.outside[i]!;
    const w = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / w, y: (b.y - a.y) / w };
  };
  // Moulded leathers flare at their ends, like a bell: the apron outwards and the lip into the
  // hole, more the further down, and the top rises a little where it meets each rail.
  const flare = (t: number) => {
    const e = Math.min(t * total, (1 - t) * total) / 0.04;
    return e < 1 ? (1 - e) * (1 - e) : 0;
  };
  const shaped = (r: number, z: number, t: number): [number, number] => {
    const f = flare(t);
    const rise = 0.003 * f;
    if (r >= mid) {
      const d = Math.min(1, Math.max(0, (top - z) / (top - hem)));
      return [r + 0.014 * f * Math.pow(d, 1.3), z + rise * (1 - d)];
    }
    const d = Math.min(1, Math.max(0, (top - z) / (top - NET_TOP)));
    return [r - 0.007 * f * Math.pow(d, 1.3), z + rise * (1 - d)];
  };
  // The hem is scalloped, as the leathers are cut.
  const lobes = Math.max(4, Math.round(total / 0.018));
  const scallop = (t: number) => 0.004 * Math.sqrt(Math.abs(Math.sin(Math.PI * lobes * t)));
  const hemAt = prof.length - 3;
  const profAt = (t: number): [number, number][] =>
    prof.map(([r, z], i) => shaped(r, i >= hemAt ? z - scallop(t) : z, t));
  const tOf = (i: number) => lt.along[i]! / total;
  const grid: Vector3[][] = lt.inside.map((_, i) => profAt(tOf(i)).map(([r, z]) => at(i, r, z)));
  g.add(new Mesh(gridMesh(grid, LEATHER_TILE), m.leather));
  // The two ends, against the rails' ends: the cross-section, closed along the bottom.
  for (const i of [0, lt.inside.length - 1]) {
    const shape = new Shape(profAt(tOf(i)).map(([r, z]) => new Vector2(r, z)));
    const geo = new ShapeGeometry(shape);
    const pos = geo.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const v = at(i, pos.getX(k), pos.getY(k));
      pos.setXYZ(k, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    g.add(new Mesh(geo, m.leather));
  }
  // White thread where the net is sewn on: a row round the outside, along the seam, and one round
  // the inside of the lip, where the net hangs from.
  const up = new Vector3(0, 0, 1);
  const dashGeo = new BoxGeometry(0.004, 0.0011, 0.0008);
  const row = (r: number, z: number, facing: 1 | -1) => {
    let next = 0;
    lt.inside.forEach((_, i) => {
      if (i === 0 || i === lt.inside.length - 1 || lt.along[i]! < next) return;
      next = lt.along[i]! + 0.006;
      const t = tOf(i);
      const n = normalAt(i);
      const out = new Vector3(n.x * facing, n.y * facing, 0);
      const d = new Mesh(dashGeo, m.stitch);
      d.matrixAutoUpdate = false;
      const [rr, zz] = shaped(r, z, t);
      d.matrix.makeBasis(new Vector3(-out.y, out.x, 0), up, out).setPosition(at(i, rr, zz));
      g.add(d);
    });
  };
  row(ro + 0.0024, seam + 0.0045, 1);
  row(ri - 0.0024, NET_TOP + 0.003, -1);
  return g;
}
