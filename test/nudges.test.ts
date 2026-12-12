import { describe, expect, it } from 'vitest';
import { NIGHTS, NUDGES, nudgeTimes } from '../src/alarm/nudges';

const hm = (d: Date) => `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

describe('alarm reminders by notification', () => {
  it('follow the alarm by a minute each, every night', () => {
    const t = nudgeTimes(4, 10, new Date(2026, 11, 12, 22, 0));
    expect(t.slice(0, 5).map(hm)).toEqual(['13 4:11', '13 4:12', '13 4:13', '13 4:14', '14 4:11']);
  });
  it('start from the next night once tonight’s alarm has rung', () => {
    expect(hm(nudgeTimes(4, 10, new Date(2026, 11, 13, 4, 12))[0])).toBe('14 4:11');
  });
  it('roll over midnight', () => {
    expect(nudgeTimes(23, 58, new Date(2026, 11, 12, 20, 0)).slice(0, 3).map(hm)).toEqual(['12 23:59', '13 0:00', '13 0:01']);
  });
  it('stay under iOS’s limit of 64 waiting notifications, with room for snooze', () => {
    expect(NIGHTS * NUDGES + 1 + 3).toBeLessThanOrEqual(64);
  });
});
