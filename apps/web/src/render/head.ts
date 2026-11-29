import {
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type Material,
} from 'three';
import type { Facial, HairStyle } from './figure';

/**
 * A head sculpted from one dense sphere: skull, jaw and chin, a nose, brow and cheekbones pushed
 * and pulled out of the same surface, so there are no seams where parts meet. Eyes sit in sockets
 * under lids; hair and beards are shells grown out of the same surface, thinning to nothing at
 * their edges so they blend into the skin; stubble, lips and a little colour in the cheeks are
 * painted into the skin's vertex colours.
 *
 * Local frame: +z is the face, +y up, +x the head's left. Sizes in metres (before the figure's
 * own scale).
 */

export interface HeadLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  facial: Facial;
  eyes: string;
}

const SX = 0.082;
const SY = 0.1;
const SZ = 0.092;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (x: number, y: number): number => Math.exp(-x * x - y * y);

/** Height of the mouth on the unit sphere (y of the direction). */
const MOUTH_Y = -0.44;

/** The head's surface in the direction d (a unit vector). */
function surface(d: Vector3, out = new Vector3()): Vector3 {
  const { x, y, z } = d;
  out.set(x * SX, y * SY, z * SZ);
  // Jaw: narrower towards the chin, the chin a little forward and down; the back of the lower
  // head tucks in towards the neck.
  if (y < 0) {
    const t = -y;
    out.x *= 1 - 0.2 * t * t;
    if (z > 0) {
      out.z += 0.01 * t * z;
      out.y -= 0.012 * t * z * z;
    } else out.z *= 1 - 0.18 * t;
  }
  // Temples a touch flatter; the forehead fuller.
  if (y > 0 && z > 0) out.z += 0.004 * y * z;
  const front = Math.max(0, z);
  let push = 0;
  // Nose: from the bridge between the eyes down to the tip, fuller at the tip.
  const tip = smooth(0.05, -0.22, y);
  push += 0.017 * (0.45 + 0.55 * tip) * gauss(x / (0.075 + 0.04 * tip), (y + 0.1) / 0.14) * front;
  // Nostrils' wings.
  for (const s of [-1, 1]) push += 0.004 * gauss((x - s * 0.08) / 0.05, (y + 0.2) / 0.04) * front;
  // Brow ridge over the eyes, and the sockets under it.
  for (const s of [-1, 1]) {
    push += 0.004 * gauss((x - s * 0.36) / 0.2, (y - 0.25) / 0.07) * front;
    push -= 0.0045 * gauss((x - s * 0.36) / 0.13, (y - 0.08) / 0.1) * front;
    // Cheekbones.
    push += 0.004 * gauss((x - s * 0.55) / 0.15, (y + 0.12) / 0.1) * front;
  }
  // Lips: a slight fullness, the line between them a little in.
  push += 0.004 * gauss(x / 0.2, (y - MOUTH_Y) / 0.07) * front;
  push -= 0.0025 * gauss(x / 0.17, (y - MOUTH_Y) / 0.015) * front;
  // Chin.
  push += 0.006 * gauss(x / 0.32, (y + 0.8) / 0.12) * front;
  if (push) out.addScaledVector(d, push);
  return out;
}

const tA = new Vector3();
const tB = new Vector3();
const pA = new Vector3();
const pB = new Vector3();

/** The outward normal of the surface in the direction d. */
function normalAt(d: Vector3): Vector3 {
  const up = Math.abs(d.y) < 0.95 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const t1 = tA.crossVectors(up, d).normalize();
  const t2 = tB.crossVectors(d, t1).normalize();
  const e = 0.01;
  const a = surface(d.clone().addScaledVector(t1, e).normalize(), pA).clone();
  a.sub(surface(d.clone().addScaledVector(t1, -e).normalize(), pB));
  const b = surface(d.clone().addScaledVector(t2, e).normalize(), pA).clone();
  b.sub(surface(d.clone().addScaledVector(t2, -e).normalize(), pB));
  const n = new Vector3().crossVectors(a, b).normalize();
  return n.dot(d) < 0 ? n.negate() : n;
}

const dir = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();

/** How far hair covers the head in the direction d (0 … 1), by style. */
function hairMask(d: Vector3, style: HairStyle): number {
  if (style === 'bald') {
    // Close-shaved round the back and over the ears only.
    const back = smooth(0.2, -0.3, d.z);
    return back * smooth(-0.45, -0.3, d.y) * smooth(0.3, 0.1, d.y);
  }
  // The hairline: high on the forehead, down past the ears at the sides, to the nape at the back.
  const front = style === 'crop' ? 0.55 : style === 'swept' ? 0.46 : 0.5;
  const nape = style === 'long' ? -0.9 : -0.42;
  const k = (1 - d.z) / 2; // 0 at the face, 1 at the back
  let line = front + (nape - front) * smooth(0, 1, k);
  // Temples: the line comes back a little over the outer forehead, then sideburns in front of the ears.
  const side = Math.abs(d.x);
  if (d.z > 0) line += 0.08 * smooth(0.3, 0.6, side) * smooth(0.4, 0.75, d.z);
  const burn = smooth(0.65, 0.85, side) * smooth(-0.35, -0.1, d.z) * smooth(0.35, 0.15, d.z);
  line += (Math.min(line, -0.05) - line) * burn;
  return smooth(line, line + 0.2, d.y);
}

