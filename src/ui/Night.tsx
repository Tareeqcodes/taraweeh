/** Circle screens are always dark, like Together and prayer. */
import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../auth/useAuth';
import { Button, Screen, TitleBar, Txt } from './components';
import { SignInSheet } from './SignInSheet';
import { F, night } from './tokens';
import { PaletteOverride } from './useTheme';

const c = night;

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/together'));

export function NightScreen({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <PaletteOverride value={night}>
      <Screen bg={night.bg}>
        {/* It measures from the top of the safe area, so it's told how far down that is. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={insets.top}>
          <TitleBar title={title} />
          {children}
        </KeyboardAvoidingView>
      </Screen>
    </PaletteOverride>
  );
}

/** Circles need to know who someone is: asks for Google sign-in, and steps back if they'd rather not. */
export function SignInFirst({ why }: { why: string }) {
  const { ready, profile } = useAuth();
  return <SignInSheet visible={ready && !profile} onClose={() => !useAuth.getState().profile && goBack()} onSignedIn={() => {}} why={why} />;
}

/** One line of big typing on a lavender rule, with how much room is left. */
export function NameField({
  label,
  value,
  onChange,
  max,
  placeholder,
  autoFocus,
  big,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  placeholder?: string;
  autoFocus?: boolean;
  big?: boolean;
}) {
  return (
    <View>
      <Txt v="small" color={c.muted}>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={max}
        placeholder={placeholder}
        placeholderTextColor="rgba(244,239,255,0.25)"
        selectionColor={c.lavender}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="done"
        accessibilityLabel={label}
        maxFontSizeMultiplier={1.4}
        style={{
          marginTop: 6,
          paddingVertical: 8,
          borderBottomWidth: 2,
          borderBottomColor: c.lavender,
          color: c.ink,
          fontFamily: big ? F.extrabold : F.semibold,
          fontSize: big ? 32 : 20,
          letterSpacing: big ? -1 : -0.3,
        }}
      />
      <Txt v="small" color={c.muted} style={{ marginTop: 8, fontFamily: F.regular }}>
        {value.length} of {max}
      </Txt>
    </View>
  );
}

/** Shown when something couldn't be loaded or sent. */
export function Problem({ text, onRetry }: { text: string | null; onRetry?: () => void }) {
  if (!text) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ paddingVertical: 10, alignItems: 'center' }}>
      <Txt v="small" color={c.coral} center>
        {text}
      </Txt>
      {onRetry && <Button label="Try again" kind="ghost" onPress={onRetry} />}
    </View>
  );
}

/** Dots for how many are up: amber up, dim not yet. */
export function UpDots({ up, of, size = 18 }: { up: number; of: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: i < up ? c.amber : 'rgba(244,239,255,0.14)' }} />
      ))}
    </View>
  );
}

/** Runs something now and every `ms` while the screen is open. */
export function useEvery(ms: number, f: () => void) {
  useEffect(() => {
    f();
    const t = setInterval(f, ms);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller's function only starts a refresh
  }, [ms]);
}
