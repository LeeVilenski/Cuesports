/** How well an AI player plays. Errors are standard deviations applied when the shot is taken. */
export interface SkillProfile {
  level: number;
  name: string;
  /** Aim error, degrees. */
  aimSigma: number;
  /** Cue speed error, as a fraction of the speed. */
  powerSigma: number;
  /** Tip offset error, fractions of the ball radius. */
  tipSigma: number;
  /** Weight given to where the cue ball ends up (0 = only cares about potting). */
  position: number;
  /** Noisy re-simulations of the best candidates, to prefer shots that still work with errors. */
  robustness: number;
  /** Chance of picking one of the next-best shots instead of the best (makes weak players weaker). */
  sloppiness: number;
  /** Whether it considers safety shots at all. */
  safeties: boolean;
  /** How much it minds leaving the opponent a shot (1 = normal; safety players more). */
  safetyCare?: number;
}

/**
 * What sets one player apart from another at the same level, each −1 (a weakness) to 1 (a
 * strength), 0 being ordinary for the level:
 * - pot: aim (a fine potter, or one who misses the long ones),
 * - position: where the cue ball goes, and the pace control that gets it there,
 * - safety: how soon and how carefully they play safe,
 * - nerve: how they hold up on the big balls (the 9, the black, the match ball).
 */
export interface Traits {
  pot: number;
  position: number;
  safety: number;
  nerve: number;
}

const unitClamp = (x: number) => Math.max(-1, Math.min(1, x));

/**
 * A level shaped by a player's traits and the pressure of the shot (0 an ordinary ball, 1 the
 * ball for the match: see pressure.ts). Everyone tightens up a little under pressure; strong
 * nerve keeps it out, weak nerve doubles it.
 */
export function skillWith(level: number, traits?: Partial<Traits>, pressure = 0): SkillProfile {
  const pot = unitClamp(traits?.pot ?? 0);
  const position = unitClamp(traits?.position ?? 0);
  const safety = unitClamp(traits?.safety ?? 0);
  const nerve = unitClamp(traits?.nerve ?? 0);
  // Safety players think about it earlier than the level would.
  const base = skill(level);
  const safeties = base.safeties || (safety > 0 && level >= 2.5 - 0.6 * safety);
  const shake = 1 + Math.max(0, Math.min(1, pressure)) * (0.3 - 0.3 * nerve);
  return {
    ...base,
    aimSigma: base.aimSigma * (1 - 0.3 * pot) * shake,
    powerSigma: base.powerSigma * (1 - 0.25 * position) * shake,
    tipSigma: base.tipSigma * (1 - 0.2 * position),
    position: base.position * (1 + 0.4 * position),
    safeties,
    safetyCare: 1 + 0.5 * safety,
  };
}

export const SKILLS: readonly SkillProfile[] = [
  {
    level: 1,
    name: 'Beginner',
    aimSigma: 1.0,
    powerSigma: 0.14,
    tipSigma: 0.08,
    position: 0,
    robustness: 0,
    sloppiness: 0.5,
    safeties: false,
  },
  {
    level: 2,
    name: 'Amateur',
    aimSigma: 0.6,
    powerSigma: 0.1,
    tipSigma: 0.05,
    position: 0.5,
    robustness: 0,
    sloppiness: 0.25,
    safeties: false,
  },
  {
    level: 3,
    name: 'Club',
    aimSigma: 0.4,
    powerSigma: 0.08,
    tipSigma: 0.03,
    position: 1.2,
    robustness: 2,
    sloppiness: 0.1,
    safeties: true,
  },
  {
    level: 4,
    name: 'Semi-pro',
    aimSigma: 0.2,
    powerSigma: 0.05,
    tipSigma: 0.02,
    position: 2,
    robustness: 4,
    sloppiness: 0.03,
    safeties: true,
  },
  {
    level: 5,
    name: 'Pro',
    aimSigma: 0.1,
    powerSigma: 0.03,
    tipSigma: 0.012,
    position: 2.8,
    robustness: 6,
    sloppiness: 0,
    safeties: true,
  },
  {
    level: 6,
    name: 'Elite',
    aimSigma: 0.065,
    powerSigma: 0.022,
    tipSigma: 0.008,
    position: 3.4,
    robustness: 7,
    sloppiness: 0,
    safeties: true,
  },
  {
    level: 7,
    name: 'World-class',
    aimSigma: 0.04,
    powerSigma: 0.016,
    tipSigma: 0.005,
    position: 4,
    robustness: 8,
    sloppiness: 0,
    safeties: true,
  },
];

/** The top level. */
export const MAX_LEVEL = SKILLS.length;

/** Thinking time for a level, in milliseconds: the best players take a little longer over it. */
export const thinkMs = (level: number): number =>
  Math.round(1500 + 750 * Math.max(0, Math.min(2, level - 5)));

/**
 * The profile for a level. In-between levels (2.5) blend the two either side, so a career can
 * make each opponent a little stronger than the last. Safeties start at 2.5.
 */
export function skill(level: number): SkillProfile {
  const l = Math.min(SKILLS.length, Math.max(1, level));
  const lo = SKILLS[Math.floor(l) - 1]!;
  const hi = SKILLS[Math.ceil(l) - 1]!;
  if (lo === hi) return lo;
  const k = l - Math.floor(l);
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    level: l,
    name: k < 0.5 ? lo.name : hi.name,
    aimSigma: mix(lo.aimSigma, hi.aimSigma),
    powerSigma: mix(lo.powerSigma, hi.powerSigma),
    tipSigma: mix(lo.tipSigma, hi.tipSigma),
    position: mix(lo.position, hi.position),
    robustness: Math.round(mix(lo.robustness, hi.robustness)),
    sloppiness: mix(lo.sloppiness, hi.sloppiness),
    safeties: l >= 2.5,
  };
}
