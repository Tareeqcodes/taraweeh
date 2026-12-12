/**
 * Asked only when the user wants their country to glow on Together while they
 * pray ("Show me on the map"). Praying never asks.
 */
import { signInWithGoogle, useAuth } from '../auth/useAuth';
import { openPage, PRIVACY_URL, TERMS_URL } from '../links';
import { Button, Sheet, Txt } from './components';
import { F } from './tokens';
import { usePalette } from './useTheme';

export function SignInSheet({ visible, onClose, onSignedIn, why }: { visible: boolean; onClose: () => void; onSignedIn: () => void; why: string }) {
  const c = usePalette();
  const busy = useAuth((s) => s.busy);
  const error = useAuth((s) => s.error);
  const go = async () => {
    if (await signInWithGoogle()) {
      onClose();
      onSignedIn();
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Sign in to join in">
      <Txt v="body" color={c.text2} style={{ fontFamily: F.regular }}>
        {why} Praying, hints and history never need an account.
      </Txt>
      <Button label="Continue with Google" kind="amber" loading={busy} onPress={go} style={{ marginTop: 20 }} />
      {error ? (
        <Txt v="small" color={c.coral} style={{ marginTop: 10 }} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : null}
      <Txt v="small" color={c.muted} center style={{ marginTop: 12 }}>
        Google shares your name, email and photo with us. See our{' '}
        <Txt v="small" color={c.text2} style={{ fontFamily: F.bold }} accessibilityRole="link" onPress={() => openPage(PRIVACY_URL)}>
          Privacy Policy
        </Txt>{' '}
        and{' '}
        <Txt v="small" color={c.text2} style={{ fontFamily: F.bold }} accessibilityRole="link" onPress={() => openPage(TERMS_URL)}>
          Terms
        </Txt>
        .
      </Txt>
      <Button label="Not now" kind="ghost" onPress={onClose} style={{ marginTop: 2 }} />
    </Sheet>
  );
}
