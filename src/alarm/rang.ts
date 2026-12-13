/** Has the alarm just rung? Worked out from the clock. Plain functions, no React. */

/** Opening the app this long after a ring still counts as waking up from it. */
export const STILL_RINGING_MS = 15 * 60 * 1000;

type Rings = {
  enabled: boolean;
  hour: number | null;
  minute: number | null;
  setAt: number | null;
  answered: number | null;
  snooze: { id: string; at: number } | null;
};

/** When it last rang (ms), if that was just now and hasn't been answered; else null. */
export function justRang(a: Rings, now = Date.now()): number | null {
  const rings: number[] = [];
  if (a.snooze) rings.push(a.snooze.at);
  if (a.enabled && a.hour !== null && a.minute !== null && a.setAt !== null) {
    const t = new Date(now);
    t.setHours(a.hour, a.minute, 0, 0);
    if (t.getTime() > now) t.setDate(t.getDate() - 1);
    if (t.getTime() > a.setAt) rings.push(t.getTime());
  }
  const last = Math.max(...rings.filter((t) => t <= now));
  return now - last < STILL_RINGING_MS && last > (a.answered ?? 0) ? last : null;
}
