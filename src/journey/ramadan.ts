/**
 * Which night of Ramadan it is. The dates are the Umm al-Qura calendar's, but
 * only as a suggestion: countries sight the moon differently, so the user says
 * when their first fast is. Nights are counted the Islamic way, the night
 * before its day: night 1 is the evening before the first fast.
 * Nights and days are running numbers (see nightOfTime); the night before day
 * D is D - 1. Plain functions, no React.
 */

const day = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / 86400000);

/** First fast by the Umm al-Qura calendar. */
const EXPECTED: Record<number, number> = {
  1448: day(2027, 2, 8),
  1449: day(2028, 1, 28),
  1450: day(2029, 1, 16),
  1451: day(2030, 1, 5),
  1452: day(2030, 12, 26),
  1453: day(2031, 12, 16),
  1454: day(2032, 12, 4),
  1455: day(2033, 11, 23),
  1456: day(2034, 11, 12),
  1457: day(2035, 11, 1),
  1458: day(2036, 10, 21),
};
/** Countries whose own sighting usually begins Ramadan a day later. */
const USUALLY_NEXT_DAY = new Set(['PK', 'IN', 'BD']);

/** What the user told us about one Ramadan. `nights` once they said when Eid is. */
export type Answer = { firstFast: number; nights?: 29 | 30 };
export type Answers = Record<number, Answer>;

/** The Ramadan this night falls in, as the user confirmed it; null outside it. */
export function ramadanNight(night: number, answers: Answers): { year: number; n: number; nights: 29 | 30 | null } | null {
  for (const [year, a] of Object.entries(answers)) {
    const n = night - (a.firstFast - 1) + 1;
    if (n >= 1 && n <= (a.nights ?? 30)) return { year: Number(year), n, nights: a.nights ?? null };
  }
  return null;
}

/**
 * Time to ask "When is your first fast?": from the evening before the expected
 * day, for a few nights, until answered. The likelier day comes first.
 */
export function askFirstFast(night: number, answers: Answers, country: string | null): { year: number; days: [number, number] } | null {
  for (const [y, expected] of Object.entries(EXPECTED)) {
    const year = Number(y);
    if (answers[year] || night < expected - 1 || night > expected + 1) continue;
    const likely = USUALLY_NEXT_DAY.has(country ?? '') ? expected + 1 : expected;
    return { year, days: likely === expected ? [expected, expected + 1] : [expected + 1, expected] };
  }
  return null;
}

/** Ramadan can be 29 nights: on the thirtieth evening, ask whether tomorrow is Eid. */
export const askEid = (r: ReturnType<typeof ramadanNight>): boolean => r !== null && r.n === 30 && r.nights === null;

/** The odd nights of the last ten, when Laylat al-Qadr is sought. */
export const isOddLastTen = (n: number): boolean => n >= 21 && n % 2 === 1;
