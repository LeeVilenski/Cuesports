import { Rng } from '@cuesports/shared';
import { WINNER_BREAK_GAMES, type MatchGame } from './match';
import { freshNames, tourPlayer, type TourId } from './roster';
import { characterOf, formOn, levelWithForm, type Character } from './players';
import { tourEventById, TOUR_VENUES } from './tour-events';
import type { RoomId } from './rooms';
import type { ClothSpeed, CushionFeel, TableConditions } from './games';
import { migratedPlayer, newPlayer, START, type Attr, type CareerPlayer, type Ratings } from './attributes';
import { featsOf, newFeats, type CareerFeats } from './career-feats';

/**
 * Career: a fictional circuit from the pub to the arena. Each venue holds events for one or two
 * disciplines; an event is a knockout bracket you play through round by round, against computer
 * players with levels and personalities of their own. Winning an event opens the next tier and
 * unlocks something for the customiser. There is no currency: only progress.
 *
 * Every venue, player and event here is fictional.
 */

export interface Venue {
  id: string;
  name: string;
  kind: 'Pub' | 'Club' | 'Hall' | 'Arena';
  tier: number;
  /** The room the table stands in. */
  room: RoomId;
}

export interface Opponent extends Character {
  id: string;
  name: string;
  /** Index into the figure presets. */
  look: number;
  /** −1 cautious … 1 attacking. */
  attack: number;
  /** Shown on the bracket and the walk-on. */
  style: string;
}

/** A circuit player: one of the named regulars, or a local, at their own level. */
export interface CircuitPlayer extends Opponent {
  /** Their level on the circuit (1–5, as the computer levels). */
  level: number;
  /** One of the named regulars (the rest are locals). */
  regular?: true;
}

export interface CareerEvent {
  id: string;
  title: string;
  venue: string;
  tier: number;
  game: MatchGame;
  /** Racks (or frames) to win, per round, first round first. The bracket has 2^rounds players, unless `field` says more. */
  raceTo: number[];
  /** Opponents' levels, weakest to strongest, in this event. */
  levels: [number, number];
  /** Unlocked by winning (see REWARDS). */
  reward: string;
  /** Snooker: reds in the rack. */
  reds?: 15 | 10 | 6;
  /** Billiards and carom: points to win a game (shorter than the standard for the career). */
  target?: number;
  /** Russian Pyramid: which rules (Free when unset). */
  pyramid?: 'free' | 'neva';
  /**
   * Who breaks after the first rack, for the whole event: the winner of the last rack, or each
   * player in turn. Only games that allow winner breaks have a choice; unset means alternate.
   */
  breaks?: 'winner' | 'alternate';
  /**
   * Players in the draw, when it's bigger than the rounds played (Q-School: 64 players, played down
   * to the last 4). Such an event has no final: getting through every round is the finish.
   */
  field?: number;
  /** The first rounds that are qualifying (played in `qualifyingVenue`, not the event's venue). */
  qualifying?: number;
  qualifyingVenue?: string;
}

/** Players in an event's draw. */
export const drawSize = (e: CareerEvent): number => e.field ?? 2 ** e.raceTo.length;

/** The players left once r rounds are played. */
export const leftAfter = (e: CareerEvent, r: number): number => drawSize(e) / 2 ** r;

/** The break format an event is played under. */
export const eventBreaks = (e: CareerEvent): 'winner' | 'alternate' =>
  e.breaks === 'winner' && WINNER_BREAK_GAMES.has(e.game) ? 'winner' : 'alternate';

/** "Winner breaks" or "Alternate breaks", for events where the format is a choice; '' otherwise. */
export const breaksText = (e: CareerEvent): string =>
  WINNER_BREAK_GAMES.has(e.game) ? (eventBreaks(e) === 'winner' ? 'Winner breaks' : 'Alternate breaks') : '';

