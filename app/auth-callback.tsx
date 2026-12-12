/**
 * Google sign-in returns to tahajjud://auth-callback. On iOS the sign-in
 * browser catches that link itself; on Android it also reaches the router,
 * which lands here. The sign-in code is handled in src/auth/useAuth.ts, so this
 * screen only steps straight back to where the user was.
 */
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { usePalette } from '../src/ui/useTheme';

export default function AuthCallback() {
  const c = usePalette();
  useEffect(() => {
    const t = setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/')), 0);
    return () => clearTimeout(t);
  }, []);
  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
