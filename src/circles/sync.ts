/**
 * Keeps this phone in step with the user's circles. The circle's alarm is an
 * ordinary alarm on this phone, set hours ahead, so it rings without internet;
 * this fetches changes, sets them, and tells the circle the phone is ready.
 */
import { applyAlarm, alarmIsRinging, type AlarmStatus } from '../alarm/schedule';
import { useAlarm } from '../alarm/store';
import { onSignOut } from '../auth/signOut';
import { useAuth } from '../auth/useAuth';
import { timeZonePlace } from '../prayer/place';
import { useSettings } from '../store/settings';
import { answerCircleAlarm, circleAlarmReady, fetchCircles, sayIAmUp, type Circle } from './api';
import { forgetPhone, savePhone } from './push';
import { useCircles } from './store';
import { alarmTimeHere, countsAsUp } from './time';

const signedIn = () => useAuth.getState().profile !== null;
const placeNow = () => useSettings.getState().place ?? timeZonePlace();

/** It will ring at the new time (perhaps as a notification, on phones that only allow that). */
const isSet = (s: AlarmStatus) => s === 'ok' || s === 'backup' || s === 'needsFullScreen';

let running: Promise<boolean> | null = null;

/** Fetch the circles and bring the alarm up to date. Never throws: false when offline or signed out, with nothing changed. */
export function refreshCircles(): Promise<boolean> {
  if (running) return running;
  const mine = run()
    .catch((e) => {
      console.warn('[circles] refresh failed', e);
      return false;
    })
    .finally(() => {
      running = null;
    });
  running = mine;
  return mine;
}

async function run(): Promise<boolean> {
  if (!signedIn()) return false;
  // Said "my own alarm" while offline: the circle hears it now, before it's asked what it knows.
  const { leaving } = useAlarm.getState();
  if (leaving) {
    await answerCircleAlarm(leaving, 'own').catch((e) => {
      // Gone from the circle: nothing to tell. Anything else (offline): keep it for next time.
      if (e?.message !== 'not in this circle') throw e;
    });
    useAlarm.getState().set({ leaving: null });
  }
  const circles = await fetchCircles();
  useCircles.setState({ circles });
  await followChanges(circles);
  if (circles.some((c) => c.approved)) await savePhone({ ask: false });
  return true;
}

async function followChanges(circles: Circle[]) {
  const { circle: followed } = useAlarm.getState();
  // The one being followed, or (after reinstalling) the one they had said yes to.
  const c = circles.find((x) => (followed ? x.id === followed.id : true) && x.approved && x.alarm && x.choice === 'circle');
  if (!c) {
    if (followed) await backToOwnAlarm();
    return;
  }
  if (await alarmIsRinging()) return; // changing it now would silence it; the next refresh will
  if (followed?.version !== c.alarm!.version || followed.name !== c.name) await followCircle(c, { ask: false });
  else {
    await keepCircleTime();
    if (!followed.told) await tellReady(c.id, c.alarm!.version);
  }
}

/** Wake with this circle: its time becomes this phone's alarm. */
export async function followCircle(c: Circle, { ask }: { ask: boolean }): Promise<AlarmStatus | null> {
  if (!c.alarm) return null;
  const a = useAlarm.getState();
  const t = alarmTimeHere(c.alarm, placeNow());
  if (!t) return null;
  a.set({
    // Their own alarm is kept, and comes back if the circle's goes away.
    own: a.circle ? a.own : { enabled: a.enabled, hour: a.hour, minute: a.minute },
    circle: { id: c.id, name: c.name, told: false, ...c.alarm },
    leaving: null,
    enabled: true,
    ...t,
  });
  // One alarm, not two: the circle they woke with before hears they've moved on.
  if (a.circle && a.circle.id !== c.id) await answerCircleAlarm(a.circle.id, 'own').catch(() => {});
  const status = await applyAlarm({ ask });
  if (isSet(status)) await tellReady(c.id, c.alarm.version);
  return status;
}

async function tellReady(id: string, version: number) {
  await circleAlarmReady(id, version);
  const { circle, set } = useAlarm.getState();
  if (circle?.id === id) set({ circle: { ...circle, told: true } });
}

/** Fajr moves a little every day, and "before Fajr" moves with it. Works offline. */
export async function keepCircleTime() {
  const { circle, hour, minute, set } = useAlarm.getState();
  const t = circle && alarmTimeHere(circle, placeNow());
  if (!t || (t.hour === hour && t.minute === minute) || (await alarmIsRinging())) return;
  set(t);
  await applyAlarm();
}

/** The circle's alarm is gone (turned off, or they left): their own comes back as it was. */
export async function backToOwnAlarm() {
  const { own, set } = useAlarm.getState();
  set({ circle: null, own: null, ...(own ?? { enabled: false }) });
  await applyAlarm();
}

/** They changed the alarm themselves on the Alarm tab: from now on it's their own. */
export function keepMyOwn() {
  const { circle, set } = useAlarm.getState();
  if (!circle) return;
  set({ circle: null, own: null, leaving: circle.id });
  void refreshCircles();
}

/** Awake for tahajjud: counted (never named) in their circles. Quiet, and only in the second half of the night. */
export function iAmUp() {
  if (!signedIn() || !useCircles.getState().circles.some((c) => c.approved) || !countsAsUp(placeNow())) return;
  sayIAmUp().then(refreshCircles, () => {});
}

// Signed out: no circles on this phone, and no alarm or notification from them.
onSignOut(async () => {
  await forgetPhone();
  useCircles.setState({ circles: [], notNow: {}, woke: {} });
  if (useAlarm.getState().circle) await backToOwnAlarm();
});
