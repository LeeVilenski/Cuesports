import { Rng } from '@cuesports/shared';
import {
  BYE,
  byesAll,
  draw,
  drawSize,
  playOut,
  reachedAll,
  rounds,
  topTier,
  YOU,
  type CareerEvent,
  type CareerRun,
  type CareerState,
  type Entrant,
  type TourMembership,
} from './career';
import {
  HOPEFULS,
  levelFor,
  PROS,
  QSCHOOL_FIELD,
  QSCHOOL_PLAYERS,
  TOUR_PLAYERS,
  tourDef,
  tourField,
  tourPlayer,
  TOURS,
  type TourId,
} from './roster';
import {
  FINALS_FIELD,
  FORMATS,
  isTourEvent,
  kindsInWeek,
  MAJOR_FIELD,
  tourEvent,
  type TourEvent,
  type TourEventKind,
} from './tour-events';

/**
 * Specialising and the tours: which tours you're on, your tour card, the rankings (rolling prize
 * money over two seasons), who plays each event, and what happens at the end of a season. Every
 * tour's events are played every week (by the computer when you're not in them), so the rankings
 * live and breathe whether you're on that tour or not.
 */

export const MAX_TOURS = 2;
/** Keep your card at its end by finishing inside this ranking. */
export const CARD_CUT = 16;
/** Top of the Challenge Tour at the end of a season: a card. */
export const CHALLENGE_CARDS = 2;
/** Top of the Challenge Tour: a free Q-School place. */
export const QSCHOOL_PLACES = 4;
/**
 * Q-School: 64 players, and everyone in the last 4 gets a card. There's no semi-final or final:
 * the event stops once four rounds are won.
 */
export const QSCHOOL_CARD_ROUND = 4;
export const QSCHOOL_CARDS = QSCHOOL_FIELD / 2 ** QSCHOOL_CARD_ROUND;
export const CARD_SEASONS = 2;
/** The last week of the season: Q-School, after the Challenge Tour's last event. */
export const QSCHOOL_WEEK = 12;

/** Past the club tables: once the halls are open, you can specialise. */
export const canSpecialise = (s: CareerState): boolean => topTier(s) >= 2;

export const membership = (s: CareerState, tour: TourId): TourMembership | undefined =>
  s.tours.find((m) => m.tour === tour);

export function hasCard(s: CareerState, tour: TourId, season = s.season): boolean {
  const c = membership(s, tour)?.card;
  return !!c && c.from <= season && season <= c.until;
}

/** You can choose your tours when you first specialise, and again in the first week of a season. */
export const canChooseTours = (s: CareerState): boolean =>
  canSpecialise(s) && s.run?.status !== 'playing' && (s.tours.length === 0 || s.week === 1);

/** Joins and leaves tours: those you keep keep their card; new ones start on the Challenge Tour. */
export function chooseTours(s: CareerState, ids: TourId[]): CareerState {
  if (!canChooseTours(s) || ids.length === 0 || ids.length > MAX_TOURS) return s;
  const tours = ids.map((t) => membership(s, t) ?? { tour: t, joined: s.season, card: null });
  return { ...s, tours };
}

// ---------------------------------------------------------------------------------------------
// Rankings

export const challengeKey = (tour: TourId): string => `${tour}-ch`;

/**
 * A level on the scale the season 0 money was tuned for (pros 3.6–5, hopefuls 2.4–3.4), so the
 * opening tables keep their shape as the tours' levels change.
 */
function tunedLevel(level: number): number {
  return level >= 4 ? 3.6 + (1.4 * (level - 4)) / 3 : 2.4 + (level - 3) / 1.5;
}

