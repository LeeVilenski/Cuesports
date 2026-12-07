import { describe, expect, it } from 'vitest';
import { ballWord, onLabel, snookersRequired } from './match-hud';

describe('snookersRequired', () => {
  it('is 0 while the points left cover the deficit', () => {
    expect(snookersRequired([40, 10], 30, ['red1', 'red2'])).toBe(0);
    expect(snookersRequired([10, 40], 35, ['yellow'])).toBe(0);
  });

  it('counts fouls worth 4 while reds are on (or the ball on is worth less)', () => {
    expect(snookersRequired([60, 20], 27, ['yellow'])).toBe(4); // 13 short
    expect(snookersRequired([20, 60], 35, ['red1', 'red2'])).toBe(2); // 5 short, either seat
  });

  it('counts fouls at the value of the ball on once only the high colours are left', () => {
    expect(snookersRequired([50, 30], 13, ['pink'])).toBe(2); // 7 short, 6 a foul
    expect(snookersRequired([50, 35], 7, ['black'])).toBe(2); // 8 short, 7 a foul
  });
});

describe('onLabel', () => {
  it('calls every red "red", even the last one on the table', () => {
    expect(onLabel({ mustNominate: false, targets: ['red3', 'red7'] })).toBe('red');
    expect(onLabel({ mustNominate: false, targets: ['red12'] })).toBe('red');
    expect(onLabel({ mustNominate: false, targets: ['yellow'] })).toBe('yellow');
    expect(onLabel({ mustNominate: true, targets: ['yellow', 'black'] })).toBe('a colour');
  });
  it('ballWord leaves colours and pool balls alone', () => {
    expect(ballWord('red1')).toBe('red');
    expect(ballWord('pink')).toBe('pink');
    expect(ballWord('9')).toBe('9');
  });
});
