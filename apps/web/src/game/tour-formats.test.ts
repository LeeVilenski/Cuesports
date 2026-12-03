import { describe, expect, it } from 'vitest';
import { enterEvent, playMatch } from './agent';
import { BYE, enterDraw, newCareer, rounds, roundName, YOU, type CareerState } from './career';
import { TOURS, type TourId } from './roster';
import { prize, prizeLadder, weekEvents } from './season';
import { FORMATS, formatOf, MAJOR_WEEKS, tourEvent, type TourEvent } from './tour-events';
import {
  chooseTours,
  drawFor,
  entryStatus,
  playTourWeek,
  ranking,
  seedOrder,
  tourCalendar,
  tourEligibility,
  wildcard,
} from './tours';

const ready = (): CareerState => ({
  ...newCareer(),
  seed: 5,
  money: 50000,
  best: { 'lion-9ball': 2, 'club-9ball': 3 },
});

/** A card holder on a tour, with a season of computer events banked, at the top or the bottom. */
function pro(tour: TourId, top: boolean): CareerState {
  let s = chooseTours(ready(), [tour]);
  s = { ...s, tours: [{ tour, joined: 1, card: { from: 1, until: 2 } }] };
  for (let w = 1; w <= 3; w++) s = playTourWeek(s, 1, w, null);
  if (top) s = { ...s, tourMoney: { ...s.tourMoney, [tour]: { ...s.tourMoney[tour], '0': { [YOU]: 1e7 } } } };
  return s;
}

const real = (d: { id: string }[]) => d.filter((x) => x.id !== BYE);

