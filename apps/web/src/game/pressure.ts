import type { MatchGame } from './match';

/**
 * Pressure: how big the ball you're on is, from the rules and the score. A frame or rack ball (the
 * 9, the 10, the black, the pot that puts a snooker frame out of reach, the last points of a
 * points game) is a pressure ball, more so when you're on the hill and most when it's for the
 * match. The stakes of the event scale it (a pub semi-final is nothing next to a final at the
 * arena). From a pressure ball up (attributes.ts), Composure sets your guide lines.
 */

export interface PressureInput {
  game: MatchGame;
  /** Balls the shooter must hit first (empty: any). */
  targets: readonly string[];
  /** Object balls still on the table. */
  onTable: readonly string[];
  /** Racks or frames won: yours first. */
  score: readonly [number, number];
  raceTo: number;
  /** Points games and snooker: points in this frame or game, yours first. */
  points?: readonly [number, number] | undefined;
  /** Snooker: points left on the table. */
  remaining?: number | null | undefined;
  /** Points games: the target. */
  target?: number | undefined;
}

const SNOOKER_VALUE: Record<string, number> = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };
const snookerValue = (id: string) => (id.startsWith('red') ? 1 : (SNOOKER_VALUE[id] ?? 0));

const MONEY: Partial<Record<MatchGame, string>> = {
  'nine-ball': '9',
  'ten-ball': '10',
  english: '8',
  'chinese-8ball': '8',
};

/** How much this ball decides the rack or frame: 1 for a frame ball, less for one close to it. */
export function ballStakes(p: PressureInput): number {
  const money = MONEY[p.game];
  if (money) {
    if (p.targets.length === 1 && p.targets[0] === money) return 1;
    // One or two balls before the money ball: closing out the rack.
    const left = p.onTable.filter((b) => b !== money).length;
    if (p.onTable.includes(money) && left <= 2 && (p.targets.length === 0 || !p.targets.includes(money)))
      return left <= 1 ? 0.5 : 0.3;
    return 0;
  }
  if (p.game === 'snooker' && p.points) {
    const lead = p.points[0] - p.points[1];
    const remaining = p.remaining ?? 0;
    const onRed = p.targets.some((t) => t.startsWith('red'));
    // After a red, any colour: the 7 counted for it is the striker's alone. Miss it and the
    // other player comes in on the reds (or the yellow), so it was never theirs to win.
    const freeColour = !onRed && p.targets.length > 1;
    const theirs = freeColour ? remaining - 7 : remaining;
    // Already out of reach: nothing riding on it.
    if (lead > theirs) return 0;
    // The ball on is worth its value (a red: one, and then a colour is on, theirs only if missed).
    const value = onRed ? 1 : p.targets.length ? Math.max(...p.targets.map(snookerValue)) : 7;
    // What the other player could still score if the visit ended straight after this pot.
    const left = onRed ? remaining - 8 : freeColour ? remaining - 7 : remaining - value;
    if (lead + value > left) return 1;
    if (lead + value + 7 > left - 7 && left <= 27) return 0.5;
    return 0;
  }
  if (p.points && p.target) {
    const need = p.target - p.points[0];
    if (need <= 1) return 1;
    if (need <= Math.max(2, Math.ceil(p.target * 0.1))) return 0.5;
    return 0;
  }
  return 0;
}

/**
 * Why the shot is a pressure shot, for the HUD badge. Only the ball that settles the rack or
 * frame is the money (or frame, or match) ball; a ball or two before it is closing out the rack, and anything
 * else is the score.
 */
export function pressureKind(p: PressureInput): string {
  const big = ballStakes(p);
  const hill = p.score[0] >= p.raceTo - 1;
  const snooker = p.game === 'snooker';
  const points = !snooker && !MONEY[p.game] && !!p.target;
  if (big >= 1) {
    if (hill) return 'Match ball';
    return snooker ? 'Frame ball' : points ? 'Game ball' : 'Money ball';
  }
  if (big > 0) {
    if (snooker) return hill ? 'Match on the line' : 'Frame on the line';
    if (points) return hill ? 'Closing on the match' : 'Closing in';
    return hill ? 'Closing out the match' : 'Closing out the rack';
  }
  if (hill && p.score[1] >= p.raceTo - 1) return 'Decider';
  return hill ? 'On the hill' : 'Pressure';
}

/** Pressure on the shot, 0–1, before the stakes and your Nerve. */
export function situation(p: PressureInput): number {
  const big = ballStakes(p);
  const hill = p.score[0] >= p.raceTo - 1;
  const theirHill = p.score[1] >= p.raceTo - 1;
  const decider = hill && theirHill;
  const raw = big * (hill ? 1 : 0.55) + (decider ? 0.15 : 0);
  return Math.min(1, raw);
}

/** The stakes of a career match: by tier (pub 0 … arena 3) and how close to the final it is. */
export function stakes(tier: number, roundsLeft: number): number {
  const round = roundsLeft <= 1 ? 0.25 : roundsLeft === 2 ? 0.1 : 0;
  return Math.min(1, 0.35 + 0.2 * tier + round);
}

/** In words, for the HUD. */
export function pressureLabel(p: number): string | null {
  return p >= 0.6 ? 'Big pressure' : p >= 0.3 ? 'Pressure' : p >= 0.12 ? 'Nervy' : null;
}