/** Thickness of hair in the direction d. */
function hairDepth(d: Vector3, style: HairStyle): number {
  switch (style) {
    case 'bald':
      return 0.0012;
    case 'crop':
      return 0.0035;
    case 'short':
      return 0.0075 * (0.7 + 0.3 * d.y);
    case 'swept':
      // Volume swept up off the forehead.
      return 0.008 + 0.012 * gauss(d.x / 0.5, (d.y - 0.65) / 0.25) * Math.max(0, d.z + 0.3);
    case 'long':
      return 0.01 + 0.012 * smooth(0.2, -0.6, d.y) * smooth(0.3, -0.4, d.z);
    case 'curly': {
      const bumps = 0.5 + 0.5 * Math.sin(d.x * 40) * Math.sin(d.y * 37) * Math.sin(d.z * 43);
      return 0.011 + 0.006 * bumps;
    }
  }
}

/** Where a beard grows (0 … 1): jaw, chin and upper lip, clear of the lips themselves. */
function beardMask(d: Vector3, facial: Facial): number {
  if (facial === 'none') return 0;
  const front = smooth(-0.35, 0.1, d.z);
  const lips = 1 - gauss(d.x / 0.2, (d.y - MOUTH_Y) / 0.07);
  const moustache =
    gauss(d.x / 0.3, (d.y - (MOUTH_Y + 0.12)) / 0.06) *
    smooth(0.6, 0.8, d.z) *
    smooth(0.04, 0.1, MOUTH_Y + 0.2 - d.y);
  if (facial === 'moustache') return Math.min(1, moustache * 1.6) * lips;
  // Below the cheekbones, down round the jaw to the chin, joining the sideburns.
  const jaw = smooth(-0.25, -0.5, d.y) * front * smooth(0.9, 0.75, Math.abs(d.x) - 0.25 * d.y);
  const cheek = smooth(-0.1, -0.35, d.y) * smooth(0.65, 0.88, Math.abs(d.x)) * front;
  return Math.min(1, Math.max(jaw, cheek, moustache)) * lips;
}

/**
 * The surface with hair and beard grown out of it: the same surface raised where they grow,
 * rising gently from nothing at the hairline, so skin and hair are one smooth piece.
 */
function grown(d: Vector3, look: HeadLook, beardy: boolean, out = new Vector3()): Vector3 {
  surface(d, out);
  let h = 0;
  if (look.hairStyle !== 'bald')
    h += hairDepth(d, look.hairStyle) * smooth(0.35, 1, hairMask(d, look.hairStyle));
  if (beardy) {
    const depth = look.facial === 'beard' ? 0.006 + 0.004 * smooth(-0.5, -0.9, d.y) : 0.0035;
    h += depth * smooth(0.35, 1, beardMask(d, look.facial));
  }
  return h ? out.addScaledVector(d, h) : out;
}

/** The outward normal of the grown surface in the direction d. */
function grownNormal(d: Vector3, look: HeadLook, beardy: boolean): Vector3 {
  const up = Math.abs(d.y) < 0.95 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const t1 = new Vector3().crossVectors(up, d).normalize();
  const t2 = new Vector3().crossVectors(d, t1).normalize();
  const e = 0.006;
  const at = (a: Vector3, k: number) => grown(d.clone().addScaledVector(a, k).normalize(), look, beardy);
  const a = at(t1, e).sub(at(t1, -e));
  const b = at(t2, e).sub(at(t2, -e));
  const n = new Vector3().crossVectors(a, b).normalize();
  return n.dot(d) < 0 ? n.negate() : n;
}

export interface HeadKit {
  /** Collects geometry and materials for disposal. */
  geo<G extends BufferGeometry>(g: G): G;
  mat<M extends Material>(m: M): M;
}

