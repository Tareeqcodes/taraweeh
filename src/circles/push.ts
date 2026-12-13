/** Lets a circle reach this phone: permission, the push address, and the hours it may ring in. */
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { useSettings } from '../store/settings';
import { timeZonePlace } from '../prayer/place';
import { getNotifications } from '../ui/optionalNative';
import { forgetDevice, saveDevice } from './api';
import { wakeHours } from './time';

export type PushResult = 'saved' | 'refused' | 'unavailable';

let last = '';

/**
 * Save where to reach this phone. `ask`: show the permission question if it
 * hasn't been answered. Without permission nothing is saved or sent.
 */
export async function savePhone({ ask }: { ask: boolean }): Promise<PushResult> {
  const N = getNotifications();
  if (!N) return 'unavailable';
  try {
    if (Platform.OS === 'android') {
      // Before asking: Android shows the question only once a channel exists.
      await N.setNotificationChannelAsync('circle', { name: 'Circles', importance: N.AndroidImportance.DEFAULT });
      await N.setNotificationChannelAsync('circle-wake', {
        name: 'Woken by your circle',
        importance: N.AndroidImportance.MAX,
        sound: 'tahajjud_chime.wav',
        vibrationPattern: [0, 600, 400, 600, 400, 600],
        lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
      });
    }
    let p = await N.getPermissionsAsync();
    if (!p.granted && ask && p.canAskAgain) p = await N.requestPermissionsAsync();
    if (!p.granted) return 'refused';
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const token = (await N.getExpoPushTokenAsync({ projectId })).data;
    const place = useSettings.getState().place ?? timeZonePlace();
    const wake = place ? wakeHours(place) : null;
    const now = JSON.stringify([token, wake]);
    if (now !== last) await saveDevice(token, wake);
    last = now;
    return 'saved';
  } catch (e) {
    console.warn('[circles] push address not saved', e);
    return 'unavailable';
  }
}

/** On sign-out: this phone stops hearing from circles. */
export async function forgetPhone() {
  last = '';
  await forgetDevice().catch(() => {});
}

/** Calls back with a circle's id when one of its notifications is tapped (also the tap that opened the app). */
export function onCircleNotification(open: (circle: string) => void): () => void {
  const N = getNotifications();
  if (!N) return () => {};
  const handle = (r: import('expo-notifications').NotificationResponse | null) => {
    const circle = r?.notification.request.content.data?.circle;
    if (typeof circle !== 'string') return;
    N.clearLastNotificationResponse();
    open(circle);
  };
  handle(N.getLastNotificationResponse());
  const sub = N.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
