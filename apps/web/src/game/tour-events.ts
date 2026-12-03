import type { CareerEvent, Venue } from './career';
import { WINNER_BREAK_GAMES, type MatchGame } from './match';
import { QSCHOOL_FIELD, tourDef, TOURS, type TourId } from './roster';

/**
 * Tour events, as data: what each tour plays each week of a season. They are made up from the tour,
 * season, week and kind, so an event's id is enough to rebuild it (`t.pool.2.5.ranking`).
 *
 * - Challenge events (weeks 1–11): for players without a tour card. Small fields, short races.
 * - Ranking events (every other week): for card holders. Their prize money is the ranking.
 * - Majors (weeks 4, 8 and 11): the top of the ranking only, the biggest purses.
 * - Week 12: Q-School (64 players, played down to the last 4, who get tour cards) and the Tour
 *   Finals (the top 8).
 */

export type TourEventKind = 'challenge' | 'ranking' | 'major' | 'qschool' | 'finals';

/**
 * How an event is run, which is what makes one feel unlike another:
 * - challenge: 8 Challenge Tour players.
 * - qschool: 64 players, played down to the last 4 (who win cards).
 * - open32: every card holder at the venue, the top 8 seeded apart.
 * - open64: a big open, card holders and amateurs together, the top 16 seeded apart.
 * - qualifiers: the top 8 go straight to the venue's last 16; everyone else plays two qualifying
 *   rounds in the tour hall for the other 8 places (the 9th to 16th seeded through qualifying).
 * - masters: an invitation for the top 16, no qualifying.
 * - championship: the top 16 seeded into the venue's last 32; everyone else plays one qualifying
 *   round for the other 16 places.
 * - finals: the top 8.
 */
export type TourFormat =
  'challenge' | 'qschool' | 'open32' | 'open64' | 'qualifiers' | 'masters' | 'championship' | 'finals';

export interface FormatDef {
  /** What the format is called on the calendar. */
  name: string;
  /** Rounds in the draw, byes included. */
  rounds: number;
  /** Of those, the rounds played in qualifying (in the tour hall). */
  qualifying: number;
  /** Players seeded (and, with qualifying, sent straight to the venue). */
  seeds: number;
  /** Players in it. */
  entries: number;
  /** Who gets in, in a line. */
  entry: string;
}

export const FORMATS: Record<TourFormat, FormatDef> = {
  challenge: {
    name: 'Challenge event',
    rounds: 3,
    qualifying: 0,
    seeds: 0,
    entries: 8,
    entry: 'Players without a tour card',
  },
  qschool: {
    name: 'Q-School',
    rounds: 4,
    qualifying: 0,
    seeds: 0,
    entries: 64,
    entry: 'Anyone without a card. The last 4 win tour cards',
  },
  open32: {
    name: 'Open',
    rounds: 5,
    qualifying: 0,
    seeds: 8,
    entries: 32,
    entry: 'Every card holder at the venue, topped up from the Challenge Tour. Top 8 seeded',
  },
  open64: {
    name: 'Big open',
    rounds: 6,
    qualifying: 0,
    seeds: 16,
    entries: 64,
    entry: 'Card holders and amateurs together. Top 16 seeded',
  },
  qualifiers: {
    name: 'Ranking event with qualifiers',
    rounds: 6,
    qualifying: 2,
    seeds: 8,
    entries: 40,
    entry: 'Top 8 straight to the venue. Everyone else: two qualifying rounds for 8 places',
  },
  masters: {
    name: 'Invitational',
    rounds: 4,
    qualifying: 0,
    seeds: 16,
    entries: 16,
    entry: 'The top 16 only, by invitation',
  },
  championship: {
    name: 'Championship',
    rounds: 6,
    qualifying: 1,
    seeds: 16,
    entries: 48,
    entry: 'Top 16 seeded into the last 32. Everyone else: one qualifying round for 16 places',
  },
  finals: {
    name: 'Tour Finals',
    rounds: 3,
    qualifying: 0,
    seeds: 8,
    entries: 8,
    entry: 'The top 8 on the ranking',
  },
};

