import { describe, expect, it } from 'vitest';
import {
  bestText,
  careerEvent,
  eligible,
  enter,
  EVENTS,
  eventConditions,
  inRound,
  isLocked,
  matchLevel,
  newCareer,
  nextOpponent,
  opponent,
  recordMatch,
  REWARDS,
  ROSTER,
  rounds,
  roundName,
  tierOpen,
  topSeed,
  VENUES,
  YOU,
  type CareerState,
} from './career';
import { PRESETS } from '../render/figure';

const start = (id: string, seed = 1): CareerState => ({ ...newCareer(), run: enter(careerEvent(id)!, seed) });

describe('career data', () => {
  it('is consistent', () => {
    for (const e of EVENTS) {
      expect(VENUES.some((v) => v.id === e.venue && v.tier === e.tier)).toBe(true);
      // Enough players suit every event for a full field.
      expect(eligible(e).length).toBeGreaterThanOrEqual(2 ** rounds(e) - 1);
      expect(REWARDS[e.reward]).toBeDefined();
      expect(e.levels[0]).toBeLessThan(e.levels[1]);
    }
    for (const o of ROSTER) expect(PRESETS[o.look]).toBeDefined();
    // Every reward is won somewhere.
    for (const key of Object.keys(REWARDS)) expect(EVENTS.some((e) => e.reward === key)).toBe(true);
  });
});

describe('a career event', () => {
  it('draws a full bracket: you first, the top seed last, players at their own levels', () => {
    const e = careerEvent('club-9ball')!;
    const run = enter(e, 4);
    expect(run.entrants).toHaveLength(8);
    expect(run.entrants[0]!.id).toBe(YOU);
    expect(new Set(run.entrants.map((x) => x.id)).size).toBe(8);
    const others = run.entrants.slice(1);
    expect(topSeed(run)).toEqual(run.entrants.at(-1));
    for (const x of others) {
      expect(x.level).toBe(ROSTER.find((o) => o.id === x.id)!.level);
      expect(eligible(e).some((o) => o.id === x.id)).toBe(true);
    }
  });

  it('has no fixed rival: the regulars turn up in different draws, not always in the final', () => {
    const e = careerEvent('club-9ball')!;
    const tops = new Set<string>();
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const run = enter(e, seed);
      tops.add(topSeed(run)!.id);
      for (const x of run.entrants) seen.add(x.id);
    }
    expect(tops.size).toBeGreaterThan(2);
    // Gaz plays the pub and the club; Cal is far too good for it.
    expect(seen.has('gaz')).toBe(true);
    expect(seen.has('priya')).toBe(true);
    expect(seen.has('cal')).toBe(false);
  });

  it('gives each player a form on the day, the same for the same match', () => {
    const s = start('hall-9ball', 3);
    const opp = nextOpponent(s.run!)!;
    const a = matchLevel(s, s.run!, opp);
    expect(matchLevel(s, s.run!, opp)).toEqual(a);
    expect(Math.abs(a.level - opp.level)).toBeLessThanOrEqual(0.46);
    // Across many players, form spreads both ways.
    const forms = ROSTER.map((o) => matchLevel(s, s.run!, { id: o.id, level: o.level }).form);
    expect(Math.min(...forms)).toBeLessThan(-0.3);
    expect(Math.max(...forms)).toBeGreaterThan(0.3);
  });

  it('plays through to the title, unlocking the reward and the next tier', () => {
    let s = start('lion-9ball');
    const e = careerEvent('lion-9ball')!;
    expect(tierOpen(s, 1)).toBe(false);
    expect(isLocked(s, e.reward)).toBe(true);
    for (let r = 0; r < rounds(e); r++) {
      expect(roundName(e, s.run!.round)).toBe(r === rounds(e) - 1 ? 'Final' : 'Semi-final');
      s = recordMatch(s, true, r + 1);
      expect(inRound(s.run!, r + 1)).toContain(YOU);
    }
    expect(s.run!.status).toBe('won');
    expect(nextOpponent(s.run!)).toBeNull();
    expect(s.best[e.id]).toBe(rounds(e));
    expect(bestText(e, s.best[e.id])).toBe('Champion');
    expect(isLocked(s, e.reward)).toBe(false);
    expect(tierOpen(s, 1)).toBe(true);
    expect(tierOpen(s, 2)).toBe(false);
    expect(Object.values(s.h2h).reduce((n, [w]) => n + w, 0)).toBe(rounds(e));
  });

  it('ends on a loss and keeps the best round reached', () => {
    let s = start('club-9ball');
    const first = nextOpponent(s.run!)!.id;
    s = recordMatch(s, true, 1);
    const second = nextOpponent(s.run!)!.id;
    s = recordMatch(s, false, 2);
    expect(s.run!.status).toBe('out');
    expect(s.best['club-9ball']).toBe(1);
    expect(bestText(careerEvent('club-9ball')!, 1)).toBe('Reached the semi-final');
    expect(s.h2h[first]).toEqual([1, 0]);
    expect(s.h2h[second]).toEqual([0, 1]);
    expect(s.unlocked).toEqual([]);
    // Nothing more happens once out.
    expect(recordMatch(s, true, 3)).toBe(s);
  });

  it('gives every roster player a usable look and personality', () => {
    for (const o of ROSTER) {
      expect(Math.abs(o.attack)).toBeLessThanOrEqual(1);
      expect(opponent(o.id)).toBe(o);
    }
  });
});

describe('table conditions', () => {
  it('are the same for an event and season, and pubs play slower than the arena', () => {
    const pub = EVENTS.filter((e) => e.tier === 0);
    const arena = EVENTS.filter((e) => e.tier === 3);
    expect(eventConditions(pub[0]!, 1)).toEqual(eventConditions(pub[0]!, 1));
    const speed = { slow: 0, medium: 1, fast: 2 } as const;
    const avg = (es: typeof EVENTS, from = 1) => {
      let n = 0;
      let t = 0;
      for (const e of es)
        for (let season = from; season < from + 20; season++, n++)
          t += speed[eventConditions(e, season).cloth];
      return t / n;
    };
    expect(avg(pub)).toBeLessThan(avg(arena));
  });
});