export const VENUES: Venue[] = [
  { id: 'red-lion', name: 'The Red Lion', kind: 'Pub', tier: 0, room: 'pub' },
  { id: 'corner-pocket', name: 'Corner Pocket Club', kind: 'Club', tier: 1, room: 'club' },
  { id: 'cannon-room', name: 'The Cannon Room', kind: 'Club', tier: 1, room: 'social' },
  { id: 'riverside', name: 'Riverside Hall', kind: 'Hall', tier: 2, room: 'sportshall' },
  { id: 'carambole', name: 'Café Carambole', kind: 'Hall', tier: 2, room: 'cafe' },
  { id: 'neva', name: 'Neva Billiard Hall', kind: 'Hall', tier: 2, room: 'neva' },
  { id: 'northgate', name: 'Northgate Arena', kind: 'Arena', tier: 3, room: 'arena' },
];

/**
 * The named regulars: the faces you'll see round the circuit, each at their own level, so they turn
 * up wherever an event's field suits them (Gaz at the pub and the club, Cal at the top end).
 */
const REGULARS: Omit<CircuitPlayer, keyof Character>[] = [
  { id: 'gaz', name: 'Gaz Doyle', look: 1, attack: 0.8, style: 'Pots everything, fears nothing', level: 1.9 },
  { id: 'priya', name: 'Priya Shah', look: 6, attack: -0.4, style: 'Patient, safety first', level: 3.3 },
  { id: 'viktor', name: 'Viktor Lenz', look: 3, attack: 0.2, style: 'Cold, precise, relentless', level: 4.4 },
  {
    id: 'cal',
    name: 'Cal "The Wire" Marlow',
    look: 5,
    attack: 0.5,
    style: 'The one everyone wants to beat',
    level: 5.4,
  },
  { id: 'jo', name: 'Jo Fenn', look: 7, attack: 0.3, style: 'Quick and loose', level: 1.3 },
  { id: 'eddie', name: 'Eddie Burke', look: 2, attack: -0.6, style: 'Grinds you down', level: 3.9 },
  { id: 'nia', name: 'Nia Osei', look: 0, attack: 0.1, style: 'Steady all-rounder', level: 3.0 },
  { id: 'tom', name: 'Tom Okafor', look: 4, attack: 0.6, style: 'Loves a long pot', level: 4.8 },
  { id: 'mei', name: 'Mei Tanaka', look: 3, attack: -0.2, style: 'Sharp safety player', level: 4.1 },
  { id: 'rob', name: 'Rob Hale', look: 2, attack: 0, style: 'Old-school club player', level: 1.6 },
  { id: 'dani', name: 'Dani Cruz', look: 0, attack: 0.4, style: 'Plays the percentages', level: 2.7 },
  { id: 'lewis', name: 'Lewis Grant', look: 7, attack: -0.3, style: 'Careful cueing', level: 3.6 },
  { id: 'sam', name: 'Sam Petrov', look: 4, attack: 0.7, style: 'Breaks hard, runs out', level: 5.1 },
  { id: 'ola', name: 'Ola Nilsen', look: 6, attack: -0.1, style: 'Never gives up', level: 2.3 },
];

const LOCAL_STYLES = [
  'Weekend regular',
  'Hits it hard',
  'Takes their time',
  'Talks a good game',
  'Nervy finisher',
  'Tidy around the black',
  'Steady all-rounder',
  'Loves a long pot',
  'Sharp safety player',
  'Quick and loose',
  'Grinds you down',
  'Plays the percentages',
];

/** Locals: the rest of each field, from 1.0 up to 5.5. */
export const LOCALS = 26;

function makeCircuit(): CircuitPlayer[] {
  const regulars = REGULARS.map((r) => ({ ...r, regular: true as const, ...characterOf(r.id, r.style) }));
  const names = freshNames(LOCALS, 20261201);
  const locals = names.map((name, i) => {
    const id = `local-${i}`;
    const style = LOCAL_STYLES[(i * 5) % LOCAL_STYLES.length]!;
    return {
      id,
      name,
      look: (i * 3) % 8,
      attack: Math.round((((i * 37) % 21) / 10 - 1) * 10) / 10,
      style,
      level: Math.round((1 + (4.5 * i) / (LOCALS - 1)) * 10) / 10,
      ...characterOf(id, style),
    };
  });
  return [...regulars, ...locals];
}

/** Everyone who plays the circuit: the named regulars first, then the locals. */
export const ROSTER: CircuitPlayer[] = makeCircuit();

