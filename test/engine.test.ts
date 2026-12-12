/**
 * Engine tests with scripted recognizer output. Day 2 of the build plan adds
 * tests driven by recorded WAV files; these cover the rules themselves.
 */
import { describe, expect, it } from 'vitest';
import { SessionEngine, summarize, type EngineState } from '../src/engine/SessionEngine';
import { wordCoverage, words } from '../src/engine/normalize';
import type { RecognizerResult } from '../src/asr/Recognizer';

// Al-Mulk 1-4 (simple text), enough to drive the engine.
const MULK: Record<number, string> = {
  1: 'تبارك الذي بيده الملك وهو على كل شيء قدير',
  2: 'الذي خلق الموت والحياة ليبلوكم أيكم أحسن عملا وهو العزيز الغفور',
  3: 'الذي خلق سبع سماوات طباقا ما ترى في خلق الرحمن من تفاوت فارجع البصر هل ترى من فطور',
  4: 'ثم ارجع البصر كرتين ينقلب إليك البصر خاسئا وهو حسير',
};
const AYAH_COUNT = 30;

// Al-Inshiqaq 20-22: 21 is an ayah of prostration.
const INSHIQAQ: Record<number, string> = {
  20: 'فما لهم لا يؤمنون',
  21: 'وإذا قرئ عليهم القرآن لا يسجدون',
  22: 'بل الذين كفروا يكذبون',
};

function setup(opts: { startAyah?: number; surah?: number; text?: Record<number, string>; ayahCount?: number } = {}) {
  const text = opts.text ?? MULK;
  const hints: number[] = [];
  const states: EngineState[] = [];
  const engine = new SessionEngine(
    {
      surah: opts.surah ?? 67,
      startAyah: opts.startAyah ?? 1,
      ayahCount: opts.ayahCount ?? AYAH_COUNT,
      ayahWords: (a) => words(text[a] ?? ''),
      coverage: (exp, tr) => wordCoverage(exp, words(tr)),
    },
    {
      playHint: (_s, a) => hints.push(a),
      onStateChange: (s) => states.push(s),
    },
  );
  let t = 0;
  engine.start(t);

  const api = {
    engine,
    hints,
    states,
    get t() {
      return t;
    },
    /** User recites `text` matching surah:ayah, taking `ms`. */
    recite(surah: number, ayah: number, text: string, ms = 3000) {
      engine.onSpeaking(t);
      t += ms;
      const r: RecognizerResult = { surah, ayah, ayahEnd: null, score: 0.95, transcript: text };
      engine.onRecognition(t, r, text, ms);
    },
    /** Unmatched speech (adhkar etc.) */
    say(text: string, ms = 2000) {
      engine.onSpeaking(t);
      t += ms;
      engine.onRecognition(t, null, text, ms);
    },
    /** Silence for `ms`, ticking every 100 ms. */
    silence(ms: number) {
      const start = t;
      while (t - start < ms) {
        t += 100;
        engine.onSilence(t, t - start);
        if (engine.state === 'HINTING') {
          t += 4000; // hint playback
          engine.hintEnded(t);
          return;
        }
      }
    },
  };
  return api;
}