/**
 * How a tour runs its ranking events: its usual format, and the weeks it does something else, so
 * no two weeks feel quite alike. Snooker qualifies (with two pro-ams); pool runs big opens (with
 * two qualifier events); the smaller tours put everyone at the venue, with a pro-am or a qualifier
 * event now and then.
 */
export const RANKING_FORMAT: Record<TourId, { usual: TourFormat; weeks: Record<number, TourFormat> }> = {
  snooker: { usual: 'qualifiers', weeks: { 3: 'open64', 9: 'open64' } },
  pool: { usual: 'open64', weeks: { 2: 'qualifiers', 6: 'qualifiers' } },
  blackball: { usual: 'open32', weeks: { 5: 'open64', 10: 'open64' } },
  billiards: { usual: 'open32', weeks: { 3: 'qualifiers', 7: 'qualifiers' } },
  pyramid: { usual: 'open32', weeks: { 6: 'open64', 10: 'qualifiers' } },
};
export const MAJOR_FORMATS: TourFormat[] = ['masters', 'open64', 'championship'];

/** What a ranking event is called, by how it's run: an open, a pro-am, a classic with qualifiers. */
function rankingName(tour: TourId, f: TourFormat): string {
  if (f === 'open64') return tour === 'pool' ? 'Open' : 'Pro-Am';
  if (f === 'qualifiers') return tour === 'snooker' ? 'Open' : 'Classic';
  return 'Open';
}

/** The race lengths of an event, in a phrase: "best of 1 to best of 5", "races to 2 to 4". */
export function racesText(e: TourEvent): string {
  if (e.target) return `games to ${e.target}`;
  const lo = Math.min(...e.raceTo);
  const hi = Math.max(...e.raceTo);
  if (e.game === 'snooker')
    return lo === hi
      ? `best of ${lo * 2 - 1}`
      : `best of ${lo * 2 - 1} early, best of ${hi * 2 - 1} in the final`;
  return lo === hi ? `races to ${lo}` : `races to ${lo} early, to ${hi} in the final`;
}

/** The format of a tour's event of a kind (majors by their place in the season). */
export function formatOf(tour: TourId, kind: TourEventKind, major = 0, week = 1): TourFormat {
  if (kind === 'ranking') return RANKING_FORMAT[tour].weeks[week] ?? RANKING_FORMAT[tour].usual;
  if (kind === 'major') return MAJOR_FORMATS[major] ?? 'masters';
  return kind;
}

export interface TourEvent extends CareerEvent {
  tour: TourId;
  kind: TourEventKind;
  format: TourFormat;
  season: number;
  week: number;
  /** Entry fee in pounds. */
  fee: number;
  /** The winner's prize. */
  purse: number;
}

export const MAJOR_WEEKS = [4, 8, 11];
/** The Masters takes the top 16 of the ranking; the finals the top 8. */
export const MAJOR_FIELD = 16;
export const FINALS_FIELD = 8;

/**
 * Where the tours play: Challenge events and Q-School in the tour's own hall (several tables at once); ranking events in an
 * exhibition centre or, now and then, a country house; the majors in the palace, the arena and the
 * theatre; the Tour Finals in the arena.
 */
export const TOUR_VENUES: Venue[] = [
  { id: 'tour-challenge', name: 'Challenge Tour hall', kind: 'Hall', tier: 2, room: 'tourhall' },
  { id: 'tour-ranking', name: 'Exhibition Centre', kind: 'Arena', tier: 3, room: 'exhibition' },
  { id: 'tour-manor', name: 'Ashcombe Manor', kind: 'Hall', tier: 3, room: 'manor' },
  { id: 'tour-major', name: 'Kingsmere Palace', kind: 'Arena', tier: 3, room: 'palace' },
  { id: 'tour-arena', name: 'The Harbour Arena', kind: 'Arena', tier: 3, room: 'arena' },
  { id: 'tour-theatre', name: 'The Forge Theatre', kind: 'Arena', tier: 3, room: 'theatre' },
];