/** A computer player: one of the circuit players, or a tour player. */
export function opponent(id: string): Opponent {
  const o = ROSTER.find((x) => x.id === id);
  if (o) return o;
  const t = tourPlayer(id);
  return t
    ? {
        id: t.id,
        name: t.name,
        look: t.look,
        attack: t.attack,
        style: t.style,
        traits: t.traits,
        consistency: t.consistency,
      }
    : ROSTER[0]!;
}

export const EVENTS: CareerEvent[] = [
  // The pub: short races, weaker players.
  {
    id: 'lion-9ball',
    title: 'Red Lion 9-Ball Night',
    venue: 'red-lion',
    tier: 0,
    game: 'nine-ball',
    raceTo: [2, 3],
    levels: [1, 2],
    reward: 'wood:maple',
    breaks: 'winner',
  },
  {
    id: 'lion-uk8',
    title: 'Red Lion Winter Cup',
    venue: 'red-lion',
    tier: 0,
    game: 'english',
    raceTo: [2, 3],
    levels: [1, 2],
    reward: 'wrap:#141414',
    breaks: 'winner',
  },
  // The club.
  {
    id: 'club-9ball',
    title: 'Corner Pocket 9-Ball Open',
    venue: 'corner-pocket',
    tier: 1,
    game: 'nine-ball',
    raceTo: [3, 3, 4],
    levels: [2, 3.5],
    reward: 'ferrule:ivory',
    breaks: 'alternate',
  },
  {
    id: 'club-10ball',
    title: 'Corner Pocket 10-Ball Classic',
    venue: 'corner-pocket',
    tier: 1,
    game: 'ten-ball',
    raceTo: [3, 3, 4],
    levels: [2, 3.5],
    reward: 'cloth.pool:#7a1f2b',
    breaks: 'alternate',
  },
  {
    id: 'club-snooker',
    title: 'Corner Pocket Six-Reds',
    venue: 'corner-pocket',
    tier: 1,
    game: 'snooker',
    raceTo: [2, 2, 3],
    levels: [2, 3.5],
    reward: 'waistcoat:#3a1f52',
    reds: 6,
  },
  // The hall.
  {
    id: 'hall-snooker',
    title: 'Riverside Ten-Reds',
    venue: 'riverside',
    tier: 2,
    game: 'snooker',
    raceTo: [2, 3, 3],
    levels: [3, 4.5],
    reward: 'wood:rosewood',
    reds: 10,
  },
  {
    id: 'hall-9ball',
    title: 'Riverside 9-Ball Masters',
    venue: 'riverside',
    tier: 2,
    game: 'nine-ball',
    raceTo: [4, 4, 5],
    levels: [3, 4.5],
    reward: 'wrap:#a3201c',
    breaks: 'winner',
  },
  // The arena.
  {
    id: 'arena-snooker',
    title: 'Northgate Snooker Championship',
    venue: 'northgate',
    tier: 3,
    game: 'snooker',
    raceTo: [3, 3, 4],
    levels: [4, 5.5],
    reward: 'wood:ebony',
    reds: 15,
  },
  {
    id: 'arena-9ball',
    title: 'Northgate 9-Ball World Open',
    venue: 'northgate',
    tier: 3,
    game: 'nine-ball',
    raceTo: [5, 5, 7],
    levels: [4, 5.5],
    reward: 'ferrule:black',
    breaks: 'alternate',
  },
];

// The newer games: billiards at a club, then carom and pyramid in the halls.
EVENTS.push(
  {
    id: 'cannon-billiards',
    title: 'Cannon Room Billiards Handicap',
    venue: 'cannon-room',
    tier: 1,
    game: 'billiards',
    raceTo: [1, 1, 1],
    levels: [2.2, 3.5],
    reward: 'waistcoat:#5c3d12',
    target: 50,
  },
  {
    id: 'carambole-3c',
    title: 'Café Carambole 3-Cushion Open',
    venue: 'carambole',
    tier: 2,
    game: 'three-cushion',
    raceTo: [1, 1, 1],
    levels: [3.2, 4.5],
    reward: 'wrap:#c9a227',
    target: 10,
  },
  {
    id: 'neva-pyramid',
    title: 'Neva Pyramid Cup',
    venue: 'neva',
    tier: 2,
    game: 'pyramid',
    pyramid: 'neva',
    raceTo: [2, 2, 3],
    levels: [3.2, 4.5],
    reward: 'cloth.pool:#5a2f7a',
  },
);

