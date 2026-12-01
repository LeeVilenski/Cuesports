import { describe, expect, it } from 'vitest';
import { skill, skillWith } from '@cuesports/ai';
import { characterOf, formOn, formSwing, formWord, levelWithForm, traitWords } from './players';
import { ROSTER } from './career';
import { TOUR_PLAYERS } from './roster';

describe('player character', () => {
  it('leans the way the style says, with a little of their own', () => {
    expect(characterOf('a', 'Safety specialist').traits.safety).toBeGreaterThan(0.3);
    expect(characterOf('b', 'Ice in the veins').traits.nerve).toBeGreaterThan(0.4);
    expect(characterOf('c', 'Streaky but deadly').consistency).toBeLessThan(-0.4);
    // The same player is always the same.
    expect(characterOf('x', 'Heavy scorer')).toEqual(characterOf('x', 'Heavy scorer'));
    // Two players of the same style aren't identical.
    expect(characterOf('p1', 'Heavy scorer')).not.toEqual(characterOf('p2', 'Heavy scorer'));
  });

  it('gives every circuit and tour player traits in range', () => {
    for (const p of [...ROSTER, ...TOUR_PLAYERS]) {
      for (const v of Object.values(p.traits)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(formSwing(p)).toBeGreaterThanOrEqual(0.15);
      expect(formSwing(p)).toBeLessThanOrEqual(0.45);
    }
  });

  it('describes form and traits in words', () => {
    expect(formWord(0.7)).toBe('on fire');
    expect(formWord(0)).toBeNull();
    expect(formWord(-0.4)).toBe('out of sorts');
    expect(traitWords({ pot: 0.8, position: 0, safety: -0.5, nerve: 0.1 })).toEqual([
      'a fine potter',
      'hates playing safe',
    ]);
    const forms = Array.from({ length: 200 }, (_, i) => formOn(`p${i}`, 'k'));
    expect(Math.min(...forms)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...forms)).toBeLessThanOrEqual(1);
    expect(levelWithForm(1, characterOf('z', ''), -1)).toBeGreaterThanOrEqual(1);
  });
});

describe('skill with traits', () => {
  it('is the plain level with no traits and no pressure', () => {
    expect({ ...skillWith(3.5), safetyCare: undefined }).toEqual({ ...skill(3.5), safetyCare: undefined });
  });

  it('sharpens strengths and blunts weaknesses', () => {
    const base = skill(4);
    expect(skillWith(4, { pot: 1 }).aimSigma).toBeLessThan(base.aimSigma);
    expect(skillWith(4, { pot: -1 }).aimSigma).toBeGreaterThan(base.aimSigma);
    expect(skillWith(4, { position: 1 }).position).toBeGreaterThan(base.position);
    expect(skillWith(2.2, { safety: 1 }).safeties).toBe(true);
    expect(skillWith(2.2).safeties).toBe(false);
  });

  it('shakes under pressure, less with nerve, more without', () => {
    const calm = skillWith(4, {}, 0).aimSigma;
    const steel = skillWith(4, { nerve: 1 }, 1).aimSigma;
    const shaky = skillWith(4, { nerve: -1 }, 1).aimSigma;
    expect(steel).toBeCloseTo(calm);
    expect(skillWith(4, {}, 1).aimSigma).toBeGreaterThan(calm);
    expect(shaky).toBeGreaterThan(skillWith(4, {}, 1).aimSigma);
  });
});
