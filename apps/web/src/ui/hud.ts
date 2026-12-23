import type { CameraMode } from '../render/cameras';
import { h, iconButton } from './kit';
import { appRect, toApp } from './orient';

/** Holding the camera button this long (ms) goes to the free view. */
const HOLD_FOR_FREE_MS = 450;
const CAMERA_NAMES: Record<CameraMode, string> = { aim: 'Aim view', top: 'Top view', free: 'Free view' };

export interface HudCallbacks {
  onCamera(mode: CameraMode): void;
  /** Power while pulling the bar (0–1), or null when released without shooting. */
  onPull(p: number | null): void;
  onShoot(p: number): void;
  /** A finger went down on the fine aim strip (before any drag). */
  onFineStart(): void;
  onFineAim(dxPx: number): void;
  onTip(a: number, b: number): void;
  onElevation(deg: number): void;
  onPlaceToggle(on: boolean): void;
  onReplay(): void;
  onUndo(): void;
  onMenu(): void;
}

/** The tip can go up to just inside the miscue limit (0.55 R in DEFAULT_CUE). */
const MAX_TIP = 0.52;
/** Tip offsets this close to a centre line (a fraction of the radius) count as on it. */
const SPIN_SNAP = 0.06;
const MISCUE_RING = 0.55;
/** Pull-back stroke: forward speed (bar heights per second) for a full-power shot. */
const PULL_FULL_SPEED = 7;

export type StrokeMode = 'bar' | 'pull';

/** Touch-first HUD overlaid on the canvas. Layout adapts to portrait and landscape in CSS. */
export class Hud {
  readonly root = h('div', { className: 'hud' });
  private status = h('div', { className: 'status' });
  readonly camButton: HTMLButtonElement;
  private camMode: CameraMode = 'aim';
  private powerFill = h('div', { className: 'power-fill' });
  private powerMark = h('div', { className: 'power-mark' });
  /** Career: the power you can't reach yet, shaded at the bottom of the bar. */
  private powerCap = h('div', { className: 'power-cap', hidden: true });
  private maxPower = 1;
  private powerLabel = h('div', { className: 'power-label' });
  private spinMini = h('canvas', {
    className: 'spin-mini',
    width: 120,
    height: 120,
    ariaLabel: 'Spin and elevation',
  });
  private spinBig = h('canvas', {
    className: 'spin-big',
    width: 360,
    height: 360,
    ariaLabel: 'Tip position',
  });
  private spinPanel = h('div', { className: 'sheet spin-sheet', hidden: true });
  private elevInput = h('input', { type: 'range', min: '0', max: '60', step: '0.5', value: '0' });
  private elevOut = h('output', {}, '0°');
  private placeBtn = iconButton('hand', 'Move cue ball', () => undefined);
  private replayBtn: HTMLButtonElement;
  private undoBtn: HTMLButtonElement;
  private tip = { a: 0, b: 0 };
  private elevation = 0;
  /** Elevation the cue is forced up to by a cushion or ball in the way (degrees, 0 if none). */
  private forced = 0;
  /** Career limits: how far from centre you can strike, and how high you can raise the cue. */
  private reach = MAX_TIP;
  private maxElevation = 60;
  private placing = false;
  private lastPower = 0.4;
  private powerEl!: HTMLElement;
  private fineEl!: HTMLElement;
  /** Power bar (pull down, release) or pull-back stroke (pull down, push back up to strike). */
  strokeMode: StrokeMode = 'bar';