export const careerEvent = (id: string): CareerEvent | undefined =>
  EVENTS.find((e) => e.id === id) ?? tourEventById(id);

/** An event's venue: a circuit venue or a tour one. */
const venueById = (id: string): Venue =>
  VENUES.find((v) => v.id === id) ?? TOUR_VENUES.find((v) => v.id === id) ?? VENUES[0]!;

export const venueOf = (e: CareerEvent): Venue => venueById(e.venue);

/** Where a round is played: qualifying in the qualifying venue, the rest at the event's venue. */
export const venueAt = (e: CareerEvent, round: number): Venue =>
  e.qualifyingVenue && round < (e.qualifying ?? 0) ? venueById(e.qualifyingVenue) : venueOf(e);

/**
 * Customiser items won in the career, keyed `kind:value`. Anything not listed here is open from
 * the start.
 */
export const REWARDS: Record<string, string> = {
  'wood:maple': 'Maple cue',
  'wood:rosewood': 'Rosewood cue',
  'wood:ebony': 'Ebony cue',
  'ferrule:ivory': 'Ivory ferrule',
  'ferrule:black': 'Black ferrule',
  'wrap:#141414': 'Black wrap',
  'wrap:#a3201c': 'Red wrap',
  'cloth.pool:#7a1f2b': 'Burgundy cloth',
  'waistcoat:#3a1f52': 'Plum waistcoat',
  'waistcoat:#5c3d12': 'Tan waistcoat',
  'wrap:#c9a227': 'Gold wrap',
  'cloth.pool:#5a2f7a': 'Purple cloth',
};

// ---------------------------------------------------------------------------------------------
// Progress

/** One entrant in a bracket: you, or a computer player at a level. */
export interface Entrant {
  id: string;
  level: number;
}

export interface CareerRun {
  event: string;
  /** Bracket order: slot 2k plays 2k+1 in the first round. You are always slot 0. */
  entrants: Entrant[];
  /** Winners' ids per completed round. */
  winners: string[][];
  /** Your current round (0 = first), or the round you went out in. */
  round: number;
  /** The round you came in at: past 0 when you were seeded through byes. */
  start?: number;
  status: 'playing' | 'won' | 'out';
  /** Old Joe's target: matches he expects you to win in this event (see agent.ts). */
  target?: number;
  /** Why Joe set the target he did (his reasons, in his words). */
  why?: string[];
  /** The event's opening screen (format, target and why) has been seen. */
  opened?: boolean;
  /** Old Joe's talk before the event, and after the last match you played in it. */
  talk?: string[];
  /** His verdict once the event is over for you. */
  debrief?: string[];
  /** Joe booked it (he pays the travel). */
  booked?: boolean;
}

/** A message in the career inbox. */
export interface CareerMessage {
  id: string;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  /** Something to decide from the inbox: sign a sponsor, or pick a nickname. */
  action?: { kind: 'sponsor'; offer: Sponsor } | { kind: 'nickname'; choices: string[] };
  /** The action has been taken (or turned down). */
  done?: boolean;
}

/** A sponsor deal for a season (see economy.ts). */
export interface Sponsor {
  name: string;
  season: number;
  retainer: number;
  semis: number;
  bonus: number;
}

/** One finished event, for the timeline and Old Joe's memory. */
export interface CareerLogEntry {
  event: string;
  /** Matches won. */
  reached: number;
  target: number;
  champion: boolean;
  /** When it was played (older saves lack these). */
  season?: number;
  week?: number;
  /** Prize money after Joe's cut. */
  prize?: number;
}

