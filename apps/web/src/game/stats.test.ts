import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH } from './match';
import type { MatchRecord, ShotRecord } from './record';
import { clearances, knownPlayers, percent, playerStats, visitTotals, whitewashes } from './stats';

const shot = (player: number, o: Partial<ShotRecord> = {}): ShotRecord => ({
  player,
  before: [
    ['cue', 0, 0],
    ['1', 0.3, 0],
  ],
  shot: { ball: 'cue', aim: 0, elevation: 0, tip: { a: 0, b: 0 }, speed: 2 },
  decl: {},
  firstHit: '1',
  potted: [],
  fouls: [],
  scored: 0,
  isBreak: false,
  ...o,
});
const pot = (player: number, o: Partial<ShotRecord> = {}) => shot(player, { potted: ['1'], scored: 1, ...o });

const match = (o: Partial<MatchRecord>): MatchRecord => ({
  id: 'm',
  date: 0,
  config: { ...DEFAULT_MATCH, players: ['Ann', 'Bo'] },
  cloth: 'medium',
  specs: {},
  racks: [],
  score: [0, 0],
  winner: null,
  ...o,
});

describe('playerStats', () => {
  it('counts pots, fouls, safeties, racks and the match', () => {
    const m = match({
      winner: 0,
      racks: [
        {
          breaker: 0,
          winner: 0,
          reason: '9 potted',
          shots: [
            shot(0, { isBreak: true }),
            shot(1), // safety by Bo...
            shot(0, { fouls: ['no-rail'] }), // ...which works: Ann fouls.
            pot(1),
            shot(1), // safety by Bo, answered with a pot.
            pot(0),
            pot(0),
          ],
        },
      ],
    });
    const ann = playerStats([m], { player: 'ann' });
    expect(ann).toMatchObject({ matches: 1, matchesWon: 1, racks: 1, racksWon: 1, shots: 4, fouls: 1 });
    // Ann won it from two balls after Bo had potted one: finishing the rack, not a run-out.
    expect(ann).toMatchObject({ potAttempts: 3, pots: 2, highestBreak: 2, runOuts: 0, breakAndRuns: 0 });
    const bo = playerStats([m], { player: 'Bo' });
    expect(bo).toMatchObject({ safeties: 2, safetiesWon: 1, highestBreak: 1, matchesWon: 0 });
  });

  it('spots a break-and-run and long pots', () => {
    const long = pot(0, {
      before: [
        ['cue', -1, 0],
        ['1', 0.4, 0],
      ],
    });
    const m = match({
      racks: [{ breaker: 0, winner: 0, reason: '', shots: [pot(0, { isBreak: true }), long, pot(0)] }],
    });
    const s = playerStats([m], { player: 'Ann' });
    expect(s).toMatchObject({ breakAndRuns: 1, runOuts: 0, longAttempts: 1, longPots: 1, potAttempts: 2 });
    // The match isn't finished, so it isn't counted as played.
    expect(s.matches).toBe(0);
  });

  it('starts a new run when the shot is passed back (pool)', () => {
    // Ann runs three, pots one uncalled (no part of a run: it scores nothing), Bo passes it back,
    // and Ann runs four more. Her best run is four, not eight.
    const shots = [
      pot(0, { isBreak: true }),
      pot(0),
      pot(0),
      shot(0, { potted: ['5'] }),
      ...Array.from({ length: 4 }, () => pot(0)),
    ];
    const m = match({
      config: { ...DEFAULT_MATCH, game: 'ten-ball', players: ['Ann', 'Bo'] },
      racks: [{ breaker: 0, winner: null, reason: '', shots }],
    });
    expect(playerStats([m], { player: 'Ann' }).highestBreak).toBe(4);
  });

  it('counts snooker centuries and filters by game', () => {
    const shots = Array.from({ length: 15 }, () => pot(0, { scored: 8 }));
    const m = match({
      config: { ...DEFAULT_MATCH, game: 'snooker', players: ['Ann', 'Bo'] },
      racks: [{ breaker: 0, winner: null, reason: '', shots }],
    });
    expect(playerStats([m], { player: 'Ann' })).toMatchObject({ highestBreak: 120, centuries: 1 });
    expect(playerStats([m], { player: 'Ann', game: 'nine-ball' }).shots).toBe(0);
  });

  it('lists human players, most matches first', () => {
    const vsCpu = match({ config: { ...DEFAULT_MATCH, ai: 3, players: ['Bo', 'CPU (Club)'] } });
    expect(knownPlayers([match({}), vsCpu])).toEqual(['Bo', 'Ann']);
    expect(percent(1, 3)).toBe('33%');
    expect(percent(0, 0)).toBe('–');
  });
});

describe('visitWord', () => {
  it('says run for American pool and break elsewhere', async () => {
    const { visitWord } = await import('./games');
    expect(['nine-ball', 'ten-ball', 'eight-ball'].map(visitWord)).toEqual(['run', 'run', 'run']);
    expect(['english', 'snooker'].map(visitWord)).toEqual(['break', 'break']);
  });
});