  constructor(private cb: HudCallbacks) {
    // One camera button: a tap switches between the aim and top views; holding it goes to the
    // free view (a tap from there goes back to aiming).
    let held = false;
    let holdTimer = 0;
    this.camButton = iconButton('camera', 'Camera', () => {
      if (held) {
        held = false;
        return;
      }
      cb.onCamera(this.camMode === 'aim' ? 'top' : 'aim');
    });
    const endHold = () => window.clearTimeout(holdTimer);
    this.camButton.addEventListener('pointerdown', () => {
      held = false;
      endHold();
      holdTimer = window.setTimeout(() => {
        held = true;
        if (this.camMode !== 'free') cb.onCamera('free');
      }, HOLD_FOR_FREE_MS);
    });
    this.camButton.addEventListener('pointerup', endHold);
    this.camButton.addEventListener('pointerleave', endHold);
    this.camButton.addEventListener('pointercancel', endHold);
    // A long press on touch would otherwise open the context menu.
    this.camButton.addEventListener('contextmenu', (e) => e.preventDefault());
    this.camButton.append(h('span', { className: 'cam-mode' }));

    const top = h(
      'div',
      { className: 'top' },
      iconButton('menu', 'Menu', () => cb.onMenu()),
      this.status,
      this.camButton,
    );

    // Power bar: pull down from anywhere on it, release to strike; drag back to the top to cancel.
    const power = h(
      'div',
      { className: 'power', ariaLabel: 'Power: pull down and release to shoot' },
      this.powerMark,
      this.powerFill,
      this.powerCap,
      this.powerLabel,
    );
    let startY = 0;
    let pulling = false;
    let p = 0;
    // Pull-back stroke: the furthest the cue was drawn back, and the smoothed forward speed.
    let back = 0;
    let lastY = 0;
    let lastT = 0;
    let fwd = 0;
    power.addEventListener('pointerdown', (e) => {
      power.setPointerCapture(e.pointerId);
      startY = lastY = toApp(e.clientX, e.clientY).y;
      lastT = e.timeStamp;
      pulling = true;
      p = back = fwd = 0;
      this.showPower(0);
      cb.onPull(0);
    });
    power.addEventListener('pointermove', (e) => {
      if (!pulling) return;
      // In the game's own coordinates: it may be turned inside the screen (orient.ts).
      const y = toApp(e.clientX, e.clientY).y;
      const range = power.offsetHeight * 0.9;
      p = Math.max(0, Math.min(this.maxPower, (y - startY) / range));
      if (this.strokeMode === 'pull') {
        // Forward speed in bar-heights per second, smoothed over the last few moves.
        const dt = Math.max(1, e.timeStamp - lastT);
        const v = ((lastY - y) / range) * (1000 / dt);
        fwd = fwd * 0.5 + v * 0.5;
        lastY = y;
        lastT = e.timeStamp;
        back = Math.max(back, p);
        if (back > 0.05 && y <= startY) {
          // Pushed through to where the stroke started: strike with the forward speed, never much
          // more than the backswing allows (so a twitch can't become a full-power shot).
          pulling = false;
          const shotPower = Math.max(0.03, Math.min(this.maxPower, fwd / PULL_FULL_SPEED, back * 1.5 + 0.1));
          this.showPower(0);
          this.lastPower = shotPower;
          this.powerMark.style.setProperty('--p', String(shotPower));
          cb.onShoot(shotPower);
          return;
        }
        this.showPower(p);
        cb.onPull(p);
        return;
      }
      this.showPower(p);
      cb.onPull(p);
    });
    const release = (cancel: boolean) => {
      if (!pulling) return;
      pulling = false;
      this.showPower(0);
      // In pull-back mode, letting go without pushing through cancels the stroke.
      if (!cancel && p > 0.02 && this.strokeMode === 'bar') {
        this.lastPower = p;
        this.powerMark.style.setProperty('--p', String(p));
        cb.onShoot(p);
      } else cb.onPull(null);
    };
    power.addEventListener('pointerup', () => release(false));
    power.addEventListener('pointercancel', () => release(true));
    this.powerEl = power;

    // Fine aim strip: drags here turn the aim 15× more slowly.
    const fine = h(
      'div',
      { className: 'fine', ariaLabel: 'Fine aim: drag sideways' },
      h('span', { className: 'fine-grip' }),
    );
    let fx = 0;
    let fineDown = false;
    fine.addEventListener('pointerdown', (e) => {
      fine.setPointerCapture(e.pointerId);
      fx = toApp(e.clientX, e.clientY).x;
      fineDown = true;
      cb.onFineStart();
    });
    fine.addEventListener('pointermove', (e) => {
      if (!fineDown) return;
      const x = toApp(e.clientX, e.clientY).x;
      cb.onFineAim(x - fx);
      fx = x;
    });
    this.fineEl = fine;
    fine.addEventListener('pointerup', () => (fineDown = false));
    fine.addEventListener('pointercancel', () => (fineDown = false));

    // Spin: mini ball opens a sheet with a big ball and the elevation slider.
    this.spinMini.addEventListener('click', () => this.toggle(this.spinPanel));
    const setTip = (e: PointerEvent) => {
      const r = appRect(this.spinBig);
      const t = toApp(e.clientX, e.clientY);
      let a = ((t.x - r.left) / r.width) * 2 - 1;
      let b = -(((t.y - r.top) / r.height) * 2 - 1);
      // Keep the tip just inside the miscue limit (the dashed ring), or your reach in the career.
      const l = Math.hypot(a, b);
      if (l > this.reach) {
        a = (a / l) * this.reach;
        b = (b / l) * this.reach;
      }
      // A touch either side of the centre lines snaps onto them: a tap for screw or top shouldn't
      // pick up side by accident (a few hundredths of side is enough to miss a long pot).
      const snap = (v: number) => (Math.abs(v) < SPIN_SNAP ? 0 : Math.round(v * 50) / 50);
      this.tip = { a: snap(a), b: snap(b) };
      cb.onTip(this.tip.a, this.tip.b);
      this.drawSpin();
    };
    this.spinBig.addEventListener('pointerdown', (e) => {
      this.spinBig.setPointerCapture(e.pointerId);
      setTip(e);
    });
    this.spinBig.addEventListener('pointermove', (e) => e.buttons && setTip(e));
    // Tapping anywhere outside the sheet closes it, keeping the chosen spin. That tap is
    // swallowed so it doesn't also aim, shoot or press whatever sits under it.
    let swallowClick = false;
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (this.spinPanel.hidden) return;
        const t = e.target as Node;
        if (this.spinPanel.contains(t) || this.spinMini.contains(t)) return;
        this.spinPanel.hidden = true;
        swallowClick = true;
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
    document.addEventListener(
      'click',
      (e) => {
        if (!swallowClick) return;
        swallowClick = false;
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
    document.addEventListener('pointerup', () => setTimeout(() => (swallowClick = false)), true);
    this.elevInput.addEventListener('input', () => {
      this.elevation = Number(this.elevInput.value);
      this.elevOut.textContent = `${this.elevation}°`;
      cb.onElevation(this.elevation);
      this.drawSpin();
    });
    this.spinPanel.append(
      this.spinBig,
      h('div', { className: 'row' }, h('label', {}, 'Cue elevation'), this.elevInput, this.elevOut),
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'chip',
            onclick: () => {
              this.tip = { a: 0, b: 0 };
              this.elevation = 0;
              this.elevInput.value = '0';
              this.elevOut.textContent = '0°';
              cb.onTip(0, 0);
              cb.onElevation(0);
              this.drawSpin();
            },
          },
          'Reset',
        ),
      ),
    );