export interface CareerState {
  /** Best round reached per event (the number of rounds means it was won). */
  best: Record<string, number>;
  unlocked: string[];
  /** Your record against each player: [won, lost]. */
  h2h: Record<string, [number, number]>;
  run: CareerRun | null;
  /** Old Joe's introduction has been seen. */
  introSeen: boolean;
  /** Old Joe's confidence in you, 0–100. */
  confidence: number;
  /** Newest first. */
  inbox: CareerMessage[];
  /** Finished events, oldest first. */
  log: CareerLogEntry[];
  /** Your ratings, XP, level and familiarity. */
  player: CareerPlayer;
  /** A training session is available (one between events). */
  trainingReady: boolean;
  /** What your last career match or session earned, for the result sheet and the hub. */
  lastGains: CareerGains | null;
  /** Seeds the calendar. */
  seed: number;
  season: number;
  /** 1 to WEEKS (season.ts). */
  week: number;
  /** Money in the bank, in pounds. */
  money: number;
  /** The tours you've joined (up to two), once you've specialised. */
  tours: TourMembership[];
  /**
   * Prize money won on each tour, by ranking (tour id, or `${tour}-ch` for the Challenge Tour), then
   * season, then player. The ranking is the last two seasons of it.
   */
  tourMoney: Record<string, Record<string, Record<string, number>>>;
  /** The cue in your hands, and the cues you own. */
  cue: string;
  cues: string[];
  /** The week you last paid for coaching (`season-week`). */
  coached: string | null;
  sponsor: Sponsor | null;
  nickname: string | null;
  /** Things bought for good: a car, a practice table (see economy.ts). */
  upgrades: string[];
  /** Money spent on entries, travel, living and memberships, by season. */
  outgoings: Record<string, number>;
  /** Breaks, clearances, whitewashes and winning runs (feats.ts). */
  feats: CareerFeats;
}

export interface TourMembership {
  tour: TourId;
  /** Season you joined. */
  joined: number;
  /** Your tour card: valid from one season to another (inclusive), or none yet. */
  card: { from: number; until: number } | null;
}

export interface CareerGains {
  xp: Partial<Ratings>;
  ups: { attr: Attr; from: number; to: number }[];
  levels: number;
}

export const YOU = 'you';
/** An empty slot in a seeded draw: whoever meets it goes through. */
export const BYE = 'bye';

export const newCareer = (): CareerState => ({
  best: {},
  unlocked: [],
  h2h: {},
  run: null,
  introSeen: false,
  confidence: 50,
  inbox: [],
  log: [],
  player: newPlayer(),
  trainingReady: true,
  lastGains: null,
  seed: 1,
  season: 1,
  week: 1,
  money: 50,
  tours: [],
  tourMoney: {},
  cue: 'house',
  cues: ['house'],
  coached: null,
  sponsor: null,
  nickname: null,
  upgrades: [],
  outgoings: {},
  feats: newFeats(),
});

export const rounds = (e: CareerEvent): number => e.raceTo.length;

/** Tiers open: the pub always, then each tier once an event in the one below has been won. */
export function tierOpen(state: CareerState, tier: number): boolean {
  if (tier === 0) return true;
  return EVENTS.some((e) => e.tier === tier - 1 && (state.best[e.id] ?? 0) >= rounds(e));
}

/** The highest tier open to you. */
export const topTier = (state: CareerState): number =>
  Math.max(...VENUES.filter((v) => tierOpen(state, v.tier)).map((v) => v.tier));

export const isLocked = (state: CareerState, key: string): boolean =>
  key in REWARDS && !state.unlocked.includes(key);

/** The event that unlocks an item, for the customiser's "Win … to unlock". */
export const unlockedBy = (key: string): CareerEvent | undefined => EVENTS.find((e) => e.reward === key);

/** How far outside an event's range its players can be: a little weaker, a touch stronger. */
const FIELD_BELOW = 0.3;
const FIELD_ABOVE = 0.15;

/** The circuit players an event's field is drawn from: those whose level suits its range. */
export function eligible(e: CareerEvent): CircuitPlayer[] {
  const [lo, hi] = e.levels;
  return ROSTER.filter((o) => o.level >= lo - FIELD_BELOW && o.level <= hi + FIELD_ABOVE);
}

/**
 * Enters a circuit event: you in the first slot, and a field drawn from the players whose level
 * suits it, each at their own level. The strongest is seeded into the other half, so you can only
 * meet them in the final, if they get there; who else turns up, and where, is the luck of the draw.
 */
