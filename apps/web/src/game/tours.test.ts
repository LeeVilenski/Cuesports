import { describe, expect, it } from 'vitest';
import { enterEvent, playMatch, preTalk, restWeek, targetFor, targetModel, targetText } from './agent';
import {
  breaksText,
  careerEvent,
  drawSize,
  enterField,
  eventBreaks,
  EVENTS,
  newCareer,
  opponent,
  ROSTER,
  roundName,
  YOU,
  type CareerState,
} from './career';
import { CROSSOVER, HOPEFULS, levelFor, levelOn, PROS, TOUR_PLAYERS, TOURS, tourField } from './roster';
import { eligibility, weekEvents, WEEKS } from './season';
import { kindsInWeek, MAJOR_WEEKS, tourEvent, tourEventById } from './tour-events';
import {
  canChooseTours,
  canSpecialise,
  cardSecured,
  challengeKey,
  chooseTours,
  endTourSeason,
  eventsLeft,
  hasCard,
  ordinal,
  playTourWeek,
  qschoolText,
  fieldFor,
  rankOf,
  ranking,
  tourEligibility,
  tourStanding,
} from './tours';

/** A career past the clubs (the halls open), with money to spend. */
const ready = (): CareerState => ({
  ...newCareer(),
  seed: 5,
  money: 5000,
  best: { 'lion-9ball': 2, 'club-9ball': 3 },
});

function play(s: CareerState, id: string, wins: number): CareerState {
  s = enterEvent(s, careerEvent(id)!, 11);
  let i = 0;
  while (s.run?.status === 'playing') s = playMatch(s, i++ < wins, 40 + i);
  return s;
}

describe('the tour levels', () => {
  it('runs from World-class at the top of each tour to hopefuls at 3.0', () => {
    for (const t of TOURS) {
      const home = TOUR_PLAYERS.filter((p) => p.home === t.id);
      expect(home[0]!.level).toBe(7);
      expect(home[PROS - 1]!.level).toBe(4);
      expect(home.at(-1)!.level).toBe(3);
      // The top five are a class apart.
      expect(home[4]!.level).toBeGreaterThanOrEqual(5.8);
    }
  });

  it('puts pros on the way down into the Challenge Tour, not just hopefuls', () => {
    const e = tourEvent('pool', 1, 1, 'challenge');
    const home = TOUR_PLAYERS.filter((p) => p.home === 'pool');
    const pros = new Set(home.slice(0, PROS).map((p) => p.id));
    const field = fieldFor(newCareer(), e, 3, true);
    expect(field).toHaveLength(7);
    expect(field.filter((f) => pros.has(f.id))).toHaveLength(2);
    for (const f of field) expect(f.level).toBeGreaterThanOrEqual(3);
  });
});

describe('the tour roster', () => {
  it('has a full field on every tour, all with made-up names', () => {
    expect(TOUR_PLAYERS).toHaveLength(TOURS.length * (PROS + HOPEFULS));
    expect(new Set(TOUR_PLAYERS.map((p) => p.name)).size).toBe(TOUR_PLAYERS.length);
    for (const t of TOURS) expect(tourField(t.id).length).toBeGreaterThanOrEqual(PROS + HOPEFULS);
  });

  it('makes stars weaker away from home: snooker stars mid-table at pool, pool stars low at snooker', () => {
    expect(CROSSOVER.snooker.pool).toBeGreaterThan(CROSSOVER.pool.snooker);
    const visitor = TOUR_PLAYERS.find((p) => p.sides.length)!;
    const side = visitor.sides[0]!;
    expect(levelOn(visitor, side)).toBeLessThan(visitor.level);
    expect(
      levelOn(visitor, TOURS.find((t) => t.id !== visitor.home && !visitor.sides.includes(t.id))!.id),
    ).toBeNull();
    // A snooker star playing pool sits among the pool pros, not at the top.
    const star = TOUR_PLAYERS.find((p) => p.home === 'snooker' && p.sides.includes('pool'));
    if (star) {
      const field = tourField('pool');
      const at = field.findIndex((f) => f.id === star.id);
      expect(at).toBeGreaterThan(2);
    }
  });
});

describe('tour events', () => {
  it('rebuild from their id, the same every time', () => {
    const e = tourEvent('snooker', 2, 4, 'major');
    expect(tourEventById(e.id)).toEqual(e);
    expect(careerEvent(e.id)?.title).toBe(e.title);
    expect(tourEventById('lion-9ball')).toBeUndefined();
    expect(kindsInWeek(MAJOR_WEEKS[0]!)).toContain('major');
    expect(kindsInWeek(WEEKS)).toEqual(['qschool', 'finals']);
    // Pool's ranking events are big opens: 64 players, six rounds, short races early on.
    expect(tourEvent('pool', 1, 1, 'ranking').raceTo).toEqual([2, 2, 3, 3, 4, 4]);
    expect(tourEvent('billiards', 1, 1, 'challenge').target).toBeGreaterThan(0);
  });
});