/** Season 0: a ranking already in place when the career starts, so the tables have shape. */
function baseline(key: string): Record<string, number> {
  const [tour, ch] = key.split('-') as [TourId, string | undefined];
  const out: Record<string, number> = {};
  // A little variety per player, so no two tables look alike.
  const rng = new Rng([...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261));
  const vary = () => 0.75 + 0.5 * rng.next();
  if (ch) {
    TOUR_PLAYERS.filter((p) => p.home === tour)
      .slice(PROS)
      .forEach((p) => (out[p.id] = Math.round(300 * vary() * Math.max(0, tunedLevel(p.level) - 2) ** 2)));
    return out;
  }
  for (const f of tourField(tour))
    out[f.id] = Math.round(4000 * vary() * Math.max(0, tunedLevel(f.level) - 2.5) ** 3);
  return out;
}

/** A ranking: prize money over this season and last (with season 0 standing in early on), richest first. */
export function ranking(s: CareerState, key: string): { id: string; money: number }[] {
  const seasons = s.tourMoney[key] ?? {};
  const total: Record<string, number> = {};
  const add = (m: Record<string, number>) => {
    for (const [id, v] of Object.entries(m)) total[id] = (total[id] ?? 0) + v;
  };
  if (s.season - 1 < 1) add(baseline(key));
  add(seasons[String(s.season - 1)] ?? {});
  add(seasons[String(s.season)] ?? {});
  // You're on the table once you're on the tour.
  const [tour] = key.split('-') as [TourId];
  if (membership(s, tour) && total[YOU] === undefined) total[YOU] = 0;
  return Object.entries(total)
    .map(([id, money]) => ({ id, money }))
    .sort((a, b) => b.money - a.money || a.id.localeCompare(b.id));
}

/** Your place in a ranking (1 = top), or null. */
export function rankOf(s: CareerState, key: string, id = YOU): number | null {
  const i = ranking(s, key).findIndex((r) => r.id === id);
  return i < 0 ? null : i + 1;
}

/** Adds prize money to a ranking for a season. Old seasons are dropped. */
function bank(s: CareerState, key: string, season: number, money: Record<string, number>): CareerState {
  const seasons = { ...(s.tourMoney[key] ?? {}) };
  const cur = { ...(seasons[String(season)] ?? {}) };
  for (const [id, v] of Object.entries(money)) if (v) cur[id] = (cur[id] ?? 0) + v;
  seasons[String(season)] = cur;
  for (const k of Object.keys(seasons)) if (Number(k) < season - 2) delete seasons[k];
  return { ...s, tourMoney: { ...s.tourMoney, [key]: seasons } };
}

/** The ranking an event's money counts towards. */
export const rankingKey = (e: TourEvent): string =>
  e.kind === 'challenge' || e.kind === 'qschool' ? challengeKey(e.tour) : e.tour;

/**
 * Events still to come this season on the ranking this event counts for, after this week: Challenge
 * Tour events for the Challenge Tour, ranking events and majors for the tour.
 */
export function eventsLeft(s: CareerState, e: TourEvent): number {
  const kinds: TourEventKind[] =
    e.kind === 'challenge' || e.kind === 'qschool' ? ['challenge'] : ['ranking', 'major'];
  let n = 0;
  for (let w = s.week + 1; w <= QSCHOOL_WEEK; w++) if (kindsInWeek(w).some((k) => kinds.includes(k))) n++;
  return n;
}

/**
 * Joe's opening line for a tour event: where you stand on the ranking it counts for, how many
 * events are left, and what's at stake. A tour card gets you in; nobody had to ring round.
 */
