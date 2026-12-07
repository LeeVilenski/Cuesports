import { Rng } from '@cuesports/shared';
import type { MatchGame } from './match';
import { characterOf, type Character } from './players';

/**
 * The tours and the players on them. Every name here is made up. Each player has a home tour,
 * where they play at their full level, and one or two side tours, where they're weaker by the
 * crossover table: a snooker star is a solid mid-table pool player, a pool star scrapes around
 * the bottom of the snooker tour, and the best billiards players are dangerous anywhere.
 */

export type TourId = 'pool' | 'snooker' | 'blackball' | 'billiards' | 'pyramid';

export interface TourDef {
  id: TourId;
  name: string;
  /** The games played on the tour, in the order the weeks rotate through them. */
  games: MatchGame[];
  /** One line for the specialise screen. */
  blurb: string;
  /** Accent for its cards. */
  colour: string;
}

export const TOURS: TourDef[] = [
  {
    id: 'pool',
    name: 'American Pool Tour',
    games: ['nine-ball', 'ten-ball', 'nine-ball', 'straight-pool'],
    blurb: '9-ball, 10-ball and straight pool on the big tables',
    colour: 'blue',
  },
  {
    id: 'snooker',
    name: 'Snooker Tour',
    games: ['snooker'],
    blurb: 'Six-reds, ten-reds and the full fifteen',
    colour: 'green',
  },
  {
    id: 'blackball',
    name: 'Blackball Tour',
    games: ['english', 'english', 'chinese-8ball'],
    blurb: 'UK eight-ball, plus Chinese 8-ball events',
    colour: 'red',
  },
  {
    id: 'billiards',
    name: 'Billiards & Carom Tour',
    games: ['billiards', 'three-cushion', 'billiards', 'balkline-47-2'],
    blurb: 'English billiards, 3-cushion and balkline',
    colour: 'orange',
  },
  {
    id: 'pyramid',
    name: 'Pyramid Tour',
    games: ['pyramid'],
    blurb: 'Russian pyramid: tight pockets, hard hitting',
    colour: 'purple',
  },
];

export const tourDef = (id: TourId): TourDef => TOURS.find((t) => t.id === id)!;

/** How much weaker a player is on another tour: home tour (rows) → tour played (columns). */
export const CROSSOVER: Record<TourId, Record<TourId, number>> = {
  snooker: { snooker: 0, pool: -1.0, blackball: -0.8, billiards: -1.0, pyramid: -1.2 },
  pool: { pool: 0, snooker: -1.8, blackball: -0.6, billiards: -1.5, pyramid: -1.0 },
  blackball: { blackball: 0, pool: -0.8, snooker: -1.6, billiards: -1.6, pyramid: -1.2 },
  billiards: { billiards: 0, pool: -1.2, snooker: -0.8, blackball: -1.0, pyramid: -1.0 },
  pyramid: { pyramid: 0, pool: -0.8, snooker: -1.0, blackball: -1.0, billiards: -1.2 },
};

export interface TourPlayer extends Character {
  id: string;
  name: string;
  /** Index into the figure presets. */
  look: number;
  /** −1 cautious … 1 attacking. */
  attack: number;
  style: string;
  home: TourId;
  /** Level on the home tour (1–7, as the computer levels). */
  level: number;
  /** Tours they also play some events on. */
  sides: TourId[];
  /**
   * The game they're best at, on a tour of several (the 10-ball specialist on the pool tour, the
   * three-cushion player on the billiards tour): stronger at it, weaker at the tour's others.
   */
  specialty?: MatchGame;
}

const FIRST = [
  'Aled',
  'Bea',
  'Callum',
  'Dara',
  'Elif',
  'Femi',
  'Greta',
  'Hugo',
  'Ines',
  'Jonas',
  'Kasia',
  'Liam',
  'Maren',
  'Nico',
  'Orla',
  'Pavel',
  'Quinn',
  'Rosa',
  'Sven',
  'Tara',
  'Umar',
  'Vera',
  'Wes',
  'Yara',
  'Zane',
  'Anouk',
  'Bram',
  'Chloe',
  'Dev',
  'Esme',
  'Finn',
  'Gil',
  'Hana',
  'Ivo',
  'Jade',
  'Kofi',
  'Lena',
  'Milo',
  'Nadia',
  'Otto',
];
const LAST = [
  'Ashby',
  'Brennan',
  'Castell',
  'Dunmore',
  'Ekwueme',
  'Faulds',
  'Garrow',
  'Holm',
  'Iqbal',
  'Jessop',
  'Kerrigan',
  'Lindqvist',
  'Mabry',
  'Novak',
  'Okonjo',
  'Pryce',
  'Quarry',
  'Rook',
  'Sallis',
  'Tamm',
  'Ulven',
  'Varga',
  'Wynne',
  'Yoshida',
  'Zorn',
  'Achterberg',
  'Brisco',
  'Cardew',
  'Delacroix',
  'Ewart',
];
const STYLES = [
  'Heavy scorer',
  'Safety specialist',
  'Fast and fearless',
  'Grinds you down',
  'Silky cue action',
  'Long-pot merchant',
  'Tactical genius',
  'Streaky but deadly',
  'Ice in the veins',
  'Never misses a short one',
  'Old head, young legs',
  'Breaks like thunder',
];