describe('SessionEngine', () => {
  it('stays silent during normal recitation with short pauses', () => {
    const s = setup();
    for (let a = 1; a <= 4; a++) {
      s.recite(67, a, MULK[a]);
      s.silence(1500);
    }
    expect(s.hints).toEqual([]);
    expect(s.engine.position.ayah).toBe(4);
  });

  it('plays the next ayah once when the user blanks after a finished ayah', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.recite(67, 2, MULK[2]);
    s.silence(6000);
    expect(s.hints).toEqual([3]);
  });

  it('plays the next ayah, then the next, while the user stays silent: at most 3 in a row', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.recite(67, 2, MULK[2]);
    s.silence(6000);
    s.silence(6000);
    s.silence(6000);
    expect(s.hints).toEqual([3, 4, 5]);
    // Three in a row, then it waits for the user.
    s.silence(15000);
    expect(s.hints).toEqual([3, 4, 5]);
  });

  it('completes a half-recited ayah, then moves on if the user stays silent (Al-Ikhlas)', () => {
    const IKHLAS: Record<number, string> = {
      1: 'قل هو الله احد',
      2: 'الله الصمد',
      3: 'لم يلد ولم يولد',
      4: 'ولم يكن له كفوا احد',
    };
    const s = setup({ surah: 112, startAyah: 1, ayahCount: 4, text: IKHLAS });
    s.recite(112, 1, 'قل هو', 1200); // "Qul huwa…" then silence
    s.silence(6000);
    expect(s.hints).toEqual([1]); // "Qul huwa Allahu ahad"
    s.silence(6000);
    expect(s.hints).toEqual([1, 2]); // still silent: "Allahu as-samad"
  });

  it('after a run of hints, follows normally again once the user recites', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    s.silence(6000);
    expect(s.hints).toEqual([2, 3]);
    // The user picks up at ayah 2 (an ayah we played) and recites through 3.
    s.recite(67, 2, MULK[2]);
    s.recite(67, 3, MULK[3]);
    s.silence(6000);
    expect(s.hints).toEqual([2, 3, 4]);
  });

  it('never plays past the last ayah', () => {
    const IKHLAS: Record<number, string> = {
      3: 'لم يلد ولم يولد',
      4: 'ولم يكن له كفوا احد',
    };
    const s = setup({ surah: 112, startAyah: 3, ayahCount: 4, text: IKHLAS });
    s.recite(112, 3, IKHLAS[3]);
    s.silence(6000);
    expect(s.hints).toEqual([4]); // the last ayah
    s.silence(6000);
    s.silence(6000);
    expect(s.hints).toEqual([4]); // nothing after it
  });

  it('does not repeat a hint once the user has said something after it', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    expect(s.hints).toEqual([2]);
    s.say('امم', 300); // unrecognised mumble: we no longer know where they are
    s.silence(6000);
    expect(s.hints).toEqual([2]);
  });

  it('keeps hinting through a long recitation with several stalls', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    s.recite(67, 2, MULK[2]);
    s.recite(67, 3, MULK[3]);
    s.silence(6000);
    expect(s.hints).toEqual([2, 4]);
  });

  it('does not pause when one window in the middle of an ayah fails to match', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.say('كرتين ينقلب', 1500); // a window the recogniser could not place
    s.recite(67, 2, MULK[2], 1500); // ...but the last window matched
    s.silence(6000);
    expect(s.engine.state).not.toBe('PAUSED');
    expect(s.hints).toEqual([3]);
  });

  it('allows another hint after the user recites the hinted ayah', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    expect(s.hints).toEqual([2]);
    s.recite(67, 2, MULK[2]);
    s.silence(6000);
    expect(s.hints).toEqual([2, 3]);
  });

  it('replays the same ayah when the user stops partway through it', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.recite(67, 2, 'الذي خلق الموت والحياة', 1500);
    s.silence(6000);
    expect(s.hints).toEqual([2]);
  });

  it('never hints before any position is confirmed', () => {
    const s = setup();
    s.silence(10000);
    expect(s.hints).toEqual([]);
  });

  it('never hints when the position is stale (over 20 s old)', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.say('كلام غير مفهوم', 500); // short unmatched speech, not enough to pause
    s.engine.onSpeaking(s.t);
    // 25 s pass with speech that confirms nothing, then silence.
    for (let i = 0; i < 25; i++) s.engine.onSpeaking(s.t + i * 1000);
    const e = s.engine;
    // advance time directly
    let t = s.t + 25000;
    for (let k = 0; k < 80; k++) {
      t += 100;
      e.onSilence(t, k * 100);
    }
    expect(s.hints).toEqual([]);
  });

  it('ignores results outside the -3..+3 window', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.recite(67, 13, 'وأسروا قولكم أو اجهروا به');
    expect(s.engine.position.ayah).toBe(1);
  });

  it('does not hint after the last ayah of the surah', () => {
    const s = setup({ startAyah: 30 });
    s.engine['cfg'].ayahWords = () => words('قل أرأيتم إن أصبح ماؤكم غورا فمن يأتيكم بماء معين');
    s.recite(67, 30, 'قل أرأيتم إن أصبح ماؤكم غورا فمن يأتيكم بماء معين');
    s.silence(8000);
    expect(s.hints).toEqual([]);
  });

  it('handles a full two-rak\'ah prayer: silent in Fatiha, ruku and sujud', () => {
    const s = setup();
    // Rak'ah 1: Al-Fatiha, then Al-Mulk 1-2
    s.recite(1, 1, 'الحمد لله رب العالمين');
    expect(s.engine.state).toBe('FATIHA');
    s.silence(7000); // a long pause inside Fatiha: no hint
    s.recite(1, 7, 'غير المغضوب عليهم ولا الضالين');
    s.silence(7000);
    expect(s.hints).toEqual([]);
    s.recite(67, 1, MULK[1]);
    expect(s.engine.state).toBe('LISTENING');
    s.recite(67, 2, MULK[2]);
    s.say('الله أكبر', 1000);
    expect(s.engine.state).toBe('PAUSED');
    // Ruku, standing, sujud, sitting: adhkar and long silences.
    s.say('سبحان ربي العظيم سبحان ربي العظيم', 3000);
    s.silence(8000);
    s.say('سمع الله لمن حمده ربنا ولك الحمد', 3000);
    s.silence(8000);
    s.say('سبحان ربي الأعلى', 3000);
    s.silence(8000);
    expect(s.hints).toEqual([]);
    // Rak'ah 2
    s.recite(1, 1, 'الحمد لله رب العالمين');
    expect(s.engine.state).toBe('FATIHA');
    s.recite(67, 3, MULK[3]);
    expect(s.engine.state).toBe('LISTENING');
    s.silence(6000); // blanks: hint ayah 4
    expect(s.hints).toEqual([4]);
    s.engine.end(s.t);
    expect(s.engine.state).toBe('ENDED');
    const sum = summarize(s.engine.session);
    expect(sum.recited).toEqual([1, 2, 3]);
    expect(sum.hinted).toEqual([4]);
  });

  it('hints again when the user goes back an ayah and stalls at the same place', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    expect(s.hints).toEqual([2]);
    s.recite(67, 1, MULK[1]); // retries from ayah 1 for momentum…
    s.silence(6000); // …and forgets ayah 2 again
    expect(s.hints).toEqual([2, 2]);
  });

  it('follows a user who restarts up to three ayahs back', () => {
    const s = setup({ startAyah: 1 });
    for (let a = 1; a <= 4; a++) s.recite(67, a, MULK[a]);
    s.recite(67, 1, MULK[1]);
    expect(s.engine.position.ayah).toBe(1);
  });

  it('does not show "resting" when the first words after a hint are too short to place', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    expect(s.hints).toEqual([2]);
    // 1.5 s of speech after the hint: the buffer holds too little to place.
    s.engine.onSpeaking(s.t);
    s.engine.onRecognition(s.t + 1500, null, 'الذي خلق', 1500, 1500);
    s.silence(600); // a breath
    expect(s.engine.state).toBe('LISTENING');
    s.recite(67, 2, MULK[2]);
    s.silence(6000);
    expect(s.hints).toEqual([2, 3]);
  });

  it('keeps following when the user carries on after three hints in a row', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000);
    s.silence(6000);
    s.silence(6000);
    expect(s.hints).toEqual([2, 3, 4]);
    s.recite(67, 5, 'ولقد زينا السماء الدنيا بمصابيح');
    expect(s.engine.state).toBe('LISTENING');
    expect(s.engine.position.ayah).toBe(5);
  });

  it('pauses on unmatched speech followed by silence (missed takbir)', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.say('سبحان ربي العظيم', 2000);
    s.silence(6000);
    expect(s.engine.state).toBe('PAUSED');
    expect(s.hints).toEqual([]);
  });

  it('ends after 3 minutes with no recitation', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.silence(6000); // hint 2
    // Repeats of hint 2 interrupt the wait; keep waiting until it ends.
    for (let i = 0; i < 4 && s.engine.state !== 'ENDED'; i++) s.silence(181000);
    expect(s.engine.state).toBe('ENDED');
    expect(s.hints).toEqual([2, 3, 4]);
  });
});

