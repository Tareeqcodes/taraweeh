/**
 * The real tahajjud alarm, through react-native-alarm-scheduler:
 *  - iOS 26+: Apple's AlarmKit. Rings like the Clock app, through silent mode
 *    and Focus, with up to ~29 s of the recitation. "I'm awake" opens the app.
 *  - iOS before 26: no AlarmKit, so notifications with a chime (backup.ts).
 *  - Android: an exact alarm with a foreground service that loops the
 *    recitation and opens our full-screen alarm (app/alarm-ring.tsx) over the
 *    lock screen.
 * Everything degrades quietly: no module in this build, older iOS, or a
 * refused permission all come back as a status the Alarm tab explains.
 */
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { cacheAyahAudio } from '../data/AudioCache';
import { useSettings } from '../store/settings';
import { getAlarmScheduler } from '../ui/optionalNative';
import { BACKUP_ALARM_ID, backupIsRinging, backupPermission, cancelBackup, scheduleBackup, snoozeBackup } from './backup';
import { justRang } from './rang';
import { useAlarm, WAKE_AYAH } from './store';

export type AlarmStatus =
  /** Scheduling works. */
  | 'ok'
  /** iOS older than 26: rings as notifications, which silent mode keeps quiet. */
  | 'backup'
  /** Android 13+: rings, but nothing can show on screen until notifications are allowed. */
  | 'needsNotifications'
  /** Android 14+: rings, but only as a notification until full-screen alarms are allowed. */
  | 'needsFullScreen'
  /** The user hasn't allowed alarms (or exact alarms on Android). */
  | 'denied'
  /** Not asked yet (iOS). */
  | 'notDetermined'
  /** Scheduling failed on this phone. */
  | 'unsupported'
  /** This build doesn't include the alarm module yet: install the new build. */
  | 'needsUpdate';

/** iOS alarm ids must be UUIDs. */
function uuid(): string {
  const h = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) s += '-';
    else if (i === 14) s += '4';
    else if (i === 19) s += h[(Math.random() * 4) | 8];
    else s += h[(Math.random() * 16) | 0];
  }
  return s;
}

type NativePermissions = { status: string; canScheduleExactAlarms: boolean; canUseFullScreenIntent?: boolean; canPostNotifications?: boolean };

/** iOS before 26 reports no alarms at all: use notifications there. */
const needsBackup = (p: NativePermissions) => Platform.OS === 'ios' && p.status === 'unavailable';

async function backupStatus(ask: boolean): Promise<AlarmStatus> {
  const p = await backupPermission({ ask });
  return p === 'granted' ? 'backup' : p;
}

function statusFrom(p: NativePermissions): AlarmStatus {
  if (p.status === 'unavailable') return 'unsupported';
  if (p.status === 'notDetermined') return 'notDetermined';
  if (!p.canScheduleExactAlarms) return 'denied';
  if (Platform.OS === 'android' && p.canPostNotifications === false) return 'needsNotifications';
  if (Platform.OS === 'android' && p.canUseFullScreenIntent === false) return 'needsFullScreen';
  return 'ok';
}

export async function alarmStatus(): Promise<AlarmStatus> {
  const A = getAlarmScheduler();
  if (!A) return 'needsUpdate';
  try {
    const p = await A.getPermissionsAsync();
    return needsBackup(p) ? await backupStatus(false) : statusFrom(p);
  } catch {
    return 'unsupported';
  }
}

export async function requestAlarmPermission(): Promise<AlarmStatus> {
  const A = getAlarmScheduler();
  if (!A) return 'needsUpdate';
  try {
    // Android 13+ shows nothing, not even a full-screen alarm, without this. The library doesn't ask for it.
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    const p = await A.requestPermissionsAsync();
    return needsBackup(p) ? await backupStatus(true) : statusFrom(p);
  } catch {
    return 'unsupported';
  }
}