export function enter(e: CareerEvent, seed: number): CareerRun {
  const rng = new Rng(seed);
  const size = drawSize(e);
  // A shuffle that favours the named regulars: they're the faces you keep seeing.
  const pool = eligible(e)
    .map((o) => ({ o, k: rng.next() * (o.regular ? 0.45 : 1) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.o);
  // Short of players: the nearest in level from outside the range.
  const [lo, hi] = e.levels;
  const gap = (o: CircuitPlayer) => Math.max(lo - o.level, o.level - hi, 0);
  const rest = ROSTER.filter((o) => !pool.includes(o)).sort((a, b) => gap(a) - gap(b));
  const field = [...pool, ...rest].slice(0, size - 1).map((o) => ({ id: o.id, level: o.level }));
  return {
    event: e.id,
    entrants: draw([{ id: YOU, level: 0 }, ...field], seed + 1),
    winners: [],
    round: 0,
    status: 'playing',
  };
}

/** The top seed: the strongest player in the draw (not you). */
export function topSeed(run: CareerRun): Entrant | null {
  return run.entrants
    .filter((x) => x.id !== YOU && x.id !== BYE)
    .reduce<Entrant | null>((a, b) => (!a || b.level > a.level ? b : a), null);
}

/**
 * A computer player's level for a match: their level in the draw, with their form on the day. The
 * same player in the same match always has the same form.
 */
export function matchLevel(
  state: CareerState,
  run: CareerRun,
  opp: Entrant,
): { level: number; form: number } {
  const form = formOn(opp.id, `${state.seed}|${state.season}|${state.week}|${run.event}|${run.round}`);
  return { level: levelWithForm(opp.level, opponent(opp.id), form), form };
}

/**
 * Enters an event with a given field (tour events): you in the first slot, the strongest player in
 * the last, the rest drawn at random.
 */
export function enterField(e: CareerEvent, field: Entrant[], seed: number): CareerRun {
  return enterDraw(e, draw([{ id: YOU, level: 0 }, ...field], seed), seed);
}

/**
 * Enters an event whose draw is already made (seeded tour events): every slot, you in the first,
 * byes where the seeds are. A seed goes straight past their byes.
 */
export function enterDraw(e: CareerEvent, entrants: Entrant[], seed: number): CareerRun {
  const run = passByes({ event: e.id, entrants, winners: [], round: 0, status: 'playing' }, seed + 3);
  return { ...run, start: run.round };
}

/** A seeded draw: the first entrant first, the strongest last, the rest shuffled. */
export function draw(entrants: Entrant[], seed: number): Entrant[] {
  const rng = new Rng(seed);
  const [first, ...rest] = entrants;
  rest.sort((a, b) => b.level - a.level);
  const [top, ...others] = rest;
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [others[i], others[j]] = [others[j]!, others[i]!];
  }
  return [first!, ...others, ...(top ? [top] : [])];
}

/** Win chance for a against b in a career bracket: a level's difference is worth 12 points. */
const edge = (a: number, b: number) => Math.min(0.88, Math.max(0.12, 0.5 + 0.12 * (a - b)));

/**
 * Plays out the rest of a bracket without you (after you went out, or an event you weren't in):
 * the stronger player usually goes through. Returns the winners for every round.
 */
export function playOut(run: CareerRun, total: number, seed: number): string[][] {
  const rng = new Rng(seed);
  const winners = run.winners.map((w) => [...w]);
  const level = (id: string) => run.entrants.find((x) => x.id === id)?.level ?? 1;
  while (winners.length < total) {
    const ids = winners.length === 0 ? run.entrants.map((x) => x.id) : winners.at(-1)!;
    const next: string[] = [];
    for (let i = 0; i < ids.length; i += 2) {
      const a = ids[i]!;
      const b = ids[i + 1]!;
      next.push(a === BYE ? b : b === BYE ? a : rng.next() < edge(level(a), level(b)) ? a : b);
    }
    winners.push(next);
  }
  return winners;
}

/**
 * Byes each entrant had, from a bracket's winners: rounds they went through without playing (a
 * seed's way past qualifying). Rounds won less byes is matches won.
 */
export function byesAll(run: CareerRun, winners: string[][]): Record<string, number> {
  const out: Record<string, number> = {};
  let ids = run.entrants.map((x) => x.id);
  for (const round of winners) {
    for (let i = 0; i < ids.length; i += 2) {
      const a = ids[i]!;
      const b = ids[i + 1]!;
      if (a === BYE && b !== BYE) out[b] = (out[b] ?? 0) + 1;
      if (b === BYE && a !== BYE) out[a] = (out[a] ?? 0) + 1;
    }
    ids = round;
  }
  return out;
}

/** Rounds each entrant won, from a bracket's winners. */
export function reachedAll(run: CareerRun, winners: string[][]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of run.entrants) out[x.id] = 0;
  for (const round of winners) for (const id of round) out[id] = (out[id] ?? 0) + 1;
  delete out[BYE];
  return out;
}