export function buildHead(look: HeadLook, kit: HeadKit): Face {
  const head = new Group();
  const skinColour = new Color(look.skin);
  const hairColour = new Color(look.hair);

  // The skin: a dense sphere pushed into shape, its texture seam at the back of the head. Normals
  // come from the surface itself, so the seam never shows as a crease.
  const g = new SphereGeometry(1, 88, 66, -Math.PI / 2);
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const p = new Vector3();
  const beardy = look.facial === 'beard' || look.facial === 'moustache';
  for (let i = 0; i < pos.count; i++) {
    const d = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    grown(d, look, beardy, p);
    pos.setXYZ(i, p.x, p.y, p.z);
    const n = grownNormal(d, look, beardy);
    nrm.setXYZ(i, n.x, n.y, n.z);
  }

  // The skin's colours, worked out for every texel: lips, a little warmth in the cheeks,
  // stubble, and the hair and beard, so hairlines are as smooth as the texture.
  const lip = skinColour.clone().lerp(new Color('#b0605a'), 0.45);
  const blush = skinColour.clone().lerp(new Color('#d9806e'), 1);
  const shadow = skinColour.clone().lerp(hairColour, 0.75).multiplyScalar(0.85);
  const hairTone = hairColour.clone().multiplyScalar(0.9);
  const stubble = look.facial === 'stubble' ? 0.5 : look.facial === 'beard' ? 0.35 : 0;
  const c = new Color();
  const colourAt = (d: Vector3): Color => {
    c.copy(skinColour);
    const front = Math.max(0, d.z);
    let cheek = 0;
    for (const s of [-1, 1]) cheek += 0.1 * gauss((d.x - s * 0.5) / 0.18, (d.y + 0.25) / 0.14) * front;
    c.lerp(blush, cheek);
    c.lerp(lip, gauss(d.x / 0.17, (d.y - MOUTH_Y) / 0.045) * front);
    if (stubble) c.lerp(shadow, stubble * beardMask(d, 'beard'));
    if (beardy) c.lerp(hairTone, smooth(0.25, 0.6, beardMask(d, look.facial)));
    const hm = hairMask(d, look.hairStyle);
    if (look.hairStyle === 'bald') c.lerp(shadow, 0.55 * hm);
    else c.lerp(hairTone, smooth(0.25, 0.6, hm));
    return c;
  };
  const W = 512;
  const H = 256;
  const data = new Uint8Array(W * H * 4);
  const d = new Vector3();
  const srgb = new Color();
  for (let y = 0; y < H; y++) {
    // Row 0 is v = 0, the bottom of the sphere (under the chin); the last row is the crown.
    const theta = (1 - (y + 0.5) / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const phi = -Math.PI / 2 + ((x + 0.5) / W) * Math.PI * 2;
      d.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
      srgb.copy(colourAt(d)).convertLinearToSRGB();
      const k = (y * W + x) * 4;
      data[k] = Math.round(srgb.r * 255);
      data[k + 1] = Math.round(srgb.g * 255);
      data[k + 2] = Math.round(srgb.b * 255);
      data[k + 3] = 255;
    }
  }
  const map = new DataTexture(data, W, H);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const skin = kit.mat(new MeshStandardMaterial({ map, roughness: 0.68 }));
  head.add(new Mesh(kit.geo(g), skin));

  const hairMat = kit.mat(
    new MeshStandardMaterial({ color: hairColour.clone().multiplyScalar(0.9), roughness: 0.85 }),
  );

  // Ears.
  const skinPlain = kit.mat(new MeshStandardMaterial({ color: look.skin, roughness: 0.6 }));
  for (const s of [-1, 1]) {
    const d = dir(s, 0.02, -0.1);
    const at = grown(d, look, false);
    const ear = new Mesh(kit.geo(new SphereGeometry(0.021, 12, 10)), skinPlain);
    ear.scale.set(0.42, 1.12, 0.72);
    ear.position.copy(at).addScaledVector(d, 0.002);
    ear.rotation.y = s * 0.25;
    head.add(ear);
  }

  // Eyes: set into the sockets, only their fronts showing, between an upper and a lower lid.
  // The eyeballs turn to look; the lids and brows move with the expression.
  const white = kit.mat(new MeshStandardMaterial({ color: '#efebe4', roughness: 0.35 }));
  const iris = kit.mat(new MeshStandardMaterial({ color: look.eyes, roughness: 0.3 }));
  const pupil = kit.mat(new MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.2 }));
  const browMat = kit.mat(
    new MeshStandardMaterial({ color: hairColour.clone().multiplyScalar(0.9), roughness: 0.9 }),
  );
  const ballGeo = kit.geo(new SphereGeometry(0.0118, 16, 12));
  const upperGeo = kit.geo(new SphereGeometry(0.0127, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.45));
  const lowerGeo = kit.geo(new SphereGeometry(0.0125, 16, 6, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.36));
  // Iris and pupil: caps on the eyeball's surface (flat discs would poke out through the lids).
  const cap = (r: number, angle: number) => {
    const g = new SphereGeometry(r, 24, 4, 0, Math.PI * 2, 0, angle);
    g.rotateX(Math.PI / 2);
    return kit.geo(g);
  };
  const irisGeo = cap(0.01184, 0.6);
  const pupilGeo = cap(0.01188, 0.27);
  const browGeo = kit.geo(new SphereGeometry(1, 12, 6));
  const eyes: FaceEye[] = [];
  for (const s of [-1, 1]) {
    const d = dir(s * 0.36, 0.085, 0.93);
    const at = surface(d);
    const n = normalAt(d);
    const eye = new Group();
    eye.position.copy(at).addScaledVector(n, -0.0058);
    const ball = new Group();
    ball.add(new Mesh(ballGeo, white));
    ball.add(new Mesh(irisGeo, iris), new Mesh(pupilGeo, pupil));
    const upper = new Mesh(upperGeo, skinPlain);
    const lower = new Mesh(lowerGeo, skinPlain);
    eye.add(ball, upper, lower);
    head.add(eye);

    // Brow: a thin arc along the brow ridge.
    const bd = dir(s * 0.37, 0.27, 0.89);
    const brow = new Mesh(browGeo, browMat);
    brow.scale.set(0.017, 0.0028, 0.004);
    const browAt = surface(bd).addScaledVector(normalAt(bd), 0.0012);
    brow.position.copy(browAt);
    head.add(brow);
    eyes.push({ side: s, eye, ball, upper, lower, brow, browAt });
  }

  // The line between the lips.
  const md = dir(0, MOUTH_Y, 0.86);
  const mouth = new Mesh(
    browGeo,
    kit.mat(
      new MeshStandardMaterial({ color: skinColour.clone().lerp(new Color('#3a1614'), 0.7), roughness: 0.7 }),
    ),
  );
  mouth.scale.set(0.0165, 0.0014, 0.0026);
  mouth.position.copy(surface(md)).addScaledVector(normalAt(md), -0.0006);
  head.add(mouth);

  // Curls: a few rounded tufts round the crown.
  if (look.hairStyle === 'curly') {
    const tuft = kit.geo(new SphereGeometry(0.016, 8, 6));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const ring = i % 2 ? 0.55 : 0.85;
      const d = dir(Math.cos(a) * ring, 0.75 - ring * 0.25, Math.sin(a) * ring - 0.1);
      if (hairMask(d, 'curly') < 0.5) continue;
      const t = new Mesh(tuft, hairMat);
      t.position.copy(surface(d)).addScaledVector(d, 0.008);
      t.scale.set(1, 0.75, 1);
      head.add(t);
    }
  }
  const face: Face = {
    group: head,
    express(e: Expression) {
      for (const E of eyes) setEye(E, e);
    },
  };
  face.express({ yaw: 0, pitch: 0, focus: 0, closed: 0 });
  return face;
}

