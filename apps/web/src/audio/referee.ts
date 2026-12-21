import type { Foul } from '@cuesports/rules';
import { CAROM_GAMES, POINTS_GAMES, type MatchGame } from '../game/match';

/**
 * The referee's calls: what is said after a shot, at the end of a frame and before a break. Pure,
 * so every call is tested without a browser.
 *
 * A call is a sentence made of tokens. Each token is one recording (a clip, by id) and the words a
 * text-to-speech voice says in its place while that recording doesn't exist. The recordings are
 * listed, with directions, in docs/referee-script.md, which is generated from PHRASES below.
 */

export interface Token {
  /** The clip's id: its file is `voice/referee/<id>.mp3` (or .wav, .ogg, .m4a). */
  id: string;
  /** What text-to-speech says while there is no clip. */
  text: string;
}

/** One sentence: its clips play back to back, with a pause before the next sentence. */
export type Call = Token[];

export type PhraseSection = 'fouls' | 'rulings' | 'frames' | 'match';

export interface Phrase {
  text: string;
  section: PhraseSection;
  /** Direction for the reader. */
  note?: string;
}

/** Every fixed phrase the referee says. Numbers and names are separate (see numberToken, nameToken). */
export const PHRASES = {
  // Fouls
  foul: {
    text: 'Foul',
    section: 'fouls',
    note: 'Crisp and neutral. Often followed by a number or a reason.',
  },
  'foul-and-a-miss': {
    text: 'Foul and a miss',
    section: 'fouls',
    note: 'Snooker. One phrase, no pause, then a number.',
  },
  'ball-in-hand': { text: 'Ball in hand', section: 'fouls' },
  'two-visits': { text: 'Two visits', section: 'fouls', note: 'English pool, after a foul.' },
  'free-ball': { text: 'Free ball', section: 'fouls', note: 'Snooker. Said on its own, firmly.' },
  'on-two-fouls': {
    text: 'is on two fouls',
    section: 'fouls',
    note: 'Follows a name: "Ana Ruiz… is on two fouls." A warning, a touch more deliberate.',
  },
  'reason-scratch': { text: 'Scratch', section: 'fouls', note: 'Pool: the cue ball went in.' },
  'reason-in-off': {
    text: 'In-off',
    section: 'fouls',
    note: 'English pool and billiards: the cue ball went in.',
  },
  'reason-no-contact': { text: 'No contact', section: 'fouls' },
  'reason-wrong-ball-first': { text: 'Wrong ball first', section: 'fouls' },
  'reason-no-rail': { text: 'No rail', section: 'fouls', note: 'Pool: no ball reached a cushion.' },
  'reason-off-table': { text: 'Ball off the table', section: 'fouls' },
  'reason-illegal-break': { text: 'Illegal break', section: 'fouls' },
  'reason-three-fouls': { text: 'Three fouls', section: 'fouls' },
  'reason-wrong-ball-potted': { text: 'Wrong ball potted', section: 'fouls' },
  'reason-wrong-cue-ball': { text: 'Wrong cue ball', section: 'fouls' },
  'reason-no-nomination': { text: 'No nomination', section: 'fouls' },
  'reason-three-misses': { text: 'Three misses', section: 'fouls' },
  'reason-push-stroke': { text: 'Push stroke', section: 'fouls' },

  // Rulings
  'respotted-black': {
    text: 'Re-spotted black',
    section: 'rulings',
    note: 'Snooker, when the scores finish level.',
  },
  rerack: { text: 'Re-rack', section: 'rulings' },
  'to-play-first': {
    text: 'to play first',
    section: 'rulings',
    note: 'Follows a name: "Ana Ruiz… to play first."',
  },

  // Frames, racks and games
  frame: { text: 'Frame', section: 'frames', note: 'Followed by a number: "Frame… three."' },
  rack: { text: 'Rack', section: 'frames', note: 'Followed by a number: "Rack… three."' },
  game: { text: 'Game', section: 'frames', note: 'Followed by a number: "Game… three."' },
  'to-break-off': { text: 'to break off', section: 'frames', note: 'Snooker. Follows a name.' },
  'to-break': { text: 'to break', section: 'frames', note: 'Pool. Follows a name.' },
  'frame-to': { text: 'Frame to', section: 'frames', note: 'Followed by a name: "Frame to… Ana Ruiz."' },
  'rack-to': { text: 'Rack to', section: 'frames', note: 'Followed by a name.' },
  'game-to': { text: 'Game to', section: 'frames', note: 'Followed by a name.' },
  leads: { text: 'leads', section: 'frames', note: 'Between a name and a number: "Ana Ruiz… leads… two…"' },
  'frame-to-nil': { text: 'frame to nil', section: 'frames', note: '"…leads… one… frame to nil."' },
  'frames-to': { text: 'frames to', section: 'frames', note: '"…leads… two… frames to… one."' },
  'frame-each': { text: 'frame each', section: 'frames', note: '"One… frame each."' },
  'frames-each': { text: 'frames each', section: 'frames', note: '"Two… frames each."' },
  'rack-to-nil': { text: 'rack to nil', section: 'frames' },
  'racks-to': { text: 'racks to', section: 'frames' },
  'rack-each': { text: 'rack each', section: 'frames' },
  'racks-each': { text: 'racks each', section: 'frames' },
  'game-to-nil': { text: 'game to nil', section: 'frames' },
  'games-to': { text: 'games to', section: 'frames' },
  'game-each': { text: 'game each', section: 'frames' },
  'games-each': { text: 'games each', section: 'frames' },

  // The match
  'frame-and-match': {
    text: 'Frame and match',
    section: 'match',
    note: 'Followed by a name. The big one: unhurried, a little louder.',
  },
  'rack-and-match': { text: 'Rack and match', section: 'match', note: 'Followed by a name.' },
  'game-and-match': { text: 'Game and match', section: 'match', note: 'Followed by a name.' },
} satisfies Record<string, Phrase>;

