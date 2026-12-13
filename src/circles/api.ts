/** Private circles: the SQL functions in supabase/sql/circles.sql. Everything here needs sign-in. */
import { supabase } from '../auth/supabase';

export const NAME_MAX = 24;
export const PERSON_MAX = 20;
/** From this many people a number can't say who is up (the server holds it back below that). */
export const COUNTED_FROM = 3;

/** One time for everyone: so long before each person's own Fajr, or the same clock time. */
export type CircleAlarm = { version: number } & ({ kind: 'fajr'; minutes: number } | { kind: 'fixed'; time: string });

export type Circle = {
  id: string;
  name: string;
  /** Made by this user. */
  mine: boolean;
  /** False while its maker hasn't let this user in yet. */
  approved: boolean;
  members: number;
  /** Requests to join (its maker only). */
  waiting: number;
  /** How many are up tonight; null when there are too few people to say. */
  up: number | null;
  /** Someone else is up. */
  someoneUp: boolean;
  alarm: CircleAlarm | null;
  /** This user's answer to the circle's alarm. */
  choice: 'circle' | 'own' | null;
  /** How many wake with the circle, and how many of their phones have set the current time. */
  waking: number;
  ready: number;
  mayWake: boolean;
  hidden: boolean;
};

export type Person = { id: string; name: string; owner: boolean; approved: boolean; me: boolean };

type Row = Record<string, unknown>;

export function toCircle(r: Row): Circle {
  const version = Number(r.alarm_version);
  return {
    id: String(r.id),
    name: String(r.name),
    mine: !!r.is_owner,
    approved: !!r.approved,
    members: Number(r.members),
    waiting: Number(r.waiting),
    up: r.up === null || r.up === undefined ? null : Number(r.up),
    someoneUp: !!r.someone_up,
    alarm:
      r.alarm_kind === 'fajr'
        ? { version, kind: 'fajr', minutes: Number(r.alarm_minutes) }
        : r.alarm_kind === 'fixed'
          ? { version, kind: 'fixed', time: String(r.alarm_time) }
          : null,
    choice: r.alarm_choice === 'circle' || r.alarm_choice === 'own' ? r.alarm_choice : null,
    waking: Number(r.waking),
    ready: Number(r.ready),
    mayWake: !!r.may_wake,
    hidden: !!r.hidden,
  };
}

async function call<T = unknown>(fn: string, args?: Row): Promise<T> {
  if (!supabase) throw new Error('Circles aren’t set up in this build');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export const fetchCircles = async () => (await call<Row[]>('my_circles')).map(toCircle);
export const fetchPeople = async (circle: string) =>
  (await call<Row[]>('circle_people', { p_circle: circle })).map(
    (r): Person => ({ id: String(r.id), name: String(r.display_name), owner: !!r.is_owner, approved: !!r.approved, me: !!r.is_me }),
  );

export const makeCircle = (name: string, person: string) => call<string>('make_circle', { p_name: name, p_display_name: person });
export const renameCircle = (circle: string, name: string) => call('rename_circle', { p_circle: circle, p_name: name });
/** The circle's code; `renew` cancels it and makes another (its maker only). */
export const fetchInvite = async (circle: string, { renew = false } = {}) => {
  const [r] = await call<{ code: string; expires_at: string }[]>(renew ? 'renew_circle_invite' : 'circle_invite', { p_circle: circle });
  return { code: r.code, expiresAt: new Date(r.expires_at) };
};
/** The circle a code is for; null when the code doesn't work (any more). */
export const lookUpInvite = async (code: string) => {
  const [r] = await call<Row[]>('look_up_invite', { p_code: code });
  return r ? { id: String(r.circle), name: String(r.name), members: Number(r.members), already: !!r.already } : null;
};
export const joinCircle = (code: string, person: string) => call<boolean>('join_circle', { p_code: code, p_display_name: person });
export const answerRequest = (person: string, yes: boolean) => call('answer_request', { p_member: person, p_yes: yes });
export const removePerson = (person: string) => call('remove_member', { p_member: person });
export const leaveCircle = (circle: string) => call('leave_circle', { p_circle: circle });
export const reportCircle = (circle: string, reason: string) => call('report_circle', { p_circle: circle, p_reason: reason });

export const setCircleAlarm = (circle: string, a: { kind: 'fajr'; minutes: number } | { kind: 'fixed'; time: string } | null) =>
  call('set_circle_alarm', { p_circle: circle, p_kind: a?.kind ?? null, p_minutes: a?.kind === 'fajr' ? a.minutes : null, p_time: a?.kind === 'fixed' ? a.time : null });
export const answerCircleAlarm = (circle: string, choice: 'circle' | 'own') => call('answer_circle_alarm', { p_circle: circle, p_choice: choice });
export const circleAlarmReady = (circle: string, version: number) => call('circle_alarm_ready', { p_circle: circle, p_version: version });

export const sayIAmUp = () => call('i_am_up');
export const setMayWake = (circle: string, on: boolean) => call('set_may_wake', { p_circle: circle, p_on: on });
export const hideTonight = (circle: string, on: boolean) => call('hide_tonight', { p_circle: circle, p_on: on });
export const wakeOthers = (circle: string) => call('wake_others', { p_circle: circle });
export const saveDevice = (token: string, wake: { from: number; until: number; fajr: string } | null) =>
  call('save_circle_device', { p_token: token, p_wake_from: wake?.from ?? null, p_wake_until: wake?.until ?? null, p_fajr: wake?.fajr ?? null });
export const forgetDevice = () => call('forget_circle_device');

const REASONS: Record<string, string> = {
  name_empty: 'Type a name first.',
  name_long: 'That name is too long.',
  name_refused: 'Please choose another name.',
  too_many_circles: 'You can be in ten circles at most.',
  circle_full: 'This circle is full: ten people is the most.',
  too_many_tries: 'Too many wrong codes. Try again in an hour.',
};

/** What to tell the user when a call fails. */
export function whatWentWrong(e: unknown): string {
  const m = e && typeof e === 'object' && 'message' in e ? String(e.message) : '';
  return REASONS[m] ?? 'That didn’t work. Check your connection and try again.';
}