/** The venue for a tour event. */
function tourVenue(kind: TourEventKind, season: number, week: number, major: number): string {
  if (kind === 'challenge' || kind === 'qschool') return 'tour-challenge';
  if (kind === 'ranking') return (week + season) % 3 === 0 ? 'tour-manor' : 'tour-ranking';
  if (kind === 'finals') return 'tour-arena';
  return ['tour-major', 'tour-arena', 'tour-theatre'][major] ?? 'tour-major';
}

const PLACES = [
  'Marrowby',
  'Kelstone',
  'Dunhallow',
  'Brightwater',
  'Ravensgate',
  'Hollowmere',
  'Stonebury',
  'Larkhaven',
];

const MAJORS: Record<TourId, string[]> = {
  pool: ['American Pool Masters', 'World 10-Ball Classic', 'International 9-Ball Open'],
  snooker: ['Snooker Masters', 'Six-Reds World Cup', 'Snooker Championship'],
  blackball: ['Blackball Masters', 'World Eight-Ball Classic', 'Blackball Championship'],
  billiards: ['Billiards Masters', 'Three-Cushion World Cup', 'Billiards Championship'],
  pyramid: ['Pyramid Masters', 'Neva Cup', 'Pyramid Championship'],
};

/** Games scored to a points target: one game a round, to `target`. */
const TARGET_GAMES = new Set<MatchGame>([
  'billiards',
  'three-cushion',
  'balkline-47-2',
  'balkline-71-2',
  'straight-pool',
]);

const TARGETS: Partial<Record<MatchGame, [number, number, number]>> = {
  billiards: [50, 75, 100],
  'three-cushion': [8, 10, 12],
  'balkline-47-2': [50, 75, 100],
  'balkline-71-2': [50, 75, 100],
  'straight-pool': [25, 40, 50],
};

/** Race lengths per round for the Challenge Tour and Q-School, short to long. */
function races(game: MatchGame, kind: TourEventKind): number[] {
  const size = kind === 'challenge' ? 3 : 4;
  if (TARGET_GAMES.has(game)) return Array.from({ length: size }, () => 1);
  if (game === 'snooker') return kind === 'challenge' ? [1, 1, 2] : [1, 1, 2, 2];
  if (game === 'pyramid') return kind === 'challenge' ? [2, 2, 3] : [2, 2, 2, 3];
  return kind === 'challenge' ? [2, 3, 3] : [2, 2, 3, 3];
}

/**
 * Race lengths on the main tour, from the final back: the early rounds are short (and qualifying
 * shortest of all), the final longest. The majors and the finals are a frame or a rack longer.
 */
const LADDERS: Record<'snooker' | 'pyramid' | 'racks', { ranking: number[]; big: number[] }> = {
  snooker: { ranking: [3, 2, 2, 1, 1, 1], big: [3, 3, 2, 2, 1, 1] },
  pyramid: { ranking: [3, 3, 2, 2, 2, 2], big: [4, 3, 3, 3, 2, 2] },
  racks: { ranking: [4, 4, 3, 3, 2, 2], big: [5, 5, 4, 4, 3, 3] },
};

function tourRaces(game: MatchGame, kind: TourEventKind, f: FormatDef): number[] {
  if (kind === 'challenge' || kind === 'qschool') return races(game, kind);
  if (TARGET_GAMES.has(game)) return Array.from({ length: f.rounds }, () => 1);
  const l = LADDERS[game === 'snooker' ? 'snooker' : game === 'pyramid' ? 'pyramid' : 'racks'];
  const ladder = kind === 'ranking' ? l.ranking : l.big;
  const shortest = ladder.at(-1)!;
  return Array.from({ length: f.rounds }, (_, r) =>
    r < f.qualifying ? shortest : (ladder[f.rounds - 1 - r] ?? shortest),
  );
}