export type PhraseId = keyof typeof PHRASES;

export const phrase = (id: PhraseId): Token => ({ id, text: PHRASES[id].text });

/** Numbers recorded one by one: a snooker break tops out at 147 (155 with a free ball). */
export const MAX_RECORDED_NUMBER = 155;

const ONES = [
  'nil',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** A number in words, British style: 0 is "nil", 147 is "one hundred and forty-seven". */
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0) return String(n);
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) {
    const rest = n % 100;
    return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${numberWords(rest)}` : ''}`;
  }
  const rest = n % 1000;
  return `${numberWords(Math.floor(n / 1000))} thousand${
    rest ? (rest < 100 ? ' and ' : ' ') + numberWords(rest) : ''
  }`;
}

export const numberToken = (n: number): Token => ({ id: `n-${n}`, text: numberWords(n) });

/** A name's clip id: `name-ana-ruiz` for "Ana Ruiz". */
export function nameId(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `name-${slug || 'player'}`;
}

/** Quick matches name the computer by its level, "CPU (Club)": the referee says "the computer". */
const CPU = /^CPU( \(.*\))?$/;

export const nameToken = (name: string): Token =>
  CPU.test(name) ? { id: 'name-computer', text: 'The computer' } : { id: nameId(name), text: name };

/** Games whose referee calls the running total of each break (snooker, billiards, carom). */
export function callsBreaks(game: MatchGame): boolean {
  return game === 'snooker' || game === 'billiards' || CAROM_GAMES.has(game);
}

/** Where a game says "frame", "rack" or "game". */
type Unit = 'frame' | 'rack' | 'game';
export function unitOf(game: MatchGame): Unit {
  return game === 'snooker' ? 'frame' : POINTS_GAMES.has(game) ? 'game' : 'rack';
}

/** Games that call a cue ball in the pocket an in-off rather than a scratch. */
const IN_OFF_GAMES = new Set<MatchGame>(['english', 'billiards', 'snooker']);

function reason(code: Foul['code'], game: MatchGame): Token {
  if (code === 'scratch') return phrase(IN_OFF_GAMES.has(game) ? 'reason-in-off' : 'reason-scratch');
  return phrase(`reason-${code}` as PhraseId);
}

export interface RackStart {
  game: MatchGame;
  /** The rack or frame number, from 1. */
  rack: number;
  breaker: string;
  /** Matches of more than one rack name the rack: "Frame three." */
  raceTo: number;
}

/** Before the break: "Frame three. Ana Ruiz to break off." */
export function rackStartCalls(r: RackStart): Call[] {
  const unit = unitOf(r.game);
  const calls: Call[] = [];
  if (r.raceTo > 1) calls.push([phrase(unit), numberToken(r.rack)]);
  const who = nameToken(r.breaker);
  if (r.game === 'snooker') calls.push([who, phrase('to-break-off')]);
  else if (r.game === 'billiards' || CAROM_GAMES.has(r.game)) calls.push([who, phrase('to-play-first')]);
  else calls.push([who, phrase('to-break')]);
  return calls;
}

