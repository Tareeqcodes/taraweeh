/** Times for the notification backup of the alarm (src/alarm/backup.ts). Pure, so it is unit-tested. */
import { nextClockTime } from '../prayer/fajr';

/** Reminders after the first one, a minute apart: a notification sounds once, an alarm keeps going. */
export const NUDGES = 4;
/** Nights planned ahead. iOS keeps at most 64 notifications waiting; this uses 48, plus the nightly one. */
export const NIGHTS = 12;

/** One to four minutes after hour:minute, for each of the next nights. */
export function nudgeTimes(hour: number, minute: number, now = new Date()): Date[] {
  const first = nextClockTime(hour, minute, now);
  const out: Date[] = [];
  for (let night = 0; night < NIGHTS; night++) {
    for (let n = 1; n <= NUDGES; n++) {
      // By calendar day, not 24 h, so a clock change keeps the same wake-up time.
      out.push(new Date(first.getFullYear(), first.getMonth(), first.getDate() + night, hour, minute + n, 0, 0));
    }
  }
  return out;
}