export function tourStanding(s: CareerState, e: TourEvent): string {
  const name = tourDef(e.tour).name;
  const key = rankingKey(e);
  const table = ranking(s, key);
  const r = rankOf(s, key) ?? table.length + 1;
  const mine = table.find((x) => x.id === YOU)?.money ?? 0;
  const left = eventsLeft(s, e);
  const more =
    left === 0
      ? 'the last one of the season'
      : left === 1
        ? 'one more after this'
        : `${left} more after this`;
  const gap = (place: number): string =>
    `£${Math.max(0, (table[place - 1]?.money ?? 0) - mine).toLocaleString('en-GB')}`;
  const short = name.replace(/ Tour$/, '');
  if (e.kind === 'challenge') {
    const line = `${e.title}. You're ${ordinal(r)} on the ${short} Challenge Tour, with ${more}.`;
    return r <= CHALLENGE_CARDS
      ? `${line} You're in the card places, £${Math.max(0, mine - (table[CHALLENGE_CARDS]?.money ?? 0)).toLocaleString('en-GB')} clear of ${ordinal(CHALLENGE_CARDS + 1)}. Stay there.`
      : `${line} You're ${gap(CHALLENGE_CARDS)} behind ${ordinal(CHALLENGE_CARDS)}, and top ${CHALLENGE_CARDS} get a card.`;
  }
  if (e.kind === 'qschool') return `Q-School week on the ${name}.`;
  if (e.kind === 'finals')
    return `The Tour Finals. Top ${FINALS_FIELD} on the ${name} ranking only, and you're ${ordinal(r)}. No ringing round for this one: you earned the invite.`;
  if (e.kind === 'major' && e.format === 'masters')
    return `${e.title}. You're in on merit: ${ordinal(r)} on the ${name} ranking, and the Masters takes the top ${MAJOR_FIELD}.`;
  // No card: a wildcard got you in.
  if (!hasCard(s, e.tour))
    return `${e.title}. You're in as a wildcard: no card, no ranking place on the ${name}, nothing to lose. Win a round or two and people will notice.`;
  if (e.kind === 'major')
    return `${e.title}. A major, and every card holder's in it. You're ${ordinal(r)} on the ${name} ranking.`;
  // A ranking event: your card gets you in.
  const m = membership(s, e.tour);
  const expiring = m?.card?.until === s.season;
  const line = `${e.title}. Your card gets you in. You're ${ordinal(r)} on the ${name} ranking, with ${left === 0 ? 'no more ranking events after this' : `${left} more ranking event${left === 1 ? '' : 's'} this season`}.`;
  if (expiring)
    return r <= CARD_CUT
      ? `${line} Your card's up at the end of the season and you're inside the top ${CARD_CUT}. Keep it that way.`
      : `${line} Your card's up at the end of the season: you need the top ${CARD_CUT}, and you're ${gap(CARD_CUT)} short.`;
  return r <= MAJOR_FIELD
    ? `${line} That's inside the top ${MAJOR_FIELD} for the Masters.`
    : `${line} The top ${MAJOR_FIELD} get into the Masters: ${gap(MAJOR_FIELD)} to make up.`;
}

/**
 * Prize share for the round reached (byes included): all for the title, half for the final, a
 * quarter for the semis, and less from there back, down to a little for a qualifying win. You're
 * paid from your first win: lose your first match, seeded or not, and it's nothing.
 */
export function prizeShare(e: CareerEvent, reached: number, wins = reached): number {
  if (reached === 0 || wins <= 0) return 0;
  const shares = [1, 0.5, 0.25, 0.1, 0.05, 0.025];
  return shares[rounds(e) - reached] ?? 0;
}

// ---------------------------------------------------------------------------------------------
// The week's tour events

/** The tour events this week for the tours you're on: the ones you can play, and the next rung up, locked. */
export function tourWeekEvents(s: CareerState, season = s.season, week = s.week): TourEvent[] {
  const out: TourEvent[] = [];
  for (const m of s.tours) {
    const card = hasCard(s, m.tour, season);
    for (const k of kindsInWeek(week)) {
      const e = tourEvent(m.tour, season, week, k);
      // Card holders don't go back to the Challenge Tour or Q-School.
      if (card && (k === 'challenge' || k === 'qschool')) continue;
      out.push(e);
    }
  }
  return out;
}

export type TourEligibility = { ok: true } | { ok: false; reason: string };

