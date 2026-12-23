import { mergeStatic } from './merge';
import { wellCentre } from './well';
import {
  dropEdgePoints,
  dropOutline,
  tableTrim,
  tableGeometry,
  type TableGeometry,
} from '@cuesports/physics';
import type { TableSpec, Vec2 } from '@cuesports/shared';
import {
  BackSide,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  ShapeGeometry,
  RepeatWrapping,
  Shape,
  type Texture,
} from 'three';
import { type Vec3 } from './snooker-pocket';
import { buildPoolBody } from './pool-table';
import { buildSnookerBody, slab } from './snooker-table';
import { snookerPlan } from './snooker-rails';
import { clothColour, clothTexture, woodTexture } from './textures';

export interface TableView {
  group: Group;
  /** Height of the top of the wooden rail. */
  railTop: number;
  /** Where potted balls come to rest at the bottom of each pocket's well. */
  pocketRest: Map<string, Vec2>;
  /** Snooker: the path a potted ball's centre rolls along the wire runners, from under the net. */
  pocketRunners: Map<string, Vec3[]>;
  outer: { hx: number; hy: number };
  /** Height of the floor (below the cloth, so negative). */
  floorZ: number;
  dispose(): void;
}

/**
 * The inner outline of the cushions, walking anticlockwise around the table: along each rail, then
 * into each pocket along one jaw (knuckle, facing), round the back of the pocket and out along the
 * other jaw. It comes from the same segments the physics uses, so what you see is what the balls hit.
 */
function innerOutline(geo: TableGeometry): Vec2[] {
  const angle = (p: Vec2) => Math.atan2(p.y, p.x);
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  // A carom table: the nose line is just the rectangle.
  if (geo.pockets.length === 0) {
    const { halfLength: x, halfWidth: y } = geo;
    return [
      { x: -x, y: -y },
      { x, y: -y },
      { x, y },
      { x: -x, y },
    ];
  }
  const pockets = [...geo.pockets].sort((a, b) => angle(a.position) - angle(b.position));
  const pts: Vec2[] = [];
  for (const p of pockets) {
    const jaw = (i: number) => geo.segments.filter((s) => s.id.startsWith(`jaw:${p.id}:${i}:`));
    const j0 = jaw(0);
    const j1 = jaw(1);
    if (!j0.length || !j1.length) continue;
    // Path from tip 0 along its jaw, round the far side of the hole (so no cushion shows inside
    // it), and back out along jaw 1.
    const end0 = j0[j0.length - 1]!.b;
    const end1 = j1[j1.length - 1]!.b;
    const path: Vec2[] = [
      ...j0.map((s) => s.a),
      end0,
      ...arcAround(p.position, backRadius(geo, p.id) + 0.001, end0, end1, p.axis),
      ...[...j1].reverse().map((s) => s.a),
    ];
    // Walk anticlockwise: start from whichever tip comes first going round the table.
    const phi = angle(p.position);
    const first = wrap(angle(path[0]!) - phi);
    const last = wrap(angle(path[path.length - 1]!) - phi);
    pts.push(...(first < last ? path : path.reverse()));
  }
  return pts;
}

const TAU = Math.PI * 2;

/** Depth of the pocket wells below the slate. */
export const WELL_DEPTH = 0.16;

/** Radius of the back of the pocket (the physics closes the pocket with an arc this far from its centre). */
function backRadius(geo: TableGeometry, pocketId: string): number {
  const p = geo.pockets.find((x) => x.id === pocketId)!;
  const back = geo.segments.filter((s) => s.id.startsWith(`back:${pocketId}:`));
  const q = back[0]?.a ?? p.position;
  return Math.hypot(q.x - p.position.x, q.y - p.position.y) || p.fallRadius;
}

const LIP_RADIUS = 0.005;

/** Distance from p to the closed polyline `line`. */
function distanceTo(line: readonly Vec2[], p: Vec2): number {
  let best = Infinity;
  for (let i = 0; i < line.length; i++) {
    const a = line[i]!;
    const b = line[(i + 1) % line.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return best;
}

/**
 * Tilts the flat top of an extruded cushion (at height `top`) into a slope: `low` along the nose
 * line, rising to `high` `width` back from it. The physics only knows the nose line, which stays put.
 */
function slopeTop(
  g: BufferGeometry,
  nose: readonly Vec2[],
  top: number,
  low: number,
  high: number,
  width: number,
): void {
  const pos = g.getAttribute('position');
  const seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getZ(i) - top) > 1e-6) continue;
    const x = pos.getX(i);
    const y = pos.getY(i);
    const key = `${x.toFixed(5)},${y.toFixed(5)}`;
    let z = seen.get(key);
    if (z === undefined) {
      const t = Math.min(1, distanceTo(nose, { x, y }) / width);
      // Eased, so the slope rolls off the nose rather than starting at a crease.
      z = low + (high - low) * Math.sin((t * Math.PI) / 2);
      seen.set(key, z);
    }
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}

