import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { Guide, GuideShape } from '../game/guide';
import { clippedCircle, type PositionRing, type Vec2 } from '../game/position-ring';

const Z = 0.0015;

/** Thin lines on the cloth: cue-ball path, ghost ball, object-ball direction and tangent line. */
export class GuideView {
  readonly group = new Group();
  private readonly path = this.line('#ffffff', 0.75);
  private readonly ghost = new LineLoop(
    new BufferGeometry(),
    new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }),
  );
  private readonly object = this.line('#f2c14e', 0.9);
  private readonly tangent = this.line('#9fd3ff', 0.5);
  /** The Position ring (career): a dark disc with a darker rim, cut off at the cushions. */
  private readonly disc = this.ringMesh(0.22);
  private readonly rim = this.ringMesh(0.5);

  constructor() {
    this.group.add(this.ghost);
    this.group.renderOrder = 2;
    // The lines get new points every frame, so bounds worked out once can't be trusted (they cut
    // the guide out of the magnifier's small view).
    this.group.traverse((o) => (o.frustumCulled = false));
  }

  private ringMesh(opacity: number): Mesh {
    const m = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ color: '#000000', transparent: true, opacity, depthWrite: false }),
    );
    // Under the guide lines.
    m.renderOrder = 1;
    m.visible = false;
    this.group.add(m);
    return m;
  }

  /** Shows (or hides) the Position ring, inside `half` (half the playfield: the cushion noses). */
  setRing(r: PositionRing | null, half?: Vec2): void {
    this.disc.visible = this.rim.visible = r !== null;
    if (!r) return;
    const box = half ?? { x: Infinity, y: Infinity };
    const N = 96;
    const z = Z * 0.5;
    const outer = clippedCircle(r, 1, box, N);
    const inner = clippedCircle(r, 0.94, box, N);
    // The disc: a fan from the centre (always on the cloth) out to the inner edge of the rim.
    const disc: number[] = [];
    for (let k = 0; k < N; k++) {
      const a = inner[k]!;
      const b = inner[k + 1]!;
      disc.push(r.centre.x, r.centre.y, z, a.x, a.y, z, b.x, b.y, z);
    }
    // The rim: a band between the two edges; where both lie on a cushion it has no width.
    const rim: number[] = [];
    for (let k = 0; k < N; k++) {
      const [i0, i1, o0, o1] = [inner[k]!, inner[k + 1]!, outer[k]!, outer[k + 1]!];
      rim.push(i0.x, i0.y, z, o0.x, o0.y, z, o1.x, o1.y, z, i0.x, i0.y, z, o1.x, o1.y, z, i1.x, i1.y, z);
    }
    this.set3(this.disc, disc);
    this.set3(this.rim, rim);
  }

  private set3(m: Mesh, pts: number[]): void {
    m.geometry.setAttribute('position', new Float32BufferAttribute(pts, 3));
    m.geometry.computeBoundingSphere();
  }

  private line(color: string, opacity: number): Line {
    const l = new Line(
      new BufferGeometry(),
      new LineBasicMaterial({ color, transparent: true, opacity, depthTest: true }),
    );
    this.group.add(l);
    return l;
  }

  private set(l: Line, pts: number[]): void {
    l.geometry.setAttribute('position', new Float32BufferAttribute(pts, 3));
    l.geometry.computeBoundingSphere();
    l.visible = pts.length > 0;
  }

  /**
   * Draws a guide. With a shape (career matches) the object-ball and cue-ball lines are the ones
   * your Vision allows, and may be missing or carry on past a cushion.
   */
  update(g: Guide | null, shape?: GuideShape): void {
    this.group.visible = g !== null;
    if (!g) return;
    this.set(this.path, [g.from.x, g.from.y, Z, g.end.x, g.end.y, Z]);
    if (g.ghost) {
      const pts: number[] = [];
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        pts.push(g.ghost.x + Math.cos(a) * g.radius, g.ghost.y + Math.sin(a) * g.radius, Z);
      }
      this.ghost.geometry.setAttribute('position', new Float32BufferAttribute(pts, 3));
      this.ghost.visible = true;
    } else this.ghost.visible = false;
    if (shape) {
      const flat = (pts: { x: number; y: number }[]) => pts.flatMap((p) => [p.x, p.y, Z]);
      this.set(this.object, flat(shape.object));
      this.set(this.tangent, flat(shape.cue));
      return;
    }
    if (g.object) {
      const { from, dir } = g.object;
      this.set(this.object, [from.x, from.y, Z, from.x + dir.x * 0.35, from.y + dir.y * 0.35, Z]);
    } else this.set(this.object, []);
    if (g.ghost && g.tangent) {
      const { ghost, tangent } = g;
      this.set(this.tangent, [
        ghost.x,
        ghost.y,
        Z,
        ghost.x + tangent.x * 0.25,
        ghost.y + tangent.y * 0.25,
        Z,
      ]);
    } else this.set(this.tangent, []);
  }
}