describe('ayahs of prostration', () => {
  const inshiqaq = () => setup({ surah: 84, startAyah: 20, ayahCount: 25, text: INSHIQAQ });

  it('stays silent through sujud al-tilawah after finishing 84:21', () => {
    const s = inshiqaq();
    s.recite(84, 20, INSHIQAQ[20]);
    s.silence(1000);
    s.recite(84, 21, INSHIQAQ[21]);
    s.silence(15000); // prostration: long silence, well inside the 20 s recency window
    expect(s.hints).toEqual([]);
  });

  it('hints normally again once the user recites the ayah after the prostration', () => {
    const s = inshiqaq();
    s.recite(84, 21, INSHIQAQ[21]);
    s.silence(15000);
    s.recite(84, 22, INSHIQAQ[22]);
    s.silence(6000);
    expect(s.hints).toEqual([23]);
  });

  it('does not continue past 84:21 in a run of hints (the user is in sujud)', () => {
    const s = inshiqaq();
    s.recite(84, 20, INSHIQAQ[20]);
    s.recite(84, 21, 'وإذا قرئ عليهم');
    s.silence(6000);
    s.silence(15000);
    expect(s.hints).toEqual([21]);
  });

  it('still replays 84:21 if the user stops partway through it', () => {
    const s = inshiqaq();
    s.recite(84, 20, INSHIQAQ[20]);
    s.recite(84, 21, 'وإذا قرئ عليهم');
    s.silence(6000);
    expect(s.hints).toEqual([21]);
  });
});

