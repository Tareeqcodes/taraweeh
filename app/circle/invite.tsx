/** Invite someone: scan beside you, read out the code, or send it. Its maker approves each person. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Share, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fetchInvite, whatWentWrong } from '../../src/circles/api';
import { qrPath } from '../../src/circles/qr';
import { useCircle } from '../../src/circles/store';
import { SITE_URL } from '../../src/links';
import { Button, Txt } from '../../src/ui/components';
import { NightScreen, Problem } from '../../src/ui/Night';
import { F, night } from '../../src/ui/tokens';

const c = night;
const DAY = 86400000;

export default function Invite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const [invite, setInvite] = useState<{ code: string; days: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Asking again: after a failure, or for a new code.
  const [ask, setAsk] = useState({ n: 0, renew: false });

  useEffect(() => {
    let live = true;
    fetchInvite(id, { renew: ask.renew }).then(
      (x) => live && setInvite({ code: x.code, days: Math.max(1, Math.round((x.expiresAt.getTime() - Date.now()) / DAY)) }),
      (e) => live && setProblem(whatWentWrong(e)),
    );
    return () => {
      live = false;
    };
  }, [id, ask]);

  const again = (renew: boolean) => {
    setProblem(null);
    setInvite(null);
    setAsk((x) => ({ n: x.n + 1, renew }));
  };
  const renew = () =>
    Alert.alert('Make a new code?', 'The code you have now stops working at once, for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Make a new code', style: 'destructive', onPress: () => again(true) },
    ]);

  const spaced = invite ? `${invite.code.slice(0, 3)} ${invite.code.slice(3)}` : '';
  const qr = invite ? qrPath(`tahajjud://circle/join?code=${invite.code}`) : null;
  const share = () =>
    Share.share({
      message: `Join my circle “${circle?.name}” on Tahajjud Buddy, so we can wake for tahajjud together.\n\nIn the app: Together → Join with a code → ${spaced}\n\n${SITE_URL}`,
    }).catch(() => {});

  return (
    <NightScreen title={`Invite to ${circle?.name ?? 'your circle'}`}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {invite && qr ? (
          <>
            <View style={{ padding: 18, borderRadius: 26, backgroundColor: c.ink }} accessible accessibilityRole="image" accessibilityLabel="QR code to join this circle">
              <Svg width={196} height={196} viewBox={`0 0 ${qr.size} ${qr.size}`}>
                <Path d={qr.d} fill={c.bg} />
              </Svg>
            </View>
            <Txt v="title" selectable accessibilityLabel={`Code: ${invite.code.split('').join(' ')}`} style={{ marginTop: 28, fontSize: 36, lineHeight: 42, letterSpacing: 4 }}>
              {spaced}
            </Txt>
            <Txt v="small" color={c.muted} center style={{ marginTop: 8, fontFamily: F.regular }}>
              Works for {invite.days} day{invite.days === 1 ? '' : 's'}.{circle?.mine ? ' You approve each person.' : ''}
            </Txt>
          </>
        ) : problem ? (
          <Problem text={problem} onRetry={() => again(false)} />
        ) : (
          <ActivityIndicator color={c.lavender} />
        )}
      </View>
      <Button label="Send the code" disabled={!invite} onPress={() => void share()} />
      {circle?.mine ? <Button label="Make a new code" kind="ghost" disabled={!invite} onPress={renew} style={{ marginTop: 4, marginBottom: 6 }} /> : <View style={{ height: 10 }} />}
    </NightScreen>
  );
}
