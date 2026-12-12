/**
 * Developer preview of every prayer-screen state with sample data, so the
 * design can be checked without reciting. Tap to step through; hold to leave.
 * (Al-Fatiha, the hint countdown and "unsure" all look like Listening now.)
 * Reachable from the Recognition debug screen.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { ControllerStatus } from '../src/engine/PrayerController';
import { Txt } from '../src/ui/components';
import { PrayerView } from '../src/ui/PrayerView';

const base: ControllerStatus = {
  state: 'LISTENING',
  surah: 67,
  ayah: 21,
  ayahCount: 30,
  rakah: 1,
  expectedAyah: 22,
  lastSureAyah: 21,
  fatihaAyah: 0,
  hintingAyah: null,
  countdown: null,
  unsure: false,
  speaking: true,
  lastTranscript: '',
  lastScore: null,
  noiseFloorDb: -60,
  db: -40,
};

const SAMPLES: { name: string; status: ControllerStatus | null; error?: string }[] = [
  { name: 'Preparing', status: null },
  { name: 'Start', status: { ...base, state: 'GET_READY' } },
  { name: 'Listening', status: base },
  { name: 'Hinting', status: { ...base, state: 'HINTING', hintingAyah: 22, ayah: 21 } },
  { name: 'Resting', status: { ...base, state: 'PAUSED', ayah: 24, expectedAyah: 25 } },
  { name: 'Error', status: null, error: 'Microphone access is off.' },
];

export default function PrayerPreview() {
  const [i, setI] = useState(0);
  const sample = SAMPLES[i];
  return (
    <View style={{ flex: 1 }}>
      <PrayerView
        status={sample.status}
        error={sample.error ?? null}
        surah={67}
        onEnd={() => router.back()}
      />
      <Pressable
        onPress={() => setI((x) => (x + 1) % SAMPLES.length)}
        onLongPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={`Preview: ${sample.name}. Tap for the next state, hold to leave.`}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
      >
        <View style={{ position: 'absolute', top: 60, right: 16, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' }}>
          <Txt v="caption" color="#9A93B8">
            {i + 1}/{SAMPLES.length} · {sample.name}
          </Txt>
        </View>
      </Pressable>
    </View>
  );
}
