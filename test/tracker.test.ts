import { describe, expect, it } from 'vitest';
import { trackInRegion, type AyahText } from '../src/engine/tracker';

const A = (surah: number, ayah: number, text: string): AyahText => ({ surah, ayah, words: text.split(' ') });

// Al-Mulk 1-3, normalised (no diacritics), the way the model's transcript is spelled.
const m1 = A(67, 1, 'تبارك الذي بيده الملك وهو على كل شيء قدير');
const m2 = A(67, 2, 'الذي خلق الموت والحياه ليبلوكم ايكم احسن عملا وهو العزيز الغفور');
const m3 = A(67, 3, 'الذي خلق سبع سماوات طباقا ما ترى في خلق الرحمن من تفاوت فارجع البصر هل ترى من فطور');
const region = [m1, m2, m3];

describe('trackInRegion (letters, not model tokens)', () => {
  it('places a slow reciter who has said only three words of a long ayah', () => {
    const r = trackInRegion('الذي خلق الموت', region, { surah: 67, ayah: 1 });
    expect(r).toMatchObject({ surah: 67, ayah: 2, wordIndex: 2 });
    expect(r!.coverage).toBeCloseTo(3 / 11);
  });

  it('follows a fast reciter across an ayah boundary', () => {
    const r = trackInRegion('كل شيء قدير الذي خلق الموت والحياه', region, { surah: 67, ayah: 1 });
    expect(r).toMatchObject({ surah: 67, ayah: 2, wordIndex: 3, fromAyah: 1 });
  });

  it('knows a finished ayah', () => {
    const r = trackInRegion('بيده الملك وهو على كل شيء قدير', region);
    expect(r).toMatchObject({ ayah: 1, wordIndex: 8 });
    expect(r!.coverage).toBe(1);
  });

  it('copes with the model spelling words slightly differently', () => {
    // A dropped letter and a different alif: still placed at the right word.
    const r = trackInRegion('الذى خلق سبع سموات طباقا ما ترا', region);
    expect(r).toMatchObject({ ayah: 3, wordIndex: 6 });
  });

  it('ignores how the words were split into pieces (spacing differs)', () => {
    const r = trackInRegion('تباركالذي بيدهالملك', region);
    expect(r).toMatchObject({ ayah: 1, wordIndex: 3 });
  });

  it('refuses speech that is not in the region', () => {
    expect(trackInRegion('الله لا اله الا هو الحي القيوم', region)).toBeNull();
  });

  it('refuses a fragment too short to be sure of', () => {
    expect(trackInRegion('الذي', region)).toBeNull();
  });

  it('does not place the user where an old phrase matched if their latest words do not fit', () => {
    // Recited part of ayah 1, then said a dua.
    expect(trackInRegion('تبارك الذي بيده الملك ربنا اغفر لنا وارحمنا', region)).toBeNull();
  });

  it('breaks ties between repeated phrases by the anchor (Ar-Rahman refrain)', () => {
    const refrain = 'فباي الاء ربكما تكذبان';
    const reg = [A(55, 13, refrain), A(55, 14, 'خلق الانسان من صلصال كالفخار'), A(55, 15, 'وخلق الجان من مارج من نار'), A(55, 16, refrain)];
    expect(trackInRegion(refrain, reg, { surah: 55, ayah: 15 })).toMatchObject({ ayah: 16 });
    expect(trackInRegion(refrain, reg, { surah: 55, ayah: 12 })).toMatchObject({ ayah: 13 });
  });

  it('crosses into the next surah when the region does', () => {
    const reg = [A(112, 4, 'ولم يكن له كفوا احد'), A(113, 1, 'بسم الله الرحمن الرحيم قل اعوذ برب الفلق')];
    const r = trackInRegion('كفوا احد بسم الله الرحمن الرحيم قل اعوذ', reg);
    expect(r).toMatchObject({ surah: 113, ayah: 1, fromSurah: 112 });
  });
});
