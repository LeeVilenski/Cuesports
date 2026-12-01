import type { TableGeometry, Segment } from '@cuesports/physics';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';

/**
 * Six independent snooker cushion runs, plus the individual angled jaw facings around the pockets.
 * Each section has a sloping cloth-covered top: lower at the nose, rising towards the wooden rail.
 * These are visual meshes only; collision remains governed by TableGeometry.
 */
export function buildSnookerCushionAssemblies(
  geometry: TableGeometry,
  width: number,
  top: number,
  below: number,
  material: MeshStandardMaterial,
): Group {
  const result = new Group();
  const noseTop = top - 0.012;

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

    // Local section coordinates: x along the cushion, y from the nose outwards, z vertical.
    // The upper face rises from the nose towards the rail, giving the characteristic cushion fall.
    const vertices = [
      -length / 2, 0, -below,
      -length / 2, w, -below,
      -length / 2, 0, noseTop,
      -length / 2, w, top,
       length / 2, 0, -below,
       length / 2, w, -below,
       length / 2, 0, noseTop,
       length / 2, w, top,
    ];
    const indices = [
      0, 4, 5, 0, 5, 1,       // underside
      2, 3, 7, 2, 7, 6,       // sloping baize top
      0, 2, 6, 0, 6, 4,       // nose face
      1, 5, 7, 1, 7, 3,       // outer face
      0, 1, 3, 0, 3, 2,       // first end
      4, 6, 7, 4, 7, 5,       // second end
    ];
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, material);
    mesh.position.set(mx + nx * w / 2, my + ny * w / 2, 0);
    const leftX = -dy / length;
    const leftY = dx / length;
    const normalSign = nx * leftX + ny * leftY >= 0 ? 1 : -1;
    mesh.rotation.z = Math.atan2(dy, dx) + (normalSign < 0 ? Math.PI : 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    result.add(mesh);
  };

  // The physics geometry splits the four sides into six straight runs between pocket jaws.
  for (const segment of geometry.segments)
    if (segment.kind === 'rail') addSection(segment);

  // Each jaw's rounded knuckle and straight facing is a distinct cushion section, not a single
  // continuous rectangular block wrapped around the table.
  for (const segment of geometry.segments)
    if (segment.kind === 'jaw') addSection(segment, 0.94);

  return result;
}
