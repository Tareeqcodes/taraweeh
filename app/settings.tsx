/**
 * Settings: how long to wait before a hint, whose voice, your nights, then
 * your account (sign out, delete). Light or dark is one icon in the header.
 * Everything else is automatic:
 *  - hint loudness follows the phone's own volume buttons;
 *  - the screen always dims during prayer;
 *  - a session ends by itself after a few minutes of silence;
 *  - "Show me on the map" lives on Together, where it applies.
 * Downloaded audio (and clearing it) sits inside the voice picker.
 */
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { deleteAccount, isAuthConfigured, signInWithGoogle, signOut, useAuth } from '../src/auth/useAuth';
import { audioCacheBytes, clearAudioCache, isSurahAudioCached } from '../src/data/AudioCache';
import { RECITERS, reciterById } from '../src/data/reciters';
import { ayahCountOf } from '../src/data/prefetch';
import { AUDIO_CAP_BYTES } from '../src/data/audioCap';
import { emailUs, openPage, PRIVACY_URL, TERMS_URL } from '../src/links';
import { useSettings } from '../src/store/settings';
import { useTonight } from '../src/store/tonight';
import { Icon, Screen, Sheet, Slider, Txt } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

const PAUSE_MIN = 2;
const PAUSE_MAX = 15;

export default function SettingsScreen() {
  const c = usePalette();
  const st = useSettings();
  const pause = Math.min(PAUSE_MAX, Math.max(PAUSE_MIN, Math.round(st.hintDelayMs / 1000)));
  const voice = reciterById(st.reciter);
  const tonight = useTonight((x) => x.surah) || 67;
  const ready = isSurahAudioCached(st.reciter, tonight, ayahCountOf(tonight));
  const [picking, setPicking] = useState(false);

  return (
    <Screen>
      <View style={{ marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt v="title" style={{ fontFamily: F.extrabold, fontSize: 28, lineHeight: 34, letterSpacing: -0.8 }} accessibilityRole="header">
          Settings
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ThemeButton />
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} style={{ width: 40, height: 40, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={20} color={c.ink} />
          </Pressable>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}>
        <Txt v="small" color={c.muted} style={{ marginTop: 30, fontFamily: F.regular, fontSize: 12.5 }}>
          Prayer
        </Txt>

        <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Txt v="body" style={{ fontFamily: F.semibold, fontSize: 16 }}>
            Wait before a hint
          </Txt>
          <Txt v="body" color={c.amber} style={{ fontFamily: F.semibold, fontSize: 16 }} accessibilityLiveRegion="polite">
            {pause} seconds
          </Txt>
        </View>
        <View style={{ marginTop: 12 }}>
          <Slider
            value={pause}
            min={PAUSE_MIN}
            max={PAUSE_MAX}
            step={1}
            onChange={(v) => st.set({ hintDelayMs: v * 1000 })}
            accessibilityLabel="Wait before a hint"
            formatValue={(v) => `${v} seconds`}
          />
        </View>
        <View style={{ marginTop: 6, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 11.5 }}>
            Sooner
          </Txt>
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 11.5 }}>
            Later
          </Txt>
        </View>

        <Row
          title={voice.name}
          subtitle={`Voice · ${ready ? 'ready offline' : 'downloads when you begin'}`}
          onPress={() => setPicking(true)}
          accessibilityLabel={`Voice: ${voice.name}. Change`}
          first
        />
        <Row title="Your nights" subtitle="Past nights and ayahs to revise" onPress={() => router.push('/history')} />

        <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="speaker" size={14} color={c.muted} />
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12.5 }}>
            Hint loudness follows your phone’s volume.
          </Txt>
        </View>

        {isAuthConfigured() && <Account />}

        <View style={{ flex: 1, minHeight: 40 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 22, flexWrap: 'wrap' }}>
          <FooterLink label="Privacy" onPress={() => openPage(PRIVACY_URL)} />
          <FooterLink label="Terms" onPress={() => openPage(TERMS_URL)} />
          <FooterLink label="Contact" onPress={() => emailUs()} />
        </View>
        <Txt v="small" color={c.faint} center style={{ marginTop: 14, fontSize: 11.5 }}>
          Tahajjud Buddy {Constants.expoConfig?.version ?? ''}
        </Txt>
      </ScrollView>

      <VoiceSheet visible={picking} onClose={() => setPicking(false)} />
    </Screen>
  );
}

/**
 * Light or dark in one tap: the icon shows what a tap switches to (a sun in
 * dark mode, a moon in light). Until it's first tapped the app follows the
 * phone; a long press goes back to that.
 */
function ThemeButton() {
  const c = usePalette();
  const dark = c.scheme === 'dark';
  const set = useSettings((x) => x.set);
  return (
    <Pressable
      onPress={() => set({ appearance: dark ? 'light' : 'dark' })}
      onLongPress={() => {
        set({ appearance: 'system' });
        void Haptics.selectionAsync();
      }}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      accessibilityHint="Long-press to follow your phone's setting"
      hitSlop={6}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={dark ? 'sun' : 'moonOutline'} size={20} color={c.ink} />
    </Pressable>
  );
}

