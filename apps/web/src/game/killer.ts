import type { ShotResult } from '@cuesports/physics';
import { firstContact } from './record';

/**
 * Killer: a pub game for a crowd on one table. Everyone starts with the same lives and takes one
 * shot in turn. Pot any ball and you're safe; miss, hit nothing or pot the cue ball and you lose a
 * life. The last one with a life left wins. When the table is cleared the balls are racked again.
 */

export interface KillerPlayer {
  name: string;
  lives: number;
}

export interface KillerConfig {
  names: string[];
  lives: number;
  /** GameDef id of the table. */
  table: 'english' | 'eight-ball';
}

export interface KillerState {
  players: KillerPlayer[];
  turn: number;
  /** The next shot opens a rack: a dry break costs nothing. */
  isBreak: boolean;
  /** Seat of the winner, once there is one. */
  winner: number | null;
}

export const MIN_KILLERS = 2;
export const MAX_KILLERS = 8;

export const newKiller = (c: KillerConfig): KillerState => ({
  players: c.names.map((name) => ({ name, lives: c.lives })),
  turn: 0,
  isBreak: true,
  winner: null,
});

export interface KillerVerdict {
  state: KillerState;
  title: string;
  detail: string;
  lost: boolean;
  /** The table is clear: rack the balls again. */
  rerack: boolean;
  /** The cue ball went in: the next player has ball in hand. */
  inHand: boolean;
}

/** Judges one shot and passes the turn to the next player still in. */
export function judgeKiller(s: KillerState, result: ShotResult): KillerVerdict {
  const down = result.events.flatMap((e) => (e.type === 'pocket' ? [e.ball] : []));
  const scratch = down.includes('cue');
  const potted = down.filter((id) => id !== 'cue').length;
  const missed = firstContact(result, 'cue') === null;
  const lost = scratch || missed || (!potted && !s.isBreak);
  const players = s.players.map((p, i) => (i === s.turn && lost ? { ...p, lives: p.lives - 1 } : p));
  const me = players[s.turn]!;
  const alive = players.flatMap((p, i) => (p.lives > 0 ? [i] : []));
  let turn = s.turn;
  do turn = (turn + 1) % players.length;
  while (players[turn]!.lives <= 0);
  const rerack = !result.final.some((b) => b.id !== 'cue' && b.state !== 'pocketed');
  const why = scratch ? 'The cue ball went in.' : missed ? 'Hit nothing.' : 'No ball potted.';
  const left = me.lives === 1 ? '1 life left' : `${me.lives} lives left`;
  return {
    state: { players, turn, isBreak: rerack, winner: alive.length === 1 ? alive[0]! : null },
    title: lost ? (me.lives ? `${me.name}: ${left}` : `${me.name} is out`) : `${me.name} is safe`,
    detail: `${lost ? why : potted ? 'Potted.' : 'Nothing lost on the break.'} ${players[turn]!.name} is next.`,
    lost,
    rerack,
    inHand: scratch,
  };
}
