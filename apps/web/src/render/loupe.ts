import { OrthographicCamera, Vector4, type Scene, type WebGLRenderer } from 'three';
import type { Vec2 } from '@cuesports/shared';
import type { CameraRig } from './cameras';
import { toWorld } from './coords';

/** Half the width of what the magnifier shows, metres. */
const HALF = 0.13;
/** The top view is only magnified where it is small: under this many pixels a metre. */
const SMALL = 300;

/**
 * A magnifier for the top view on a phone: the contact between the cue ball and the ball it is
 * aimed at, drawn a few times larger in a round window over an empty part of the table.
 */
export class Loupe {
  readonly el = document.createElement('canvas');
  private readonly camera = new OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.01, 20);
  private readonly kept = new Vector4();

  constructor() {
    this.el.className = 'loupe';
    this.el.hidden = true;
    this.el.setAttribute('aria-hidden', 'true');
  }

  /** Whether the top view is small enough for a magnifier to help. */
  static helps(rig: CameraRig): boolean {
    return rig.mode === 'top' && rig.topScale * rig.ortho.zoom < SMALL;
  }

  hide(): void {
    this.el.hidden = true;
  }

  /**
   * Draws the table round `at`. Uses a corner of the game's own canvas, so the main view has to be
   * drawn after it.
   */
  draw(renderer: WebGLRenderer, scene: Scene, rig: CameraRig, at: Vec2, atTop: boolean): void {
    this.el.hidden = false;
    this.el.classList.toggle('low', atTop);
    const css = this.el.clientWidth;
    const px = Math.round(css * renderer.getPixelRatio());
    if (!px) return;
    if (this.el.width !== px) this.el.width = this.el.height = px;
    const c = toWorld(at.x, at.y, 0);
    this.camera.position.set(c.x, 6, c.z);
    this.camera.up.copy(rig.ortho.up);
    this.camera.lookAt(c.x, 0, c.z);
    renderer.getViewport(this.kept);
    renderer.setViewport(0, 0, css, css);
    renderer.setScissor(0, 0, css, css);
    renderer.setScissorTest(true);
    // The main view draws the shadows once for both.
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, this.camera);
    renderer.shadowMap.autoUpdate = auto;
    renderer.setScissorTest(false);
    renderer.setViewport(this.kept);
    const src = renderer.domElement;
    const g = this.el.getContext('2d')!;
    g.drawImage(src, 0, src.height - px, px, px, 0, 0, px, px);
  }
}
