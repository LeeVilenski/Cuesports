import { Rng } from '@cuesports/shared';
import { addXp, type Attr, type Ratings } from './attributes';
import { careerEvent, leftAfter, REWARDS, ROSTER, topTier, type CareerState, type Sponsor } from './career';
import { TOUR_PLAYERS, type TourId } from './roster';

/**
 * Spending, sponsors and the story's flavour: a shop of cues (with small stats) and kit, paid
 * coaching, a sponsor each season once you're worth one, a nickname, and rivals who earn the name.
 * Money speeds you up and dresses you up; it never raises your ceiling.
 */

// ---------------------------------------------------------------------------------------------
// Cues

export interface CueDef {
  id: string;
  name: string;
  price: number;
  /** Rating points it adds (or takes) while it's in your hands. Small on purpose. */
  bonus: Partial<Ratings>;
  blurb: string;
}

export const CUES: CueDef[] = [
  {
    id: 'house',
    name: 'House cue',
    price: 0,
    bonus: {},
    blurb: 'Off the rack at the Red Lion. It does the job.',
  },
  {
    id: 'ash',
    name: 'Ash club cue',
    price: 300,
    bonus: { cueing: 3 },
    blurb: 'A proper cue of your own: a bit more power.',
  },
  {
    id: 'breaker',
    name: 'Heavy breaker',
    price: 650,
    bonus: { cueing: 5, touch: -2 },
    blurb: 'All weight: big power, less feel.',
  },
  {
    id: 'spinner',
    name: 'Maple spinner',
    price: 650,
    bonus: { spin: 5, cueing: -1 },
    blurb: 'A whippy shaft that grips the ball: more spin.',
  },
  {
    id: 'lowdef',
    name: 'Low-deflection shaft',
    price: 900,
    bonus: { touch: 5 },
    blurb: 'Pushes the cue ball off line less: the guide allows for more.',
  },
  {
    id: 'carom',
    name: 'Carom special',
    price: 900,
    bonus: { cushion: 5 },
    blurb: 'Stiff and short: steadier off the cushion and over a ball.',
  },
  {
    id: 'ebony',
    name: 'Ebony pro cue',
    price: 2500,
    bonus: { cueing: 3, spin: 3, cushion: 3, touch: 3 },
    blurb: 'A cue the pros would be happy with. Everything a touch better.',
  },
];

export const cueDef = (id: string): CueDef => CUES.find((c) => c.id === id) ?? CUES[0]!;

/** The rating points your cue adds. */
export const cueBonus = (s: CareerState): Partial<Ratings> => cueDef(s.cue).bonus;

export function buyCue(s: CareerState, id: string): CareerState {
  const c = CUES.find((x) => x.id === id);
  if (!c || s.cues.includes(id) || s.money < c.price) return s;
  return { ...s, money: s.money - c.price, cues: [...s.cues, id], cue: id };
}

/** Rating points from what you've bought: your cue, and the sports psychologist. */
export function kitBonus(s: CareerState): Partial<Ratings> {
  const b: Partial<Ratings> = { ...cueBonus(s) };
  for (const u of UPGRADES)
    if (s.upgrades.includes(u.id))
      for (const [k, v] of Object.entries(u.bonus ?? {}) as [Attr, number][]) b[k] = (b[k] ?? 0) + v;
  return b;
}

export const equipCue = (s: CareerState, id: string): CareerState =>
  s.cues.includes(id) ? { ...s, cue: id } : s;

// ---------------------------------------------------------------------------------------------
// Investments: big one-off buys that pay you back over a career.

export interface UpgradeDef {
  id: 'car' | 'table' | 'coach' | 'psych';
  name: string;
  price: number;
  blurb: string;
  /** Rating points in every match. */
  bonus?: Partial<Ratings>;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'car',
    name: 'A car of your own',
    price: 2500,
    blurb: 'Halves your travel, except the flights to majors and the Finals.',
  },
  {
    id: 'table',
    name: 'Practice table at home',
    price: 4000,
    blurb: 'Half as much XP again from every training session.',
  },
  {
    id: 'coach',
    name: 'Coach on retainer',
    price: 7500,
    blurb: `Your own coach: paid sessions give twice the XP.`,
  },
  {
    id: 'psych',
    name: 'Sports psychologist',
    price: 10000,
    blurb: 'Composure +3 in every match, for good.',
    bonus: { nerve: 3 },
  },
];

export const hasUpgrade = (s: CareerState, id: UpgradeDef['id']): boolean => s.upgrades.includes(id);

export function buyUpgrade(s: CareerState, id: string): CareerState {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || s.upgrades.includes(id) || s.money < u.price) return s;
  return { ...s, money: s.money - u.price, upgrades: [...s.upgrades, id] };
}

// ---------------------------------------------------------------------------------------------
// Kit: the career's cosmetic prizes can be bought as well as won.

