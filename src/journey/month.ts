/** The month of nights on Journey. Plain functions, no React. */
import { isOddLastTen, ramadanNight, type Answers } from './ramadan';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export type NightCell = {
  /** What the circle says. */
  n: number;
  /** Running number (see nightOfTime). */
  night: number;
  state: 'prayed' | 'missed' | 'tonight' | 'future';
  prayed: boolean;
  /** An odd night of Ramadan's last ten. */
  ring: boolean;
};
export type Month = { title: string; line: string; cells: NightCell[]; ramadan: boolean };

const dateOf = (day: number) => new Date(day * 86400000);

/** "Monday 8 February", for a running day number. */
export function dayLabel(day: number): string {
  const d = dateOf(day);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/**
 * The month `tonight` is in: Ramadan, or else the calendar month. A night
 * belongs to the day it leads into, as it does in Ramadan.
 */
export function monthOf(tonight: number, nights: readonly number[], answers: Answers): Month {
  const r = ramadanNight(tonight, answers);
  const prayed = new Set(nights);
  let n: number;
  let count: number;
  let title: string;
  if (r) {
    n = r.n;
    count = r.nights ?? 30;
    title = 'Ramadan';
  } else {
    const d = dateOf(tonight + 1);
    n = d.getUTCDate();
    count = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    title = MONTHS[d.getUTCMonth()];
  }
  const cells = Array.from({ length: count }, (_, i): NightCell => {
    const night = tonight - n + 1 + i;
    const was = prayed.has(night);
    return {
      n: i + 1,
      night,
      prayed: was,
      state: night === tonight ? 'tonight' : night > tonight ? 'future' : was ? 'prayed' : 'missed',
      ring: r !== null && isOddLastTen(i + 1),
    };
  });
  const total = cells.filter((x) => x.prayed).length;
  return { title, line: `Night ${n} · ${total} night${total === 1 ? '' : 's'} prayed`, cells, ramadan: r !== null };
}