/** The winner's prize, by format: the bigger the draw, the more money there is. */
const PURSE: Record<TourFormat, number> = {
  challenge: 1500,
  qschool: 0,
  open32: 8000,
  open64: 10000,
  qualifiers: 10000,
  masters: 25000,
  championship: 35000,
  finals: 40000,
};
const FEE: Record<TourEventKind, number> = {
  challenge: 100,
  qschool: 500,
  ranking: 250,
  major: 0,
  finals: 0,
};

/** The events a tour holds in a week. */
export function kindsInWeek(week: number): TourEventKind[] {
  if (week >= 12) return ['qschool', 'finals'];
  return ['challenge', MAJOR_WEEKS.includes(week) ? 'major' : 'ranking'];
}

export function tourEvent(tour: TourId, season: number, week: number, kind: TourEventKind): TourEvent {
  const t = tourDef(tour);
  const n = MAJOR_WEEKS.indexOf(week);
  const game =
    kind === 'major' && tour === 'billiards' && n === 1
      ? 'three-cushion'
      : t.games[(week + season) % t.games.length]!;
  const reds: 6 | 10 | 15 | undefined =
    game !== 'snooker'
      ? undefined
      : kind === 'challenge'
        ? 6
        : kind === 'major' && n === 1
          ? 6
          : kind === 'ranking'
            ? week % 2
              ? 10
              : 15
            : 15;
  const place = PLACES[(week * 3 + season + TOURS.findIndex((x) => x.id === tour)) % PLACES.length]!;
  const short = t.name.replace(/ Tour$/, '');
  const title =
    kind === 'challenge'
      ? `${short} Challenge ${week}`
      : kind === 'ranking'
        ? `${place} ${short} ${rankingName(tour, formatOf(tour, kind, n, week))}`
        : kind === 'major'
          ? MAJORS[tour][n]!
          : kind === 'qschool'
            ? `${short} Q-School`
            : `${short} Tour Finals`;
  const level = kind === 'challenge' || kind === 'qschool' ? 2 : 3;
  const targets = TARGETS[game];
  const target = targets
    ? targets[kind === 'challenge' || kind === 'qschool' ? 0 : kind === 'ranking' ? 1 : 2]
    : undefined;
  const format = formatOf(tour, kind, n, week);
  const f = FORMATS[format];
  const big = kind === 'major' || kind === 'finals';
  const raceTo = tourRaces(game, kind, f);
  const e: TourEvent = {
    id: `t.${tour}.${season}.${week}.${kind}`,
    title,
    venue: tourVenue(kind, season, week, n),
    tier: level,
    game,
    raceTo,
    levels: level === 2 ? [3, 4.5] : [4, 7],
    reward: '',
    tour,
    kind,
    format,
    season,
    week,
    fee: FEE[kind],
    purse: big && format === 'open64' ? 25000 : PURSE[format],
  };
  // Qualifying is played in the tour hall; the venue rounds where the event is.
  if (f.qualifying) {
    e.qualifying = f.qualifying;
    e.qualifyingVenue = 'tour-challenge';
  }
  if (reds) e.reds = reds;
  if (kind === 'qschool') e.field = QSCHOOL_FIELD;
  if (target) e.target = target;
  if (game === 'pyramid') e.pyramid = week % 2 ? 'neva' : 'free';
  // Where the game allows it, the smaller events are winner breaks (every other ranking event
  // too); majors, the finals and Q-School alternate.
  if (WINNER_BREAK_GAMES.has(game))
    e.breaks = kind === 'challenge' || (kind === 'ranking' && week % 2 === 0) ? 'winner' : 'alternate';
  return e;
}

/** Rebuilds a tour event from its id, or undefined if it isn't one. */
export function tourEventById(id: string): TourEvent | undefined {
  const m = /^t\.(\w+)\.(\d+)\.(\d+)\.(\w+)$/.exec(id);
  if (!m) return undefined;
  const tour = m[1] as TourId;
  if (!TOURS.some((t) => t.id === tour)) return undefined;
  return tourEvent(tour, Number(m[2]), Number(m[3]), m[4] as TourEventKind);
}

export const isTourEvent = (e: CareerEvent | undefined): e is TourEvent => !!e && 'tour' in e;