describe('tour formats', () => {
  it('gives each tour its own ranking events, and the same three kinds of major', () => {
    expect(formatOf('snooker', 'ranking')).toBe('qualifiers');
    expect(formatOf('pool', 'ranking')).toBe('open64');
    expect(formatOf('pyramid', 'ranking')).toBe('open32');
    expect(MAJOR_WEEKS.map((w) => tourEvent('snooker', 1, w, 'major').format)).toEqual([
      'masters',
      'open64',
      'championship',
    ]);
    for (const t of TOURS) {
      const cal = tourCalendar(t.id, 1);
      expect(cal).toHaveLength(12);
      expect(cal.at(-1)!.format).toBe('finals');
    }
  });

  it('seeds draws so the top two can only meet in the final', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('makes every draw the right size, with you in the first slot', () => {
    for (const t of TOURS) {
      const s = pro(t.id, false);
      for (const e of tourCalendar(t.id, 1)) {
        if (e.format === 'masters' || e.format === 'finals') continue;
        const f = FORMATS[e.format];
        const d = drawFor(s, e, 3, true);
        expect(d).toHaveLength(2 ** rounds(e));
        expect(real(d)).toHaveLength(f.entries);
        expect(new Set(real(d).map((x) => x.id)).size).toBe(f.entries);
        expect(d[0]!.id).toBe(YOU);
      }
    }
  });

  it('sends a top-8 snooker seed straight to the venue, and makes the rest qualify', () => {
    const e = tourEvent('snooker', 1, 1, 'ranking');
    const seed = enterDraw(e, drawFor(pro('snooker', true), e, 3, true), 3);
    expect(seed.start).toBe(2);
    expect(roundName(e, seed.round)).toBe('Last 16');
    const low = enterDraw(e, drawFor(pro('snooker', false), e, 3, true), 3);
    expect(low.start).toBe(0);
    expect(roundName(e, 0)).toBe('First qualifying round');
    // Eight come through qualifying to meet the eight seeds.
    const d = drawFor(pro('snooker', false), e, 3, true);
    const groups = Array.from({ length: 8 }, (_, g) => d.slice(g * 8, g * 8 + 8));
    for (const g of groups) expect(g.filter((x) => x.id === BYE)).toHaveLength(3);
  });

  it('seeds the top 16 into the Championship last 32', () => {
    const e = tourEvent('blackball', 1, 11, 'major');
    expect(e.format).toBe('championship');
    const top = enterDraw(e, drawFor(pro('blackball', true), e, 3, true), 3);
    expect(top.start).toBe(1);
    expect(roundName(e, 1)).toBe('Last 32');
    expect(roundName(e, 0)).toBe('Qualifying round');
  });

  it('keeps the Masters for the top 16, and lets every card holder into the others', () => {
    const low = pro('pool', false);
    const [masters, cup, champs] = MAJOR_WEEKS.map((w) => tourEvent('pool', 1, w, 'major'));
    expect(tourEligibility(low, masters!).ok).toBe(false);
    expect(tourEligibility(low, cup!).ok).toBe(true);
    expect(tourEligibility(low, champs!).ok).toBe(true);
    expect(entryStatus(low, champs!)).toBe('You start in qualifying');
    expect(entryStatus(pro('pool', true), champs!)).toMatch(/Seeded 1st/);
  });

  it('pays from your first win: a little for a qualifier, nothing for losing your first match', () => {
    const e = tourEvent('snooker', 1, 1, 'ranking');
    expect(prize(e, 0)).toBe(0);
    // One qualifying win.
    expect(prize(e, 1)).toBeGreaterThan(0);
    expect(prize(e, 1)).toBeLessThan(prize(e, 2));
    // A seed straight into the last 16 who loses there: two byes, no wins, no money.
    expect(prize(e, 2, 0)).toBe(0);
    expect(prize(e, 3, 1)).toBe(prize(e, 3));
    expect(prize(e, rounds(e))).toBe(e.purse);
  });

  it('lists the prize money round by round, down to the first round that pays nothing', () => {
    const e = tourEvent('snooker', 1, 1, 'ranking');
    const ladder = prizeLadder(e);
    expect(ladder.map((p) => p.label)).toEqual([
      'Winner',
      'Runner-up',
      'Semi-finals',
      'Quarter-finals',
      'Last 16',
      'Final qualifying round',
    ]);
    expect(ladder[0]!.amount).toBe(e.purse);
    expect(ladder.at(-1)!.amount).toBe(prize(e, 1));
    expect(prizeLadder(tourEvent('pool', 1, 12, 'qschool'))).toEqual([]);
  });

  it('plays a seeded event through: byes passed, money banked for everyone', () => {
    let s = pro('snooker', true);
    s = { ...s, week: 1 };
    const e = weekEvents(s).find((x) => x.id.endsWith('ranking'))!;
    s = enterEvent(s, e, 9);
    expect(s.run!.round).toBe(2);
    s = playMatch(s, false, 4);
    expect(s.run!.status).toBe('out');
    expect(s.log.at(-1)!.reached).toBe(2);
    // Seeded, lost first time out: no prize money, so nothing on the ranking from it.
    expect(s.log.at(-1)!.prize).toBe(0);
    expect(ranking(s, 'snooker').length).toBeGreaterThan(30);
  });

  it('offers wildcards to Challenge Tour players some weeks, never for the Masters', () => {
    const s = chooseTours(ready(), ['pool']);
    let found: TourEvent | null = null;
    for (let w = 1; w <= 11 && !found; w++)
      for (const e of tourCalendar('pool', 1)) if (e.week === w && wildcard({ ...s, week: w }, e)) found = e;
    expect(found).not.toBeNull();
    expect(tourEligibility(s, found!).ok).toBe(true);
    const masters = tourEvent('pool', 1, MAJOR_WEEKS[0]!, 'major');
    expect(wildcard(s, masters)).toBe(false);
    // A wildcard is unseeded: last into the draw.
    const d = drawFor(s, found!, 2, true);
    expect(d[0]!.id).toBe(YOU);
    expect(real(d)).toHaveLength(FORMATS[found!.format].entries);
  });
});