export const KIT_PRICES: Record<string, number> = {
  'wood:maple': 200,
  'wrap:#141414': 150,
  'ferrule:ivory': 250,
  'cloth.pool:#7a1f2b': 300,
  'waistcoat:#3a1f52': 300,
  'waistcoat:#5c3d12': 300,
  'wood:rosewood': 500,
  'wrap:#a3201c': 250,
  'wrap:#c9a227': 400,
  'cloth.pool:#5a2f7a': 400,
  'wood:ebony': 800,
  'ferrule:black': 350,
};

export function buyKit(s: CareerState, key: string): CareerState {
  const price = KIT_PRICES[key];
  if (price === undefined || !(key in REWARDS) || s.unlocked.includes(key) || s.money < price) return s;
  return { ...s, money: s.money - price, unlocked: [...s.unlocked, key] };
}

// ---------------------------------------------------------------------------------------------
// Coaching

/** XP from one paid session; twice that with a coach on retainer. */
export const COACHING_XP = 50;
export const coachingXp = (s: CareerState): number => COACHING_XP * (hasUpgrade(s, 'coach') ? 2 : 1);

/** A session costs more the higher you play. */
export function coachingPrice(s: CareerState): number {
  if (s.tours.length) return 300;
  return [40, 80, 150, 200][topTier(s)] ?? 200;
}

const weekKey = (s: CareerState) => `${s.season}-${s.week}`;
export const coachedThisWeek = (s: CareerState): boolean => s.coached === weekKey(s);

/** One paid session a week, on one attribute, up to your ceiling. */
export function coach(s: CareerState, attr: Attr, ceiling: number): CareerState {
  const price = coachingPrice(s);
  if (coachedThisWeek(s) || s.money < price || s.player.ratings[attr] >= ceiling) return s;
  const xp = coachingXp(s);
  const a = addXp(s.player, { [attr]: xp }, ceiling);
  return {
    ...s,
    money: s.money - price,
    coached: weekKey(s),
    player: a.player,
    lastGains: { xp: { [attr]: xp }, ups: a.ups, levels: 0 },
  };
}

// ---------------------------------------------------------------------------------------------
// Sponsors

const SPONSORS = [
  "Brennan's Chalk Co.",
  'Velvet Baize Mills',
  'Hollowmere Brewery',
  'Ravensgate Motors',
  'Kelstone Cue Works',
  'Larkhaven Bakery',
  'Stonebury Building Supplies',
  'Marrowby Kebab House',
];

/** You're worth a sponsor once you've won a couple of titles, or got onto a tour. */
export const sponsorable = (s: CareerState): boolean =>
  s.tours.length > 0 || s.log.filter((l) => l.champion).length >= 2;

/** This season's offer. */
export function sponsorOffer(s: CareerState): Sponsor {
  const rng = new Rng(s.seed * 13 + s.season * 7);
  const retainer = s.tours.length ? 1500 : topTier(s) >= 2 ? 500 : 150;
  return {
    name: SPONSORS[Math.floor(rng.next() * SPONSORS.length)]!,
    season: s.season,
    retainer,
    semis: 3,
    bonus: retainer * 2,
  };
}

export function signSponsor(s: CareerState, offer: Sponsor): CareerState {
  if (s.sponsor?.season === offer.season) return s;
  return { ...s, sponsor: offer, money: s.money + offer.retainer };
}

/** Semi-finals or better this season, for the sponsor's bonus. */
export function semisReached(s: CareerState, season: number): number {
  return s.log.filter((l) => {
    const e = careerEvent(l.event);
    // The last 4 or better (Q-School's last 4 counts).
    return l.season === season && e && l.reached >= 1 && leftAfter(e, l.reached) <= 4;
  }).length;
}

// ---------------------------------------------------------------------------------------------
// Nicknames

/** Names that suit each kind of player: the skill you're best at says what the papers call you. */
const STYLE_NAMES: Record<Attr, string[]> = {
  vision: ['The Magician', 'The Wizard', 'Hawkeye'],
  position: ['The Professor', 'The Puppeteer', 'Silk'],
  nerve: ['Iceman', 'Cool Hand', 'Steady'],
  cueing: ['The Rocket', 'Lightning', 'Sweet Cue'],
  spin: ['The Spinner', 'Sidewinder', 'Screwball'],
  cushion: ['The Architect', 'The Angles', 'Banks'],
  rest: ['Long Arm', 'The Stretch', 'Reach'],
  touch: ['Feather', 'The Surgeon', 'Velvet'],
};

/** Names your feats earn: big breaks, clearances, whitewashes, winning runs, playing every game. */
const FEAT_NAMES = {
  scorer: ['The Hammer', 'Ton-Up', 'Thunder'],
  clearer: ['The Finisher', 'Run-Out', 'The Closer'],
  whitewash: ['The Shutout', 'Clean Sheet'],
  streak: ['The Machine', 'Relentless'],
  allRounder: ['All-Rounder', 'Every Table'],
  grinder: ['The Grinder', 'The Ghost'],
};