describe('specialising', () => {
  it('opens once the halls are open, for up to two tours', () => {
    expect(canSpecialise(newCareer())).toBe(false);
    const s = ready();
    expect(canSpecialise(s)).toBe(true);
    expect(chooseTours(s, ['pool', 'snooker', 'pyramid'])).toBe(s);
    const on = chooseTours(s, ['pool', 'snooker']);
    expect(on.tours.map((m) => m.tour)).toEqual(['pool', 'snooker']);
    expect(on.tours.every((m) => m.card === null)).toBe(true);
    // Only in week 1 from then on.
    expect(canChooseTours({ ...on, week: 3 })).toBe(false);
    expect(canChooseTours({ ...on, week: 1 })).toBe(true);
  });

  it('Joe tells you when it is time to choose', () => {
    let s: CareerState = { ...newCareer(), best: { 'lion-9ball': 2 } };
    s = play(s, 'club-9ball', 99);
    expect(s.inbox.some((m) => m.id === 'specialise')).toBe(true);
  });

  it('turns the calendar into your tours: the Challenge Tour first, ranking events locked', () => {
    const s = chooseTours(ready(), ['pool']);
    const evs = weekEvents(s);
    expect(evs.every((e) => e.id.startsWith('t.pool.'))).toBe(true);
    const ch = evs.find((e) => e.id.endsWith('challenge'))!;
    const rk = evs.find((e) => !e.id.endsWith('challenge'))!;
    expect(eligibility(s, ch).ok).toBe(true);
    expect(eligibility(s, rk)).toMatchObject({ ok: false, reason: 'Tour card holders only' });
  });
});

