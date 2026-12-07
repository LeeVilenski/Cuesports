import { describe, expect, it } from 'vitest';
import { maxBreak, newFeats, recordFeats, type MatchFeats } from './career-feats';

const m = (o: Partial<MatchFeats>): MatchFeats => ({
  game: 'snooker',
  name: 'snooker',
  reds: 15,
  won: true,
  breaks: [],
  clearances: 0,
  totals: 0,
  whitewashes: 0,
  careerWins: 1,
  ...o,
});

describe('career feats', () => {
  it('writes for every new ten in snooker, and for a new best in between', () => {
    let f = newFeats();
    const r1 = recordFeats(f, m({ breaks: [8, 23] }));
    expect(r1.feats.best.snooker).toBe(23);
    expect(r1.news.map((n) => n.id)).toContain('break-snooker-20');
    f = r1.feats;
    const r2 = recordFeats(f, m({ breaks: [27] }));
    expect(r2.news.map((n) => n.id)).toContain('best-snooker-27');
    expect(r2.lines.join(' ')).toMatch(/27 break/);
    // Lower than the best: nothing.
    expect(recordFeats(r2.feats, m({ breaks: [12] })).news.filter((n) => /break|best/.test(n.id))).toEqual(
      [],
    );
  });

  it('knows a six-reds maximum is 75, even with a bigger best from full frames', () => {
    const best = recordFeats(newFeats(), m({ breaks: [120] })).feats;
    const r = recordFeats(best, m({ breaks: [75], reds: 6, name: 'six-reds' }));
    expect(r.news.find((n) => n.subject === 'A six-reds maximum!')?.body).toMatch(/^Seventy-five/);
    expect(
      recordFeats(newFeats(), m({ breaks: [74], reds: 6 })).news.some((n) => /maximum/.test(n.subject)),
    ).toBe(false);
    expect(maxBreak(15)).toBe(147);
  });

  it('counts 50s and 100s, and writes on a maximum', () => {
    const r = recordFeats(newFeats(), m({ breaks: [55, 104, 147] }));
    expect(r.feats.fifties.snooker).toBe(3);
    expect(r.feats.centuries.snooker).toBe(2);
    expect(r.news.some((n) => n.subject === 'A maximum!')).toBe(true);
  });

  it('congratulates the first run-out in each game, then 5, 10 and 25', () => {
    let f = newFeats();
    const first = recordFeats(f, m({ game: 'nine-ball', name: 'nine-ball', clearances: 1 }));
    expect(first.news.map((n) => n.id)).toContain('clear-nine-ball-1');
    f = first.feats;
    for (let i = 0; i < 3; i++) f = recordFeats(f, m({ game: 'nine-ball', clearances: 1 })).feats;
    const fifth = recordFeats(f, m({ game: 'nine-ball', name: 'nine-ball', clearances: 1 }));
    expect(fifth.news.map((n) => n.id)).toContain('clear-nine-ball-5');
    // Another game starts its own count.
    expect(recordFeats(fifth.feats, m({ game: 'ten-ball', clearances: 1 })).news.map((n) => n.id)).toContain(
      'clear-ten-ball-1',
    );
  });

  it('notices whitewashes and winning runs', () => {
    let f = newFeats();
    const ww = recordFeats(f, m({ whitewashes: 1 }));
    expect(ww.feats.whitewashes).toBe(1);
    expect(ww.news.map((n) => n.id)).toContain('whitewash-1');
    expect(ww.lines.join(' ')).toMatch(/whitewash frame: they never scored a point/);
    const pool = recordFeats(ww.feats, m({ game: 'nine-ball', whitewashes: 4 }));
    expect(pool.feats.whitewashes).toBe(5);
    expect(pool.news.map((n) => n.id)).toContain('whitewash-5');
    expect(pool.lines.join(' ')).toMatch(/4 racks where they never potted a ball/);
    for (let i = 1; i <= 9; i++) f = recordFeats(f, m({ careerWins: i })).feats;
    const tenth = recordFeats(f, m({ careerWins: 10 }));
    expect(tenth.feats.streak).toBe(10);
    expect(tenth.news.some((n) => n.subject === '10 wins in a row')).toBe(true);
    expect(tenth.news.some((n) => n.id === 'wins-10')).toBe(true);
    const lost = recordFeats(tenth.feats, m({ won: false }));
    expect(lost.feats.streak).toBe(0);
    expect(lost.feats.bestStreak).toBe(10);
  });
});
