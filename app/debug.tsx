/**
 * Day-1 debug screen: shows recognizer output, score and speaking/silent
 * status live, for the "8 of 10 Al-Mulk ayahs, none wrong" gate.
 */
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { getRecognizer } from '../src/asr';
import type { PositionStream } from '../src/asr/Recognizer';
import { addSampleNights, removeSampleNights } from '../src/store/sampleNights';
import { SilenceDetector, rmsDb } from '../src/audio/SilenceDetector';
import { allowListening } from '../src/audio/permissions';
import { useMicStream } from '../src/audio/useMicStream';
import { C, s } from '../src/ui/theme';

const SR = 16000;
const WINDOW = SR * 6;

type Line = { t: string; text: string; ref: string; score: number | null; ms: number };

export default function Debug() {
  const [loading, setLoading] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [db, setDb] = useState(-120);
  const [floor, setFloor] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const det = useRef(new SilenceDetector());
  const buf = useRef<Float32Array>(new Float32Array(0));
  const busy = useRef(false);
  const lastRun = useRef(0);
  const t0 = useRef(Date.now());
  const wasSpeaking = useRef(false);
  const stream = useRef<PositionStream | null>(null);

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    lastRun.current = Date.now();
    const started = Date.now();
    // Tilawa streams: show where it has placed the reciter, and any prayer phrase it heard.
    if (stream.current) {
      const take = stream.current.take();
      busy.current = false;
      if (!take.place && !take.phrase) return;
      const p = take.place;
      const line: Line = {
        t: ((Date.now() - t0.current) / 1000).toFixed(1),
        text: take.phrase ? `heard: ${take.phrase}` : '',
        ref: p ? `${p.surah}:${p.ayah} · word ${p.word}/${p.wordCount}` : 'phrase',
        score: null,
        ms: 0,
      };
      setLines((l) => [line, ...l].slice(0, 60));
      return;
    }
    try {
      const r = await getRecognizer().recognize(buf.current.slice());
      const line: Line = {
        t: ((Date.now() - t0.current) / 1000).toFixed(1),
        text: getRecognizer().lastTranscript,
        ref: r ? `${r.surah}:${r.ayah}${r.ayahEnd ? `–${r.ayahEnd}` : ''}` : 'no match',
        score: r?.score ?? null,
        ms: Date.now() - started,
      };
      setLines((l) => [line, ...l].slice(0, 60));
    } finally {
      busy.current = false;
    }
  };

  const mic = useMicStream((pcm) => {
    stream.current?.push(pcm, Date.now() - t0.current);
    const next = new Float32Array(Math.min(WINDOW, buf.current.length + pcm.length));
    const keep = next.length - pcm.length;
    next.set(buf.current.subarray(buf.current.length - keep), 0);
    next.set(pcm.subarray(Math.max(0, pcm.length - next.length)), keep);
    buf.current = next;
    const d = rmsDb(pcm);
    const ev = det.current.push(d, (pcm.length / SR) * 1000, Date.now() - t0.current);
    setDb(d);
    setFloor(det.current.noiseFloorDb);
    if (ev?.kind === 'speaking') {
      wasSpeaking.current = true;
      setSpeaking(true);
    }
    if (ev?.kind === 'silent' && wasSpeaking.current) {
      wasSpeaking.current = false;
      setSpeaking(false);
      void run();
    }
    if (det.current.isSpeaking && Date.now() - lastRun.current > (stream.current ? 400 : 1500)) void run();
  });

  const toggle = async () => {
    if (running) {
      await mic.stop();
      stream.current?.close();
      stream.current = null;
      setRunning(false);
      return;
    }
    setLoading('Loading model…');
    try {
      await getRecognizer().load((p) => setLoading(`Downloading model ${Math.round(p * 100)}%`));
      det.current = new SilenceDetector();
      t0.current = Date.now();
      buf.current = new Float32Array(0);
      stream.current = getRecognizer().openStream?.() ?? null;
      await mic.start(await allowListening());
      setRunning(true);
    } catch (e) {
      setLines((l) => [{ t: '-', text: String(e), ref: 'error', score: null, ms: 0 }, ...l]);
    } finally {
      setLoading(null);
    }
  };

  return (
    <View style={[s.screen, { padding: 16, gap: 12 }]}>
      <View style={[s.card, { flexDirection: 'row', justifyContent: 'space-between' }]}>
        <Text style={{ color: speaking ? C.accent : C.dim, fontWeight: '700' }}>{speaking ? 'SPEAKING' : 'silent'}</Text>
        <Text style={s.dim}>
          {db.toFixed(0)} dB · floor {floor === null ? 'calibrating' : floor.toFixed(0)}
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.dim}>Listening engine: {getRecognizer().name}</Text>
      </View>
      <Pressable style={[s.ghost, { paddingVertical: 10 }]} onPress={() => router.push('/prayer-preview')}>
        <Text style={s.ghostText}>Preview prayer screens</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable style={[s.ghost, { flex: 1, paddingVertical: 10 }]} onPress={addSampleNights}>
          <Text style={s.ghostText}>Add sample nights</Text>
        </Pressable>
        <Pressable style={[s.ghost, { flex: 1, paddingVertical: 10 }]} onPress={removeSampleNights}>
          <Text style={s.ghostText}>Remove sample nights</Text>
        </Pressable>
      </View>
      <Pressable style={s.button} onPress={toggle} disabled={!!loading}>
        <Text style={s.buttonText}>{loading ?? (running ? 'Stop' : 'Start listening')}</Text>
      </Pressable>
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        {lines.map((l, i) => (
          <View key={i} style={s.card}>
            <Text style={s.dim}>
              {l.t}s · <Text style={{ color: l.ref === 'no match' ? C.dim : C.accent }}>{l.ref}</Text>
              {l.score !== null ? ` · ${l.score.toFixed(2)}` : ''} · {l.ms} ms
            </Text>
            <Text style={[s.arabic, { fontSize: 18, marginTop: 4 }]}>{l.text || '—'}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
