/** "Did the alarm just wake them?", worked out from the clock when the phone doesn't say. */
import { describe, expect, it } from 'vitest';
import { justRang } from '../src/alarm/rang';

const at = (h: number, m: number, d = 13) => new Date(2026, 11, d, h, m).getTime();
const alarm = { enabled: true, hour: 4, minute: 30, setAt: at(22, 0, 12), answered: null, snooze: null };

describe('the alarm just rang', () => {
  it('when the app is opened within fifteen minutes of it', () => {
    expect(justRang(alarm, at(4, 30))).toBe(at(4, 30));
    expect(justRang(alarm, at(4, 44))).toBe(at(4, 30));
    expect(justRang(alarm, at(4, 46))).toBeNull();
    expect(justRang(alarm, at(4, 29))).toBeNull();
  });
  it('not again once answered, but again the next night', () => {
    const answered = { ...alarm, answered: at(4, 32) };
    expect(justRang(answered, at(4, 33))).toBeNull();
    expect(justRang(answered, at(4, 31, 14))).toBe(at(4, 30, 14));
  });
  it('not when it was off, or only set after that time', () => {
    expect(justRang({ ...alarm, enabled: false }, at(4, 31))).toBeNull();
    expect(justRang({ ...alarm, setAt: at(4, 31) }, at(4, 32))).toBeNull();
    expect(justRang({ ...alarm, setAt: null }, at(4, 32))).toBeNull();
  });
  it('across midnight', () => {
    const late = { ...alarm, hour: 23, minute: 55, setAt: at(12, 0, 12) };
    expect(justRang(late, at(0, 5))).toBe(at(23, 55, 12));
  });
  it('after "5 more minutes"', () => {
    const snoozed = { ...alarm, answered: at(4, 31), snooze: { id: 'x', at: at(4, 37) } };
    expect(justRang(snoozed, at(4, 33))).toBeNull();
    expect(justRang(snoozed, at(4, 38))).toBe(at(4, 37));
  });
});