/** Opens the system screen where the user can allow what's missing. */
export async function openAlarmSettings(status: AlarmStatus) {
  const A = getAlarmScheduler();
  if (!A) return;
  if (status === 'needsNotifications' || (Platform.OS === 'ios' && needsBackup(await A.getPermissionsAsync()))) {
    await Linking.openSettings().catch(() => {});
    return;
  }
  if (status === 'needsFullScreen') await A.openFullScreenIntentSettingsAsync().catch(() => false);
  else await A.openAlarmSettingsAsync().catch(() => false);
}

/**
 * Make the native alarm match the Alarm tab: cancel the old one, then (if on)
 * schedule a nightly alarm at the chosen time. Safe to call any time.
 */
export async function applyAlarm({ ask = false }: { ask?: boolean } = {}): Promise<AlarmStatus> {
  const A = getAlarmScheduler();
  if (!A) return 'needsUpdate';
  const alarm = useAlarm.getState();

  if (alarm.nativeId) {
    await A.cancelAlarmAsync(alarm.nativeId).catch(() => false);
    useAlarm.getState().set({ nativeId: null });
  }
  if (Platform.OS === 'ios') await cancelBackup().catch(() => {});
  if (!alarm.enabled || alarm.hour === null || alarm.minute === null) {
    if (alarm.snooze) {
      await A.cancelAlarmAsync(alarm.snooze.id).catch(() => false);
      useAlarm.getState().set({ snooze: null });
    }
    return alarmStatus();
  }

  const status = ask ? await requestAlarmPermission() : await alarmStatus();
  if (status === 'backup') {
    try {
      await scheduleBackup(alarm.hour, alarm.minute);
      return status;
    } catch (e) {
      if (__DEV__) console.warn('[alarm] backup failed', e);
      return 'unsupported';
    }
  }
  if (status !== 'ok' && status !== 'needsFullScreen' && status !== 'needsNotifications') return status;

  try {
    const { input, reciter } = await alarmInput(alarm.hour, alarm.minute);
    const scheduled = await A.scheduleAlarmAsync({ ...input, weekdays: [1, 2, 3, 4, 5, 6, 7] });
    useAlarm.getState().set({ nativeId: scheduled.id, reciter, setAt: Date.now() });
    return status;
  } catch (e) {
    if (__DEV__) console.warn('[alarm] schedule failed', e);
    return 'unsupported';
  }
}

/** The alarm as the phone needs it: its words, its sound and what its buttons do. */
async function alarmInput(hour: number, minute: number) {
  const { circle, recitation } = useAlarm.getState();
  // The recitation the app suggests, in the user's reciter's voice. Without it: the default alarm sound.
  const reciter = useSettings.getState().reciter;
  const sound = recitation ? await cacheAyahAudio(reciter, WAKE_AYAH.surah, WAKE_AYAH.ayah) : null;
  const alertTitle = circle ? `${circle.name} · Time for tahajjud` : 'Time for tahajjud';
  const input = {
    id: uuid(),
    hour,
    minute,
    title: 'Tahajjud',
    ...(sound ? { soundUri: sound.uri } : {}),
    ios: {
      alertTitle,
      stopButtonTitle: 'I’m awake',
      // "I'm awake" opens the app: the wudu moment, then prayer.
      stopIntentBehavior: 'openApp' as const,
      secondaryButtonBehavior: 'none' as const,
      metadata: { route: 'alarm-ring' },
    },
    android: {
      alertTitle,
      alertBody: 'The night is still. Rise gently.',
      // Our own full-screen alarm over the lock screen; it rings until "I'm awake".
      alertActionMode: 'openAppOnly' as const,
      fullScreenTarget: 'app' as const,
      launchUri: 'tahajjud://alarm-ring',
      maxRingDurationSeconds: 300,
      stopIntentBehavior: 'recordOnly' as const,
    },
  };
  return { input, reciter: sound ? reciter : null };
}

/** A real alarm is ringing right now: re-creating it would silence it. */
export async function alarmIsRinging(): Promise<boolean> {
  return (await getAlarmScheduler()?.getCurrentAlarmContextAsync().catch(() => null))?.state === 'alerting';
}

