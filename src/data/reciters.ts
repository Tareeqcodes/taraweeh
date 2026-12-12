/**
 * Hint reciters. `id` is the Quran Foundation recitation id; `everyAyah` is
 * the EveryAyah.com folder used as a backup source when the proxy is not
 * configured or a file is missing.
 */
export type Reciter = { id: number; name: string; short: string; everyAyah: string };

export const RECITERS: Reciter[] = [
  { id: 7, name: 'Mishary Rashid Alafasy', short: 'Alafasy', everyAyah: 'Alafasy_64kbps' },
  { id: 6, name: 'Mahmoud Khalil Al-Husary', short: 'Al-Husary', everyAyah: 'Husary_64kbps' },
  { id: 9, name: 'Mohamed Siddiq al-Minshawi', short: 'Al-Minshawi', everyAyah: 'Minshawy_Murattal_128kbps' },
  { id: 2, name: 'AbdulBaset AbdulSamad (Murattal)', short: 'Abdul Basit', everyAyah: 'Abdul_Basit_Murattal_64kbps' },
  { id: 3, name: 'Abdur-Rahman As-Sudais', short: 'As-Sudais', everyAyah: 'Abdurrahmaan_As-Sudais_64kbps' },
  { id: 10, name: "Sa'ud Ash-Shuraym", short: 'Ash-Shuraym', everyAyah: 'Saood_ash-Shuraym_64kbps' },
];

export const DEFAULT_RECITER = 7;

export function reciterById(id: number): Reciter {
  return RECITERS.find((r) => r.id === id) ?? RECITERS[0];
}