/** Whether your status on the tour lets you into an event. */
export function tourEligibility(s: CareerState, e: TourEvent): TourEligibility {
  const name = tourDef(e.tour).name;
  if (!membership(s, e.tour)) return { ok: false, reason: `Join the ${name} first` };
  const card = hasCard(s, e.tour);
  if (!card && wildcard(s, e)) return { ok: true };
  if (e.kind === 'ranking' && !card) return { ok: false, reason: 'Tour card holders only' };
  if (e.kind === 'qschool' && (card || hasCard(s, e.tour, s.season + 1)))
    return { ok: false, reason: 'You already have a card' };
  if (e.kind === 'qschool' && cardSecured(s, e.tour))
    return { ok: false, reason: `Card already won: top ${CHALLENGE_CARDS} on the Challenge Tour` };
  if (e.kind === 'major' || e.kind === 'finals') {
    if (!card) return { ok: false, reason: 'Tour card holders only' };
    // The Masters and the finals are for the top of the ranking; the other majors take everyone.
    if (e.format === 'masters' || e.format === 'finals') {
      const need = e.format === 'masters' ? MAJOR_FIELD : FINALS_FIELD;
      const r = rankOf(s, e.tour) ?? 999;
      if (r > need) return { ok: false, reason: `Top ${need} in the ranking (you're ${ordinal(r)})` };
    }
  }
  return { ok: true };
}

/**
 * A card already won on the Challenge Tour: its last event has been played and you finished in the
 * top places, so the card is yours from next season and Q-School has nothing to give you.
 */
export function cardSecured(s: CareerState, tour: TourId): boolean {
  if (!membership(s, tour) || hasCard(s, tour) || hasCard(s, tour, s.season + 1)) return false;
  return s.week >= QSCHOOL_WEEK && (rankOf(s, challengeKey(tour)) ?? 999) <= CHALLENGE_CARDS;
}

/** Q-School, in a sentence: what it's for and what it costs you. */
export function qschoolText(s: CareerState, tour: TourId): string {
  const name = tourDef(tour).name;
  if (hasCard(s, tour)) return `You hold a ${name} card: Q-School is for players without one.`;
  if (cardSecured(s, tour))
    return `You don't need Q-School: top ${CHALLENGE_CARDS} on the Challenge Tour, so your ${name} card starts next season.`;
  return (
    `Q-School (week ${QSCHOOL_WEEK}) is the last way onto the ${name} this season: a ${QSCHOOL_FIELD}-player knockout ` +
    `with no prize money, where everyone who reaches the last ${QSCHOOL_CARDS} wins a card for ${CARD_SEASONS} seasons. ` +
    (qschoolFree(s, tour)
      ? `You're in the top ${QSCHOOL_PLACES} of the Challenge Tour, so your place is free.`
      : `The top ${QSCHOOL_PLACES} on the Challenge Tour get in free; everyone else pays the entry.`)
  );
}

/**
 * A wildcard: someone has pulled out of a main-tour event and Joe has got you their place, though
 * you've no card yet. Ranking events and the big-open major only (not the Masters, the
 * Championship or the finals), on a tour you're on without a card. Some weeks there's one, more
 * often when you're near the top of the Challenge Tour. The same every time you look.
 */
export function wildcard(s: CareerState, e: TourEvent): boolean {
  if (!membership(s, e.tour) || hasCard(s, e.tour, e.season)) return false;
  if (!(e.kind === 'ranking' || (e.kind === 'major' && e.format === 'open64'))) return false;
  const r = rankOf(s, challengeKey(e.tour)) ?? 999;
  const chance = r <= QSCHOOL_PLACES ? 0.45 : r <= 8 ? 0.3 : 0.2;
  let h = (s.seed ^ Math.imul(e.season, 0x9e3779b1) ^ Math.imul(e.week, 0x85ebca6b)) >>> 0;
  for (const c of e.tour) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32 < chance;
}

/** A tour's main events for a season, week by week: ranking events, the majors, the finals. */
export function tourCalendar(tour: TourId, season: number): TourEvent[] {
  const out: TourEvent[] = [];
  for (let w = 1; w <= QSCHOOL_WEEK; w++)
    for (const k of kindsInWeek(w))
      if (k !== 'challenge' && k !== 'qschool') out.push(tourEvent(tour, season, w, k));
  return out;
}