/** A strip of cloth curving down over the slate edge, from the edge into the hole. */
function clothLip(edge: Vec2[], centre: Vec2, material: MeshStandardMaterial): Mesh {
  const steps = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  edge.forEach((e, i) => {
    const dx = centre.x - e.x;
    const dy = centre.y - e.y;
    const l = Math.hypot(dx, dy);
    const nx = dx / l;
    const ny = dy / l;
    for (let k = 0; k <= steps; k++) {
      const phi = ((k / steps) * Math.PI) / 2;
      const out = LIP_RADIUS * Math.sin(phi);
      pos.push(e.x + nx * out, e.y + ny * out, -LIP_RADIUS * (1 - Math.cos(phi)));
    }
    if (i > 0) {
      for (let k = 0; k < steps; k++) {
        const a = (i - 1) * (steps + 1) + k;
        const b = i * (steps + 1) + k;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const lipMat = material.clone();
  lipMat.side = DoubleSide;
  return new Mesh(g, lipMat);
}

const mod = (a: number) => ((a % TAU) + TAU) % TAU;

/** Points on a circle from the direction of `from` to the direction of `to`, passing `through`. */
function arcAround(c: Vec2, r: number, from: Vec2, to: Vec2, through: Vec2, steps = 24): Vec2[] {
  const a0 = Math.atan2(from.y - c.y, from.x - c.x);
  const a1 = Math.atan2(to.y - c.y, to.x - c.x);
  const at = Math.atan2(through.y, through.x);
  const pos = mod(a1 - a0);
  const sweep = mod(at - a0) < pos ? pos : pos - TAU;
  const pts: Vec2[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = a0 + (sweep * k) / steps;
    pts.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
  }
  return pts;
}

/** Rectangle outline pushed outwards around each pocket so the cut-out clears the pocket hole. */
function railOutline(geo: TableGeometry, hx: number, hy: number, clearance: number): Vec2[] {
  const out: Vec2[] = [];
  const corners: [Vec2, Vec2, Vec2][] = [
    [
      { x: -hx, y: -hy },
      { x: hx, y: -hy },
      { x: 0, y: -1 },
    ],
    [
      { x: hx, y: -hy },
      { x: hx, y: hy },
      { x: 1, y: 0 },
    ],
    [
      { x: hx, y: hy },
      { x: -hx, y: hy },
      { x: 0, y: 1 },
    ],
    [
      { x: -hx, y: hy },
      { x: -hx, y: -hy },
      { x: -1, y: 0 },
    ],
  ];
  for (const [a, b, n] of corners) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.ceil(len / 0.004);
    for (let k = 0; k < steps; k++) {
      let p = { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps };
      for (const pk of geo.pockets) {
        const r = pk.fallRadius + clearance;
        const dx = p.x - pk.position.x;
        const dy = p.y - pk.position.y;
        if (dx * dx + dy * dy < r * r) {
          // Push along the outward normal until outside the circle.
          const b2 = dx * n.x + dy * n.y;
          const c2 = dx * dx + dy * dy - r * r;
          const s = -b2 + Math.sqrt(Math.max(0, b2 * b2 - c2));
          p = { x: p.x + n.x * s, y: p.y + n.y * s };
        }
      }
      out.push(p);
    }
  }
  // Straight runs become single edges. Left as 4 mm steps, a sharp corner (where no pocket circle
  // reaches it, as on a snooker table's tight corners) folds into a loop when a bevel offsets it by
  // more than a step, and the triangulator then fills the cap right across the table.
  return out.filter((p, i) => {
    const a = out[(i - 1 + out.length) % out.length]!;
    const b = out[(i + 1) % out.length]!;
    const cross = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
    const dot = (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y);
    return Math.abs(cross) > 1e-12 || dot <= 0;
  });
}

/**
 * The cloth's plan on a snooker table: the rectangle (half-sizes ex, ey) with its corners rounded
 * about (cx, cy), so it stays inside the table's rounded corners.
 */
function clothPlan(ex: number, ey: number, cx: number, cy: number, r: number): Vec2[] {
  const pts: Vec2[] = [];
  for (const [sx, sy] of [
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    // Where the circle meets the two sides, then round between them.
    const yOnSide = cy + Math.sqrt(Math.max(0, r * r - (ex - cx) ** 2));
    const xOnTop = cx + Math.sqrt(Math.max(0, r * r - (ey - cy) ** 2));
    const a0 = Math.atan2(yOnSide - cy, ex - cx);
    const a1 = Math.atan2(ey - cy, xOnTop - cx);
    const corner: Vec2[] = [];
    for (let k = 0; k <= 12; k++) {
      const a = a0 + ((a1 - a0) * k) / 12;
      corner.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    const mirrored = corner.map((q) => ({ x: sx * q.x, y: sy * q.y }));
    // Anticlockwise: corners whose mirroring flips the turn are walked backwards.
    pts.push(...(sx * sy > 0 ? mirrored : mirrored.reverse()));
  }
  return pts;
}

const toShape = (pts: Vec2[]): Shape => new Shape(pts.map((p) => ({ x: p.x, y: p.y }) as never));
const toPath = (pts: Vec2[]): Path => new Path(pts.map((p) => ({ x: p.x, y: p.y }) as never));

/**
 * Builds the table. `env` is the room's environment map: parts of the table the canopy does not
 * light (the sides and legs of a snooker table) take more of it.
 */
/**
 * `clothHex` overrides the cloth colour (the player's choice); by default it is the table's own.
 * `fine` adds the costlier surface detail: sheen on the cloth, clearcoat on the wood, pearl sights.
 */
export function buildTableView(
  table: TableSpec,
  env?: Texture | null,
  clothHex = clothColour(table),
  fine = true,
): TableView {
  const geo = tableGeometry(table);
  const group = new Group();
  const hl = table.playfield.length / 2;
  const hw = table.playfield.width / 2;
  const trim = tableTrim(table);
  const CUSHION_WIDTH = trim.cushionWidth;
  const RAIL_WIDTH = trim.railWidth;
  const cushionTop = table.cushion.noseHeight + trim.cushionTopAboveNose;
  const railTop = table.cushion.noseHeight + trim.railTopAboveNose;
  const hx = hl + CUSHION_WIDTH + RAIL_WIDTH;
  const hy = hw + CUSHION_WIDTH + RAIL_WIDTH;
  // Chinese 8-ball (heyball) tables are built like snooker tables: leathers, nets and a wooden body.
  const snooker = table.id.startsWith('snooker') || table.id.startsWith('chinese');

  // Snooker tables are built as six rails joined by the pockets, which round off the corners.
  const plan = snooker
    ? snookerPlan(geo, { hl, hw, cushionWidth: CUSHION_WIDTH, railWidth: RAIL_WIDTH })
    : null;
  // The holes are exactly the physics drop areas: a ball over one of these falls.
  const drops = new Map(table.pockets.map((p) => [p.id, dropOutline(geo, p.id)]));
  // Snooker holes open on back past the drop area to the leather (where no ball can go).
  const holes = new Map(
    table.pockets.map((p) => [
      p.id,
      plan?.pockets.find((q) => q.pocket.id === p.id)?.hole ?? drops.get(p.id)!,
    ]),
  );
  // Cloth with real holes cut at the pockets, so you can see down into them: slightly larger than
  // the cushion line so it shows inside the pocket mouths, and always wider than every hole (a hole
  // crossing the cloth's edge breaks the triangulation, leaving cloth across the back of it).
  const holePts = [...holes.values()].flat();
  const ex = Math.max(hl + CUSHION_WIDTH + 0.06, ...holePts.map((q) => Math.abs(q.x) + 0.008));
  const ey = Math.max(hw + CUSHION_WIDTH + 0.06, ...holePts.map((q) => Math.abs(q.y) + 0.008));
  const clothShape = toShape(
    plan
      ? clothPlan(ex, ey, hx - plan.cornerRadius, hy - plan.cornerRadius, plan.cornerRadius - 0.01)
      : [
          { x: -ex, y: -ey },
          { x: ex, y: -ey },
          { x: ex, y: ey },
          { x: -ex, y: ey },
        ],
  );
  for (const outline of holes.values()) clothShape.holes.push(toPath(outline));
  const clothGeo = new ShapeGeometry(clothShape, 32);
  const pos = clothGeo.getAttribute('position');
  const uv = clothGeo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, (pos.getX(i) + ex) / (2 * ex), (pos.getY(i) + ey) / (2 * ey));
  // Baize is a napped wool: a soft sheen at grazing angles, lighter than the cloth itself.
  const sheenOf = (k: number) => new Color(clothHex).lerp(new Color('#ffffff'), 0.25).multiplyScalar(k);
  const clothMat = fine
    ? new MeshPhysicalMaterial({
        map: clothTexture(table, ex, ey, clothHex),
        roughness: 0.9,
        metalness: 0,
        sheen: 1,
        sheenRoughness: 0.45,
        sheenColor: sheenOf(0.16),
      })
    : new MeshStandardMaterial({ map: clothTexture(table, ex, ey, clothHex), roughness: 0.92, metalness: 0 });
  const cloth = new Mesh(clothGeo, clothMat);
  group.add(cloth);

  // Cushions: from the nose line out to the rail, covered in cloth.
  const cushionColour = new Color(clothHex).multiplyScalar(0.92);
  const cushionMat = fine
    ? new MeshPhysicalMaterial({
        color: cushionColour,
        roughness: 0.88,
        sheen: 1,
        sheenRoughness: 0.45,
        sheenColor: sheenOf(0.2),
      })
    : new MeshStandardMaterial({ color: cushionColour, roughness: 0.9 });
  // Snooker cushions are built rail by rail, with the rest of the snooker body.
  if (!snooker) {
    const cushionOuter = railOutline(geo, hl + CUSHION_WIDTH + 0.01, hw + CUSHION_WIDTH + 0.01, 0.012);
    const cushionShape = toShape(cushionOuter.slice().reverse());
    cushionShape.holes.push(toPath(innerOutline(geo)));
    const below = 0.01;
    const cushionGeo = new ExtrudeGeometry(cushionShape, { depth: cushionTop + below, bevelEnabled: false });
    // Pool cushions slope: low at the nose, rising to meet the rail (just under its rounded edge).
    slopeTop(
      cushionGeo,
      innerOutline(geo),
      cushionTop + below,
      table.cushion.noseHeight + 0.001 + below,
      railTop - 0.0045 + below,
      CUSHION_WIDTH,
    );
    const cushions = new Mesh(cushionGeo, cushionMat);
    cushions.position.z = -below;
    group.add(cushions);
  }

  // Wooden rails with cut-outs around the pockets.
  const wood = woodTexture();
  wood.wrapS = wood.wrapT = RepeatWrapping;
  wood.repeat.set(4, 4);
  // Polished wood: a lacquer coat over a satin grain.
  const woodMat = fine
    ? new MeshPhysicalMaterial({
        map: wood,
        roughness: 0.5,
        metalness: 0,
        clearcoat: 0.45,
        clearcoatRoughness: 0.32,
      })
    : new MeshStandardMaterial({ map: wood, roughness: 0.45, metalness: 0 });
  const railHole = railOutline(geo, hl + CUSHION_WIDTH, hw + CUSHION_WIDTH, 0.012);

  // Pockets: a hole dropping below the slate. Pool tables have a black liner round the back of the
  // hole over a dark well; snooker tables have leathers, cloth-lined holes, nets and ball rails.
  if (snooker) woodMat.color.set('#a25a40'); // Polished mahogany, against the tan leathers.
  const linerMat = new MeshStandardMaterial({ color: '#1d1917', roughness: 0.55, metalness: 0 });
  const rollMat = new MeshStandardMaterial({ color: '#33291f', roughness: 0.42, metalness: 0 });
  const bandMat = new MeshStandardMaterial({ color: '#b9b2a3', roughness: 0.34, metalness: 0.75 });
  const wallMat = new MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.9, side: BackSide });
  const floorMat = new MeshStandardMaterial({ color: '#151210', roughness: 1 });
  const hidden = new MeshBasicMaterial({ visible: false });
  const rest = new Map<string, Vec2>();
  let runners = new Map<string, Vec3[]>();
  const snookerPockets: Parameters<typeof buildSnookerBody>[0]['pockets'][number][] = [];
  for (const p of table.pockets) {
    const outline = drops.get(p.id)!;
    const centre = wellCentre(outline);
    rest.set(p.id, centre);
    // Cloth lip: the cloth rolls over the rounded slate edge (BCA: 1/8–1/4" radius) into the hole.
    const edgeInfo = geo.drops.get(p.id);
    const edge = dropEdgePoints(geo, p.id);
    if (edgeInfo && edge.length > 1) group.add(clothLip(edge, edgeInfo.centre, cushionMat));
    const inner = backRadius(geo, p.id);

    if (snooker) {
      snookerPockets.push({
        pocket: p,
        outline: holes.get(p.id)!,
        centre,
        slateEdge: edge,
        jaws: [0, 1].map((i) => {
          const segs = geo.segments.filter((s) => s.id.startsWith(`jaw:${p.id}:${i}:`));
          return [segs[0]!.a, ...segs.map((s) => s.b)];
        }),
      });
      continue;
    }

    // Well: the drop outline extruded down below the slate, seen from inside.
    const wellShape = toShape(outline);
    const well = new Mesh(new ExtrudeGeometry(wellShape, { depth: WELL_DEPTH, bevelEnabled: false }), [
      hidden,
      wallMat,
    ]);
    well.position.z = -WELL_DEPTH;
    const floor = new Mesh(new ShapeGeometry(wellShape), floorMat);
    floor.position.z = -WELL_DEPTH + 0.001;
    group.add(well, floor);

    // Liner: wraps the rail round the back of the hole, open towards the table, its top rounded
    // and standing just proud of the rail.
    const outer = Math.max(inner + 0.032, p.fallRadius + 0.02);
    const at = Math.atan2(p.axis.y, p.axis.x);
    const half = (115 * Math.PI) / 180;
    const u = new Shape();
    u.absarc(p.position.x, p.position.y, outer, at - half, at + half, false);
    u.absarc(p.position.x, p.position.y, inner, at + half, at - half, true);
    group.add(slab(u, -0.02, railTop + 0.0015, 0.0035, linerMat));
    // A satin metal band where the liner meets the wood, and a rolled leather edge round the hole.
    const arc = (r0: number, r1: number, a: number) => {
      const s = new Shape();
      s.absarc(p.position.x, p.position.y, r1, at - a, at + a, false);
      s.absarc(p.position.x, p.position.y, r0, at + a, at - a, true);
      return s;
    };
    group.add(slab(arc(outer - 0.0005, outer + 0.0045, half), -0.02, railTop + 0.0022, 0.0015, bandMat));
    group.add(
      slab(arc(inner - 0.001, inner + 0.009, half * 0.98), railTop - 0.012, railTop + 0.005, 0.0045, rollMat),
    );
  }

  let floorZ = -0.8;
  if (plan) {
    const body = buildSnookerBody({
      table,
      trim,
      railTop,
      cushionTop,
      hx,
      hy,
      plan,
      pockets: snookerPockets,
      wood: woodMat,
      cloth: cushionMat,
      cushion: cushionMat,
      env: env ?? null,
    });
    group.add(body.group);
    runners = body.runners;
    floorZ = body.floorZ;
  } else {
    group.add(buildPoolBody({ hx, hy, railTop, railHole, wood: woodMat, floorZ }));
  }

  // Sights on the rails of pool tables: mother-of-pearl diamonds inlaid in the wood, pointing at
  // the cloth.
  if (!table.id.startsWith('snooker')) {
    const sightMat = fine
      ? new MeshPhysicalMaterial({
          color: '#efe9dc',
          roughness: 0.22,
          clearcoat: 1,
          clearcoatRoughness: 0.05,
          iridescence: 0.7,
          iridescenceIOR: 1.5,
        })
      : new MeshStandardMaterial({ color: '#efe6cf', roughness: 0.3 });
    const diamond = new Shape();
    diamond.moveTo(0, -0.0095);
    diamond.lineTo(0.0055, 0);
    diamond.lineTo(0, 0.0095);
    diamond.lineTo(-0.0055, 0);
    diamond.closePath();
    const sightGeo = new ShapeGeometry(diamond);
    const rx = hl + CUSHION_WIDTH + RAIL_WIDTH / 2;
    const ry = hw + CUSHION_WIDTH + RAIL_WIDTH / 2;
    const add = (x: number, y: number, across: boolean) => {
      const m = new Mesh(sightGeo, sightMat);
      m.position.set(x, y, railTop + 0.0003);
      if (across) m.rotation.z = Math.PI / 2;
      group.add(m);
    };
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue;
      const x = -hl + (i * table.playfield.length) / 8;
      add(x, ry, false);
      add(x, -ry, false);
    }
    for (let i = 1; i < 4; i++) {
      const y = -hw + (i * table.playfield.width) / 4;
      add(rx, y, true);
      add(-rx, y, true);
    }
  }

  // Floor.
  const floor = new Mesh(
    new PlaneGeometry(30, 30),
    new MeshStandardMaterial({ color: '#16110d', roughness: 1 }),
  );
  floor.position.z = floorZ;
  group.add(floor);

  const merged = mergeStatic(group);
  // The canopy's shadows (balls, cue, player) fall on the table.
  merged.traverse((o) => {
    if ((o as Mesh).isMesh) o.receiveShadow = true;
  });
  return {
    group: merged,
    railTop,
    pocketRest: rest,
    pocketRunners: runners,
    outer: { hx, hy },
    floorZ,
    dispose() {
      merged.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            (m as MeshStandardMaterial).map?.dispose();
            m.dispose();
          }
        }
      });
    },
  };
}
