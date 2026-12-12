/**
 * The hint player shares the phone's one audio session with the microphone.
 * Removing or re-creating a player between hints shuts that session down and
 * the app stops hearing the user.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HintPlayer } from '../src/audio/HintPlayer';

type Status = { didJustFinish?: boolean; playing?: boolean; duration?: number; currentTime?: number; error?: string | null };

const audio = vi.hoisted(() => ({
  created: [] as { options: unknown; calls: string[]; emit: (s: object) => void }[],
}));

vi.mock('expo-audio', () => ({
  setAudioModeAsync: vi.fn(),
  createAudioPlayer: (_source: unknown, options: unknown) => {
    const calls: string[] = [];
    const entry = { options, calls, emit: (_: object) => {} };
    audio.created.push(entry);
    return {
      volume: 1,
      play: () => calls.push('play'),
      pause: () => calls.push('pause'),
      remove: () => calls.push('remove'),
      replace: () => calls.push('replace'),
      addListener: (_name: string, cb: (s: object) => void) => {
        entry.emit = cb;
        return { remove: () => {} };
      },
    };
  },
}));
vi.mock('../src/data/AudioCache', () => ({
  ayahAudioFile: (_r: number, s: number, a: number) => ({ exists: a !== 99, uri: `file:///${s}/${a}.mp3` }),
}));

const finish: Status = { didJustFinish: true };
const settled = async (p: Promise<void>) => (await Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), 0))])) as boolean;

describe('hint player', () => {
  beforeEach(() => {
    audio.created.length = 0;
    vi.useRealTimers();
  });

  it('keeps one player, and the audio session, for every hint of a prayer', async () => {
    const h = new HintPlayer(3, 1);
    for (const ayah of [1, 2, 3]) {
      const playing = h.play(113, ayah);
      expect(await settled(playing)).toBe(false);
      audio.created[0].emit(finish);
      await playing;
    }
    expect(audio.created).toHaveLength(1);
    expect(audio.created[0].options).toEqual({ keepAudioSessionActive: true });
    expect(audio.created[0].calls).toEqual(['play', 'replace', 'play', 'replace', 'play']);
    h.release();
    expect(audio.created[0].calls.slice(-2)).toEqual(['pause', 'remove']);
  });

  it('never leaves the app waiting: missing file, playback error, or no "finished" event', async () => {
    const h = new HintPlayer(3, 1);
    await h.play(113, 99); // no such file
    const broken = h.play(113, 1);
    audio.created[0].emit({ error: 'cannot decode' });
    await broken;

    vi.useFakeTimers();
    const silent = h.play(113, 2);
    let ended = false;
    void silent.then(() => (ended = true));
    // A two-minute ayah is allowed to finish: the limit follows its length.
    audio.created[0].emit({ playing: true, duration: 120, currentTime: 0 });
    await vi.advanceTimersByTimeAsync(119_000);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(ended).toBe(true);
  });

  it('ends a playing hint when prayer ends', async () => {
    const h = new HintPlayer(3, 1);
    const playing = h.play(113, 1);
    h.release();
    expect(await settled(playing)).toBe(true);
  });
});
