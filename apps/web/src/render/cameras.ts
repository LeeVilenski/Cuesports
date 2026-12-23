import { MathUtils, OrthographicCamera, PerspectiveCamera, Vector3, type Camera } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TableSpec, Vec2 } from '@cuesports/shared';
import { tableTrim } from '@cuesports/physics';
import { toWorld } from './coords';

export type CameraMode = 'aim' | 'top' | 'free';

/** The edges of the screen the controls take, in pixels: the top view keeps the table out of them. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const tmp = new Vector3();
/** Highest cue elevation (degrees) the aim cam follows with the eye over the cue. */
const CHIN_MAX_ELEVATION = 30;
/** How far above the cue line the eye sits, degrees as seen from the cue ball. */
const CHIN_ABOVE_CUE = 4;

/**
 * Aim cam (behind the cue ball, pinch/scroll to zoom, two-finger drag to pitch), orthographic
 * top-down (rotated in portrait) and a free orbit camera. The aim cam turns with the aim instantly
 * and eases everything else, so aiming feels direct but cuts never jump.
 */
export class CameraRig {
  mode: CameraMode = 'aim';
  readonly persp = new PerspectiveCamera(45, 1, 0.01, 60);
  readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  readonly orbit: OrbitControls;
  /** Distance from the cue ball, metres. */
  distance = 1.05;
  /** Pitch above the table, degrees. */
  pitch = 13;
  /** During a shot the aim cam can rise to an overview. */
  overview = false;
  /** During a shot, a follow or cinematic view (physics coordinates) that replaces the aim cam. */
  shotView: {
    eye: { x: number; y: number; z: number };
    look: { x: number; y: number; z: number };
    cut: boolean;
  } | null = null;
  private aspect = 1;
  /** Pixels per metre in the top view (before zooming). */
  topScale = 1;
  private size = { w: 1, h: 1 };
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private eye = new Vector3(0, 2, 2);
  private look = new Vector3();
  private snapNext = true;

  constructor(
    dom: HTMLElement,
    private table: TableSpec,
  ) {
    this.orbit = new OrbitControls(this.persp, dom);
    this.orbit.enabled = false;
    this.orbit.enableDamping = true;
    this.orbit.maxPolarAngle = Math.PI * 0.48;
    this.orbit.minDistance = 0.3;
    this.orbit.maxDistance = 8;
  }

  get camera(): Camera {
    return this.mode === 'top' ? this.ortho : this.persp;
  }

  get portrait(): boolean {
    return this.aspect < 1;
  }