/** The players in round r, in bracket order (round 0: everyone). */
export function inRound(run: CareerRun, r: number): string[] {
  return r === 0 ? run.entrants.map((x) => x.id) : (run.winners[r - 1] ?? []);
}

/** Your opponent in the current round. */
export function nextOpponent(run: CareerRun): Entrant | null {
  if (run.status !== 'playing') return null;
  const ids = inRound(run, run.round);
  const me = ids.indexOf(YOU);
  const them = ids[me ^ 1];
  return run.entrants.find((x) => x.id === them) ?? null;
}

const levelOf = (run: CareerRun, id: string) => run.entrants.find((x) => x.id === id)?.level ?? 1;

/**
 * Records your match in the current round, decides the round's other matches (the stronger
 * player usually goes through) and moves on. Updates the bests, unlocks and head-to-heads.
 */
export function recordMatch(state: CareerState, won: boolean, seed: number): CareerState {
  const run = state.run;
  if (!run || run.status !== 'playing') return state;
  const e = careerEvent(run.event)!;
  const rng = new Rng(seed);
  const ids = inRound(run, run.round);
  const opp = nextOpponent(run)!;
  const winners: string[] = [];
  for (let i = 0; i < ids.length; i += 2) {
    const a = ids[i]!;
    const b = ids[i + 1]!;
    if (a === YOU || b === YOU) winners.push(won ? YOU : opp.id);
    else if (a === BYE || b === BYE) winners.push(a === BYE ? b : a);
    else {
      const p = edge(levelOf(run, a), levelOf(run, b));
      winners.push(rng.next() < p ? a : b);
    }
  }
  const h2h = { ...state.h2h };
  const [w, l] = h2h[opp.id] ?? [0, 0];
  h2h[opp.id] = won ? [w + 1, l] : [w, l + 1];
  const reached = won ? run.round + 1 : run.round;
  const best = { ...state.best, [e.id]: Math.max(state.best[e.id] ?? 0, reached) };
  const champion = won && run.round === rounds(e) - 1;
  const next: CareerRun = {
    ...run,
    winners: [...run.winners, winners],
    round: won && !champion ? run.round + 1 : run.round,
    status: champion ? 'won' : won ? 'playing' : 'out',
  };
  const unlocked =
    champion && e.reward && !state.unlocked.includes(e.reward)
      ? [...state.unlocked, e.reward]
      : state.unlocked;
  return { ...state, best, unlocked, h2h, run: passByes(next, seed + 1) };
}

/**
 * Plays the rounds where your opponent is a bye (a seed's way through qualifying): the round's
 * other matches are decided and you move on, until you meet someone.
 */
export function passByes(run: CareerRun, seed: number): CareerRun {
  const rng = new Rng(seed);
  let out = run;
  for (;;) {
    if (out.status !== 'playing') return out;
    const ids = inRound(out, out.round);
    const me = ids.indexOf(YOU);
    if (me < 0 || ids[me ^ 1] !== BYE) return out;
    const winners: string[] = [];
    for (let i = 0; i < ids.length; i += 2) {
      const a = ids[i]!;
      const b = ids[i + 1]!;
      winners.push(
        a === BYE ? b : b === BYE ? a : rng.next() < edge(levelOf(out, a), levelOf(out, b)) ? a : b,
      );
    }
    out = { ...out, winners: [...out.winners, winners], round: out.round + 1 };
  }
}

/**
 * "Final", "Semi-final", "Quarter-final", "Round 1" for round r of an event; "First qualifying
 * round" and the like in qualifying; "Last 32" and the like on tour; "Last 64" … "Last 8" in a draw with no final (and
 * "Last 4" for getting through it).
 */