/** Who you are, sign out and delete; or a quiet invitation to sign in (only Together needs it). */
function Account() {
  const c = usePalette();
  const signedIn = useAuth((x) => x.profile !== null);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    const ok = await deleteAccount();
    setDeleting(false);
    if (ok) Alert.alert('Account deleted', 'Your name, email and photo are gone from Tahajjud Buddy. Your nights are still on this phone.');
    else Alert.alert('Couldn’t delete your account', 'Check your connection and try again. If it keeps failing, use Contact below and we’ll delete it for you.');
  };
  const confirm = () =>
    Alert.alert(
      'Delete your account?',
      'This deletes your name, email, photo and place on the Together map for good. Your nights and settings stay on this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete account', style: 'destructive', onPress: () => void remove() },
      ],
    );

  return (
    <>
      <Txt v="small" color={c.muted} style={{ marginTop: 34, fontFamily: F.regular, fontSize: 12.5 }}>
        Account
      </Txt>
      <Profile />
      {signedIn && (
        <View style={{ marginTop: 18 }}>
          <AccountAction label="Sign out" color={c.ink} disabled={deleting} onPress={() => void signOut()} />
          <AccountAction label={deleting ? 'Deleting…' : 'Delete account'} color={c.scheme === 'dark' ? c.coral : '#B8411A'} disabled={deleting} onPress={confirm} />
        </View>
      )}
    </>
  );
}

function AccountAction({ label, color, disabled, onPress }: { label: string; color: string; disabled?: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => ({ height: 50, justifyContent: 'center', borderTopWidth: 1, borderColor: c.divider, opacity: pressed || disabled ? 0.6 : 1 })}
    >
      <Txt v="body" color={color} style={{ fontFamily: F.semibold, fontSize: 16 }}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** You, as Google knows you, or "Sign in with Google". */
function Profile() {
  const c = usePalette();
  const { profile, busy, error } = useAuth();
  const [photoFailed, setPhotoFailed] = useState(false);
  const initials = (profile?.name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  const avatar = (
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {profile?.avatarUrl && !photoFailed ? (
        <Image source={{ uri: profile.avatarUrl }} onError={() => setPhotoFailed(true)} style={{ width: 48, height: 48 }} accessibilityIgnoresInvertColors />
      ) : profile ? (
        <Txt v="label" style={{ fontFamily: F.bold, fontSize: 15 }}>
          {initials || '·'}
        </Txt>
      ) : (
        <Icon name="globe" size={20} color={c.text2} />
      )}
    </View>
  );
  if (profile) {
    return (
      <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }} accessible accessibilityLabel={`${profile.name}, signed in with Google`}>
        {avatar}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="body" numberOfLines={1} style={{ fontFamily: F.semibold, fontSize: 16 }}>
            {profile.name}
          </Txt>
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12.5 }}>
            Signed in with Google
          </Txt>
        </View>
      </View>
    );
  }
  return (
    <>
      <Pressable
        onPress={() => void signInWithGoogle()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Sign in with Google"
        accessibilityHint="Only needed for Together"
        style={({ pressed }) => ({ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed || busy ? 0.7 : 1 })}
      >
        {avatar}
        <View style={{ flex: 1 }}>
          <Txt v="body" style={{ fontFamily: F.semibold, fontSize: 16 }}>
            {busy ? 'Signing in…' : 'Sign in with Google'}
          </Txt>
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12.5 }}>
            Only for Together
          </Txt>
        </View>
        <Icon name="chevronRight" size={15} color={c.faint} />
      </Pressable>
      {error ? (
        <Txt v="small" color={c.coral} style={{ marginTop: 8 }} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : null}
    </>
  );
}

function Row({
  title,
  subtitle,
  onPress,
  first,
  accessibilityLabel,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
  first?: boolean;
  accessibilityLabel?: string;
}) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}. ${subtitle}`}
      style={({ pressed }) => ({
        marginTop: first ? 22 : 0,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: first ? 1 : 0,
        borderBottomWidth: 1,
        borderColor: c.divider,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="body" numberOfLines={1} style={{ fontFamily: F.semibold, fontSize: 16 }}>
          {title}
        </Txt>
        <Txt v="small" color={c.muted} style={{ marginTop: 2, fontFamily: F.regular, fontSize: 12.5 }}>
          {subtitle}
        </Txt>
      </View>
      <Icon name="chevronRight" size={15} color={c.muted} />
    </Pressable>
  );
}

function FooterLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8}>
      <Txt v="label" color={c.text2} style={{ fontFamily: F.medium, fontSize: 14 }}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Whose voice, plus the downloaded audio (and clearing it). */
function VoiceSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = usePalette();
  const st = useSettings();
  const [bytes, setBytes] = useState(() => {
    try {
      return audioCacheBytes();
    } catch {
      return 0;
    }
  });
  const clear = () =>
    Alert.alert('Clear downloaded audio?', 'Hint audio downloads again the next time you begin a prayer. You’ll need the internet then.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          try {
            clearAudioCache();
          } finally {
            setBytes(0);
          }
        },
      },
    ]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Voice">
      <View accessibilityRole="radiogroup">
        {RECITERS.map((r, i) => {
          const on = st.reciter === r.id;
          return (
            <Pressable
              key={r.id}
              onPress={() => {
                st.set({ reciter: r.id });
                onClose();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={r.name}
              style={({ pressed }) => ({
                height: 52,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: c.divider,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Txt v="body" style={{ fontFamily: on ? F.semibold : F.regular }}>
                {r.name}
              </Txt>
              {on && <Icon name="check" size={18} color={c.ink} />}
            </Pressable>
          );
        })}
      </View>
      <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12.5 }}>
          Downloaded audio · {bytes > 0 ? `${formatBytes(bytes)} of ${formatBytes(AUDIO_CAP_BYTES)}` : 'none'}
        </Txt>
        {bytes > 0 && (
          <Pressable onPress={clear} accessibilityRole="button" accessibilityLabel="Clear downloaded audio" hitSlop={8}>
            <Txt v="small" color={c.text2} style={{ fontFamily: F.semibold, fontSize: 12.5 }}>
              Clear
            </Txt>
          </Pressable>
        )}
      </View>
    </Sheet>
  );
}

function formatBytes(n: number) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`;
  return `${Math.max(1, Math.round(n / 1e3))} KB`;
}
