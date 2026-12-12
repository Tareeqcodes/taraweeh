/**
 * Ayahs of prostration (sujud al-tilawah). After reciting one of these the
 * worshipper prostrates and is silent, so that silence is not forgetting and
 * must never trigger a hint.
 *
 * The 15 marked in the Madinah Mushaf, plus 41:37: scholars differ on whether
 * Fussilat's prostration comes at 37 or 38, and an extra entry only means one
 * fewer hint, never a wrong one.
 */
const SAJDAH = new Set([
  '7:206',
  '13:15',
  '16:50',
  '17:109',
  '19:58',
  '22:18',
  '22:77',
  '25:60',
  '27:26',
  '32:15',
  '38:24',
  '41:37',
  '41:38',
  '53:62',
  '84:21',
  '96:19',
]);

export function isSajdahAyah(surah: number, ayah: number): boolean {
  return SAJDAH.has(`${surah}:${ayah}`);
}