/** Players per tour: 16 pros and 8 hopefuls. */
export const PROS = 16;
export const HOPEFULS = 8;

/**
 * Levels down a tour, strongest first: the pros on a curve from 7.0 (World-class) at the top to
 * 4.0 at sixteenth, so the top four or five are a class apart and the rest bunch up; then the
 * hopefuls from 4.5 down to 3.0.
 */
export function rosterLevel(i: number): number {
  if (i < PROS) return Math.round((4 + 3 * (1 - i / (PROS - 1)) ** 1.6) * 10) / 10;
  return Math.round((4.5 - (1.5 * (i - PROS)) / (HOPEFULS - 1)) * 10) / 10;
}

/** The crossover table is in old levels (a pro tour 1.4 wide): it stretches with the tours. */
const CROSSOVER_SCALE = 1.6;

function makeRoster(): Omit<TourPlayer, keyof Character>[] {
  const rng = new Rng(20261128);
  const used = new Set<string>();
  const out: Omit<TourPlayer, keyof Character>[] = [];
  for (const t of TOURS) {
    for (let i = 0; i < PROS + HOPEFULS; i++) {
      const pickName = () =>
        `${FIRST[Math.floor(rng.next() * FIRST.length)]} ${LAST[Math.floor(rng.next() * LAST.length)]}`;
      let name = pickName();
      while (used.has(name)) name = pickName();
      used.add(name);
      const level = rosterLevel(i);
      // The top half of the pros play a side tour or two.
      const others = TOURS.map((x) => x.id).filter((x) => x !== t.id);
      const sides: TourId[] = [];
      if (i < PROS / 2) {
        sides.push(others[Math.floor(rng.next() * others.length)]!);
        if (i < 3) {
          const more = others.filter((x) => !sides.includes(x));
          sides.push(more[Math.floor(rng.next() * more.length)]!);
        }
      }
      out.push({
        id: `${t.id}-${i}`,
        name,
        look: Math.floor(rng.next() * 8),
        attack: Math.round((rng.next() * 2 - 1) * 10) / 10,
        style: STYLES[Math.floor(rng.next() * STYLES.length)]!,
        home: t.id,
        level,
        sides,
      });
    }
  }
  return out;
}

/** How much stronger a specialist is at their own game, and weaker at the tour's others. */
export const SPECIALTY_EDGE = 0.4;
export const SPECIALTY_COST = 0.3;

/**
 * About half the pros on a tour of several games are specialists in one of them (the hopefuls are
 * still finding their game). Drawn from a stream of its own, after the roster, so the roster itself
 * never changes.
 */
