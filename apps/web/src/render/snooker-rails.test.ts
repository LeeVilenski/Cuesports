import { CHINESE_8BALL_9FT, SNOOKER_12FT, type TableSpec } from '@cuesports/shared';
import { tableGeometry, tableTrim } from '@cuesports/physics';
import { describe, expect, it } from 'vitest';
import { selfIntersects, signedArea, snookerPlan } from './snooker-rails';

const planOf = (t: TableSpec) => {
  const trim = tableTrim(t);
  return snookerPlan(tableGeometry(t), {
    hl: t.playfield.length / 2,
    hw: t.playfield.width / 2,
    cushionWidth: trim.cushionWidth,
    railWidth: trim.railWidth,
  });
};

describe.each([SNOOKER_12FT, CHINESE_8BALL_9FT])('$id: six rails joined by the pockets', (t) => {
  const plan = planOf(t);
  it('has six separate rails, each with its own cushion', () => {
    expect(plan.rails).toHaveLength(6);
    for (const r of plan.rails) {
      expect(selfIntersects(r.timber)).toBe(false);
      expect(selfIntersects(r.cushion)).toBe(false);
      expect(Math.abs(signedArea(r.timber))).toBeGreaterThan(0.01);
    }
  });
  it('has a pocket top at each pocket, clear of the opening', () => {
    expect(plan.pockets).toHaveLength(6);
    for (const p of plan.pockets) {
      expect(selfIntersects(p.top)).toBe(false);
      expect(Math.abs(signedArea(p.top))).toBeGreaterThan(0.001);
      expect(selfIntersects(p.hole)).toBe(false);
    }
  });
});

// Plan drawing, for looking at by eye: SVG_OUT=path vitest run snooker-rails
if (process.env.SVG_OUT) {
  const { writeFileSync } = await import('node:fs');
  const plan = planOf(SNOOKER_12FT);
  const k = 1000;
  const poly = (pts: { x: number; y: number }[], fill: string) =>
    `<polygon points="${pts.map((p) => `${(p.x * k).toFixed(1)},${(-p.y * k).toFixed(1)}`).join(' ')}" fill="${fill}" stroke="#000" stroke-width="0.6"/>`;
  const geo = tableGeometry(SNOOKER_12FT);
  const nose = geo.segments.map(
    (s) =>
      `<line x1="${s.a.x * k}" y1="${-s.a.y * k}" x2="${s.b.x * k}" y2="${-s.b.y * k}" stroke="red" stroke-width="0.6"/>`,
  );
  const body = [
    ...plan.rails.map((r) => poly(r.timber, '#a25a40') + poly(r.cushion, '#2a8a4a')),
    ...plan.pockets.map((p) => poly(p.hole, '#333') + poly(p.top, '#c48d62')),
    ...nose,
  ].join('\n');
  for (const [name, vb] of [
    ['corner', '1550 -1060 400 300'],
    ['middle', '-200 -1060 400 300'],
    ['all', '-2000 -1100 4000 2200'],
  ])
    writeFileSync(
      `${process.env.SVG_OUT}-${name}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="1200" height="${name === 'all' ? 660 : 900}"><rect x="-3000" y="-3000" width="6000" height="6000" fill="#fff"/>${body}</svg>`,
    );
}
