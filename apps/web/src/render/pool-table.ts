import type { Vec2 } from '@cuesports/shared';
import {
  BoxGeometry,
  BufferGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  Vector2,
} from 'three';
import { roundedRect, slab } from './snooker-table';

/**
 * A pool table's body, after modern match tables: rails with rounded edges that overhang a framed
 * apron, a moulding along the bottom of the apron, and square tapered legs (four, or six on long
 * tables) standing under it.
 */
export const POOL_BODY = {
  /** Radius of the rails' outer corners, seen from above. */
  cornerRadius: 0.018,
  /** Rounding of the rails' top and bottom edges. */
  railRound: 0.005,
  /** The rails come down this far below the cloth, overhanging the apron. */
  railBottom: -0.03,
  /** How far the apron is set in under the rails. */
  apronInset: 0.016,
  /** Thickness of the apron's boards. */
  apronThickness: 0.022,
  apronBottom: -0.215,
  /** The moulding along the bottom of the apron: its height and how far it stands proud. */
  mouldingHeight: 0.024,
  mouldingProud: 0.008,
  /** Half the width of a leg at its top. */
  legHalf: 0.062,
};

/**
 * A leg's profile from the floor up, as (half-width, fraction of the height): a square foot, a
 * long taper widening upwards, a collar, and the block under the apron.
 */
const LEG_PROFILE: [number, number][] = [
  [0.0001, 0],
  [0.05, 0],
  [0.052, 0.01],
  [0.052, 0.05],
  [0.046, 0.06],
  [0.042, 0.08],
  [0.054, 0.8],
  [0.06, 0.81],
  [0.06, 0.83],
  [0.055, 0.84],
  [0.062, 0.85],
  [0.062, 1],
  [0.0001, 1],
];

/** A square tapered leg of the given height, standing on z = 0. */
function leg(height: number, mat: MeshStandardMaterial): Mesh {
  // A lathe with four sides is a square in section: radius = half-width x √2, turned 45° so the
  // faces line up with the table.
  const geo: BufferGeometry = new LatheGeometry(
    LEG_PROFILE.map(([w, h]) => new Vector2(w * Math.SQRT2, h * height)),
    4,
    Math.PI / 4,
  );
  const m = new Mesh(geo, mat);
  m.rotation.x = Math.PI / 2;
  return m;
}

const rectPath = (hx: number, hy: number): Path =>
  new Path([new Vector2(-hx, -hy), new Vector2(hx, -hy), new Vector2(hx, hy), new Vector2(-hx, hy)]);

export interface PoolBodyParams {
  /** Outer half-sizes of the rails. */
  hx: number;
  hy: number;
  railTop: number;
  /** The cut-out in the rails for the cushions and pockets. */
  railHole: readonly Vec2[];
  /** The rails' wood; the apron and legs are a darker shade of it. */
  wood: MeshStandardMaterial;
  floorZ: number;
}

export function buildPoolBody(q: PoolBodyParams): Group {
  const B = POOL_BODY;
  const g = new Group();

  // Rails: rounded along the top and along the underside of the overhang.
  const rail: Shape = roundedRect(q.hx, q.hy, B.cornerRadius);
  rail.holes.push(new Path(q.railHole.map((p) => new Vector2(p.x, p.y))));
  g.add(slab(rail, B.railBottom, q.railTop, B.railRound, q.wood));

  // The apron and legs: the same wood, a few shades darker and a little less glossy.
  const dark = q.wood.clone();
  dark.color.multiplyScalar(0.5);
  dark.roughness = Math.min(1, q.wood.roughness + 0.1);

  // Apron: a frame of boards set in under the rails, open in the middle for the pocket wells.
  const ax = q.hx - B.apronInset;
  const ay = q.hy - B.apronInset;
  const inner = rectPath(ax - B.apronThickness, ay - B.apronThickness);
  const apron = roundedRect(ax, ay, 0.008);
  apron.holes.push(inner);
  g.add(slab(apron, B.apronBottom, B.railBottom + 0.001, 0, dark));

  // Moulding along the bottom of the apron.
  const mx = ax + B.mouldingProud;
  const my = ay + B.mouldingProud;
  const moulding = roundedRect(mx, my, 0.012);
  moulding.holes.push(rectPath(ax - B.apronThickness, ay - B.apronThickness));
  const mouldingBottom = B.apronBottom - B.mouldingHeight;
  g.add(slab(moulding, mouldingBottom, B.apronBottom + 0.002, 0.006, dark));

  // A board closing the underside, below the pocket wells.
  const board = new Mesh(
    new BoxGeometry(2 * (ax - B.apronThickness), 2 * (ay - B.apronThickness), 0.012),
    dark,
  );
  board.position.z = B.apronBottom + 0.006;
  g.add(board);

  // Legs: grain running up them, faces flat-shaded so the taper reads.
  const legMat = dark.clone();
  legMat.flatShading = true;
  if (dark.map) {
    const map = dark.map.clone();
    map.center.set(0.5, 0.5);
    map.rotation = Math.PI / 2;
    map.repeat.set(1, 2);
    map.needsUpdate = true;
    legMat.map = map;
  }
  const height = mouldingBottom - q.floorZ;
  const lx = mx - B.legHalf - 0.004;
  const ly = my - B.legHalf - 0.004;
  const xs = 2 * lx > 3 ? [-lx, 0, lx] : [-lx, lx];
  for (const x of xs)
    for (const y of [-ly, ly]) {
      const l = leg(height, legMat);
      l.position.set(x, y, q.floorZ);
      g.add(l);
    }
  return g;
}