/** An event's format in a line: what it is and who gets in. */
export function formatLine(e: TourEvent, size = true): string {
  const f = FORMATS[e.format];
  return size ? `${f.name}, ${f.entries} players. ${f.entry}.` : `${f.name}. ${f.entry}.`;
}

/** Where you'd come into a main-tour event as things stand: seeded, qualifying, a wildcard, or not at all. */
export function entryStatus(s: CareerState, e: TourEvent): string {
  const f = FORMATS[e.format];
  if (!hasCard(s, e.tour, e.season)) {
    if (wildcard(s, e)) return "Wildcard: you're in";
    return e.kind === 'ranking' || e.format === 'open64'
      ? 'Card holders, and the odd wildcard'
      : 'Card holders only';
  }
  const r = rankOf(s, e.tour) ?? 999;
  if (e.format === 'masters' || e.format === 'finals')
    return r <= f.entries
      ? `You're in, seeded ${ordinal(r)}`
      : `Top ${f.entries} only (you're ${ordinal(r)})`;
  if (f.qualifying)
    return r <= f.seeds ? `Seeded ${ordinal(r)}: straight to the venue` : 'You start in qualifying';
  return r <= f.seeds ? `Seeded ${ordinal(r)}` : "You're in the draw";
}

/** Q-School is free for the top of the Challenge Tour. */
export function qschoolFree(s: CareerState, tour: TourId): boolean {
  return (rankOf(s, challengeKey(tour)) ?? 999) <= QSCHOOL_PLACES;
}

export function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** A tour player's level at this event's game (a specialist is better at their own: levelFor). */
function gameLevel(id: string, e: TourEvent): number | null {
  const p = TOUR_PLAYERS.find((x) => x.id === id);
  return p ? levelFor(p, e.tour, e.game) : null;
}

/**
 * Who plays an event (without you): the top of the ranking for majors and the finals, a mix of
 * the tour's pros and side-tour visitors for ranking events, and the hopefuls (with a few pros on
 * the way down) for the Challenge Tour and Q-School.
 */
export function fieldFor(s: CareerState, e: TourEvent, seed: number, withYou: boolean): Entrant[] {
  const size = drawSize(e) - (withYou ? 1 : 0);
  const players = tourField(e.tour);
  const level = (id: string) => gameLevel(id, e) ?? QSCHOOL_PLAYERS.find((p) => p.id === id)?.level ?? 3;
  const rng = new Rng(seed);
  const shuffle = <T>(xs: T[]) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [xs[i], xs[j]] = [xs[j]!, xs[i]!];
    }
    return xs;
  };
  let ids: string[];
  if (e.kind === 'major' || e.kind === 'finals') {
    ids = ranking(s, e.tour)
      .map((r) => r.id)
      .filter((id) => id !== YOU && players.some((p) => p.id === id))
      .slice(0, size);
  } else if (e.kind === 'ranking') {
    const pool = ranking(s, e.tour)
      .map((r) => r.id)
      .filter((id) => id !== YOU && players.some((p) => p.id === id));
    // The top eight always play; the rest of the places are drawn.
    ids = [...pool.slice(0, 8), ...shuffle(pool.slice(8)).slice(0, Math.max(0, size - 8))];
  } else {
    const home = TOUR_PLAYERS.filter((p) => p.home === e.tour);
    const hopefuls = shuffle(home.slice(PROS, PROS + HOPEFULS).map((p) => p.id));
    const fallers = shuffle(home.slice(PROS - 8, PROS).map((p) => p.id));
    // Pros on the way down take a quarter of the places at a Challenge event (two of seven), the
    // hopefuls the rest. Q-School takes all of them, and fills up with the amateurs.
    const pros = e.kind === 'qschool' ? fallers.length : Math.max(1, Math.round(size / 4));
    const amateurs =
      e.kind === 'qschool' ? QSCHOOL_PLAYERS.filter((p) => p.home === e.tour).map((p) => p.id) : [];
    ids = [...fallers.slice(0, pros), ...hopefuls, ...amateurs, ...fallers.slice(pros)].slice(0, size);
  }
  // Short of players: fill from the rest of the tour.
  for (const p of players) if (ids.length < size && !ids.includes(p.id)) ids.push(p.id);
  return ids.slice(0, size).map((id) => ({ id, level: level(id) }));
}