export function roundName(e: CareerEvent, r: number): string {
  const q = e.qualifying ?? 0;
  if (r < q)
    return q === 1
      ? 'Qualifying round'
      : r === 0
        ? 'First qualifying round'
        : r === q - 1
          ? 'Final qualifying round'
          : `Qualifying round ${r + 1}`;
  if (e.field) return `Last ${leftAfter(e, r)}`;
  const left = rounds(e) - r;
  if (left === 1) return 'Final';
  if (left === 2) return 'Semi-final';
  if (left === 3) return 'Quarter-final';
  return 'tour' in e ? `Last ${2 ** left}` : `Round ${r + 1}`;
}

/** The best result in an event, in words. */
export function bestText(e: CareerEvent, reached: number | undefined): string {
  if (reached === undefined) return 'Not entered';
  if (reached >= rounds(e))
    return e.field ? `Reached the ${roundName(e, reached).toLowerCase()}` : 'Champion';
  return reached === 0
    ? `Out in ${roundName(e, 0).toLowerCase()}`
    : `Reached the ${roundName(e, reached).toLowerCase()}`;
}

// ---------------------------------------------------------------------------------------------
// Saving

const KEY = 'cuesports.career';

export function loadCareer(): CareerState {
  try {
    const raw = localStorage.getItem(KEY);
    // A new career gets a calendar of its own.
    return raw ? parseCareer(raw) : { ...newCareer(), seed: (Math.random() * 1e9) | 0 };
  } catch {
    return newCareer();
  }
}

/** A saved career, with anything an older save lacks (Old Joe, the inbox) at its start. */
export function parseCareer(raw: string | null): CareerState {
  if (!raw) return newCareer();
  try {
    const saved = JSON.parse(raw) as Partial<CareerState>;
    const s = { ...newCareer(), ...saved };
    s.feats = featsOf(saved.feats);
    // A career from before ratings: start them at the level of the tiers it reached.
    if (!saved.player) s.player = migratedPlayer(topTier(s));
    // Skills added since the save was made start where a new career's do.
    else
      s.player = {
        ...s.player,
        ratings: { ...START, ...s.player.ratings },
        xp: { ...Object.fromEntries(Object.keys(START).map((k) => [k, 0])), ...s.player.xp } as Ratings,
      };
    // An event in progress whose draw no longer fits it (the format changed since): called off.
    const ev = s.run && careerEvent(s.run.event);
    if (s.run && (!ev || s.run.entrants.length !== drawSize(ev))) s.run = null;
    return s;
  } catch {
    return newCareer();
  }
}

export function saveCareer(s: CareerState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Not kept; fine for this session.
  }
}

/** The tier of venue a circuit player's level makes them a regular at. */
export const regularTier = (level: number): number => (level < 2 ? 0 : level < 3.4 ? 1 : level < 4.4 ? 2 : 3);

// ---------------------------------------------------------------------------------------------
// Table conditions

/** Chances of slow, medium and fast cloth at each venue tier (pub, club, hall, arena). */
const CLOTH_ODDS: [number, number, number][] = [
  [0.6, 0.35, 0.05],
  [0.25, 0.55, 0.2],
  [0.1, 0.5, 0.4],
  [0, 0.3, 0.7],
];
/** Chances of dead, true and lively cushions at each venue tier. */
const CUSHION_ODDS: [number, number, number][] = [
  [0.55, 0.4, 0.05],
  [0.25, 0.6, 0.15],
  [0.1, 0.7, 0.2],
  [0, 0.75, 0.25],
];

/**
 * How the table plays at an event this season: pub tables tend to be slow with tired cushions, the
 * arena's fast and true, with some luck either way. The same every time for the same event and
 * season, so a resumed match (and the AI's planning) plays on the table you were told about.
 */
export function eventConditions(e: CareerEvent, season: number): TableConditions {
  let h = 2166136261;
  for (const ch of `${e.id}:${season}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rng = new Rng(h >>> 0);
  const tier = Math.max(0, Math.min(3, venueOf(e).tier));
  const choose = <T>(odds: [number, number, number], xs: [T, T, T]): T => {
    const r = rng.next();
    return r < odds[0] ? xs[0] : r < odds[0] + odds[1] ? xs[1] : xs[2];
  };
  const cloth = choose<ClothSpeed>(CLOTH_ODDS[tier]!, ['slow', 'medium', 'fast']);
  const cushions = choose<CushionFeel>(CUSHION_ODDS[tier]!, ['dead', 'true', 'lively']);
  return { cloth, cushions };
}