interface FaceEye {
  side: number;
  eye: Group;
  ball: Group;
  upper: Mesh;
  lower: Mesh;
  brow: Mesh;
  browAt: Vector3;
}

/** How the face looks: where the eyes are turned, and how it is set. */
export interface Expression {
  /** Eyes turned left (+) or right, and up (+) or down, radians (kept within what eyes can do). */
  yaw: number;
  pitch: number;
  /** 0 relaxed, 1 concentrating: the eyes narrowed a little, the brows lowered and drawn in. */
  focus: number;
  /** 0 open, 1 shut (a blink). */
  closed: number;
}

export interface Face {
  group: Group;
  express(e: Expression): void;
}

function setEye(E: FaceEye, e: Expression): void {
  const yaw = Math.max(-0.45, Math.min(0.45, e.yaw));
  const pitch = Math.max(-0.4, Math.min(0.3, e.pitch));
  E.ball.rotation.set(-pitch, yaw, 0, 'YXZ');
  // Lids, by the angle of their edge down from the top of the eye (the upper lid's cap reaches
  // 81° when not turned, the lower one's 115°): open, the upper edge just over the top of the
  // iris (which spans 56°–124°) and the lower at its foot. Concentrating narrows the eye a little;
  // the upper lid follows the eye down; a blink brings the two together.
  const open = -0.4 - 0.35 * Math.min(0, pitch) + 0.16 * e.focus;
  E.upper.rotation.x = open + (0.62 - open) * e.closed;
  const low = 0.12 - 0.16 * e.focus;
  E.lower.rotation.x = low + (-0.34 - low) * e.closed;
  // Brows: lower and drawn in towards the nose when concentrating.
  const s = E.side;
  E.brow.position.copy(E.browAt);
  E.brow.position.y -= 0.0018 * e.focus;
  E.brow.position.x -= s * 0.0012 * e.focus;
  // (A positive turn about z lifts the outer end, which is +x for the left brow.)
  E.brow.rotation.set(-0.35, s * 0.25, s * (0.07 + 0.17 * e.focus));
}
