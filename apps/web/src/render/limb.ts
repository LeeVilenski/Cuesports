import {
  Bone,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
  type Material,
} from 'three';

/**
 * A limb as one smooth skinned tube from a joint, through a bend (elbow or knee), to its end
 * (wrist or ankle), instead of two rigid pieces with a ball at the bend. Two bones: the upper one
 * from the root to the bend, the lower from the bend on; skin near the bend follows both, so it
 * bends like an arm or leg rather than hinging.
 */

const UP = new Vector3(0, 1, 0);
const tmp = new Vector3();
const q = new Quaternion();

export interface LimbChain {
  /** The bones, placed every frame by `poseLimb`. Add them to the scene with the meshes. */
  bones: [Bone, Bone];
  skeleton: Skeleton;
  /** Lengths of the two parts in the bind pose. */
  upper: number;
  lower: number;
}

/** Two bones, bound straight up +y: the upper from 0 to `upper`, the lower from there for `lower`. */
export function limbChain(upper: number, lower: number): LimbChain {
  const a = new Bone();
  const b = new Bone();
  // Not parented to each other: each is placed in the character's frame directly, so stretching
  // one never stretches the other.
  const inverses = [new Matrix4(), new Matrix4().makeTranslation(0, -upper, 0)];
  return { bones: [a, b], skeleton: new Skeleton([a, b], inverses), upper, lower };
}

export interface TubeOpts {
  /** (radius, height) pairs up the tube in the bind pose, from y0 to y1. */
  profile: [number, number][];
  segments?: number;
  /** Half the length of the stretch over which the skin passes from one bone to the other. */
  blend?: number;
  /** Close the ends (a tube that shows its ends, such as a sleeve, is left open). */
  closed?: boolean;
}

/** A skinned tube on a chain: a lathe along +y, weighted to the bones by height. */
export function limbTube(chain: LimbChain, material: Material, o: TubeOpts): SkinnedMesh {
  const pts = o.profile.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y));
  if (o.closed !== false) {
    pts.unshift(new Vector2(1e-4, pts[0]!.y));
    pts.push(new Vector2(1e-4, pts[pts.length - 1]!.y));
  }
  const geo = new LatheGeometry(pts, o.segments ?? 14);
  geo.computeVertexNormals();
  const pos = geo.getAttribute('position');
  const idx: number[] = [];
  const w: number[] = [];
  const blend = o.blend ?? 0.04;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.min(1, Math.max(0, (y - (chain.upper - blend)) / (2 * blend)));
    const k = t * t * (3 - 2 * t);
    idx.push(0, 1, 0, 0);
    w.push(1 - k, k, 0, 0);
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
  const mesh = new SkinnedMesh(geo, material);
  mesh.bind(chain.skeleton, new Matrix4());
  // The bind pose stands at the origin; the posed limb is anywhere round the table.
  mesh.frustumCulled = false;
  return mesh;
}

interface P3 {
  x: number;
  y: number;
  z: number;
}

/** Points the chain from `root` through `bend` to `end`, stretching each part to fit. */
export function poseLimb(chain: LimbChain, root: P3, bend: P3, end: P3): void {
  place(chain.bones[0], root, bend, chain.upper);
  place(chain.bones[1], bend, end, chain.lower);
}

function place(bone: Bone, a: P3, b: P3, base: number): void {
  tmp.set(b.x - a.x, b.y - a.y, b.z - a.z);
  const l = tmp.length();
  bone.position.set(a.x, a.y, a.z);
  if (l > 1e-6) bone.quaternion.copy(q.setFromUnitVectors(UP, tmp.multiplyScalar(1 / l)));
  bone.scale.set(1, l > 1e-6 ? l / base : 1, 1);
}
