import { describe, expect, it } from 'vitest';
import {
  callText,
  nameId,
  nameToken,
  numberWords,
  rackEndCalls,
  rackStartCalls,
  shotCalls,
  type Call,
  type ShotCallInfo,
} from './referee';
import { pickVoice, segments } from './referee-voice';

const text = (calls: Call[]) => calls.map(callText);
const players = ['Ana Ruiz', 'Tom Hale'] as const;

const shot = (s: Partial<ShotCallInfo> = {}): ShotCallInfo => ({
  game: 'snooker',
  players,
  shooter: 0,
  shooterFouls: 0,
  fouls: [],
  miss: false,
  scored: 0,
  penalty: 0,
  breakTotal: null,
  turn: { player: 0, ballInHand: 'none' },
  respottedBlack: false,
  reracked: false,
  rackOver: false,
  ...s,
});

describe('numbers', () => {
  it('reads them the British way', () => {
    expect(numberWords(0)).toBe('nil');
    expect(numberWords(7)).toBe('seven');
    expect(numberWords(40)).toBe('forty');
    expect(numberWords(24)).toBe('twenty-four');
    expect(numberWords(100)).toBe('one hundred');
    expect(numberWords(147)).toBe('one hundred and forty-seven');
    expect(numberWords(1003)).toBe('one thousand and three');
    expect(numberWords(1250)).toBe('one thousand two hundred and fifty');
  });
});

describe('names', () => {
  it('make plain file names', () => {
    expect(nameId('Ana Ruiz')).toBe('name-ana-ruiz');
    expect(nameId("Seán O'Brien")).toBe('name-sean-o-brien');
    expect(nameId('  ')).toBe('name-player');
  });

  it('call the computer the computer', () => {
    expect(nameToken('CPU (World-class)')).toEqual({ id: 'name-computer', text: 'The computer' });
    expect(nameToken('CPU Fan').id).toBe('name-cpu-fan');
  });
});

describe('before the break', () => {
  it('names the frame and the breaker', () => {
    expect(text(rackStartCalls({ game: 'snooker', rack: 3, breaker: 'Ana Ruiz', raceTo: 4 }))).toEqual([
      'Frame three',
      'Ana Ruiz to break off',
    ]);
    expect(text(rackStartCalls({ game: 'nine-ball', rack: 1, breaker: 'Tom Hale', raceTo: 5 }))).toEqual([
      'Rack one',
      'Tom Hale to break',
    ]);
    expect(text(rackStartCalls({ game: 'three-cushion', rack: 2, breaker: 'Tom Hale', raceTo: 3 }))).toEqual([
      'Game two',
      'Tom Hale to play first',
    ]);
  });

  it('leaves out the number in a one-frame match', () => {
    expect(text(rackStartCalls({ game: 'snooker', rack: 1, breaker: 'Ana Ruiz', raceTo: 1 }))).toEqual([
      'Ana Ruiz to break off',
    ]);
  });
});

describe('after a shot', () => {
  it('calls the running total of a snooker break', () => {
    expect(text(shotCalls(shot({ scored: 7, breakTotal: 32 })))).toEqual(['thirty-two']);
    expect(shotCalls(shot({ scored: 7, breakTotal: 32 }))[0]![0]!.id).toBe('n-32');
  });

  it("doesn't count pool pots", () => {
    expect(shotCalls(shot({ game: 'nine-ball', scored: 1, breakTotal: null }))).toEqual([]);
    expect(shotCalls(shot({ game: 'straight-pool', scored: 1, breakTotal: 5 }))).toEqual([]);
  });

  it('calls snooker fouls with the points', () => {
    const foul = [{ code: 'scratch' as const, message: '' }];
    expect(text(shotCalls(shot({ fouls: foul, penalty: 4 })))).toEqual(['Foul four']);
    expect(text(shotCalls(shot({ fouls: foul, penalty: 6, miss: true })))).toEqual(['Foul and a miss six']);
    expect(
      text(
        shotCalls(
          shot({
            fouls: foul,
            penalty: 4,
            turn: { player: 1, ballInHand: 'none', freeBall: true },
          }),
        ),
      ),
    ).toEqual(['Foul four', 'Free ball']);
  });

  it('calls pool fouls with the reason and ball in hand', () => {
    expect(
      text(
        shotCalls(
          shot({
            game: 'nine-ball',
            fouls: [{ code: 'scratch', message: '' }],
            turn: { player: 1, ballInHand: 'anywhere' },
          }),
        ),
      ),
    ).toEqual(['Foul Scratch', 'Ball in hand']);
    expect(
      text(
        shotCalls(
          shot({
            game: 'english',
            fouls: [{ code: 'scratch', message: '' }],
            turn: { player: 1, ballInHand: 'behind-head-string', visits: 2 },
          }),
        ),
      ),
    ).toEqual(['Foul In-off', 'Ball in hand', 'Two visits']);
  });

  it('warns a player on two fouls', () => {
    expect(
      text(
        shotCalls(
          shot({
            game: 'ten-ball',
            shooter: 1,
            shooterFouls: 2,
            fouls: [{ code: 'no-rail', message: '' }],
            turn: { player: 0, ballInHand: 'anywhere' },
          }),
        ),
      ),
    ).toEqual(['Foul No rail', 'Ball in hand', 'Tom Hale is on two fouls']);
  });

  it("doesn't give ball in hand when the rack is over", () => {
    expect(
      text(
        shotCalls(
          shot({
            game: 'nine-ball',
            fouls: [
              { code: 'no-contact', message: '' },
              { code: 'three-fouls', message: '' },
            ],
            turn: { player: 1, ballInHand: 'anywhere' },
            rackOver: true,
          }),
        ),
      ),
    ).toEqual(['Foul Three fouls']);
  });

  it('calls a re-spotted black and who plays first', () => {
    expect(
      text(
        shotCalls(
          shot({
            scored: 7,
            breakTotal: 7,
            respottedBlack: true,
            turn: { player: 1, ballInHand: 'in-d' },
          }),
        ),
      ),
    ).toEqual(['seven', 'Re-spotted black', 'Tom Hale to play first']);
  });
});

