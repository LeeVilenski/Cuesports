import type { MatchGame } from '../game/match';

/**
 * How each game's scoreboard looks: a family (the panel, the lettering) and a badge ball and
 * accent colour of its own. `ink` is the text colour on the accent.
 */
export interface GameLook {
  family: 'pool' | 'snooker' | 'carom';
  /** The badge ball: its colour, the number on it (if any) and whether it is a stripe. */
  ball: string;
  number?: string;
  stripe?: boolean;
  accent: string;
  ink: string;
}

const GOLD = '#e8c36a';
const DARK_INK = '#17120a';

export const GAME_LOOK: Record<MatchGame, GameLook> = {
  'nine-ball': {
    family: 'pool',
    ball: '#f2c14e',
    number: '9',
    stripe: true,
    accent: '#f2c14e',
    ink: DARK_INK,
  },
  'ten-ball': { family: 'pool', ball: '#2f6fdc', number: '10', stripe: true, accent: '#4b8af0', ink: '#fff' },
  english: { family: 'pool', ball: '#151515', number: '8', accent: '#e0473c', ink: '#fff' },
  'chinese-8ball': { family: 'pool', ball: '#151515', number: '8', accent: '#d9a441', ink: DARK_INK },
  'straight-pool': {
    family: 'pool',
    ball: '#e0702a',
    number: '14',
    stripe: true,
    accent: '#ef8a3c',
    ink: DARK_INK,
  },
  'one-pocket': { family: 'pool', ball: '#2f6fdc', number: '1', accent: '#4b8af0', ink: '#fff' },
  cowboy: { family: 'pool', ball: '#e0702a', number: '5', accent: '#f2c14e', ink: DARK_INK },
  snooker: { family: 'snooker', ball: '#c4202b', accent: GOLD, ink: DARK_INK },
  slosh: { family: 'snooker', ball: '#e57fa6', accent: '#e57fa6', ink: DARK_INK },
  billiards: { family: 'snooker', ball: '#f4efe0', accent: GOLD, ink: DARK_INK },
  pyramid: { family: 'snooker', ball: '#f3ead2', number: '1', accent: '#e8dcb8', ink: DARK_INK },
  'three-cushion': { family: 'carom', ball: '#f2c419', accent: '#f2c419', ink: DARK_INK },
  'balkline-47-2': { family: 'carom', ball: '#c4161c', accent: '#e0473c', ink: '#fff' },
  'balkline-71-2': { family: 'carom', ball: '#c4161c', accent: '#e0473c', ink: '#fff' },
};