export const NICKNAMES = [...Object.values(STYLE_NAMES).flat(), ...Object.values(FEAT_NAMES).flat()];

const sum = (r: Partial<Record<string, number>>) =>
  Object.values(r).reduce<number>((a, v) => a + (v ?? 0), 0);

/** What your game is known for, most telling first: your best skills, then your feats. */
export function playStyle(s: CareerState): { attrs: Attr[]; feats: (keyof typeof FEAT_NAMES)[] } {
  const r = s.player.ratings;
  const attrs = (Object.keys(STYLE_NAMES) as Attr[]).sort((a, b) => (r[b] ?? 0) - (r[a] ?? 0)).slice(0, 2);
  const f = s.feats;
  const feats: (keyof typeof FEAT_NAMES)[] = [];
  if (sum(f.centuries) >= 1 || sum(f.fifties) >= 3) feats.push('scorer');
  if (sum(f.clearances) + sum(f.totals) >= 3) feats.push('clearer');
  if (f.whitewashes >= 3) feats.push('whitewash');
  if (f.bestStreak >= 8) feats.push('streak');
  if (Object.values(s.player.familiarity).filter((v) => (v ?? 0) >= 40).length >= 3) feats.push('allRounder');
  if (!feats.length) feats.push('grinder');
  return { attrs, feats };
}

/**
 * Four to choose from, each fitting how you play: one for each of your two best skills, and two for
 * what you've done at the table (or the grinder's names when nothing stands out yet). Seeded per
 * career, so the same player is offered the same names.
 */
export function nicknameChoices(s: CareerState): string[] {
  const rng = new Rng(s.seed * 17 + 3);
  const pickFrom = (xs: string[], taken: string[]) => {
    const free = xs.filter((x) => !taken.includes(x));
    return free.length ? free[rng.int(free.length)]! : null;
  };
  const style = playStyle(s);
  const out: string[] = [];
  const add = (xs: string[]) => {
    const n = pickFrom(xs, [...out, ...(s.nickname ? [s.nickname] : [])]);
    if (n) out.push(n);
  };
  for (const a of style.attrs) add(STYLE_NAMES[a]);
  for (const f of style.feats.slice(0, 2)) add(FEAT_NAMES[f]);
  // Short of four: another name for your best skill, then the grinder's.
  while (out.length < 4) {
    const before = out.length;
    add([...STYLE_NAMES[style.attrs[0]!], ...FEAT_NAMES.grinder, ...NICKNAMES]);
    if (out.length === before) break;
  }
  return out.slice(0, 4);
}

/** Whether a nickname still fits how you play (a name for one of your best skills or your feats). */
export function nicknameFits(s: CareerState, name: string): boolean {
  const style = playStyle(s);
  return (
    style.attrs.some((a) => STYLE_NAMES[a].includes(name)) ||
    style.feats.some((f) => FEAT_NAMES[f].includes(name))
  );
}

/** Earned with three titles, or a tour card. */
export const nicknameEarned = (s: CareerState): boolean =>
  s.log.filter((l) => l.champion).length >= 3 || s.tours.some((m) => m.card);

export const chooseNickname = (s: CareerState, name: string): CareerState =>
  NICKNAMES.includes(name) ? { ...s, nickname: name } : s;

// ---------------------------------------------------------------------------------------------
// Rivals

/** Who counts as which group's player: the circuit, or a tour (home or side). */
function group(id: string): 'circuit' | TourId | null {
  if (ROSTER.some((o) => o.id === id)) return 'circuit';
  return TOUR_PLAYERS.find((p) => p.id === id)?.home ?? null;
}

/**
 * Your rivals: in each group (the circuit, each tour), the player who has beaten you most. Someone
 * becomes a rival once they've beaten you more than once, and a win or two back doesn't end it: it
 * lasts until you've beaten them twice more than they've beaten you.
 */
export function rivals(
  s: CareerState,
): { id: string; group: 'circuit' | TourId; won: number; lost: number }[] {
  const best = new Map<string, { id: string; won: number; lost: number }>();
  for (const [id, [won, lost]] of Object.entries(s.h2h)) {
    const g = group(id);
    if (!g || lost < 2 || won >= lost + 2) continue;
    const cur = best.get(g);
    if (!cur || lost > cur.lost || (lost === cur.lost && lost - won > cur.lost - cur.won))
      best.set(g, { id, won, lost });
  }
  return [...best.entries()].map(([g, r]) => ({ ...r, group: g as 'circuit' | TourId }));
}

export const isRival = (s: CareerState, id: string): boolean => rivals(s).some((r) => r.id === id);