describe('clearances', () => {
  const balls = (n: number): ShotRecord['before'] => [
    ['cue', 0, 0],
    ...Array.from({ length: n }, (_, i) => [String(i + 1), 0.1 * i, 0.2] as [string, number, number]),
  ];
  it('counts a run-out only from everything left after the break', () => {
    const rack = (shots: ShotRecord[]) => ({ breaker: 1, winner: 0, reason: '', shots });
    const m = match({
      racks: [
        // Bo breaks dry, Ann clears the lot: a run-out.
        rack([shot(1, { isBreak: true }), pot(0), pot(0)]),
        // Bo pots on the break then misses: Ann clears what's left, still a run-out.
        rack([pot(1, { isBreak: true }), pot(0), pot(0)]),
        // Bo pots two after the break, then Ann finishes the rack: not a run-out.
        rack([shot(1, { isBreak: true }), pot(1), pot(1), shot(1), pot(0), pot(0)]),
      ],
    });
    expect(playerStats([m], { player: 'Ann' }).runOuts).toBe(2);
  });

  it('counts a break-and-run and a run-out, but not tapping in the last ball', () => {
    const m = match({
      winner: 0,
      racks: [
        // Break and run: one visit, the whole rack.
        {
          breaker: 0,
          winner: 0,
          reason: '',
          shots: [pot(0, { isBreak: true, before: balls(9) }), pot(0, { before: balls(8) })],
        },
        // A run-out: Bo broke and missed, Ann cleared everything left.
        {
          breaker: 1,
          winner: 0,
          reason: '',
          shots: [
            shot(1, { isBreak: true, before: balls(9) }),
            pot(0, { before: balls(6), potted: ['1', '2', '3', '4', '5', '6'], scored: 6 }),
          ],
        },
        // Only the last ball, after Bo had potted the rest: not a clearance.
        {
          breaker: 1,
          winner: 0,
          reason: '',
          shots: [
            shot(1, { isBreak: true, before: balls(9) }),
            pot(1, { before: balls(2) }),
            shot(1, { before: balls(1) }),
            pot(0, { before: balls(1) }),
          ],
        },
      ],
    });
    expect(clearances(m, 0)).toEqual({ clearances: 2, total: 1 });
    expect(visitTotals(m, 0)).toEqual([2, 6, 1]);
  });

  it('counts a snooker clearance only when it pots the last ball, from a red', () => {
    const snooker = (before: ShotRecord['before'], last: ShotRecord['before']) =>
      match({
        config: { ...DEFAULT_MATCH, game: 'snooker', players: ['Ann', 'Bo'] },
        racks: [
          {
            breaker: 1,
            winner: 0,
            reason: '',
            shots: [
              shot(1, {
                isBreak: true,
                before: [
                  ['cue', 0, 0],
                  ['red1', 0, 0],
                  ['red2', 0, 0],
                  ['black', 0, 0],
                ],
              }),
              pot(0, { before, potted: ['red1'] }),
              pot(0, { before: last, potted: ['black'] }),
            ],
          },
        ],
      });
    const last: ShotRecord['before'] = [
      ['cue', 0, 0],
      ['black', 0, 0],
    ];
    expect(
      clearances(
        snooker(
          [
            ['cue', 0, 0],
            ['red1', 0, 0],
            ['black', 0, 0],
          ],
          last,
        ),
        0,
      ),
    ).toEqual({ clearances: 1, total: 0 });
    // Colours only: no red on, no clearance.
    expect(
      clearances(
        snooker(
          [
            ['cue', 0, 0],
            ['pink', 0, 0],
            ['black', 0, 0],
          ],
          last,
        ),
        0,
      ).clearances,
    ).toBe(0);
  });
});

describe('whitewashes', () => {
  it('counts a pool rack where the opponent never potted, and a frame they ended on nothing', () => {
    const pool = match({
      racks: [
        { breaker: 1, winner: 0, reason: '', shots: [shot(1, { isBreak: true }), pot(0), pot(0)] },
        { breaker: 1, winner: 0, reason: '', shots: [pot(1, { isBreak: true }), shot(1), pot(0)] },
        // A foul pot isn't a pot.
        { breaker: 1, winner: 0, reason: '', shots: [shot(1, { potted: ['1'], fouls: ['x'] }), pot(0)] },
      ],
    });
    expect(whitewashes(pool, 0)).toBe(2);
    const frames = match({
      config: { ...DEFAULT_MATCH, game: 'snooker', players: ['Ann', 'Bo'] },
      racks: [
        { breaker: 0, winner: 0, reason: '', shots: [], points: [72, 0] },
        { breaker: 1, winner: 0, reason: '', shots: [], points: [60, 4] },
        { breaker: 0, winner: 1, reason: '', shots: [], points: [0, 80] },
      ],
    });
    expect(whitewashes(frames, 0)).toBe(1);
    expect(whitewashes(frames, 1)).toBe(1);
  });
});
