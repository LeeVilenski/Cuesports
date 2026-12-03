import { h, iconButton } from './kit';

export interface ReplayBarCallbacks {
  onStep(delta: number): void;
  onPlay(): void;
  /** Play the remaining shots one after another (on) or stop after this one (off). */
  onAuto(on: boolean): void;
  /** Playback speed: 1 is real time, less is slow motion. */
  onSpeed(speed: number): void;
  onClose(): void;
}

/** Playback speeds the speed button cycles through. */
export const REPLAY_SPEEDS = [1, 0.5, 0.25] as const;
const SPEED_LABELS: Record<number, string> = { 1: '1×', 0.5: '½×', 0.25: '¼×' };

/** Controls for watching saved shots: previous, play, next, play all, speed and close. */
export class ReplayBar {
  readonly root = h('div', { className: 'replay-bar', hidden: true, role: 'toolbar', ariaLabel: 'Replay' });
  private title = h('strong', {});
  private sub = h('small', {});
  private prev: HTMLButtonElement;
  private next: HTMLButtonElement;
  private play: HTMLButtonElement;
  private auto = h('button', { className: 'chip', type: 'button' }, 'Play all');
  private speedBtn = h('button', { className: 'chip speed', type: 'button' });
  private close: HTMLButtonElement;
  private back = h('button', { className: 'chip back-to-game', type: 'button' }, 'Back to game');
  private autoOn = false;
  private speed = 1;

  constructor(cb: ReplayBarCallbacks) {
    this.prev = iconButton('back', 'Previous shot', () => cb.onStep(-1));
    this.next = iconButton('back', 'Next shot', () => cb.onStep(1), 'flip');
    this.play = iconButton('play', 'Play this shot', () => cb.onPlay());
    this.auto.onclick = () => {
      this.setAuto(!this.autoOn);
      cb.onAuto(this.autoOn);
    };
    this.speedBtn.onclick = () => {
      const i = REPLAY_SPEEDS.indexOf(this.speed as (typeof REPLAY_SPEEDS)[number]);
      this.setSpeed(REPLAY_SPEEDS[(i + 1) % REPLAY_SPEEDS.length]!);
      cb.onSpeed(this.speed);
    };
    this.setSpeed(1);
    this.close = iconButton('close', 'Close replay', () => cb.onClose());
    this.back.onclick = () => cb.onClose();
    this.back.hidden = true;
    this.root.append(
      h('div', { className: 'replay-text' }, this.title, this.sub),
      h('div', { className: 'replay-buttons' }, this.prev, this.play, this.next, this.auto, this.speedBtn),
      this.close,
      this.back,
    );
  }

  /**
   * Shows the bar with a title, or hides it (null). From a match in progress the bar offers
   * "Back to game" instead of closing.
   */
  show(title: string | null, backToGame = false): void {
    this.root.hidden = title === null;
    this.title.textContent = title ?? '';
    this.close.hidden = backToGame;
    this.back.hidden = !backToGame;
    this.root.classList.toggle('in-match', backToGame);
    if (title === null) this.setAuto(false);
  }

  setShot(i: number, n: number, detail: string, busy: boolean): void {
    this.sub.textContent = `Shot ${i + 1} of ${n} · ${detail}`;
    this.prev.disabled = busy || i <= 0;
    this.next.disabled = busy || i >= n - 1;
    this.play.disabled = busy;
  }

  setAuto(on: boolean): void {
    this.autoOn = on;
    this.auto.classList.toggle('on', on);
    this.auto.setAttribute('aria-pressed', String(on));
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.speedBtn.textContent = SPEED_LABELS[speed] ?? `${speed}×`;
    this.speedBtn.ariaLabel = speed === 1 ? 'Speed: normal' : `Speed: slow motion, ${SPEED_LABELS[speed]}`;
    this.speedBtn.classList.toggle('on', speed !== 1);
  }
}
