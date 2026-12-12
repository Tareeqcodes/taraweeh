import { describe, expect, it } from 'vitest';
import { SilenceDetector, rmsDb } from '../src/audio/SilenceDetector';
import { containsTakbir, normalizeArabic } from '../src/engine/normalize';

describe('normalizeArabic', () => {
  it('strips diacritics and unifies letters', () => {
    expect(normalizeArabic('تَبَارَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ')).toBe('تبارك الذي بيده الملك');
    expect(normalizeArabic('رَحْمَةً')).toBe('رحمه');
    expect(normalizeArabic('إِنَّ أَكْبَرُ آمَنُوا')).toBe('ان اكبر امنوا');
  });
  it('detects takbir', () => {
    expect(containsTakbir('اللَّهُ أَكْبَرُ')).toBe(true);
    expect(containsTakbir('سبحان ربي العظيم')).toBe(false);
  });
});

describe('SilenceDetector', () => {
  it('calibrates, then detects speech start and end', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-60, 100, (t += 100));
    expect(d.noiseFloorDb).toBe(-60);
    // loud for 500 ms -> speaking after 200 ms
    let ev = null;
    for (let i = 0; i < 5; i++) ev = d.push(-30, 100, (t += 100)) ?? ev;
    expect(d.isSpeaking).toBe(true);
    // quiet for 600 ms -> silent after 500 ms
    for (let i = 0; i < 6; i++) ev = d.push(-60, 100, (t += 100)) ?? ev;
    expect(d.isSpeaking).toBe(false);
    expect(ev?.kind).toBe('silent');
    expect(d.silentMs(t)).toBe(600);
  });

  it('does not restart the silence clock for a short noise burst', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-60, 100, (t += 100)); // calibrate; silence from t=2000
    for (let i = 0; i < 20; i++) d.push(-60, 100, (t += 100)); // 2 s of silence
    for (let i = 0; i < 3; i++) d.push(-30, 100, (t += 100)); // 300 ms rustle
    for (let i = 0; i < 6; i++) d.push(-60, 100, (t += 100));
    expect(d.isSpeaking).toBe(false);
    expect(d.silentMs(t)).toBe(t - 2000); // counted from before the rustle
  });

  it('restarts the silence clock after real speech', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-60, 100, (t += 100));
    for (let i = 0; i < 10; i++) d.push(-30, 100, (t += 100)); // 1 s of speech
    for (let i = 0; i < 6; i++) d.push(-60, 100, (t += 100));
    expect(d.silentMs(t)).toBe(600);
  });

  it('hears a soft voice only 8 dB above a quiet room (the old fixed 12 dB missed it)', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-62, 100, (t += 100));
    for (let i = 0; i < 5; i++) d.push(-54, 100, (t += 100)); // whisper-soft recitation
    expect(d.isSpeaking).toBe(true);
  });

  it('adapts to a soft reciter: their pauses still end speech', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-62, 100, (t += 100));
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 20; i++) d.push(-52, 100, (t += 100)); // 2 s soft recitation
      for (let i = 0; i < 8; i++) d.push(-62, 100, (t += 100)); // breath
    }
    expect(d.voiceLevelDb!).toBeGreaterThan(-54);
    expect(d.isSpeaking).toBe(false);
  });

  it('follows the room when a fan comes on, without mistaking it for speech for long', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-60, 100, (t += 100));
    // The fan raises the room by 4 dB: below the start threshold, so the floor drifts up.
    for (let i = 0; i < 300; i++) d.push(-56, 100, (t += 100));
    expect(d.noiseFloorDb!).toBeGreaterThan(-58);
    expect(d.isSpeaking).toBe(false);
  });

  it('restarts the silence clock when the recognizer heard words', () => {
    const d = new SilenceDetector();
    let t = 0;
    for (let i = 0; i < 20; i++) d.push(-60, 100, (t += 100));
    for (let i = 0; i < 30; i++) d.push(-60, 100, (t += 100)); // energy says silent for 3 s
    d.markSpeech(t - 200); // but words ended 200 ms ago
    expect(d.silentMs(t)).toBe(200);
  });

  it('computes RMS in dB', () => {
    expect(rmsDb(new Float32Array(100).fill(1))).toBeCloseTo(0);
    expect(rmsDb(new Float32Array(100).fill(0.01))).toBeCloseTo(-40);
  });
});
