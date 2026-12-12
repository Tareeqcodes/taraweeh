/**
 * Native modules added after the installed development build was made are not
 * in that build yet. Load them through here so the JS keeps running (with a
 * fallback) until the next `eas build` / `npx expo run:*` includes them.
 *
 * Check that the native side exists BEFORE requiring the JS package: in
 * development, Metro reports an error thrown while a module loads straight to
 * the red error screen, so a try/catch around require() does not help.
 */
import { requireOptionalNativeModule } from 'expo';
import { TurboModuleRegistry } from 'react-native';

type SystemUI = typeof import('expo-system-ui');

let systemUI: SystemUI | null | undefined;

/** expo-system-ui, or null if this build does not include it. */
export function getSystemUI(): SystemUI | null {
  if (systemUI === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must not load unless the native module exists
    systemUI = requireOptionalNativeModule('ExpoSystemUI') ? (require('expo-system-ui') as SystemUI) : null;
  }
  return systemUI;
}

let svgAvailable: boolean | undefined;

/** True when react-native-svg's native views are in this build. */
export function hasSvg(): boolean {
  if (svgAvailable === undefined) {
    try {
      svgAvailable = TurboModuleRegistry.get('RNSVGSvgViewModule') != null;
    } catch {
      svgAvailable = false;
    }
  }
  return svgAvailable;
}

type LocationModule = typeof import('expo-location');
let location: LocationModule | null | undefined;

/** expo-location, or null if this build does not include it yet. */
export function getLocation(): LocationModule | null {
  if (location === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must not load unless the native module exists
    location = requireOptionalNativeModule('ExpoLocation') ? (require('expo-location') as LocationModule) : null;
  }
  return location;
}

type AlarmModule = typeof import('react-native-alarm-scheduler').default;
let alarm: AlarmModule | null | undefined;

/** react-native-alarm-scheduler, or null if this build does not include it yet. */
export function getAlarmScheduler(): AlarmModule | null {
  if (alarm === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must not load unless the native module exists
    alarm = requireOptionalNativeModule('AlarmScheduler') ? (require('react-native-alarm-scheduler').default as AlarmModule) : null;
  }
  return alarm;
}

type NotificationsModule = typeof import('expo-notifications');
let notifications: NotificationsModule | null | undefined;

/** expo-notifications, or null if this build does not include it yet. */
export function getNotifications(): NotificationsModule | null {
  if (notifications === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must not load unless the native module exists
    notifications = requireOptionalNativeModule('ExpoNotificationScheduler') ? (require('expo-notifications') as NotificationsModule) : null;
  }
  return notifications;
}