/**
 * Seed positions in a bracket of n groups: seed 1 at the top, seed 2 at the bottom, and so on, so
 * the top two can only meet in the final, the top four in the semis.
 */
export function seedOrder(n: number): number[] {
  let order = [1];
  while (order.length < n) {
    const m = order.length * 2;
    order = order.flatMap((x) => [x, m + 1 - x]);
  }
  return order;
}

/**
 * The draw for a main-tour event, slot by slot (byes included). Entries go by the ranking: the
 * card holders in order (you at your place, or last as a wildcard), topped up from the Challenge
 * Tour and the amateurs when the tour is short. Then, by format:
 * - open32/open64: the seeds spread through the draw, one per group, the rest drawn at random.
 * - masters/finals: seeded 1 v 16, 8 v 9 and so on.
 * - qualifiers: each top-8 seed has three byes (straight to the venue's last 16) and waits for one
 *   of 8 qualifiers; the 9th to 16th are seeded one per qualifying group.
 * - championship: each top-16 seed has a bye to the last 32; the rest play one qualifying round,
 *   the 17th to 32nd drawn against the 33rd to 48th.
 * You're moved to the first slot (the draw is relabelled, which keeps every pairing).
 */
export function drawFor(s: CareerState, e: TourEvent, seed: number, withYou: boolean): Entrant[] {
  if (e.kind === 'challenge' || e.kind === 'qschool') {
    const field = fieldFor(s, e, seed, withYou);
    return withYou ? draw([{ id: YOU, level: 0 }, ...field], seed + 1) : draw(field, seed + 1);
  }
  const f = FORMATS[e.format];
  const players = tourField(e.tour);
  const level = (id: string) => (id === YOU ? 0 : (gameLevel(id, e) ?? tourPlayer(id)?.level ?? 3));
  const rng = new Rng(seed);
  const shuffle = <T>(xs: T[]) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [xs[i], xs[j]] = [xs[j]!, xs[i]!];
    }
    return xs;
  };
  const card = withYou && hasCard(s, e.tour);
  let ids = ranking(s, e.tour)
    .map((r) => r.id)
    .filter((id) => (id === YOU ? card : players.some((p) => p.id === id)));
  // Anyone on the tour not yet on the ranking (a new season's empty table) comes after, by level.
  for (const p of players) if (!ids.includes(p.id)) ids.push(p.id);
  // You keep your place in the entries, even at the bottom of them.
  const n = f.entries;
  if (ids.includes(YOU) && ids.indexOf(YOU) >= n)
    ids = [...ids.filter((id) => id !== YOU).slice(0, n - 1), YOU];
  ids = ids.slice(0, withYou && !card ? n - 1 : n);
  // Short: the Challenge Tour's leaders and the amateurs fill up (the strongest of a shuffle).
  if (ids.length < n - (withYou && !card ? 1 : 0)) {
    const fill = shuffle(QSCHOOL_PLAYERS.filter((p) => p.home === e.tour).map((p) => p.id))
      .slice(0, n)
      .sort((a, b) => level(b) - level(a));
    for (const id of fill) if (ids.length < n - (withYou && !card ? 1 : 0)) ids.push(id);
  }
  if (withYou && !card) ids.push(YOU);
  const at = (id: string): Entrant => ({ id, level: level(id) });
  const bye: Entrant = { id: BYE, level: 0 };
  const seeds = ids.slice(0, f.seeds);
  const order = seedOrder(f.seeds);
  let slots: Entrant[] = [];
  if (e.format === 'masters' || e.format === 'finals') {
    slots = order.map((k) => at(ids[k - 1]!));
  } else if (e.format === 'qualifiers') {
    const seconds = ids.slice(f.seeds, f.seeds * 2);
    const rest = shuffle(ids.slice(f.seeds * 2));
    order.forEach((k, g) => {
      const second = seconds[f.seeds - k];
      const q = rest.slice(g * 3, g * 3 + 3);
      slots.push(at(seeds[k - 1]!), bye, bye, bye);
      slots.push(...[second, ...q].map((id) => (id ? at(id) : bye)));
    });
  } else if (e.format === 'championship') {
    const high = shuffle(ids.slice(f.seeds, f.seeds * 2));
    const low = shuffle(ids.slice(f.seeds * 2));
    order.forEach((k, g) => {
      const a = high[g];
      const b = low[g];
      slots.push(at(seeds[k - 1]!), bye, a ? at(a) : bye, b ? at(b) : bye);
    });
  } else {
    const rest = shuffle(ids.slice(f.seeds));
    const per = n / f.seeds;
    order.forEach((k, g) => {
      slots.push(at(seeds[k - 1]!));
      for (let i = 1; i < per; i++) {
        const id = rest[g * (per - 1) + i - 1];
        slots.push(id ? at(id) : bye);
      }
    });
  }
  // You first: relabelling slot i as i XOR p keeps every pair, quarter and half together.
  const p = slots.findIndex((x) => x.id === YOU);
  return p > 0 ? slots.map((_, i) => slots[i ^ p]!) : slots;
}

