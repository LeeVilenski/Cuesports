import type { TableGeometry, Segment } from '@cuesports/physics';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';

/**
 * Builds the six physical cushion sections independently. Straight rail runs are separate pieces;
 * each pocket jaw is a short, angled facing which terminates at the pocket rather than being hidden
 * inside one continuous rectangular cushion extrusion.
 *
 * The collision nose remains the physics geometry. These meshes are visual construction only.
 */
export function buildSnookerCushionAssemblies(
  geometry: TableGeometry,
  width: number,
  top: number,
  below: number,
  material: MeshStandardMaterial,
): Group {
  const result = new Group();
  const height = top + below;

  const addSection = (segment: Segment, widthScale = 1) => {
    const dx = segment.b.x - segment.a.x;
    const dy = segment.b.y - segment.a.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-5) return;
    const mx = (segment.a.x + segment.b.x) / 2;
    const my = (segment.a.y + segment.b.y) / 2;
    let nx = -dy / length;
    let ny = dx / length;
    if (mx * nx + my * ny < 0) { nx = -nx; ny = -ny; }
    const w = width * widthScale;
    const mesh = new Mesh(new BoxGeometry(length + 0.0015, w, height), material);
    mesh.position.set(mx + nx * w / 2, my + ny * w / 2, (top - below) / 2);
    mesh.rotation.z = Math.atan2(dy, dx);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    result.add(mesh);
  };

  // Six independent straight runs: two on each long side and one on each short side.
  for (const segment of geometry.segments)
    if (segment.kind === 'rail') addSection(segment);

  // The angled jaw facings are individual sections and stop at the pocket mouth.
  for (const segment of geometry.segments)
    if (segment.kind === 'jaw') addSection(segment, 0.94);

  return result;
}
