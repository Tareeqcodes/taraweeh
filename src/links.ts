/** Public pages and contact addresses, from the Tahajjud Buddy website. */
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { night } from './ui/tokens';

export const SITE_URL = 'https://tahajjudbuddy.fun';
export const PRIVACY_URL = `${SITE_URL}/privacy`;
export const TERMS_URL = `${SITE_URL}/terms`;
export const CONTACT_EMAIL = 'hello@tahajjudbuddy.fun';
export const PRIVACY_EMAIL = 'privacy@tahajjudbuddy.fun';

/** Opens a page in the in-app browser (falls back to the system browser). */
export function openPage(url: string) {
  WebBrowser.openBrowserAsync(url, { toolbarColor: night.bg, controlsColor: night.amber, dismissButtonStyle: 'done' }).catch(() =>
    Linking.openURL(url).catch(() => {}),
  );
}

export function emailUs(address = CONTACT_EMAIL) {
  Linking.openURL(`mailto:${address}?subject=${encodeURIComponent('Tahajjud Buddy')}`).catch(() => {});
}
