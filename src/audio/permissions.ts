/** What prayer needs to be allowed before it can listen. */
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Ask for the microphone (if not answered yet) and, on Android 13+, for
 * notifications: Android shows one while the microphone is on, and the recorder
 * refuses to start with it if notifications aren't allowed. Prayer works
 * without it, so only a refused microphone is an error. An iPhone needs none
 * (it shows its own microphone light), so it is never asked there.
 */
export async function allowListening(): Promise<{ showNotification: boolean }> {
  const mic = await requestRecordingPermissionsAsync();
  if (!mic.granted) throw new Error('Allow the microphone for Tahajjud Buddy in your phone’s settings, then begin again.');
  if (Platform.OS !== 'android') return { showNotification: false };
  if (Number(Platform.Version) < 33) return { showNotification: true };
  const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return { showNotification: answer === PermissionsAndroid.RESULTS.GRANTED };
}
