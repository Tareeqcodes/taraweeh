/**
 * What the screen after prayer says: how many nights in a row, and a short
 * line that makes coming back tomorrow feel easy. Plain functions, no React.
 * Never scolds about a missed night: after a gap it welcomes the user back.
 */

const DAY = 24 * 60 * 60 * 1000;
const HALF_DAY = DAY / 2;

/**
 * The night a moment belongs to, as a running number. A night runs from noon
 * to noon, so 23:30 and 04:00 the next morning are the same night.
 */
export function nightOfTime(ts: number): number {
  const d = new Date(ts - HALF_DAY);
  // Counted from the calendar date, so a clock change can't skip or repeat a night.
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}

/** Nights in a row ending with `night` (1 = just this one). */
export function nightsInARow(nights: readonly number[], night: number): number {
  const prayed = new Set(nights);
  let n = 1;
  while (prayed.has(night - n)) n++;
  return n;
}

const LINES = [
  'Small and steady is enough. Even two rak’ahs tomorrow will do.',
  'You stood while the world slept. Rest now, and come back tomorrow.',
  'May Allah accept it from you. Your mat will be waiting tomorrow.',
  'One quiet night at a time. See you before Fajr, in sha Allah.',
];
const AFTER_HINTS = 'The ayahs you paused on will come easier tomorrow. Keep going.';

/** `nights`: every night prayed so far, including `night`, the one just finished. */
export function encouragement(nights: readonly number[], night: number, hinted: boolean): { title: string; line: string } {
  const row = nightsInARow(nights, night);
  if (row > 1) {
    // After hints, every other night speaks to them; otherwise the lines take turns.
    const line = hinted && night % 2 === 0 ? AFTER_HINTS : LINES[night % LINES.length];
    return { title: `${row} nights in a row`, line };
  }
  if (nights.some((n) => n < night)) {
    return { title: 'Good to have you back', line: 'Every night is a new beginning. Come back tomorrow, even for two rak’ahs.' };
  }
  return { title: 'Your first night', line: 'A beautiful beginning. Come back tomorrow, even for two rak’ahs.' };
}