/**
 * At launch and when the reciter changes: bring the alarm up to date, only if
 * something about it is out of date. A real alarm is left alone otherwise,
 * because re-creating it would silence one that is ringing right now.
 */
export async function refreshAlarm({ launch }: { launch: boolean }): Promise<void> {
  const A = getAlarmScheduler();
  const { enabled, nativeId, recitation, reciter, setAt } = useAlarm.getState();
  if (!A || !enabled) return;
  if ((await alarmStatus()) === 'backup') {
    // The chime is the same for every reciter; launching tops up the coming nights.
    if (launch) await applyAlarm();
    return;
  }
  const ringing = await alarmIsRinging();
  const voiceChanged = recitation && reciter !== useSettings.getState().reciter;
  // (No setAt: scheduled by an earlier version, which didn't note when.)
  if (!ringing && (!nativeId || setAt === null || voiceChanged)) await applyAlarm();
}

/** "I'm awake": stop the ringing (the nightly alarm stays set for tomorrow). */
export async function completeRinging(alarmId: string | null) {
  if (alarmId === BACKUP_ALARM_ID) {
    const { hour, minute } = useAlarm.getState();
    if (hour !== null && minute !== null) await scheduleBackup(hour, minute).catch(() => {});
    return;
  }
  const A = getAlarmScheduler();
  useAlarm.getState().set({ answered: Date.now(), snooze: null });
  if (!A || !alarmId) return;
  await A.completeNativeAlarmAsync(alarmId).catch(() => {});
  await A.clearPendingNativeAlarmHandoffAsync().catch(() => {});
}

/** "5 more minutes": ring again in five minutes. */
export async function snoozeRinging(alarmId: string | null): Promise<boolean> {
  if (alarmId === BACKUP_ALARM_ID) {
    await completeRinging(alarmId);
    return snoozeBackup().then(
      () => true,
      () => false,
    );
  }
  const A = getAlarmScheduler();
  if (!A || !alarmId) return false;
  if (Platform.OS === 'ios') {
    await completeRinging(alarmId);
    // A one-time alarm: AlarmKit rings on the minute, so the sixth one is at least five away.
    const at = new Date(Date.now() + 6 * 60_000);
    at.setSeconds(0, 0);
    try {
      const { input } = await alarmInput(at.getHours(), at.getMinutes());
      const { id } = await A.scheduleAlarmAsync(input);
      useAlarm.getState().set({ snooze: { id, at: at.getTime() } });
      return true;
    } catch {
      return false;
    }
  }
  try {
    const ctx = await A.getCurrentAlarmContextAsync();
    if (!ctx?.occurrenceId) return false;
    await A.resolveAlarmOccurrenceAsync(ctx.occurrenceId, {
      outcome: 'deferred',
      next: { delaySeconds: 5 * 60, relationship: 'deferred' },
      idempotencyKey: `snooze:${ctx.occurrenceId}`,
    });
    await A.completeNativeAlarmAsync(alarmId).catch(() => {});
    await A.clearPendingNativeAlarmHandoffAsync().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * On launch and every return to the foreground: was the app opened by the
 * alarm? Returns the ringing alarm's id, or null.
 */
export async function alarmThatOpenedApp(): Promise<string | null> {
  const A = getAlarmScheduler();
  if (!A) return null;
  try {
    if (Platform.OS === 'ios' && (await backupIsRinging())) return BACKUP_ALARM_ID;
    const handoff = await A.getPendingNativeAlarmHandoffAsync();
    if (handoff?.alarmId) return handoff.alarmId;
    const ctx = await A.getCurrentAlarmContextAsync();
    if (ctx && ctx.state === 'alerting') return ctx.id;
    // On iPhone, "I'm awake" opens the app but doesn't reliably say so (in release
    // builds the alarm library's note about it is never written). The clock does.
    const { nativeId, snooze } = useAlarm.getState();
    return Platform.OS === 'ios' && justRang(useAlarm.getState()) !== null ? (snooze?.id ?? nativeId) : null;
  } catch {
    return null;
  }
}
