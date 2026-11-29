import type { RoomId } from '../../game/rooms';

/**
 * The game's own look, for everything the tour puts up in a room: screens, scoreboards, LED boards,
 * the floor round the table. It matches the menus and HUD (style.css): Barlow Condensed, the navy
 * panels and the yellow accent. Signs that belong to a venue (a pub's name over the bar, a café's
 * window) keep their own style.
 */

export const BRAND = {
  navy: '#1b2740',
  navyDeep: '#0e1628',
  night: '#070b14',
  ink: '#eef3ef',
  muted: '#a3b5ab',
  yellow: '#f6bd16',
  blue: '#2f7cf6',
  teal: '#17a7a0',
  purple: '#7c5ce0',
  red: '#e0413a',
} as const;

/** The tour's name, on its boards and floors. */
export const WORDMARK = 'CUESPORTS TOUR';

const DISPLAY_STACK = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const BODY_STACK = '"Barlow", Arial, sans-serif';

/** A canvas font in the display face (Barlow Condensed, bold). */
export const display = (px: number, weight = 700): string => `${weight} ${Math.round(px)}px ${DISPLAY_STACK}`;
export const body = (px: number, weight = 600): string => `${weight} ${Math.round(px)}px ${BODY_STACK}`;

/**
 * Each level of the tour has its colour, as on the menu buttons: the Challenge Tour teal, ranking
 * events blue, majors purple, the Tour Finals gold. Rooms the tour doesn't visit have none.
 */
export function accentFor(room: RoomId, event?: string): string | undefined {
  if (event && /final/i.test(event) && !/qualif/i.test(event)) return BRAND.yellow;
  switch (room) {
    case 'sportshall':
      return BRAND.teal;
    case 'exhibition':
    case 'manor':
      return BRAND.blue;
    case 'palace':
    case 'theatre':
    case 'arena':
      return BRAND.purple;
    default:
      return undefined;
  }
}

/** Mixes two hex colours: t = 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const c = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

/** `hex` with alpha, as an rgba() string. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

let ready: Promise<void> | null = null;

/**
 * Resolves once the display faces can be drawn on a canvas (room art is drawn once, so drawing it
 * before the font arrives would bake in the fallback).
 */
export function fontsReady(): Promise<void> {
  if (!ready) {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    ready = fonts
      ? Promise.all([fonts.load(display(40)), fonts.load(body(40))]).then(
          () => undefined,
          () => undefined,
        )
      : Promise.resolve();
  }
  return ready;
}
