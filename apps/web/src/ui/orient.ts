/**
 * Which way up the game is held: portrait or landscape, changed only when the player says so (the
 * rotate button or Settings), never because the phone was tilted. "Follow the phone" brings back
 * the old behaviour.
 *
 * The browser's own orientation lock is tried first (it works for an installed app, or in full
 * screen, on Android). Where it isn't allowed (iPhone, a browser tab) or the phone is held the
 * other way anyway, the game turns itself a quarter turn inside the screen. Then every layout rule
 * has to go by the game's shape, not the screen's: the CSS reads classes set here instead of
 * orientation and size media queries, and touches are turned into the game's coordinates with
 * toApp().
 */

export type Layout = 'portrait' | 'landscape';
export type LayoutChoice = Layout | 'auto';

/** A quarter turn clockwise, anticlockwise, or none. */
export type Turn = 0 | 90 | -90;

const KEY = 'cuesports.layout';

let choice: LayoutChoice = 'auto';
let turn: Turn = 0;
let app: HTMLElement | null = null;
let onChange: () => void = () => undefined;

/** The screen's own shape. */
const screenLayout = (): Layout => (window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait');

/** The turn that shows `want` on a screen that is `screen`. */
export function turnFor(want: Layout, screen: Layout): Turn {
  if (want === screen) return 0;
  // Into landscape, the phone's top goes to the left (the usual way to hold it): the game turns
  // clockwise. Back to portrait, the other way.
  return want === 'landscape' ? 90 : -90;
}

/** A point on the screen (clientX, clientY) in the game's own coordinates. */
export function toApp(x: number, y: number, t: Turn = turn): { x: number; y: number } {
  if (t === 90) return { x: y, y: window.innerWidth - x };
  if (t === -90) return { x: window.innerHeight - y, y: x };
  return { x, y };
}

/** The other way: a point in the game's coordinates on the screen. */
export function fromApp(x: number, y: number, t: Turn = turn): { x: number; y: number } {
  if (t === 90) return { x: window.innerWidth - y, y: x };
  if (t === -90) return { x: y, y: window.innerHeight - x };
  return { x, y };
}

/** An element's box in the game's own coordinates. */
export function appRect(el: Element): {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
} {
  const r = el.getBoundingClientRect();
  const a = toApp(r.left, r.top);
  const b = toApp(r.right, r.bottom);
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/** The layout the player chose ('auto': follow the phone). */
export const layoutChoice = (): LayoutChoice => choice;

/** The layout the game is shown in now. */
export const currentLayout = (): Layout => (choice === 'auto' ? screenLayout() : choice);

function loadChoice(): LayoutChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'portrait' || v === 'landscape' || v === 'auto') return v;
  } catch {
    // Private mode: hold the shape the game opened in.
  }
  // A computer's window is the shape it's dragged to.
  if (!matchMedia('(pointer: coarse)').matches) return 'auto';
  // First time on a phone or tablet: whichever way it is held now, then held there.
  return screenLayout();
}

/** Turns the game to fit the chosen layout, and tells the CSS its shape. */
function apply(): void {
  const want = currentLayout();
  turn = choice === 'auto' ? 0 : turnFor(want, screenLayout());
  const root = document.documentElement;
  const sw = window.innerWidth;
  const sh = window.innerHeight;
  const w = turn ? sh : sw;
  const h = turn ? sw : sh;
  root.style.setProperty('--screen-w', `${sw}px`);
  root.style.setProperty('--screen-h', `${sh}px`);
  root.style.setProperty('--app-w', `${w}px`);
  root.style.setProperty('--app-h', `${h}px`);
  root.style.setProperty('--vw', turn ? `${w / 100}px` : '1vw');
  root.style.setProperty('--vh', turn ? `${h / 100}px` : '1vh');
  root.classList.toggle('turn-cw', turn === 90);
  root.classList.toggle('turn-ccw', turn === -90);
  const layout: Layout = w >= h ? 'landscape' : 'portrait';
  root.classList.toggle('o-portrait', layout === 'portrait');
  root.classList.toggle('o-landscape', layout === 'landscape');
  root.classList.toggle('h500', h <= 500);
  root.classList.toggle('w560', w <= 560);
  root.classList.toggle('w520', w <= 520);
  root.classList.toggle('w420', w <= 420);
  if (app) {
    app.classList.toggle('turned', turn !== 0);
    app.classList.toggle('turn-cw', turn === 90);
    app.classList.toggle('turn-ccw', turn === -90);
  }
  onChange();
}

/** Asks the browser to hold the screen the chosen way; quietly does nothing where it can't. */
function lockScreen(): void {
  const o = screen.orientation as ScreenOrientation & {
    lock?: (o: string) => Promise<void>;
    unlock?: () => void;
  };
  if (!o) return;
  try {
    if (choice === 'auto') o.unlock?.();
    // On success the screen turns and the resize puts the game straight again.
    else void o.lock?.(choice).catch(() => undefined);
  } catch {
    // Not supported here: the game turns itself instead.
  }
}

/**
 * Starts holding the layout for `root` (the game's element). `changed` runs whenever the game's
 * shape changes, to resize the renderer.
 */
export function initLayout(root: HTMLElement, changed: () => void): void {
  app = root;
  choice = loadChoice();
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Not kept.
  }
  apply();
  onChange = changed;
  lockScreen();
  window.addEventListener('resize', apply);
  screen.orientation?.addEventListener?.('change', apply);
}

/** Sets the layout, from the rotate button or Settings. */
export function setLayout(next: LayoutChoice): void {
  choice = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Kept for this visit only.
  }
  lockScreen();
  apply();
}

/** The rotate button: the other layout from the one on screen. */
export function toggleLayout(): void {
  setLayout(currentLayout() === 'portrait' ? 'landscape' : 'portrait');
}
