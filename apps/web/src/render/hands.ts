import {
  CapsuleGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Hands in three shapes: an open bridge (fingers spread on the cloth, knuckles raised, the cue in
 * the V of thumb and forefinger), a grip (fingers wrapped round the cue or the rest) and relaxed.
 *
 * Each is built from the wrist (the origin) with the fingers along +y, the back of the hand
 * towards +z and the thumb towards +x (a left hand; a right hand is mirrored).
 */

export type HandShape = 'bridge' | 'grip' | 'relaxed';

/** Where the cue lies in a gripping hand: an axis along x through this point. */
export const GRIP_AXIS = new Vector3(0, 0.072, -0.02);
/** Where the cue rests in the bridge (left hand): the V between thumb and forefinger. */
export const BRIDGE_V = new Vector3(0.02, 0.082, 0.021);

/** How high the V of a flat bridge sits above the surface it rests on (the hand's own scale). */
export const BRIDGE_FLAT_HEIGHT = 0.042;
/** The middle fingertip of the bridge, relative to the V (along the fingers, and up). */
const TIP_FROM_V = { y: 0.084, z: -0.041 };
/** How far the fingers spread to either side of the cue. */
export const BRIDGE_HALF_SPAN = 0.045;

/**
 * A raised bridge: to hold the cue higher (over a ball, or a steep cue), the hand stands up on its
 * fingertips, tipped forward about them, rather than lifting off the cloth. For the V `height` above
 * the surface, returns the forward tilt (radians; 0 is flat), how far the fingertips land ahead of the
 * V, and whether the hand reached that height (a stiff, near-upright hand can go no higher).
 */
export function bridgeTilt(height: number, scale = 1): { tilt: number; ahead: number; reached: boolean } {
  const A = TIP_FROM_V.y * scale;
  const B = -TIP_FROM_V.z * scale;
  // The fingertips stay at the height they have in a flat bridge.
  const need = height - BRIDGE_FLAT_HEIGHT + B;
  const M = Math.hypot(A, B);
  const phi = Math.atan2(B, A);
  const tilt = Math.max(0, Math.asin(Math.min(1, need / M)) - phi);
  return { tilt, ahead: A * Math.cos(tilt) - B * Math.sin(tilt), reached: need <= M };
}

/** The highest the V of a raised bridge can be above the surface. */
export const BRIDGE_MAX_HEIGHT = BRIDGE_FLAT_HEIGHT + TIP_FROM_V.z + Math.hypot(TIP_FROM_V.y, TIP_FROM_V.z);

/** Fingers across the hand (forefinger to little finger), their thickness and length. */
const FINGERS: { x: number; r: number; len: number }[] = [
  { x: 0.024, r: 0.0098, len: 0.92 },
  { x: 0.007, r: 0.0102, len: 1 },
  { x: -0.01, r: 0.0097, len: 0.94 },
  { x: -0.026, r: 0.0088, len: 0.78 },
];

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A finger: a round-ended tube along a curve. */
function finger(points: Vector3[], r: number, geos: BufferGeometry[]): void {
  const curve = new CatmullRomCurve3(points);
  geos.push(new TubeGeometry(curve, 8, r, 6, false));
  const tip = new SphereGeometry(r, 6, 4);
  const end = points[points.length - 1]!;
  tip.translate(end.x, end.y, end.z);
  geos.push(tip);
}

/** A capsule from a to b. */
function bone(a: Vector3, b: Vector3, r: number): BufferGeometry {
  const d = b.clone().sub(a);
  const g = new CapsuleGeometry(r, Math.max(0.001, d.length() - 2 * r), 2, 6);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}

function palm(geos: BufferGeometry[]): void {
  const p = new SphereGeometry(1, 12, 8);
  p.scale(0.041, 0.05, 0.015);
  p.translate(0, 0.045, 0);
  geos.push(p);
}

function bridgeHand(geos: BufferGeometry[]): void {
  palm(geos);
  // Fingers spread forward, arched up at the knuckles, tips down on the cloth.
  for (const f of FINGERS) {
    const k = f.len;
    finger(
      [
        v(f.x, 0.088, 0.004),
        v(f.x * 1.25, 0.088 + 0.035 * k, 0.008),
        v(f.x * 1.5, 0.088 + 0.062 * k, -0.008),
        v(f.x * 1.65, 0.088 + 0.078 * k, -0.02),
      ],
      f.r,
      geos,
    );
  }
  // Thumb raised alongside the forefinger, making the V.
  geos.push(bone(v(0.032, 0.03, 0.002), v(0.036, 0.068, 0.016), 0.011));
  finger([v(0.036, 0.068, 0.016), v(0.033, 0.088, 0.024), v(0.029, 0.104, 0.026)], 0.0095, geos);
}

function gripHand(geos: BufferGeometry[]): void {
  palm(geos);
  // Fingers wrapped round the grip axis: over the far side of the cue and back under it.
  const c = GRIP_AXIS;
  for (const f of FINGERS) {
    const r = 0.023 + (f.r - 0.0085);
    const pts: Vector3[] = [];
    // Angles in the y–z plane round the axis: 0 is straight on along y, π/2 the back of the hand.
    for (const a of [1.2, 0.6, 0, -0.7, -1.4, -2.0])
      pts.push(v(f.x, c.y + r * Math.cos(a), c.z + r * Math.sin(a)));
    pts[0] = v(f.x, 0.085, 0.002);
    finger(pts, f.r, geos);
  }
  // Thumb across the front of the fingers.
  geos.push(bone(v(0.034, 0.028, -0.004), v(0.03, 0.06, -0.03), 0.011));
  finger([v(0.03, 0.06, -0.03), v(0.016, 0.07, -0.046), v(0.0, 0.076, -0.05)], 0.0095, geos);
}

function relaxedHand(geos: BufferGeometry[]): void {
  palm(geos);
  for (const f of FINGERS) {
    const k = f.len;
    finger(
      [
        v(f.x, 0.088, 0.002),
        v(f.x * 1.05, 0.088 + 0.035 * k, -0.006),
        v(f.x * 1.05, 0.088 + 0.062 * k, -0.02),
        v(f.x, 0.088 + 0.075 * k, -0.035),
      ],
      f.r,
      geos,
    );
  }
  geos.push(bone(v(0.032, 0.03, -0.002), v(0.04, 0.065, -0.016), 0.011));
  finger([v(0.04, 0.065, -0.016), v(0.038, 0.085, -0.022), v(0.032, 0.098, -0.026)], 0.0095, geos);
}

/**
 * A hand with all three shapes, one shown at a time. `track` collects geometry for disposal.
 * A right hand is mirrored across x (the thumb on the other side).
 */
export class Hand {
  readonly group = new Group();
  private readonly shapes = new Map<HandShape, Mesh>();
  readonly mirror: number;
  readonly scale: number;

  constructor(side: 'l' | 'r', material: Material, scale: number, track: (g: BufferGeometry) => void) {
    this.mirror = side === 'l' ? 1 : -1;
    this.scale = scale;
    for (const [shape, build] of [
      ['bridge', bridgeHand],
      ['grip', gripHand],
      ['relaxed', relaxedHand],
    ] as const) {
      const geos: BufferGeometry[] = [];
      build(geos);
      for (const g of geos) {
        g.deleteAttribute('uv');
        if (g.index) {
          const flat = g.toNonIndexed();
          g.copy(flat);
          flat.dispose();
        }
      }
      // One mesh per shape.
      const merged = mergeAll(geos);
      if (this.mirror < 0) {
        merged.scale(-1, 1, 1);
        flipWinding(merged);
      }
      merged.scale(scale, scale, scale);
      track(merged);
      const m = new Mesh(merged, material);
      m.visible = shape === 'relaxed';
      this.shapes.set(shape, m);
      this.group.add(m);
    }
  }

  show(shape: HandShape): void {
    for (const [s, m] of this.shapes) m.visible = s === shape;
  }
}

function mergeAll(geos: BufferGeometry[]): BufferGeometry {
  const out = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return out;
}

/** After mirroring, swap two corners of each triangle so faces still point out. */
function flipWinding(g: BufferGeometry): void {
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name).array as Float32Array;
    for (let i = 0; i < a.length; i += 9)
      for (let k = 0; k < 3; k++) {
        const t = a[i + 3 + k]!;
        a[i + 3 + k] = a[i + 6 + k]!;
        a[i + 6 + k] = t;
      }
  }
}
