/** Circles: what the server sends, when the shared alarm rings here, and keeping this phone's alarm in step. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAlarm } from '../src/alarm/store';
import { toCircle, whatWentWrong } from '../src/circles/api';
import { qrPath } from '../src/circles/qr';
import { useCircles } from '../src/circles/store';
import { followCircle, keepCircleTime, keepMyOwn, refreshCircles } from '../src/circles/sync';
import { alarmTimeHere, countsAsUp, timeLabel, wakeHours, whenLabel } from '../src/circles/time';
import { whenSigningOut } from '../src/auth/signOut';

const w = vi.hoisted(() => ({
  signedIn: true,
  online: true,
  ringing: false,
  status: 'ok',
  rows: [] as Record<string, unknown>[],
  calls: [] as string[],
  applied: [] as string[],
}));

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
vi.mock('../src/auth/supabase', () => ({
  supabase: {
    rpc: async (fn: string, a: Record<string, unknown> = {}) => {
      if (!w.online) return { data: null, error: new Error('offline') };
      if (fn !== 'my_circles') w.calls.push([fn, ...Object.values(a)].join(' '));
      if (fn === 'answer_circle_alarm') for (const r of w.rows) if (r.id === a.p_circle) r.alarm_choice = a.p_choice;
      return { data: fn === 'my_circles' ? w.rows : null, error: null };
    },
  },
}));
vi.mock('../src/auth/useAuth', () => ({ useAuth: { getState: () => ({ profile: w.signedIn ? { id: 'me' } : null }) } }));
vi.mock('../src/circles/push', () => ({ savePhone: async () => 'refused', forgetPhone: async () => {} }));
vi.mock('../src/prayer/place', () => ({ timeZonePlace: () => ABUJA }));
vi.mock('../src/alarm/schedule', async () => {
  const { useAlarm } = await import('../src/alarm/store');
  return {
    alarmIsRinging: async () => w.ringing,
    applyAlarm: async () => {
      const a = useAlarm.getState();
      w.applied.push(a.enabled ? `${a.hour}:${a.minute}` : 'off');
      return w.status;
    },
  };
});

const ABUJA = { lat: 9.06, lng: 7.49, country: 'NG', source: 'location' as const };
const row = (x: object = {}) => ({
  id: 'c1', name: 'Five Star', is_owner: false, approved: true, members: 6, waiting: 0, up: 2, someone_up: true,
  alarm_kind: 'fixed', alarm_minutes: null, alarm_time: '04:30', alarm_version: 1, alarm_choice: 'circle', waking: 6, ready: 5, may_wake: false, hidden: false, ...x,
});
const own = { enabled: true, hour: 3, minute: 15 };

beforeEach(() => {
  Object.assign(w, { signedIn: true, online: true, ringing: false, status: 'ok', rows: [row()], calls: [], applied: [] });
  useAlarm.setState({ ...own, circle: null, own: null, leaving: null });
  useCircles.setState({ circles: [] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('when the circle’s alarm rings here', () => {
  it('follows each person’s own Fajr, or is one clock time', () => {
    const evening = new Date(2027, 1, 18, 21);
    const here = alarmTimeHere({ kind: 'fajr', minutes: 60 }, ABUJA, evening)!;
    const istanbul = alarmTimeHere({ kind: 'fajr', minutes: 60 }, { lat: 41, lng: 29, country: 'TR', source: 'location' }, evening)!;
    expect(here).not.toEqual(istanbul);
    expect(alarmTimeHere({ kind: 'fixed', time: '04:30' }, null)).toEqual({ hour: 4, minute: 30 });
    expect(alarmTimeHere({ kind: 'fajr', minutes: 60 }, null)).toBeNull();
    expect(timeLabel({ hour: 4, minute: 5 })).toBe('04:05');
  });
  it('says when in plain words', () => {
    expect(whenLabel({ kind: 'fajr', minutes: 60 })).toBe('1 hour before Fajr');
    expect(whenLabel({ kind: 'fajr', minutes: 45 })).toBe('45 minutes before Fajr');
  });
  it('lets a circle wake someone only from their last third until Fajr', () => {
    const h = wakeHours(ABUJA, new Date(2027, 1, 18, 21));
    expect(h.from).toBeLessThan(h.until);
    expect(h.fajr).toMatch(/^\d\d:\d\d$/);
  });
  it('being awake in the evening is not being up for tahajjud', () => {
    const base = new Date(2027, 1, 18, 12);
    const at = (hours: number) => new Date(base.getTime() + hours * 36e5);
    const states = Array.from({ length: 24 }, (_, i) => countsAsUp(ABUJA, at(i)));
    expect(states[0]).toBe(false);
    expect(states.filter(Boolean).length).toBeGreaterThan(4);
    expect(states.filter(Boolean).length).toBeLessThan(8);
  });
});

describe('this phone’s alarm and the circle’s', () => {
  it('follows after a yes, keeps the old alarm aside, and tells the circle it is ready', async () => {
    expect(await followCircle(toCircle(row()), { ask: true })).toBe('ok');
    expect(w.applied).toEqual(['4:30']);
    expect(useAlarm.getState()).toMatchObject({ enabled: true, hour: 4, minute: 30, own, circle: { id: 'c1', name: 'Five Star', told: true } });
    expect(w.calls).toEqual(['circle_alarm_ready c1 1']);
  });
  it('is not called ready when the phone can’t ring', async () => {
    w.status = 'denied';
    await followCircle(toCircle(row()), { ask: true });
    expect(w.calls).toEqual([]);
    expect(useAlarm.getState().circle?.told).toBe(false);
    w.status = 'ok'; // allowed later, in the phone's settings: the next refresh says so
    await refreshCircles();
    expect(w.calls).toEqual(['circle_alarm_ready c1 1']);
  });
  it('changes with the circle, once, and not while it is ringing', async () => {
    await followCircle(toCircle(row()), { ask: true });
    w.rows = [row({ alarm_time: '04:45', alarm_version: 2 })];
    w.ringing = true;
    await refreshCircles();
    expect(w.applied).toEqual(['4:30']);
    w.ringing = false;
    await refreshCircles();
    await refreshCircles();
    expect(w.applied).toEqual(['4:30', '4:45']);
    expect(w.calls).toEqual(['circle_alarm_ready c1 1', 'circle_alarm_ready c1 2']);
  });
  it.each([
    ['the circle turned it off', [row({ alarm_kind: null, alarm_choice: null, alarm_version: 2 })]],
    ['they were taken out of the circle', []],
  ])('their own alarm comes back when %s', async (_why, rows) => {
    await followCircle(toCircle(row()), { ask: true });
    w.rows = rows;
    await refreshCircles();
    expect(useAlarm.getState()).toMatchObject({ ...own, circle: null });
    expect(w.applied.at(-1)).toBe('3:15');
  });
  it('offline changes nothing', async () => {
    await followCircle(toCircle(row()), { ask: true });
    w.online = false;
    expect(await refreshCircles()).toBe(false);
    expect(useAlarm.getState().circle?.id).toBe('c1');
    expect(w.applied).toEqual(['4:30']);
  });
  it('a phone that never said yes is never touched', async () => {
    for (const alarm_choice of [null, 'own']) {
      w.rows = [row({ alarm_choice })];
      await refreshCircles();
    }
    expect(w.applied).toEqual([]);
    expect(useAlarm.getState()).toMatchObject({ ...own, circle: null });
  });
  it('setting their own time leaves the circle’s alarm, even if said offline', async () => {
    await followCircle(toCircle(row()), { ask: true });
    w.online = false;
    keepMyOwn();
    useAlarm.getState().set({ hour: 2, minute: 0 });
    await refreshCircles();
    w.online = true;
    w.calls = [];
    await refreshCircles();
    expect(w.calls).toEqual(['answer_circle_alarm c1 own']);
    await refreshCircles();
    expect(useAlarm.getState()).toMatchObject({ hour: 2, minute: 0, circle: null, leaving: null });
  });
  it('moves with Fajr, offline too', async () => {
    const c = toCircle(row({ alarm_kind: 'fajr', alarm_minutes: 60, alarm_time: null }));
    await followCircle(c, { ask: true });
    const right = { hour: useAlarm.getState().hour, minute: useAlarm.getState().minute };
    await keepCircleTime();
    expect(w.applied).toHaveLength(1);
    useAlarm.setState({ hour: 1, minute: 0 }); // as if set weeks ago
    await keepCircleTime();
    expect(useAlarm.getState()).toMatchObject(right);
    expect(w.applied).toHaveLength(2);
  });
  it('waking with another circle tells the first', async () => {
    w.rows = [row(), row({ id: 'c2', name: 'Hurul Ain', alarm_time: '05:00' })];
    await followCircle(toCircle(w.rows[0]), { ask: true });
    await followCircle(toCircle(w.rows[1]), { ask: true });
    expect(w.calls).toContain('answer_circle_alarm c1 own');
    expect(useAlarm.getState()).toMatchObject({ own, circle: { id: 'c2' }, hour: 5 });
  });
  it('signing out takes the circle’s alarm and the circles off the phone', async () => {
    await followCircle(toCircle(row()), { ask: true });
    useCircles.setState({ circles: [toCircle(row())] });
    await whenSigningOut();
    expect(useAlarm.getState()).toMatchObject({ ...own, circle: null });
    expect(useCircles.getState().circles).toEqual([]);
  });
});

describe('small things', () => {
  it('a pair has no number', () => {
    expect(toCircle(row({ up: null, members: 2 })).up).toBeNull();
    expect(toCircle(row({ alarm_kind: null })).alarm).toBeNull();
  });
  it('says what went wrong without showing the server’s words', () => {
    expect(whatWentWrong(new Error('name_refused'))).toBe('Please choose another name.');
    expect(whatWentWrong(new Error('relation "x" does not exist'))).toMatch(/Check your connection/);
  });
  it('draws a QR code', () => {
    const { d, size } = qrPath('tahajjud://circle/join?code=KMR7TP');
    expect(size).toBeGreaterThanOrEqual(25);
    expect(d.startsWith('M0 0h1v1h-1z')).toBe(true);
  });
});
