import { BufferGeometry, CapsuleGeometry, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';

/**
 * Low-poly spectators: rounded limbs and bodies instead of boxes, a few hundred triangles each.
 * The shapes are built once per pose and level of detail, in a frame of their own (x forward, y to
 * the person's left, z up, origin on the seat or the floor), and copied for every person.
 */

export type PersonPart = 'top' | 'legs' | 'skin' | 'hair' | 'shoes' | 'eyes' | 'mouth';

export interface PersonShape {
  part: PersonPart;
  geo: BufferGeometry;
  /** Moves with the person's lean (the upper body). */
  upper: boolean;
}

const UP = new Vector3(0, 1, 0);

/** Detail: 0 the least (slow devices), 2 the most. Spectators number in the hundreds, so every level is lean. */
export type PersonDetail = 0 | 1 | 2;

/** The room's detail (0.5 … 1) as a level for its people. */
export const personDetail = (detail: number): PersonDetail => (detail >= 1 ? 2 : detail >= 0.8 ? 1 : 0);

/** A capsule of radius r from a to b. */
function limb(a: Vector3, b: Vector3, r: number, radial: number, caps = 1): BufferGeometry {
  const d = new Vector3().subVectors(b, a);
  const len = Math.max(0.001, d.length() - 2 * r);
  const g = new CapsuleGeometry(r, len, caps, radial);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.normalize()));
  const m = new Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}

/** A body: a capsule standing from z0 to z1, flattened front to back and broad across the shoulders. */
function body(x: number, z0: number, z1: number, r: number, radial: number, caps: number): BufferGeometry {
  const g = new CapsuleGeometry(r, Math.max(0.001, z1 - z0 - 2 * r), caps, radial);
  g.rotateX(Math.PI / 2);
  g.scale(0.72, 1.35, 1);
  g.translate(x, 0, (z0 + z1) / 2);
  return g;
}

/** Head and hair, the head's centre at (x, 0, z). */
function head(x: number, z: number, d: PersonDetail): PersonShape[] {
  const [w, h] = d === 0 ? [6, 4] : [7, 5];
  const g = new SphereGeometry(0.1, w, h);
  g.scale(1, 0.9, 1.15);
  g.translate(x, 0, z);
  // Hair: a cap over the crown and back of the head.
  const hair = new SphereGeometry(0.107, w, 2, 0, Math.PI * 2, 0, Math.PI * 0.42);
  hair.rotateX(Math.PI / 2);
  hair.rotateY(-0.35);
  hair.scale(1, 0.92, 1.15);
  hair.translate(x - 0.008, 0, z + 0.004);
  const shapes: PersonShape[] = [
    { part: 'skin', geo: g, upper: true },
    { part: 'hair', geo: hair, upper: true },
  ];
  // A face, as far as one shows from the table: two eyes and a mouth, flat patches on the front.
  if (d > 0) {
    const patch = (part: PersonPart, w: number, h: number, y: number, dz: number, turn: number) => {
      const p = new PlaneGeometry(w, h);
      // Stand it up, facing +x, and turn it to lie along the curve of the head.
      p.rotateX(Math.PI / 2);
      p.rotateZ(Math.PI / 2 + turn);
      p.translate(x + 0.101 * Math.cos(turn), y, z + dz);
      shapes.push({ part, geo: p, upper: true });
    };
    for (const s of [-1, 1]) patch('eyes', 0.02, 0.018, s * 0.034, 0.012, s * 0.35);
    patch('mouth', 0.036, 0.009, 0, -0.05, 0);
  }
  return shapes;
}

/** Thighs side by side: one capsule, flattened and as wide as both. */
function lap(x0: number, x1: number, z: number): BufferGeometry {
  const g = limb(new Vector3(x0, 0, z), new Vector3(x1, 0, z), 0.08, 6);
  g.translate(0, 0, -z);
  g.scale(1, 1.6, 0.9);
  g.translate(0, 0, z);
  return g;
}

const cache = new Map<string, PersonShape[]>();
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Someone sitting on a seat at z = 0, facing +x. */
export function seatedShape(d: PersonDetail): PersonShape[] {
  const key = `seated:${d}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const shapes: PersonShape[] = [
    { part: 'top', geo: body(-0.07, 0.04, 0.6, 0.15, d === 0 ? 6 : 7, d === 0 ? 1 : 2), upper: true },
    ...head(-0.05, 0.73, d),
    { part: 'legs', geo: lap(-0.04, 0.36, 0.085), upper: false },
  ];
  // Shins down from the knees to the floor a seat's height below, and a shoe on each.
  const radial = d === 0 ? 5 : 6;
  for (const s of [-1, 1]) {
    shapes.push({
      part: 'legs',
      geo: limb(v(0.37, s * 0.1, 0.09), v(0.36, s * 0.1, -0.38), 0.06, radial),
      upper: false,
    });
    const shoe = limb(v(0.32, s * 0.1, -0.4), v(0.45, s * 0.1, -0.4), 0.045, d === 0 ? 4 : 5);
    shoe.translate(0, 0, 0.4);
    shoe.scale(1, 1.15, 0.75);
    shoe.translate(0, 0, -0.4);
    shapes.push({ part: 'shoes', geo: shoe, upper: false });
  }
  // Arms: from the shoulder down to the hands in the lap.
  if (d === 2)
    for (const s of [-1, 1])
      shapes.push({
        part: 'top',
        geo: limb(v(-0.07, s * 0.21, 0.54), v(0.16, s * 0.17, 0.2), 0.048, 5),
        upper: true,
      });
  cache.set(key, shapes);
  return shapes;
}

/** Someone standing on the floor at z = 0, facing +x. */
export function standingShape(d: PersonDetail): PersonShape[] {
  const key = `standing:${d}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const radial = d === 0 ? 5 : 6;
  const shapes: PersonShape[] = [
    { part: 'top', geo: body(0, 0.8, 1.44, 0.15, d === 0 ? 6 : 7, d === 0 ? 1 : 2), upper: true },
    ...head(0.01, 1.58, d),
  ];
  for (const s of [-1, 1]) {
    shapes.push({
      part: 'legs',
      geo: limb(v(0, s * 0.09, 0.02), v(0, s * 0.09, 0.9), 0.075, radial),
      upper: false,
    });
    if (d > 0)
      shapes.push({
        part: 'top',
        geo: limb(v(0, s * 0.22, 1.36), v(0.03, s * 0.24, 0.84), 0.048, radial),
        upper: true,
      });
  }
  cache.set(key, shapes);
  return shapes;
}
