/**
 * Developer-only sample sessions (debug screen), to check History, Summary and
 * Revise without praying first. Their ids start with "sample-" so they can be
 * removed again without touching real nights.
 */
import type { Session, SessionEvent } from '../types';
import { useSessions } from './sessions';

const PREFIX = 'sample-';

function night(daysAgo: number, hour: number, minutes: number, surah: number, from: number, to: number, hints: number[], rakahs: number): Session {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minutes, 0, 0);
  const startedAt = d.getTime();
  const events: SessionEvent[] = [];
  let t = 0;
  for (let a = from; a <= to; a++) {
    if (hints.includes(a)) events.push({ t: (t += 4000), kind: 'hint', surah, ayah: a });
    events.push({ t: (t += 9000), kind: 'confirmed', surah, ayah: a, coverage: 1 });
  }
  return {
    id: `${PREFIX}${surah}-${daysAgo}`,
    startedAt,
    endedAt: startedAt + (to - from + 1) * 0.9 * 60 * 1000 + 6 * 60 * 1000,
    surah,
    startAyah: from,
    lastConfirmedAyah: to,
    rakahs,
    events,
  };
}

export function addSampleNights() {
  const samples = [
    night(0, 3, 41, 67, 20, 30, [22, 28], 2),
    night(1, 3, 12, 67, 1, 19, [5, 11, 17], 2),
    night(3, 2, 50, 36, 1, 40, [22, 41], 4),
    night(4, 3, 5, 67, 1, 30, [22], 2),
    night(6, 4, 0, 112, 1, 4, [], 2),
  ];
  const { sessions } = useSessions.getState();
  const real = sessions.filter((s) => !s.id.startsWith(PREFIX));
  // Most recent first, like real sessions.
  useSessions.setState({ sessions: [...samples, ...real].sort((a, b) => b.startedAt - a.startedAt).slice(0, 50) });
}

export function removeSampleNights() {
  const { sessions } = useSessions.getState();
  useSessions.setState({ sessions: sessions.filter((s) => !s.id.startsWith(PREFIX)) });
}