describe('prayer screen states', () => {
  it('waits in GET_READY: silence never prompts, the takbir starts listening', () => {
    const s = setup();
    expect(s.engine.state).toBe('GET_READY');
    s.silence(10000);
    expect(s.engine.state).toBe('GET_READY');
    expect(s.hints).toEqual([]);
    s.say('الله أكبر', 800);
    expect(s.engine.state).toBe('LISTENING');
  });

  it('recognised recitation also starts listening from GET_READY', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    expect(s.engine.state).toBe('LISTENING');
    expect(s.engine.position.ayah).toBe(1);
  });

  it('counts rak\'ahs: each Al-Fatiha after surah recitation starts the next one', () => {
    const s = setup();
    s.say('الله أكبر', 800);
    s.recite(1, 1, 'الحمد لله رب العالمين'); // rak'ah 1's own Fatiha
    expect(s.engine.rakah).toBe(1);
    s.recite(67, 1, MULK[1]);
    s.say('الله أكبر', 800); // into ruku
    s.recite(1, 1, 'الحمد لله رب العالمين');
    expect(s.engine.rakah).toBe(2);
    s.recite(1, 2, 'الرحمن الرحيم'); // more of the same Fatiha: still rak'ah 2
    expect(s.engine.rakah).toBe(2);
    s.engine.end(s.t);
    expect(s.engine.session.rakahs).toBe(2);
  });

  it('tracks how far into Al-Fatiha the user is', () => {
    const s = setup();
    s.recite(1, 1, 'الحمد لله رب العالمين');
    s.recite(1, 4, 'مالك يوم الدين');
    expect(s.engine.fatihaAyah).toBe(4);
    s.recite(67, 1, MULK[1]);
    expect(s.engine.fatihaAyah).toBe(0); // only meaningful while in Al-Fatiha
  });

  it('reports the countdown to the next hint, and nothing when no hint would play', () => {
    const s = setup();
    expect(s.engine.hintCountdown(s.t, 1000)).toBeNull(); // nothing confirmed yet
    s.recite(67, 1, MULK[1]);
    expect(s.engine.hintCountdown(s.t, 1000)).toEqual({ ayah: 2, msLeft: 2000 });
    s.recite(67, 2, 'الذي خلق الموت', 1200); // stopped partway: the same ayah is next
    expect(s.engine.hintCountdown(s.t, 2500)).toEqual({ ayah: 2, msLeft: 500 });
  });

  it('is unsure when the position is stale, but not after finishing the surah', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    expect(s.engine.isUnsure(s.t)).toBe(false);
    expect(s.engine.isUnsure(s.t + 25000)).toBe(true); // nothing confirmed for 25 s
    const last = setup({ surah: 112, startAyah: 4, ayahCount: 4, text: { 4: 'ولم يكن له كفوا احد' } });
    last.recite(112, 4, 'ولم يكن له كفوا احد');
    expect(last.engine.isUnsure(last.t + 25000)).toBe(false);
  });

  it('knows where recitation should resume after a pause', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    expect(s.engine.expectedAyah).toBe(2);
    s.recite(67, 2, 'الذي خلق الموت', 1200);
    expect(s.engine.expectedAyah).toBe(2); // unfinished: resume at the same ayah
  });

  it('exposes the ayah being played while hinting', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    let during: number | null = null;
    const e = s.engine;
    // Silence until the hint fires, then look before it ends.
    for (let t = s.t, ms = 0; ms <= 3100; ms += 100) {
      e.onSilence(t + ms, ms);
      if (e.state === 'HINTING') {
        during = e.hintingAyah;
        break;
      }
    }
    expect(during).toBe(2);
  });
});

describe('coverage across windows', () => {
  it('finishes a long ayah heard over several windows', () => {
    const s = setup();
    s.recite(67, 1, MULK[1]);
    s.recite(67, 3, 'الذي خلق سبع سماوات طباقا ما ترى في خلق الرحمن', 3000);
    s.recite(67, 3, 'في خلق الرحمن من تفاوت فارجع البصر هل ترى من فطور', 3000);
    expect(s.engine.position.coverage).toBe(1);
    s.silence(6000);
    expect(s.hints).toEqual([4]);
  });
});