describe('the end of a frame', () => {
  const end = { game: 'snooker' as const, players, winner: 0, raceTo: 4, matchOver: false };

  it('gives the frame and the score', () => {
    expect(text(rackEndCalls({ ...end, score: [2, 1] }))).toEqual([
      'Frame to Ana Ruiz',
      'Ana Ruiz leads two frames to one',
    ]);
    expect(text(rackEndCalls({ ...end, score: [1, 0] }))).toEqual([
      'Frame to Ana Ruiz',
      'Ana Ruiz leads one frame to nil',
    ]);
    expect(text(rackEndCalls({ ...end, winner: 1, score: [2, 2] }))).toEqual([
      'Frame to Tom Hale',
      'two frames each',
    ]);
    expect(text(rackEndCalls({ ...end, winner: 1, score: [1, 1] }))).toEqual([
      'Frame to Tom Hale',
      'one frame each',
    ]);
    expect(text(rackEndCalls({ ...end, game: 'nine-ball', winner: 1, score: [1, 3] }))).toEqual([
      'Rack to Tom Hale',
      'Tom Hale leads three racks to one',
    ]);
  });

  it('calls the match', () => {
    expect(text(rackEndCalls({ ...end, score: [4, 2], matchOver: true }))).toEqual([
      'Frame and match Ana Ruiz',
    ]);
    expect(text(rackEndCalls({ ...end, game: 'billiards', score: [4, 2], matchOver: true }))).toEqual([
      'Game and match Ana Ruiz',
    ]);
  });

  it('gives no score in a one-frame match', () => {
    expect(text(rackEndCalls({ ...end, raceTo: 1, score: [1, 0] }))).toEqual(['Frame to Ana Ruiz']);
  });
});

describe('playing a call', () => {
  const call: Call = [
    { id: 'frame-to', text: 'Frame to' },
    { id: 'name-ana-ruiz', text: 'Ana Ruiz' },
  ];

  it('plays recorded clips and speaks the rest', () => {
    expect(segments(call, () => true)).toEqual([{ clip: 'frame-to' }, { clip: 'name-ana-ruiz' }]);
    expect(segments(call, (id) => id === 'frame-to')).toEqual([{ clip: 'frame-to' }, { speak: 'Ana Ruiz' }]);
  });

  it('speaks missing clips side by side as one', () => {
    expect(segments([...call, { id: 'leads', text: 'leads' }], () => false)).toEqual([
      { speak: 'Frame to Ana Ruiz leads' },
    ]);
  });

  it('prefers a British voice on the device', () => {
    const v = pickVoice([
      { lang: 'fr-FR', localService: true },
      { lang: 'en-US', localService: true },
      { lang: 'en-GB', localService: false },
      { lang: 'en_GB', localService: true },
    ]);
    expect(v).toEqual({ lang: 'en_GB', localService: true });
    expect(pickVoice([{ lang: 'de-DE', localService: true }])).toBeNull();
  });
});
