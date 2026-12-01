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
 * Hands in three shapes: an open bridge (jointed fingers spread on the cloth, knuckles raised, the cue
 * in the V of thumb and forefinger; raised on its fingertips to hold the cue higher), a grip (fingers wrapped round the cue or the rest) and relaxed.
 *
 * Each is built from the wrist (the origin) with the fingers along +y, the back of the hand
 * towards +z and the thumb towards +x (a left hand; a right hand is mirrored).
 */

export type HandShape = 'bridge' | 'grip' | 'relaxed';

/** Where the cue lies in a gripping hand: an axis along x through this point. */
export const GRIP_AXIS = new Vector3(0, 0.072, -0.02);
/** Where the cue rests in the bridge (left hand): the V between thumb and forefinger. */
export const BRIDGE_V = new Vector3(0.02, 0.082, 0.021);

/** Fingers across the hand (forefinger to little finger), their thickness and length. */
const FINGERS: { x: number; r: number; len: number }[] = [
  { x: 0.024, r: 0.0098, len: 0.92 },
  { x: 0.007, r: 0.0102, len: 1 },
  { x: -0.01, r: 0.0097, len: 0.94 },
  { x: -0.026, r: 0.0088, len: 0.78 },
];

/** How high the V of a flat bridge sits above the surface it rests on (the hand's own scale). */
export const BRIDGE_FLAT_HEIGHT = 0.042;
/** How far the fingers spread to either side of the cue. */
export const BRIDGE_HALF_SPAN = 0.045;

/** Knuckle (MCP) of each finger in the bridge hand, and the lengths of its three bones. */
const KNUCKLE = { y: 0.088, z: 0.004 };
const PHALANX = [0.044, 0.027, 0.021];
/** How far the fingertips splay sideways, beyond the knuckles' own spread. */
const SPLAY = 0.65;
/** The end joint (DIP) bends with the middle one (PIP), as real fingers do. */
const DIP_COUPLING = 0.7;
/** How far the palm tips forward for the highest bridge; the fingers bend down for the rest. */
const MAX_PITCH = (50 * Math.PI) / 180;
/** Knuckle-to-fingertip distance as a share of the finger's length: relaxed, and at the most. */
const REACH = 0.78;
const REACH_MAX = 0.93;

const fingerLength = (f: { len: number }) => (PHALANX[0]! + PHALANX[1]! + PHALANX[2]!) * f.len;

/** Height of a hand-local point above the wrist, for a palm pitched forward by `pitch`. */
const rise = (y: number, z: number, pitch: number) => -y * Math.sin(pitch) + z * Math.cos(pitch);

/**
 * The highest the V can be with the ring finger (the shorter of the three that bear the hand) still
 * reaching the surface; the little finger curls up off it before then.
 */
function maxHeightAt(pitch: number): number {
  const f = FINGERS[2]!;
  const knuckleAboveV = rise(KNUCKLE.y, KNUCKLE.z, pitch) - rise(BRIDGE_V.y, BRIDGE_V.z, pitch);
  return REACH_MAX * fingerLength(f) + f.r - knuckleAboveV;
}

/** The highest the V of a raised bridge can be above the surface (the hand's own scale). */
export const BRIDGE_MAX_HEIGHT = maxHeightAt(MAX_PITCH);

/** How far the palm tips forward for the V `height` above the surface (hand-local units). */
function pitchFor(height: number): number {
  const k = (height - BRIDGE_FLAT_HEIGHT) / (BRIDGE_MAX_HEIGHT - BRIDGE_FLAT_HEIGHT);
  return MAX_PITCH * Math.min(1, Math.max(0, k));
}

/** One finger of a bridge: its four joint positions (knuckle to fingertip centre) in hand-local space. */
export type FingerJoints = [Vector3, Vector3, Vector3, Vector3];

/**
 * The jointed fingers of a bridge whose V is `height` above the surface (hand-local units), with the
 * palm pitched forward by `pitch`. Each fingertip is placed with its pad on the surface, a relaxed
 * reach ahead of the knuckle and splayed out; the three bones are then bent to reach it, the end
 * joint following the middle one and the joints bulging up (towards the back of the hand).
 */
export function bridgeFingers(height: number, pitch = pitchFor(height)): FingerJoints[] {
  // The wrist's height above the surface, so that the V is at `height`.
  const wrist = height - rise(BRIDGE_V.y, BRIDGE_V.z, pitch);
  const up = new Vector3(0, -Math.sin(pitch), Math.cos(pitch));
  const forward = new Vector3(0, Math.cos(pitch), Math.sin(pitch));
  return FINGERS.map((f) => {
    const L = fingerLength(f);
    const root = new Vector3(f.x, KNUCKLE.y, KNUCKLE.z);
    const drop = wrist + root.dot(up) - f.r;
    const lateral = f.x * SPLAY;
    const reach = Math.min(REACH_MAX * L, Math.max(REACH * L, Math.hypot(drop, lateral) + 0.004));
    const ahead = Math.sqrt(Math.max(0, reach * reach - drop * drop - lateral * lateral));
    const target = root
      .clone()
      .addScaledVector(forward, ahead)
      .addScaledVector(up, -drop)
      .add(new Vector3(lateral, 0, 0));
    return bendFinger(
      root,
      target,
      new Vector3(0, 0, 1),
      PHALANX.map((l) => l * f.len) as [number, number, number],
    );
  });
}

