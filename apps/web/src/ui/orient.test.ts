import { describe, expect, it } from 'vitest';
import { fromApp, toApp, turnFor } from './orient';

describe('orient', () => {
  it('turns only when the chosen layout differs from the screen', () => {
    expect(turnFor('portrait', 'portrait')).toBe(0);
    expect(turnFor('landscape', 'portrait')).toBe(90);
    expect(turnFor('portrait', 'landscape')).toBe(-90);
  });
  it('maps screen points into the turned game and back', () => {
    (globalThis as { window?: unknown }).window = { innerWidth: 400, innerHeight: 900 };
    // Clockwise: the game's top-left corner is the screen's top-right.
    expect(toApp(400, 0, 90)).toEqual({ x: 0, y: 0 });
    expect(toApp(0, 900, 90)).toEqual({ x: 900, y: 400 });
    expect(toApp(0, 0, -90)).toEqual({ x: 900, y: 0 });
    for (const t of [0, 90, -90] as const) {
      const p = toApp(123, 456, t);
      expect(fromApp(p.x, p.y, t)).toEqual({ x: 123, y: 456 });
    }
  });
});