/** An event's result: rounds each entrant reached (byes included), and the byes they had. */
export interface EventResult {
  reached: Record<string, number>;
  byes: Record<string, number>;
}

/** Plays a whole event between computer players. */
export function simulateEvent(s: CareerState, e: TourEvent, seed: number): EventResult {
  const run: CareerRun = {
    event: e.id,
    entrants: drawFor(s, e, seed, false),
    winners: [],
    round: 0,
    status: 'out',
  };
  const winners = playOut(run, rounds(e), seed + 2);
  return { reached: reachedAll(run, winners), byes: byesAll(run, winners) };
}

/** Prize money for a finished event, to its ranking: everyone's, from rounds won. */
export function bankEvent(s: CareerState, e: TourEvent, result: EventResult): CareerState {
  const money: Record<string, number> = {};
  for (const [id, r] of Object.entries(result.reached))
    money[id] = Math.round(e.purse * prizeShare(e, r, r - (result.byes[id] ?? 0)));
  return bank(s, rankingKey(e), e.season, money);
}

/** The rounds everyone won in your event, once you're out (or won it): the rest is played out. */
export function finishYourEvent(
  run: CareerRun,
  e: CareerEvent,
  seed: number,
): EventResult & { winners: string[][] } {
  const winners = playOut(run, rounds(e), seed);
  return { reached: reachedAll(run, winners), byes: byesAll(run, winners), winners };
}

/**
 * The end of a week on every tour: each event the computer plays (all but the one you played)
 * is played out and its prize money banked.
 */
export function playTourWeek(
  s: CareerState,
  season: number,
  week: number,
  played: string | null,
): CareerState {
  let out = s;
  TOURS.forEach((t, ti) => {
    for (const k of kindsInWeek(week)) {
      if (k === 'qschool') continue;
      const e = tourEvent(t.id, season, week, k);
      if (e.id === played) continue;
      out = bankEvent(
        out,
        e,
        simulateEvent(out, e, s.seed * 31 + season * 1009 + week * 97 + ti * 7 + k.length),
      );
    }
  });
  return out;
}

export interface SeasonNews {
  id: string;
  subject: string;
  body: string;
}

/**
 * The end of a season on your tours: cards that run out are kept inside the cut or lost, and the
 * top of each Challenge Tour earns a card. Returns the new state and Joe's news.
 */