export interface ShotCallInfo {
  game: MatchGame;
  players: readonly [string, string];
  /** Who played the shot. */
  shooter: number;
  /** The shooter's fouls in a row, this one included. */
  shooterFouls: number;
  fouls: readonly Foul[];
  /** Snooker: the foul was also a miss. */
  miss: boolean;
  /** Points the shooter scored on the shot (0 after a foul). */
  scored: number;
  /** Points given away by a foul (snooker: 4 to 7), or 0. */
  penalty: number;
  /** The shooter's break after the shot, where the game counts one. */
  breakTotal: number | null;
  /** The turn after the shot. */
  turn: {
    player: number;
    ballInHand: string;
    freeBall?: boolean | undefined;
    visits?: number | undefined;
  };
  /** The shot left the scores level and the black is re-spotted. */
  respottedBlack: boolean;
  /** The balls were re-racked (an illegal break, say): the re-rack itself is called with the break. */
  reracked: boolean;
  /** The shot ended the rack or frame. */
  rackOver: boolean;
}

/** What the referee says once the balls have stopped. The frame's end is called separately. */
export function shotCalls(s: ShotCallInfo): Call[] {
  const calls: Call[] = [];
  if (s.fouls.length) {
    if (s.game === 'snooker') {
      calls.push([
        phrase(s.miss ? 'foul-and-a-miss' : 'foul'),
        ...(s.penalty > 0 ? [numberToken(s.penalty)] : []),
      ]);
      if (s.turn.freeBall && !s.rackOver) calls.push([phrase('free-ball')]);
    } else {
      // A foul that loses the rack is the one to call.
      const worst = s.fouls.find((f) => f.code === 'three-fouls' || f.code === 'three-misses') ?? s.fouls[0]!;
      calls.push([phrase('foul'), reason(worst.code, s.game)]);
      if (!s.rackOver && !s.reracked) {
        if (s.turn.ballInHand !== 'none') calls.push([phrase('ball-in-hand')]);
        if (s.game === 'english' && (s.turn.visits ?? 1) > 1) calls.push([phrase('two-visits')]);
        // Rotation games: the referee warns a player on two fouls in a row (a third loses the rack).
        if ((s.game === 'nine-ball' || s.game === 'ten-ball') && s.shooterFouls === 2)
          calls.push([nameToken(s.players[s.shooter]!), phrase('on-two-fouls')]);
      }
    }
  } else if (s.scored > 0 && s.breakTotal && callsBreaks(s.game)) {
    calls.push([numberToken(s.breakTotal)]);
  }
  if (s.respottedBlack) {
    calls.push([phrase('respotted-black')]);
    calls.push([nameToken(s.players[s.turn.player]!), phrase('to-play-first')]);
  }
  return calls;
}

export interface RackEnd {
  game: MatchGame;
  players: readonly [string, string];
  winner: number;
  /** Racks or frames won, after this one. */
  score: readonly [number, number];
  raceTo: number;
  /** The match is over. */
  matchOver: boolean;
}

/** "Frame to Ana Ruiz. Ana Ruiz leads two frames to one." or "Frame and match, Ana Ruiz." */
export function rackEndCalls(r: RackEnd): Call[] {
  const unit = unitOf(r.game);
  const winner = nameToken(r.players[r.winner]!);
  if (r.matchOver) return [[phrase(`${unit}-and-match`), winner]];
  const calls: Call[] = [[phrase(`${unit}-to`), winner]];
  if (r.raceTo <= 1) return calls;
  const [a, b] = r.score;
  if (a === b) {
    calls.push([numberToken(a), phrase(a === 1 ? `${unit}-each` : `${unit}s-each`)]);
  } else {
    const leader = a > b ? 0 : 1;
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    const lead = [nameToken(r.players[leader]!), phrase('leads'), numberToken(hi)];
    calls.push(
      hi === 1 && lo === 0
        ? [...lead, phrase(`${unit}-to-nil`)]
        : [...lead, phrase(`${unit}s-to`), numberToken(lo)],
    );
  }
  return calls;
}

/** How a call reads, for text-to-speech and the script. */
export const callText = (call: Call): string => call.map((t) => t.text).join(' ');
