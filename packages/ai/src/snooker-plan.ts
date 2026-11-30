import type { BallState } from '@cuesports/physics';
import { COLOURS, pointsRemaining, VALUE, type SnookerState } from '@cuesports/rules';

/** Where a snooker frame stands for one player: how far behind, what is left, how many snookers. */
export interface SnookerSituation {
  /** Points behind (negative when ahead). */
  deficit: number;
  /** Points still on the table. */
  remaining: number;
  /** Points a snooker is worth now: 4 while the reds are up, else the ball on's value (at least 4). */
  snookerValue: number;
  /** Snookers needed to win (or tie and play the re-spotted black); 0 when the points are there. */
  snookersNeeded: number;
}

const live = (balls: readonly BallState[]) => balls.filter((b) => b.state !== 'pocketed' && b.id !== 'cue');

export function snookerSituation(
  state: SnookerState,
  balls: readonly BallState[],
  me: number,
): SnookerSituation {
  const deficit = (state.scores[1 - me] ?? 0) - (state.scores[me] ?? 0);
  // Points remaining are worked out for the player at the table; for the other player (their turn
  // has not come yet) a pending colour after a red is not theirs to take.
  const atTable = state.shooter === me;
  const remaining = pointsRemaining(atTable ? state : { ...state, on: 'red' }, balls);
  const up = live(balls);
  const reds = up.some((b) => b.id.startsWith('red'));
  const lowest = COLOURS.find((c) => up.some((b) => b.id === c));
  const snookerValue = reds ? 4 : Math.max(4, lowest ? VALUE[lowest]! : 7);
  const short = deficit - remaining;
  // On the last black a foul ends the frame, so a snooker there wins nothing back.
  const onlyBlack = up.length === 1 && up[0]!.id === 'black';
  const snookersNeeded = short <= 0 ? 0 : onlyBlack ? Infinity : Math.ceil(short / snookerValue);
  return { deficit, remaining, snookerValue, snookersNeeded };
}

/**
 * How many snookers a computer player will play on for. Weaker players give the frame up as soon as
 * they need snookers; strong ones keep laying them, more so when the stakes are high (stakes 0 is a
 * friendly or a small event, 1 a ranking event, 2 a major or the tour finals). Nobody plays on
 * needing more than three.
 */
export function snookerGrit(level: number, stakes = 0): number {
  if (level >= 5) return stakes >= 2 ? 3 : 2;
  if (level >= 4) return stakes >= 1 ? 2 : 1;
  return level >= 3 ? 1 : 0;
}

/** Whether a computer player should concede the frame now. */
export function shouldConcedeSnooker(
  state: SnookerState,
  balls: readonly BallState[],
  me: number,
  grit: number,
): boolean {
  if (state.phase === 'over' || state.respottedBlack) return false;
  return snookerSituation(state, balls, me).snookersNeeded > Math.min(3, grit);
}
