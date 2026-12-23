import { BufferAttribute, MeshBasicMaterial, Vector3, type BufferGeometry, type IUniform } from 'three';

/**
 * Spectators that move. A room's people are one merged mesh, however many there are, so the vertex
 * shader moves them: each vertex carries, in bytes, how far it goes when its person stands up,
 * claps and parts their hands, with a number per person so that no two do it together.
 */

export interface CrowdUniforms {
  uTime: IUniform<number>;
  /** Shares of the crowd: clapping, standing, starting forward at a near miss. */
  uClap: IUniform<number>;
  uRise: IUniform<number>;
  uGasp: IUniform<number>;
}

/** How a vertex moves, in the person's own frame (x forward, y left, z up), metres. */
export interface VertexMove {
  rise: Vector3;
  clap: Vector3;
  /** Hands apart, on top of `clap`. */
  open: Vector3;
}

const NAMES = ['crowdRise', 'crowdClap', 'crowdOpen'] as const;

/** Gives a shape its moves, turned by `rot` like the shape. `seed` 0 … 1 is the person's; `upper`: above the waist. */
export function setMoves(
  g: BufferGeometry,
  rot: number,
  seed: number,
  upper: boolean,
  move: (p: Vector3, out: VertexMove) => void,
): void {
  const pos = g.getAttribute('position');
  const out: VertexMove = { rise: new Vector3(), clap: new Vector3(), open: new Vector3() };
  const p = new Vector3();
  const arrays = NAMES.map(() => new Int8Array(pos.count * 4));
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  const byte = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 127);
  for (let i = 0; i < pos.count; i++) {
    move(p.fromBufferAttribute(pos, i), out);
    [out.rise, out.clap, out.open].forEach((d, k) => {
      const a = arrays[k]!;
      a[i * 4] = byte(d.x * c - d.y * s);
      a[i * 4 + 1] = byte(d.x * s + d.y * c);
      a[i * 4 + 2] = byte(d.z);
      a[i * 4 + 3] = byte(k === 0 ? seed : upper ? 1 : 0);
    });
  }
  NAMES.forEach((name, k) => g.setAttribute(name, new BufferAttribute(arrays[k]!, 4, true)));
}

/** Turns the moves with the frame the shape is put down in (`x`, `y`: where its x axis points). */
export function turnMoves(g: BufferGeometry, x: number, y: number): void {
  for (const name of NAMES) {
    const a = g.getAttribute(name);
    for (let i = 0; i < a.count; i++) {
      const [dx, dy] = [a.getX(i), a.getY(i)];
      a.setXY(i, dx * x - dy * y, dx * y + dy * x);
    }
  }
}

export function crowdMaterial(): { mat: MeshBasicMaterial; uniforms: CrowdUniforms } {
  const uniforms: CrowdUniforms = {
    uTime: { value: 0 },
    uClap: { value: 0 },
    uRise: { value: 0 },
    uGasp: { value: 0 },
  };
  const mat = new MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 crowdRise, crowdClap, crowdOpen;
uniform float uTime, uClap, uRise, uGasp;
// Whether the person numbered n is one of the share, easing in and out as the share passes them.
float crowdIn(float share, float n) { return smoothstep(0.0, 0.25, share * 1.25 - n); }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float seed = crowdRise.w;
float clap = crowdIn(uClap, seed);
float up = max(crowdIn(uRise, fract(seed * 13.7)), 0.16 * crowdIn(uGasp, fract(seed * 7.3)));
float beat = sin(uTime * (20.0 + 8.0 * fract(seed * 5.1)) + seed * 40.0);
transformed += crowdRise.xyz * up + (crowdClap.xyz + crowdOpen.xyz * (0.5 + 0.5 * beat)) * clap;
// Too far off to have arms drawn, a clapping crowd still stirs.
transformed.z += 0.008 * beat * clap * crowdClap.w;`,
      );
  };
  mat.customProgramCacheKey = () => 'crowd';
  return { mat, uniforms };
}
