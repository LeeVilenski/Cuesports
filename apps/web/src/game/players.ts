import type { Traits } from '@cuesports/ai';

/**
 * What makes one computer player feel different from another at the same level: their traits
 * (skill.ts in the AI), led by the style they're known for with a little of their own on top, and
 * their form on the day, which swings more for a streaky player than a steady one.
 */

export interface Character {
  traits: Traits;
  /** −1 streaky … 1 steady: how far their form swings from match to match. */
  consistency: number;
}

type Lean = Partial<Traits> & { consistency?: number };

/** What each style says about a player. Styles not listed lean nowhere. */
const STYLE: Record<string, Lean> = {
  // Tour styles.
  'Heavy scorer': { pot: 0.4, position: 0.3 },
  'Safety specialist': { safety: 0.7, pot: -0.2 },
  'Fast and fearless': { pot: 0.3, safety: -0.5, nerve: 0.3 },
  'Grinds you down': { safety: 0.6, position: -0.2, consistency: 0.4 },
  'Silky cue action': { position: 0.6 },
  'Long-pot merchant': { pot: 0.6, position: -0.3 },
  'Tactical genius': { safety: 0.6, position: 0.2 },
  'Streaky but deadly': { pot: 0.4, consistency: -0.8 },
  'Ice in the veins': { nerve: 0.8, consistency: 0.3 },
  'Never misses a short one': { pot: 0.3, nerve: 0.3 },
  'Old head, young legs': { safety: 0.3, nerve: 0.3, consistency: 0.3 },
  'Breaks like thunder': { pot: 0.2, position: -0.2, consistency: -0.3 },
  // Circuit regulars.
  'Pots everything, fears nothing': { pot: 0.5, safety: -0.6, nerve: 0.3, consistency: -0.4 },
  'Patient, safety first': { safety: 0.7, pot: -0.1, consistency: 0.4 },
  'Cold, precise, relentless': { pot: 0.3, position: 0.4, nerve: 0.4, consistency: 0.6 },
  'The one everyone wants to beat': { pot: 0.3, position: 0.3, nerve: 0.5, consistency: 0.4 },
  'Quick and loose': { pot: 0.2, safety: -0.4, consistency: -0.6 },
  'Steady all-rounder': { consistency: 0.7 },
  'Loves a long pot': { pot: 0.5, position: -0.3 },
  'Sharp safety player': { safety: 0.6 },
  'Old-school club player': { safety: 0.3, position: -0.2, consistency: 0.3 },
  'Plays the percentages': { safety: 0.3, nerve: 0.2 },
  'Careful cueing': { pot: 0.2, safety: 0.2, consistency: 0.3 },
  'Breaks hard, runs out': { pot: 0.3, position: 0.3, safety: -0.3 },
  'Never gives up': { nerve: 0.5, consistency: 0.2 },
  'Weekend regular': {},
  'Hits it hard': { pot: 0.2, position: -0.4, consistency: -0.4 },
  'Takes their time': { safety: 0.3, consistency: 0.3 },
  'Talks a good game': { nerve: -0.5 },
  'Nervy finisher': { nerve: -0.7, pot: 0.2 },
  'Tidy around the black': { position: 0.3, nerve: 0.2 },
};

/** A stable number in [0, 1) from a string and a salt. */
export function hash01(text: string, salt = 0): number {
  let h = (2166136261 ^ salt) >>> 0;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 2 ** 32;
}

const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));
const round1 = (x: number) => Math.round(x * 10) / 10;

/** A player's character from their id (for their own quirks) and style (for the lean). */
export function characterOf(id: string, style: string): Character {
  const lean = STYLE[style] ?? {};
  // A little of their own: up to ±0.35 on each.
  const own = (k: number) => (hash01(id, k) * 2 - 1) * 0.35;
  return {
    traits: {
      pot: round1(clamp1((lean.pot ?? 0) + own(1))),
      position: round1(clamp1((lean.position ?? 0) + own(2))),
      safety: round1(clamp1((lean.safety ?? 0) + own(3))),
      nerve: round1(clamp1((lean.nerve ?? 0) + own(4))),
    },
    consistency: round1(clamp1((lean.consistency ?? 0) + own(5))),
  };
}

/** How far a player's level swings with form: 0.15 for the steadiest, 0.45 for the streakiest. */
export const formSwing = (c: Character): number => 0.3 - 0.15 * c.consistency;

/** Form on the day, −1 (off it) to 1 (on fire): most days are ordinary, a few aren't. */
export function formOn(id: string, key: string): number {
  // The mean of two uniforms: a triangle, peaked at 0.
  return hash01(`${id}|${key}`, 11) + hash01(`${id}|${key}`, 23) - 1;
}

/** Level with form: the level, plus the day's form times the player's swing. */
export function levelWithForm(level: number, c: Character, form: number): number {
  return Math.max(1, Math.round((level + form * formSwing(c)) * 10) / 10);
}

/** How the walk-on and Joe describe the day's form, or null for an ordinary day. */
export function formWord(form: number): string | null {
  if (form >= 0.55) return 'on fire';
  if (form >= 0.3) return 'in form';
  if (form <= -0.55) return 'struggling';
  if (form <= -0.3) return 'out of sorts';
  return null;
}

/** Traits in a few words: the strongest one or two, either way. */
export function traitWords(t: Traits): string[] {
  const words: Record<keyof Traits, [string, string]> = {
    pot: ['a fine potter', 'misses the long ones'],
    position: ['plays position like a pro', 'loose with the cue ball'],
    safety: ['a tough safety player', 'hates playing safe'],
    nerve: ['nerves of steel', 'wobbles on the big balls'],
  };
  return (Object.keys(words) as (keyof Traits)[])
    .filter((k) => Math.abs(t[k]) >= 0.45)
    .sort((a, b) => Math.abs(t[b]) - Math.abs(t[a]))
    .slice(0, 2)
    .map((k) => words[k][t[k] > 0 ? 0 : 1]);
}
