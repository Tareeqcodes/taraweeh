/**
 * Choosing the wake-up time: hour and minute steppers, plus quick picks
 * measured from tonight's Fajr ("1 hour before Fajr").
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alarmBeforeFajr, clock, type Place } from '../prayer/fajr';
import { ArrowButton, Icon, Sheet, Txt } from './components';
import { F } from './tokens';
import { usePalette } from './useTheme';

const QUICK = [
  { minutes: 60, label: '1 hour before Fajr' },
  { minutes: 90, label: '1½ hours before' },
  { minutes: 120, label: '2 hours before' },
];

export function WakeTimeSheet({
  hour,
  minute,
  place,
  onClose,
  onSave,
}: {
  hour: number;
  minute: number;
  place: Place | null;
  onClose: () => void;
  onSave: (hour: number, minute: number) => void;
}) {
  const c = usePalette();
  const [t, setT] = useState({ hour, minute });
  const shift = (mins: number) =>
    setT((x) => {
      const m = (((x.hour * 60 + x.minute + mins) % 1440) + 1440) % 1440;
      return { hour: Math.floor(m / 60), minute: m % 60 };
    });

  return (
    <Sheet visible onClose={onClose} title="Wake-up time">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 6 }}>
        <Stepper label="hour" onMinus={() => shift(-60)} onPlus={() => shift(60)} />
        <Txt v="title" accessibilityLiveRegion="polite" style={{ fontFamily: F.mono, fontSize: 48, lineHeight: 58, letterSpacing: -1 }}>
          {clock(new Date(2000, 0, 1, t.hour, t.minute))}
        </Txt>
        <Stepper label="minutes" onMinus={() => shift(-5)} onPlus={() => shift(5)} />
      </View>
      <Txt v="small" color={c.muted} center style={{ marginTop: 4 }}>
        Left: hours · Right: 5 minutes
      </Txt>

      {place && (
        <View style={{ marginTop: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {QUICK.map((q) => {
            const s = alarmBeforeFajr(place, q.minutes);
            return (
              <Pressable
                key={q.minutes}
                onPress={() => setT(s)}
                accessibilityRole="button"
                accessibilityLabel={`${q.label}, ${clock(new Date(2000, 0, 1, s.hour, s.minute))}`}
                style={({ pressed }) => ({ paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: c.chip, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
              >
                <Txt v="label" style={{ fontFamily: F.regular }}>
                  {q.label}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      )}

      <ArrowButton label="Set" icon="check" height={56} style={{ marginTop: 22 }} onPress={() => onSave(t.hour, t.minute)} />
    </Sheet>
  );
}

function Stepper({ label, onMinus, onPlus }: { label: string; onMinus: () => void; onPlus: () => void }) {
  const c = usePalette();
  const btn = { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.divider, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={onPlus} accessibilityRole="button" accessibilityLabel={`Later by ${label === 'hour' ? 'one hour' : 'five minutes'}`} style={btn}>
        <View style={{ transform: [{ rotate: '180deg' }] }}>
          <Icon name="chevronDown" size={16} color={c.ink} strokeWidth={2.4} />
        </View>
      </Pressable>
      <Pressable onPress={onMinus} accessibilityRole="button" accessibilityLabel={`Earlier by ${label === 'hour' ? 'one hour' : 'five minutes'}`} style={btn}>
        <Icon name="chevronDown" size={16} color={c.ink} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}