export function endTourSeason(s: CareerState, season: number): { state: CareerState; news: SeasonNews[] } {
  const news: SeasonNews[] = [];
  // Rankings as they stood at the end of the season that just finished.
  const at = { ...s, season };
  const tours = s.tours.map((m) => {
    const name = tourDef(m.tour).name;
    if (m.card && m.card.until === season) {
      const r = rankOf(at, m.tour) ?? 999;
      if (r <= CARD_CUT) {
        news.push({
          id: `card-kept-${m.tour}-${season}`,
          subject: `Card kept: ${name}`,
          body: `You finished ${ordinal(r)} on the ${name} ranking, inside the top ${CARD_CUT}. Your card's good for another ${CARD_SEASONS} seasons.`,
        });
        return { ...m, card: { from: season + 1, until: season + CARD_SEASONS } };
      }
      news.push({
        id: `card-lost-${m.tour}-${season}`,
        subject: `Card lost: ${name}`,
        body: `${ordinal(r)} on the ranking. It needed top ${CARD_CUT}, so the card's gone. Back to the Challenge Tour and Q-School. It happens to the best of them. We go again.`,
      });
      return { ...m, card: null };
    }
    if (!m.card || m.card.until < season) {
      const r = rankOf(at, challengeKey(m.tour)) ?? 999;
      if (r <= CHALLENGE_CARDS) {
        news.push({
          id: `card-won-ch-${m.tour}-${season}`,
          subject: `Tour card: ${name}`,
          body: `${ordinal(r)} on the Challenge Tour. That's a tour card, kid, ${CARD_SEASONS} seasons on the ${name}. Ranking events from next week.`,
        });
        return { ...m, card: { from: season + 1, until: season + CARD_SEASONS } };
      }
    }
    return m;
  });
  return { state: { ...s, tours }, news };
}

/** A Q-School result: reach the last 4 for a card from next season. */
export function qschoolResult(
  s: CareerState,
  e: TourEvent,
  reached: number,
): { state: CareerState; news: SeasonNews | null } {
  if (e.kind !== 'qschool') return { state: s, news: null };
  const name = tourDef(e.tour).name;
  if (reached < QSCHOOL_CARD_ROUND)
    return {
      state: s,
      news: {
        id: `qschool-missed-${e.tour}-${e.season}`,
        subject: `No card this year: ${name}`,
        body:
          `Q-School didn't go our way. It needed four wins to make the last ${QSCHOOL_CARDS} and you won ${reached === 0 ? 'nothing' : reached === 1 ? 'one match' : `${reached} matches`}. ` +
          `So it's another season on the Challenge Tour. Top ${CHALLENGE_CARDS} gets a card outright, top ${QSCHOOL_PLACES} ` +
          'gets you back here for free. Plenty of good players needed two goes at this. Some needed five.',
      },
    };
  const tours = s.tours.map((m) =>
    m.tour === e.tour ? { ...m, card: { from: e.season + 1, until: e.season + CARD_SEASONS } } : m,
  );
  return {
    state: { ...s, tours },
    news: {
      id: `card-won-qs-${e.tour}-${e.season}`,
      subject: `Tour card: ${name}`,
      body:
        `Through Q-School: last ${QSCHOOL_CARDS} out of ${QSCHOOL_FIELD}! You're on the ${name} for ${CARD_SEASONS} seasons from next season. ` +
        `That means ranking events most weeks and the majors: the Masters if you climb into the top ${MAJOR_FIELD}. ` +
        `Finish inside the top ${CARD_CUT} when the card runs out and you keep it. This is the big time.`,
    },
  };
}

/** Your best status anywhere: a card raises your ceiling to 99, being on a tour to 80. */
export function tourCeiling(s: CareerState): number | null {
  if (s.tours.some((m) => hasCard(s, m.tour))) return 99;
  return s.tours.length ? 80 : null;
}

export { isTourEvent };