/**
 * A three-bone finger from `root` reaching `target`, bulging towards `dorsal`. The middle joint's
 * bend is found by bisection (the reach shrinks as it bends), then the chain is turned onto the target.
 */
function bendFinger(
  root: Vector3,
  target: Vector3,
  dorsal: Vector3,
  l: [number, number, number],
): FingerJoints {
  const toTarget = target.clone().sub(root);
  const d = toTarget.length();
  const a = toTarget.normalize();
  let n = dorsal.clone().addScaledVector(a, -dorsal.dot(a));
  if (n.lengthSq() < 1e-10) n = new Vector3(0, 1, 0).addScaledVector(a, -a.y);
  n.normalize();
  // In the plane (a, n): bone directions at angles 0, −φ, −φ(1 + c) from the first bone.
  const chain = (phi: number) => {
    const p1 = { x: l[0], y: 0 };
    const p2 = { x: p1.x + l[1] * Math.cos(-phi), y: p1.y + l[1] * Math.sin(-phi) };
    const t = -phi * (1 + DIP_COUPLING);
    return [p1, p2, { x: p2.x + l[2] * Math.cos(t), y: p2.y + l[2] * Math.sin(t) }] as const;
  };
  const MAX_BEND = 1.7;
  /** A finger that can't reach curls up, pointing towards the target, rather than hanging straight. */
  const CURL = 0.9;
  let lo = 0;
  let hi = MAX_BEND;
  const span = (phi: number) => Math.hypot(chain(phi)[2].x, chain(phi)[2].y);
  if (d >= span(0.15)) lo = hi = CURL;
  else if (d <= span(MAX_BEND)) lo = MAX_BEND;
  for (let i = 0; i < 24 && hi - lo > 1e-5; i++) {
    const mid = (lo + hi) / 2;
    if (span(mid) > d) lo = mid;
    else hi = mid;
  }
  const pts = chain((lo + hi) / 2);
  // Turn the chain so its end lies along a.
  const end = pts[2];
  const rot = -Math.atan2(end.y, end.x);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const place = (p: { x: number; y: number }) =>
    root
      .clone()
      .addScaledVector(a, p.x * c - p.y * s)
      .addScaledVector(n, p.x * s + p.y * c);
  return [root.clone(), place(pts[0]), place(pts[1]), place(pts[2])];
}

/**
 * How a bridge with its V `height` above the surface sits (world units, for a hand of `scale`): how far
 * the palm tips forward, how far the fingertips land ahead of the V, and whether the hand reaches.
 */
export function bridgeFit(height: number, scale = 1): { pitch: number; ahead: number; reached: boolean } {
  const h = height / scale;
  const pitch = pitchFor(h);
  const tip = bridgeFingers(h, pitch)[1]![3];
  const forward = new Vector3(0, Math.cos(pitch), Math.sin(pitch));
  const ahead = tip.clone().sub(BRIDGE_V).dot(forward) * scale;
  return { pitch, ahead, reached: h <= BRIDGE_MAX_HEIGHT + 1e-9 };
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = new Vector3(0, 1, 0);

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
  // The fingers are jointed (see Hand.poseBridge); the thumb is raised alongside the forefinger,
  // making the V.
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
  /** The bridge's jointed fingers: three bones each, posed in hand-local space (unmirrored, unscaled). */
  private readonly fingers = new Group();
  private readonly bones: Mesh[][] = [];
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
    // A negative scale mirrors the right hand (three.js keeps the faces the right way out).
    this.fingers.scale.set(this.mirror * scale, scale, scale);
    this.fingers.visible = false;
    this.group.add(this.fingers);
    for (const f of FINGERS) {
      const row: Mesh[] = [];
      PHALANX.forEach((l, i) => {
        // Each bone a little thinner than the one before; round ends make the joints.
        const g = new CapsuleGeometry(f.r * (1 - 0.06 * i), l * f.len, 3, 7);
        track(g);
        const m = new Mesh(g, material);
        row.push(m);
        this.fingers.add(m);
      });
      this.bones.push(row);
    }
    this.poseBridge(BRIDGE_FLAT_HEIGHT * scale);
  }

  show(shape: HandShape): void {
    for (const [s, m] of this.shapes) m.visible = s === shape;
    this.fingers.visible = shape === 'bridge';
  }

  /**
   * Bends the bridge's fingers for its V `height` above the surface (world units) and returns how far
   * the palm tips forward, which the hand must be turned by.
   */
  poseBridge(height: number): number {
    const h = height / this.scale;
    const { pitch } = bridgeFit(height, this.scale);
    bridgeFingers(h, pitch).forEach((joints, i) => {
      const row = this.bones[i]!;
      for (let k = 0; k < 3; k++) {
        const a = joints[k]!;
        const b = joints[k + 1]!;
        const m = row[k]!;
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
      }
    });
    return pitch;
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
