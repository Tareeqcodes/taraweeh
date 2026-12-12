/**
 * The alarm on iPhones older than iOS 26, which have no AlarmKit: local
 * notifications with a soft 28 s chime. One repeats every night for good, and
 * four more follow it a minute apart for the next 12 nights (topped up each
 * time the app opens). Opening the app stops them and shows the same
 * full-screen alarm. Weaker than a real alarm: silent mode keeps them quiet.
 */
import { getNotifications } from '../ui/optionalNative';
import { nudgeTimes } from './nudges';

const PREFIX = 'tahajjud-alarm';
const CHIME = 'tahajjud_chime.wav';
/** The alarm id the ringing screen gets when a notification woke the user. */
export const BACKUP_ALARM_ID = 'backup';
/** A notification older than this is a missed alarm, not a ringing one. */
const STILL_RINGING_MS = 15 * 60 * 1000;

export type BackupPermission = 'granted' | 'notDetermined' | 'denied' | 'needsUpdate';

export async function backupPermission({ ask }: { ask: boolean }): Promise<BackupPermission> {
  const N = getNotifications();
  if (!N) return 'needsUpdate';
  let p = await N.getPermissionsAsync();
  if (!p.granted && ask && p.canAskAgain) p = await N.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
  return p.granted ? 'granted' : p.canAskAgain ? 'notDetermined' : 'denied';
}

const content = () => ({
  title: 'Time for tahajjud',
  body: 'The night is still. Rise gently.',
  sound: CHIME,
  interruptionLevel: 'timeSensitive' as const,
  data: { alarm: true },
});

/** Remove every waiting alarm notification, and any already on the lock screen. */
export async function cancelBackup(): Promise<void> {
  const N = getNotifications();
  if (!N) return;
  const waiting = await N.getAllScheduledNotificationsAsync();
  await Promise.all(waiting.filter((x) => x.identifier.startsWith(PREFIX)).map((x) => N.cancelScheduledNotificationAsync(x.identifier)));
  const shown = await N.getPresentedNotificationsAsync();
  await Promise.all(shown.filter((x) => x.request.identifier.startsWith(PREFIX)).map((x) => N.dismissNotificationAsync(x.request.identifier)));
}

/** Set (or refresh) the nightly notifications. Tonight's remaining reminders go too, if it already rang. */
export async function scheduleBackup(hour: number, minute: number): Promise<void> {
  const N = getNotifications();
  if (!N) return;
  await cancelBackup();
  const T = N.SchedulableTriggerInputTypes;
  await N.scheduleNotificationAsync({
    identifier: `${PREFIX}-nightly`,
    content: content(),
    trigger: { type: T.CALENDAR, hour, minute, repeats: true },
  });
  await Promise.all(
    nudgeTimes(hour, minute).map((date) =>
      N.scheduleNotificationAsync({ identifier: `${PREFIX}-${date.getTime()}`, content: content(), trigger: { type: T.DATE, date } }),
    ),
  );
}

/** "5 more minutes": three reminders, a minute apart, starting in five minutes. */
export async function snoozeBackup(): Promise<void> {
  const N = getNotifications();
  if (!N) return;
  for (const min of [5, 6, 7]) {
    await N.scheduleNotificationAsync({
      identifier: `${PREFIX}-later-${min}`,
      content: content(),
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: min * 60 },
    });
  }
}

/** Did an alarm notification just wake the user (tapped, or still on the lock screen)? Answers yes once. */
export async function backupIsRinging(now = Date.now()): Promise<boolean> {
  const N = getNotifications();
  if (!N) return false;
  const tapped = N.getLastNotificationResponse()?.notification;
  const shown = await N.getPresentedNotificationsAsync();
  const ringing = [tapped, ...shown].some((x) => {
    if (!x?.request.identifier.startsWith(PREFIX)) return false;
    // iOS gives seconds here, Android milliseconds.
    const at = x.date < 1e12 ? x.date * 1000 : x.date;
    return now - at < STILL_RINGING_MS;
  });
  if (tapped?.request.identifier.startsWith(PREFIX)) N.clearLastNotificationResponse();
  return ringing;
}

/** Calls back when an alarm notification arrives while the app is open. */
export function onBackupArrives(cb: () => void): () => void {
  const N = getNotifications();
  if (!N) return () => {};
  const sub = N.addNotificationReceivedListener((x) => x.request.identifier.startsWith(PREFIX) && cb());
  return () => sub.remove();
}