    this.placeBtn.onclick = null;
    this.placeBtn.addEventListener('click', () => {
      this.placing = !this.placing;
      this.placeBtn.classList.toggle('on', this.placing);
      this.placeBtn.setAttribute('aria-pressed', String(this.placing));
      cb.onPlaceToggle(this.placing);
    });
    this.replayBtn = iconButton('replay', 'Replay', () => cb.onReplay());
    this.replayBtn.classList.add('replay-btn');
    // Undo is only there when it can be used (practice, after a shot): see setUndoAvailable.
    this.undoBtn = iconButton('undo', 'Undo', () => cb.onUndo());
    this.undoBtn.hidden = true;
    const actions = h('div', { className: 'actions' }, this.placeBtn, this.undoBtn, this.replayBtn);

    this.root.append(top, power, fine, this.spinMini, actions, this.spinPanel);
    this.powerMark.style.setProperty('--p', String(this.lastPower));
    this.drawSpin();
  }

  setStrokeMode(mode: StrokeMode): void {
    this.strokeMode = mode;
    this.powerEl.classList.toggle('stroke', mode === 'pull');
    this.powerEl.ariaLabel =
      mode === 'pull'
        ? 'Stroke: pull down to draw the cue back, then push up to strike'
        : 'Power: pull down and release to shoot';
  }

  /**
   * Whether a screen point is on or just around the power bar or the fine aim strip: a finger
   * reaching for them that lands on the table instead must not turn the aim.
   */
  nearStrokeControls(x: number, y: number, margin = 24): boolean {
    return [this.powerEl, this.fineEl].some((el) => {
      const r = appRect(el);
      if (!r.width || !r.height) return false;
      return x >= r.left - margin && x <= r.right + margin && y >= r.top - margin && y <= r.bottom + margin;
    });
  }

  /**
   * The space the controls leave: under the boards, beside the power bar (on the left in the
   * left-handed layout), over the aim strip.
   */
  edges(
    boards: HTMLElement[],
    width: number,
  ): { left: number; top: number; right: number; bottom: number | null } {
    const power = appRect(this.powerEl);
    // Behind the menus the controls have no size, and take no room.
    if (!this.powerEl.offsetWidth) return { top: 8, left: 0, right: width, bottom: null };
    const onLeft = power.left + power.right < width;
    return {
      top: Math.max(8, ...boards.map((b) => (b.offsetHeight ? appRect(b).bottom + 4 : 0))),
      left: onLeft ? power.right + 4 : 0,
      right: onLeft ? width : power.left - 4,
      bottom: Math.min(appRect(this.fineEl).top, appRect(this.spinMini).top) - 4,
    };
  }

  /** Told whenever the controls appear, go or change size (they are hidden behind the menus). */
  watchSize(o: ResizeObserver): void {
    o.observe(this.powerEl);
    o.observe(this.fineEl);
  }

  get power(): number {
    return this.lastPower;
  }

  setCamera(mode: CameraMode): void {
    this.camMode = mode;
    // Messages keep off the balls, which are in a different place in each view (style.css).
    document.documentElement.dataset.view = mode;
    this.camButton.dataset.mode = mode;
    this.camButton.ariaLabel = `Camera: ${CAMERA_NAMES[mode]}`;
    this.camButton.title =
      mode === 'free' ? `${CAMERA_NAMES[mode]} (tap to aim)` : `${CAMERA_NAMES[mode]} (hold for free view)`;
    this.camButton.querySelector('.cam-mode')!.textContent = mode[0]!.toUpperCase();
  }

  /** Closes the spin sheet (e.g. when the pause menu opens). */
  closeSheets(): void {
    this.spinPanel.hidden = true;
  }

  /** Puts an element (the match scoreboard) into the top bar, after the menu button. */
  placeInTop(el: HTMLElement): void {
    this.status.before(el);
  }

  setStatus(text: string): void {
    this.status.textContent = text;
  }

  setPlacing(on: boolean): void {
    this.placing = on;
    this.placeBtn.classList.toggle('on', on);
    this.placeBtn.setAttribute('aria-pressed', String(on));
  }

  /** Enables or disables the Move cue ball button (in a match, only with ball in hand). */
  setPlacingAllowed(allowed: boolean): void {
    this.placeBtn.disabled = !allowed;
  }

  /** Shows the Undo button only when there is a shot that can be taken back. */
  setUndoAvailable(on: boolean): void {
    if (this.undoBtn.hidden === !on) return;
    this.undoBtn.hidden = !on;
  }

  /** Lets Replay be pressed while the rest of the controls are busy (the computer's turn). */
  setReplayWhileBusy(on: boolean): void {
    this.root.classList.toggle('can-replay', on);
  }

  setBusy(busy: boolean): void {
    this.root.classList.toggle('busy', busy);
  }

  private toggle(sheet: HTMLElement): void {
    const open = sheet.hidden;
    this.spinPanel.hidden = true;
    sheet.hidden = !open;
  }

  private showPower(p: number): void {
    this.powerFill.style.setProperty('--p', String(p));
    this.powerLabel.textContent = p > 0 ? `${Math.round(p * 100)}` : '';
    this.powerLabel.parentElement?.classList.toggle('pulling', p > 0);
  }

  /** Shows a tip position and elevation on the spin widget (e.g. back to centre, or the AI's choice). */
  showSpin(tip: { a: number; b: number }, elevationDeg: number): void {
    this.tip = { ...tip };
    this.elevation = Math.round(elevationDeg * 2) / 2;
    this.elevInput.value = String(this.elevation);
    this.elevOut.textContent = `${this.elevation}°`;
    this.drawSpin();
  }

  /**
   * Career limits on the spin and elevation you can play (null for the full range). A tip or
   * elevation already beyond them is brought back inside.
   */
  setLimits(l: { maxTip: number; maxElevation: number; maxPower: number } | null): void {
    const reach = l ? Math.min(MAX_TIP, l.maxTip) : MAX_TIP;
    const elev = l ? Math.min(60, l.maxElevation) : 60;
    const power = l ? Math.min(1, l.maxPower) : 1;
    if (power !== this.maxPower) {
      this.maxPower = power;
      this.powerCap.hidden = power >= 1;
      this.powerCap.style.setProperty('--cap', String(power));
    }
    if (reach === this.reach && elev === this.maxElevation) return;
    this.reach = reach;
    this.maxElevation = elev;
    this.elevInput.max = String(elev);
    const len = Math.hypot(this.tip.a, this.tip.b);
    if (len > reach) {
      this.tip = { a: (this.tip.a / len) * reach, b: (this.tip.b / len) * reach };
      this.cb.onTip(this.tip.a, this.tip.b);
    }
    if (this.elevation > elev) {
      this.elevation = elev;
      this.elevInput.value = String(elev);
      this.elevOut.textContent = `${elev}°`;
      this.cb.onElevation(elev);
    }
    this.drawSpin();
  }

  /** Shows the elevation the cue is raised to when the rail or a ball is in the way. */
  setForcedElevation(deg: number): void {
    const f = deg > this.elevation + 0.25 ? Math.round(deg * 2) / 2 : 0;
    const text = f ? `${f}° (raised to clear)` : `${this.elevation}°`;
    if (this.elevOut.textContent !== text) this.elevOut.textContent = text;
    if (f === this.forced) return;
    this.forced = f;
    this.drawSpin();
  }

  private drawSpin(): void {
    for (const c of [this.spinMini, this.spinBig]) {
      const g = c.getContext('2d')!;
      const s = c.width;
      const r = s / 2 - 4;
      g.clearRect(0, 0, s, s);
      g.fillStyle = '#f6f3ea';
      g.beginPath();
      g.arc(s / 2, s / 2, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      g.lineWidth = s / 120;
      g.beginPath();
      g.moveTo(s / 2, s / 2 - r);
      g.lineTo(s / 2, s / 2 + r);
      g.moveTo(s / 2 - r, s / 2);
      g.lineTo(s / 2 + r, s / 2);
      g.stroke();
      g.strokeStyle = 'rgba(198,32,38,0.4)';
      g.setLineDash([s / 40, s / 40]);
      g.beginPath();
      g.arc(s / 2, s / 2, r * MISCUE_RING, 0, Math.PI * 2);
      g.stroke();
      // Your reach in the career: outside the ring is off limits for now.
      if (this.reach < MAX_TIP - 1e-6) {
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.beginPath();
        g.arc(s / 2, s / 2, r, 0, Math.PI * 2);
        g.arc(s / 2, s / 2, r * this.reach, 0, Math.PI * 2, true);
        g.fill();
        g.strokeStyle = 'rgba(36,89,201,0.7)';
        g.beginPath();
        g.arc(s / 2, s / 2, r * this.reach, 0, Math.PI * 2);
        g.stroke();
      }
      g.setLineDash([]);
      g.fillStyle = '#2459c9';
      g.beginPath();
      g.arc(s / 2 + this.tip.a * r, s / 2 - this.tip.b * r, s / 11, 0, Math.PI * 2);
      g.fill();
      const shown = Math.max(this.elevation, this.forced);
      if (shown > 0 && c === this.spinMini) {
        g.fillStyle = this.forced ? '#b3261e' : '#111';
        g.font = `600 ${s / 5}px system-ui`;
        g.textAlign = 'center';
        g.fillText(`${Math.round(shown)}°`, s / 2, s - s / 10);
      }
    }
  }
}