describe('rankings and cards', () => {
  it('has a ranking from the start, and every tour plays its week', () => {
    const s = chooseTours(ready(), ['snooker']);
    const before = ranking(s, 'snooker');
    expect(before.length).toBeGreaterThan(PROS);
    expect(rankOf(s, 'snooker')).toBe(before.length);
    const after = playTourWeek(s, 1, 1, null);
    expect(ranking(after, 'pool')).not.toEqual(ranking(s, 'pool'));
  });

  it('banks your Challenge Tour money, and the week moves on', () => {
    let s = chooseTours(ready(), ['pool']);
    const ch = weekEvents(s).find((e) => e.id.endsWith('challenge'))!;
    s = play(s, ch.id, 99);
    expect(s.week).toBe(2);
    const mine = ranking(s, challengeKey('pool')).find((r) => r.id === YOU)!;
    expect(mine.money).toBeGreaterThan(0);
    expect(rankOf(s, challengeKey('pool'))).toBe(1);
  });

  it('gives a card for the last 4 of Q-School, from next season', () => {
    let s = chooseTours({ ...ready(), week: WEEKS }, ['pyramid']);
    const qs = weekEvents(s).find((e) => e.id.endsWith('qschool'))!;
    // 64 players, played down to the last 4: four wins and it's over, no semi-final or final.
    expect(drawSize(qs)).toBe(64);
    expect(roundName(qs, 0)).toBe('Last 64');
    expect(roundName(qs, 4)).toBe('Last 4');
    const run = enterField(qs, fieldFor(s, tourEventById(qs.id)!, 1, true), 2);
    expect(run.entrants).toHaveLength(64);
    expect(new Set(run.entrants.map((x) => x.id)).size).toBe(64);
    expect(run.entrants.every((x) => x.id === YOU || opponent(x.id).name !== ROSTER[0]!.name)).toBe(true);
    // Three wins is the last 8: not enough.
    const short = play(s, qs.id, 3);
    expect(hasCard(short, 'pyramid', 2)).toBe(false);
    s = play(s, qs.id, 4);
    expect(s.season).toBe(2);
    expect(hasCard(s, 'pyramid')).toBe(true);
    expect(s.inbox.some((m) => m.id.startsWith('card-won-qs-pyramid'))).toBe(true);
    // With a card the calendar has ranking events, and no more Challenge Tour.
    const evs = weekEvents(s);
    expect(evs.some((e) => e.id.endsWith('ranking'))).toBe(true);
    expect(evs.some((e) => e.id.endsWith('challenge'))).toBe(false);
  });

  it("won't let you into Q-School once the Challenge Tour has given you a card", () => {
    const base = chooseTours({ ...ready(), week: WEEKS }, ['pool']);
    const top = { ...base, tourMoney: { [challengeKey('pool')]: { '1': { [YOU]: 1e6 } } } };
    expect(cardSecured(top, 'pool')).toBe(true);
    const qs = weekEvents(top).find((e) => e.id.endsWith('qschool'))!;
    expect(eligibility(top, qs)).toMatchObject({ ok: false, reason: /Card already won/ });
    expect(qschoolText(top, 'pool')).toMatch(/don't need Q-School/);
    // Without the money, Q-School is open and explained.
    expect(cardSecured(base, 'pool')).toBe(false);
    expect(eligibility(base, qs).ok).toBe(true);
    expect(qschoolText(base, 'pool')).toMatch(/64-player knockout.*last 4 wins a card/);
    // Joe's target for Q-School is the card: four wins, the last 4.
    expect(targetFor(base, qs)).toBe(4);
    expect(targetText(qs, 4)).toBe('make the last 4');
  });

  it('explains Q-School the week before, and writes when you miss out', () => {
    let s = chooseTours({ ...ready(), week: WEEKS - 1 }, ['pool']);
    s = restWeek(s);
    expect(s.inbox.find((m) => m.id === 'qschool-preview-pool-1')?.body).toMatch(/last 4/);
    const qs = weekEvents(s).find((e) => e.id.endsWith('qschool'))!;
    s = play(s, qs.id, 0);
    expect(s.inbox.some((m) => m.id === 'qschool-missed-pool-1')).toBe(true);
    expect(hasCard(s, 'pool')).toBe(false);
  });

  it('fills in the whole bracket once you are out of a tour event', () => {
    const base = chooseTours(ready(), ['pool']);
    const ch = tourEvent('pool', 1, 1, 'challenge');
    let s = enterEvent(base, ch, 11);
    s = playMatch(s, false, 41);
    expect(s.run?.status).toBe('out');
    expect(s.run?.winners).toHaveLength(ch.raceTo.length);
    expect(s.run?.winners.at(-1)).toHaveLength(1);
  });

  it('talks about your ranking and the events left at a tour event, not the phoning', () => {
    const base = chooseTours(ready(), ['pool']);
    const ch = tourEvent('pool', 1, 1, 'challenge');
    const talk = preTalk(base, ch, 1, 3).join(' ');
    expect(talk).not.toMatch(/phoning|got you in|have a spot/);
    expect(talk).toMatch(/on the .* Challenge Tour, with \d+ more after this/);
    expect(talk).toMatch(/top 2 get a card/);
    expect(eventsLeft(base, ch)).toBe(10);
    // A card holder at a ranking event.
    const pro = {
      ...base,
      week: 3,
      tours: [{ tour: 'pool' as const, joined: 1, card: { from: 1, until: 2 } }],
    };
    const rk = tourEvent('pool', 1, 3, 'ranking');
    const line = tourStanding(pro, rk);
    expect(line).toMatch(/Your card gets you in/);
    expect(line).toMatch(/more ranking events? this season/);
    expect(line).toMatch(/Masters/);
    // In the season the card runs out: the cut.
    expect(tourStanding({ ...pro, season: 2 }, tourEvent('pool', 2, 3, 'ranking'))).toMatch(/top 16/);
  });

  it('keeps a card inside the cut and takes it away outside it', () => {
    const base = chooseTours(ready(), ['pool']);
    const withCard = { ...base, tours: [{ tour: 'pool' as const, joined: 1, card: { from: 1, until: 1 } }] };
    // Nothing won all season: well outside the cut.
    const lost = endTourSeason(withCard, 1);
    expect(lost.state.tours[0]!.card).toBeNull();
    // A big season: inside it.
    const rich = { ...withCard, tourMoney: { pool: { '1': { [YOU]: 1e6 } } } };
    const kept = endTourSeason(rich, 1);
    expect(kept.state.tours[0]!.card).toEqual({ from: 2, until: 3 });
  });

  it('lets only the top of the ranking into the majors', () => {
    const s = {
      ...chooseTours(ready(), ['snooker']),
      week: MAJOR_WEEKS[0]!,
      tours: [{ tour: 'snooker' as const, joined: 1, card: { from: 1, until: 2 } }],
    };
    const major = tourEvent('snooker', 1, MAJOR_WEEKS[0]!, 'major');
    expect(tourEligibility(s, major)).toMatchObject({ ok: false, reason: /Top 12/ });
    const top = { ...s, tourMoney: { snooker: { '1': { [YOU]: 1e6 } } } };
    expect(tourEligibility(top, major).ok).toBe(true);
  });

  it('plays a whole season on tour without getting stuck', () => {
    let s = chooseTours(ready(), ['blackball', 'billiards']);
    for (let w = 0; w < WEEKS; w++) {
      const e = weekEvents(s).find((x) => eligibility(s, x).ok);
      s = e ? play(s, e.id, 1) : restWeek(s);
    }
    expect(s.season).toBe(2);
    expect(s.inbox.some((m) => m.id === 'season-1')).toBe(true);
  });

  it('says 1st, 2nd, 3rd, 11th, 22nd', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 22, 101].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '22nd',
      '101st',
    ]);
  });
});

