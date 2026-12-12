import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Appearance, AppState } from 'react-native';
import { onBackupArrives } from '../src/alarm/backup';
import { alarmThatOpenedApp, refreshAlarm } from '../src/alarm/schedule';
import { useAlarm } from '../src/alarm/store';
import { refreshPlace } from '../src/prayer/place';
import { startAuth } from '../src/auth/useAuth';
import { useSettings } from '../src/store/settings';
import { FONT_MAP } from '../src/ui/fonts';
import { getSystemUI } from '../src/ui/optionalNative';
import { C } from '../src/ui/theme';
import { night } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

/**
 * Screens not yet redesigned (phases 2–4 of the build plan) still draw the old
 * black theme, so their headers and status bar stay dark until then.
 */
const legacyDark = {
  headerStyle: { backgroundColor: C.bg },
  headerTintColor: C.text,
  contentStyle: { backgroundColor: C.bg },
  statusBarStyle: 'light',
} as const;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);
  const appearance = useSettings((x) => x.appearance);
  const c = usePalette();
  const pathname = usePathname();

  // Read any saved sign-in and follow changes (Together only; prayer never needs it).
  useEffect(() => startAuth(), []);

  // Opened by the tahajjud alarm? Show the full-screen alarm. Checked at launch
  // and on every return to the foreground (the native side records why we opened).
  const onRingScreen = useRef(false);
  useEffect(() => {
    onRingScreen.current = pathname === '/alarm-ring';
  }, [pathname]);
  useEffect(() => {
    const check = async () => {
      const id = await alarmThatOpenedApp();
      if (id && !onRingScreen.current) router.push({ pathname: '/alarm-ring', params: { alarmId: id } });
      return id;
    };
    // First see whether the alarm is ringing, then bring it up to date (saved settings must have loaded).
    const start = async () => {
      if ((await check()) === null) await refreshAlarm({ launch: true });
    };
    const unhydrate = useAlarm.persist.hasHydrated() ? undefined : useAlarm.persist.onFinishHydration(() => void start());
    if (!unhydrate) void start();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void check());
    const stopBackup = onBackupArrives(() => void check());
    return () => {
      unhydrate?.();
      sub.remove();
      stopBackup();
    };
  }, []);

  // Keep Fajr current when the user travels (only if location was already allowed; never prompts here).
  useEffect(() => {
    void refreshPlace({ ask: false });
  }, []);

  // A new reciter means a new voice for the alarm's recitation.
  const reciter = useSettings((x) => x.reciter);
  const firstReciter = useRef(true);
  useEffect(() => {
    if (firstReciter.current) firstReciter.current = false; // launch is handled above
    else void refreshAlarm({ launch: false });
  }, [reciter]);

  // System / Light / Dark: one app-wide override, so useColorScheme() follows it.
  useEffect(() => {
    Appearance.setColorScheme(appearance === 'system' ? 'auto' : appearance);
  }, [appearance]);

  // Window background behind the screens (keyboard, rotation, transitions).
  useEffect(() => {
    void getSystemUI()?.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  // A missing font is not fatal: text falls back to the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.ink,
        headerShadowVisible: false,
        headerBackTitle: 'Back',
        contentStyle: { backgroundColor: c.bg },
        statusBarStyle: c.scheme === 'dark' ? 'light' : 'dark',
        animation: 'fade',
      }}
    >
      {/* Together is always dark, whatever the Appearance setting. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false, ...(pathname === '/together' && { statusBarStyle: 'light' }) }} />
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      <Stack.Screen name="surah" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="history" options={{ headerShown: false }} />
      <Stack.Screen name="revise" options={{ headerShown: false }} />
      {/* The full-screen alarm is always dark and can't be swiped away. */}
      <Stack.Screen
        name="alarm-ring"
        options={{ headerShown: false, gestureEnabled: false, statusBarStyle: 'light', contentStyle: { backgroundColor: night.bg }, animation: 'fade' }}
      />
      {/* Prayer is always dark, whatever the Appearance setting. */}
      <Stack.Screen
        name="prayer"
        options={{ headerShown: false, gestureEnabled: false, statusBarStyle: 'light', contentStyle: { backgroundColor: night.bg } }}
      />
      <Stack.Screen name="night" options={{ headerShown: false }} />
      <Stack.Screen name="summary" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="settings" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="auth-callback" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="debug" options={{ title: 'Recognition debug', ...legacyDark }} />
      <Stack.Screen name="prayer-preview" options={{ headerShown: false, statusBarStyle: 'light', contentStyle: { backgroundColor: night.bg } }} />
    </Stack>
  );
}