  setTable(table: TableSpec): void {
    this.table = table;
    this.resize(this.size.w, this.size.h, this.insets);
    this.snapNext = true;
  }

  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    if (mode === 'free') {
      // Start orbiting from wherever the aim cam is.
      this.orbit.target.copy(this.look);
      this.persp.position.copy(this.eye);
    }
    this.mode = mode;
    this.orbit.enabled = mode === 'free';
    if (mode === 'aim') this.snapNext = false;
  }

  snap(): void {
    this.snapNext = true;
  }

  resize(w: number, h: number, insets: Insets = this.insets): void {
    const aspect = w / h;
    this.aspect = aspect;
    this.size = { w, h };
    this.insets = insets;
    // In portrait a wider vertical field of view keeps the object ball and pocket in shot.
    this.persp.fov = aspect < 1 ? 62 : 42;
    this.persp.aspect = aspect;
    this.persp.updateProjectionMatrix();
    const trim = tableTrim(this.table);
    const edge = 2 * (trim.cushionWidth + trim.railWidth) + 0.05;
    const L = this.table.playfield.length + edge;
    const W = this.table.playfield.width + edge;
    // Portrait shows the table vertically.
    const [sw, sh] = aspect < 1 ? [W, L] : [L, W];
    // The table fills what the controls leave free, in the middle of it across the screen and as
    // near the top as it goes in portrait (the thumbs work at the bottom).
    const freeW = Math.max(1, w - insets.left - insets.right);
    const freeH = Math.max(1, h - insets.top - insets.bottom);
    const scale = Math.min(freeW / sw, freeH / sh);
    this.topScale = scale;
    const cx = insets.left + freeW / 2;
    const cy = insets.top + (aspect < 1 ? (sh * scale) / 2 : freeH / 2);
    this.ortho.left = -cx / scale;
    this.ortho.right = (w - cx) / scale;
    this.ortho.top = cy / scale;
    this.ortho.bottom = -(h - cy) / scale;
    this.ortho.position.set(0, 6, 0);
    this.ortho.up.copy(aspect < 1 ? new Vector3(1, 0, 0) : new Vector3(0, 0, -1));
    this.ortho.lookAt(0, 0, 0);
    this.ortho.updateProjectionMatrix();
  }

  zoom(factor: number): void {
    if (this.mode === 'top') {
      this.ortho.zoom = MathUtils.clamp(this.ortho.zoom * factor, 1, 6);
      this.ortho.updateProjectionMatrix();
      return;
    }
    this.distance = MathUtils.clamp(this.distance / factor, 0.35, 3.2);
  }

  tilt(deg: number): void {
    this.pitch = MathUtils.clamp(this.pitch + deg, 4, 80);
  }

  /** Updates the aim camera for a cue ball at `ball` aiming along `aim`. Returns true while moving. */
  update(dt: number, ball: Vec2, R: number, aim: number, cueElevation = 0): boolean {
    if (this.mode === 'free') {
      this.orbit.update(dt);
      return true;
    }
    if (this.mode === 'top') return false;
    const dir = { x: Math.cos(aim), y: Math.sin(aim) };
    let dist = this.distance;
    let pitch = this.portrait ? this.pitch + 10 : this.pitch;
    // A raised cue would fill the screen from behind: sit just above it instead, like a player with
    // their chin on the cue. Only up to the elevations you'd sight along (not massé or jump shots);
    // beyond that the camera stays at that height and the cue rises above it.
    const elev = MathUtils.radToDeg(cueElevation);
    if (elev > 0.5) pitch = Math.max(pitch, Math.min(elev, CHIN_MAX_ELEVATION) + CHIN_ABOVE_CUE);
    if (this.overview) {
      // During a shot, rise up and back so the whole table is in view.
      dist = Math.max(dist, 2.1);
      pitch = Math.max(pitch, 40);
    }
    const p = MathUtils.degToRad(pitch);
    // Look far enough down that the horizon sits near the top edge of the screen, so the table
    // (not the venue) fills the view at any pitch, zoom or screen shape.
    const h = dist * Math.sin(p);
    const back = dist * Math.cos(p);
    const lookDown = MathUtils.degToRad(this.persp.fov / 2) * 0.72;
    const ahead = Math.max(0.25, h / Math.tan(lookDown) - back);
    const lookAt = this.overview
      ? { x: ball.x * 0.35 + dir.x * 0.45, y: ball.y * 0.35 + dir.y * 0.45, z: 0 }
      : { x: ball.x + dir.x * ahead, y: ball.y + dir.y * ahead, z: R };
    const eye = toWorld(
      ball.x - dir.x * dist * Math.cos(p),
      ball.y - dir.y * dist * Math.cos(p),
      R + dist * Math.sin(p),
      tmp,
    ).clone();
    let look = toWorld(lookAt.x, lookAt.y, lookAt.z);
    if (this.shotView) {
      const v = this.shotView;
      eye.copy(toWorld(v.eye.x, v.eye.y, v.eye.z));
      look = toWorld(v.look.x, v.look.y, v.look.z);
      if (v.cut) this.snapNext = true;
    }
    let moving = false;
    if (this.snapNext) {
      this.eye.copy(eye);
      this.look.copy(look);
      this.snapNext = false;
    } else {
      const k = 1 - Math.exp(-dt * (this.shotView ? 3.5 : 5));
      moving = this.eye.distanceToSquared(eye) > 1e-8 || this.look.distanceToSquared(look) > 1e-8;
      this.eye.lerp(eye, k);
      this.look.lerp(look, k);
    }
    this.persp.position.copy(this.eye);
    this.persp.up.set(0, 1, 0);
    this.persp.lookAt(this.look);
    return moving;
  }

  /** Aim-cam yaw changes should feel direct: jump the camera with the aim instead of easing. */
  followAimInstantly(): void {
    this.snapNext = true;
  }
}
