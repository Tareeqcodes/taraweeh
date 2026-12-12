import { describe, expect, it } from 'vitest';
import { encouragement, nightOfTime, nightsInARow } from '../src/store/encouragement';

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const N = nightOfTime(at(12, 4)); // the night of Fri 11 to Sat 12 Dec

describe('encouragement after prayer', () => {
  it('a night runs across midnight', () => {
    expect(nightOfTime(at(11, 23, 30))).toBe(N);
    expect(nightOfTime(at(12, 4))).toBe(N);
    expect(nightOfTime(at(12, 23))).toBe(N + 1);
  });

  it('counts nights in a row, once per night, and stops at a gap', () => {
    expect(nightsInARow([N], N)).toBe(1);
    expect(nightsInARow([N, N, N - 1, N - 2, N - 4], N)).toBe(3);
    expect(encouragement([N, N - 1, N - 2, N - 3, N - 4], N, false).title).toBe('5 nights in a row');
  });

  it('greets a first night, and welcomes back after a gap', () => {
    expect(encouragement([N], N, false).title).toBe('Your first night');
    expect(encouragement([N, N - 3], N, false).title).toBe('Good to have you back');
  });

  it('has a different line on neighbouring nights, and one for hinted nights', () => {
    const line = (n: number, hinted = false) => encouragement([n, n - 1], n, hinted).line;
    expect(line(N)).not.toBe(line(N + 1));
    const even = N % 2 === 0 ? N : N + 1;
    expect(line(even, true)).toContain('paused on');
    expect(line(even, false)).not.toContain('paused on');
  });
});