describe('break formats', () => {
  it('plays each event under one format: winner or alternate breaks', () => {
    expect(eventBreaks(careerEvent('lion-9ball')!)).toBe('winner');
    expect(eventBreaks(careerEvent('arena-9ball')!)).toBe('alternate');
    expect(breaksText(careerEvent('lion-9ball')!)).toBe('Winner breaks');
    // Games that always alternate say nothing about it.
    for (const e of EVENTS.filter((x) => x.game === 'snooker')) {
      expect(eventBreaks(e)).toBe('alternate');
      expect(breaksText(e)).toBe('');
    }
  });

  it('runs tour challenges as winner breaks and majors as alternate breaks', () => {
    for (const week of [1, 2, 3, 5, 6, 7]) {
      const e = tourEvent('pool', 1, week, 'challenge');
      if (e.game === 'nine-ball' || e.game === 'ten-ball') expect(eventBreaks(e)).toBe('winner');
    }
    for (const week of MAJOR_WEEKS) {
      const e = tourEvent('pool', 1, week, 'major');
      expect(eventBreaks(e)).toBe('alternate');
    }
    expect(tourEventById(tourEvent('pool', 1, 2, 'challenge').id)).toEqual(
      tourEvent('pool', 1, 2, 'challenge'),
    );
  });
});

describe("Joe's expectations", () => {
  const rk = tourEvent('pool', 1, 3, 'ranking');
  const onTour = (over: Partial<CareerState> = {}): CareerState => ({
    ...chooseTours(ready(), ['pool']),
    week: 3,
    tours: [{ tour: 'pool' as const, joined: 1, card: { from: 1, until: 2 } }],
    log: [
      { event: rk.id, reached: 1, target: 1, champion: false },
      { event: rk.id, reached: 1, target: 1, champion: false },
    ],
    ...over,
  });

  it('raises the bar on good form and eases it on bad', () => {
    const base = onTour();
    const hot = onTour({ log: base.log.map((l) => ({ ...l, reached: 3 })) });
    const cold = onTour({ log: base.log.map((l) => ({ ...l, reached: 0, target: 2 })) });
    expect(targetModel(hot, rk).reasons.join(' ')).toMatch(/beaten my target/);
    expect(targetModel(cold, rk).reasons.join(' ')).toMatch(/easing off/);
    expect(targetFor(hot, rk)).toBeGreaterThanOrEqual(targetFor(cold, rk));
  });

  it('expects more of a player ranked near the top', () => {
    const low = targetModel(onTour(), rk);
    const top = targetModel(onTour({ tourMoney: { pool: { '1': { [YOU]: 1e6 } } } }), rk);
    expect(top.reasons.join(' ')).toMatch(/At your ranking/);
    expect(top.target).toBeGreaterThan(low.target);
  });

  it('wants more when the tour card is on the line', () => {
    const safe = targetModel(onTour(), rk);
    const ending = targetModel(
      onTour({ tours: [{ tour: 'pool' as const, joined: 1, card: { from: 1, until: 1 } }] }),
      rk,
    );
    expect(ending.reasons.join(' ')).toMatch(/card runs out/);
    expect(ending.target).toBeGreaterThanOrEqual(safe.target);
  });

  it('keeps it simple when confidence is low', () => {
    expect(targetModel(onTour({ confidence: 20 }), rk).reasons.join(' ')).toMatch(/lost a bit of belief/);
  });
});

describe('discipline specialists', () => {
  it("are better at their own game and weaker at the tour's others", () => {
    const pool = TOUR_PLAYERS.filter((p) => p.home === 'pool');
    const specialists = pool.filter((p) => p.specialty);
    expect(specialists.length).toBeGreaterThan(3);
    expect(specialists.length).toBeLessThan(pool.length);
    // A single-game tour has none.
    expect(TOUR_PLAYERS.some((p) => p.home === 'snooker' && p.specialty)).toBe(false);
    const p = specialists[0]!;
    const other = TOURS.find((t) => t.id === 'pool')!.games.find((g) => g !== p.specialty)!;
    expect(levelFor(p, 'pool', p.specialty!)!).toBeGreaterThan(levelFor(p, 'pool', other)!);
    // The draw uses the level for the event's game.
    const e = { ...tourEvent('pool', 1, 3, 'ranking'), game: p.specialty! };
    const s = chooseTours(ready(), ['pool']);
    const entrant = fieldFor(s, e, 1, true).find((x) => x.id === p.id);
    if (entrant) expect(entrant.level).toBe(levelFor(p, 'pool', p.specialty!));
  });
});