function specialtyOf(p: { id: string; home: TourId }): MatchGame | undefined {
  const games = [...new Set(tourDef(p.home).games)];
  if (games.length < 2 || Number(p.id.split('-').at(-1)) >= PROS) return undefined;
  let h = 2166136261;
  for (const c of `${p.id}:specialty`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rng = new Rng(h >>> 0);
  return rng.next() < 0.5 ? games[rng.int(games.length)] : undefined;
}

// Traits from each player's style (after the roster is drawn, so the draw itself never changes).
export const TOUR_PLAYERS: TourPlayer[] = makeRoster().map((p) => {
  const specialty = specialtyOf(p);
  return { ...p, ...characterOf(p.id, p.style), ...(specialty ? { specialty } : {}) };
});

/**
 * A player's level for one game: their level on the tour, up for a specialist at their own game and
 * down at the tour's other games. Null if they don't play the tour.
 */
export function levelFor(p: TourPlayer, tour: TourId, game: MatchGame): number | null {
  const l = levelOn(p, tour);
  if (l === null || !p.specialty || p.home !== tour) return l;
  const shift = p.specialty === game ? SPECIALTY_EDGE : -SPECIALTY_COST;
  return Math.max(1, Math.min(7.5, Math.round((l + shift) * 10) / 10));
}

/** Names for other players (the circuit's locals), never one a tour player has. */
export function freshNames(n: number, seed: number): string[] {
  const rng = new Rng(seed);
  const used = new Set(TOUR_PLAYERS.map((p) => p.name));
  const out: string[] = [];
  while (out.length < n) {
    const name = `${FIRST[Math.floor(rng.next() * FIRST.length)]} ${LAST[Math.floor(rng.next() * LAST.length)]}`;
    if (used.has(name)) continue;
    used.add(name);
    out.push(name);
  }
  return out;
}

/** Names only Q-School's amateurs have: none is in FIRST or LAST, so they never clash with anyone else. */
const QS_FIRST = [
  'Abel',
  'Birgit',
  'Cormac',
  'Dilys',
  'Emeka',
  'Fenna',
  'Gareth',
  'Hedda',
  'Idris',
  'Jorun',
  'Kemal',
  'Lotte',
  'Marek',
  'Niamh',
  'Oskar',
  'Petra',
  'Rhys',
  'Saoirse',
  'Tobias',
  'Ulla',
  'Viktor',
  'Wren',
  'Yusuf',
  'Zofia',
  'Alvar',
  'Bronwen',
  'Cyrus',
  'Dagny',
  'Ewan',
  'Freya',
];
const QS_LAST = [
  'Abernethy',
  'Blackwood',
  'Corrigan',
  'Dalgleish',
  'Eriksen',
  'Fairbairn',
  'Gethin',
  'Hartigan',
  'Ilves',
  'Jarrold',
  'Kowalczyk',
  'Lockhart',
  'Mulvaney',
  'Nyberg',
  'Oduya',
  'Penhale',
  'Quigley',
  'Rasmussen',
  'Strachan',
  'Thorne',
  'Ulrich',
  'Vance',
  'Whitlock',
  'Yardley',
  'Zielinski',
  'Ambrose',
  'Bellamy',
  'Crowther',
  'Dewhurst',
  'Ellingham',
];

/** Q-School's field is 64: the tour's own hopefuls and fallers, and the amateurs who only play it. */
export const QSCHOOL_FIELD = 64;
/** Amateurs per tour at Q-School: everyone else in the draw. */
export const QSCHOOL_AMATEURS = 47;

/**
 * The amateurs: players who turn up once a year for Q-School and nowhere else, from 4.0 down to
 * 2.6, so the early rounds are winnable and the late ones aren't. They have no ranking and play
 * no other event.
 */
function makeQSchool(): TourPlayer[] {
  const rng = new Rng(20261203);
  const used = new Set<string>();
  const out: TourPlayer[] = [];
  const firsts = [...QS_FIRST, ...FIRST];
  const lasts = [...QS_LAST, ...LAST];
  for (const t of TOURS) {
    for (let i = 0; i < QSCHOOL_AMATEURS; i++) {
      // At least half of every name is new, so no amateur shares a name with a pro or a local.
      const pickName = () => {
        const f = firsts[Math.floor(rng.next() * firsts.length)]!;
        const l = lasts[Math.floor(rng.next() * lasts.length)]!;
        return QS_FIRST.includes(f) || QS_LAST.includes(l) ? `${f} ${l}` : '';
      };
      let name = pickName();
      while (!name || used.has(name)) name = pickName();
      used.add(name);
      const id = `${t.id}-q${i}`;
      const style = STYLES[Math.floor(rng.next() * STYLES.length)]!;
      out.push({
        id,
        name,
        look: Math.floor(rng.next() * 8),
        attack: Math.round((rng.next() * 2 - 1) * 10) / 10,
        style,
        home: t.id,
        level: Math.round((4 - (1.4 * i) / (QSCHOOL_AMATEURS - 1)) * 10) / 10,
        sides: [],
        ...characterOf(id, style),
      });
    }
  }
  return out;
}

export const QSCHOOL_PLAYERS: TourPlayer[] = makeQSchool();

export const tourPlayer = (id: string): TourPlayer | undefined =>
  TOUR_PLAYERS.find((p) => p.id === id) ?? QSCHOOL_PLAYERS.find((p) => p.id === id);

/** A player's level on a tour (their home level less the crossover), or null if they don't play it. */
export function levelOn(p: TourPlayer, tour: TourId): number | null {
  if (p.home === tour) return p.level;
  if (!p.sides.includes(tour)) return null;
  return Math.max(1, Math.round((p.level + CROSSOVER_SCALE * CROSSOVER[p.home][tour]) * 10) / 10);
}

/** Everyone who plays a tour, with their level on it, strongest first. */
export function tourField(tour: TourId): { id: string; level: number }[] {
  return TOUR_PLAYERS.flatMap((p) => {
    const l = levelOn(p, tour);
    return l === null ? [] : [{ id: p.id, level: l }];
  }).sort((a, b) => b.level - a.level);
}
