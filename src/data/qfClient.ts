/**
 * Quran Foundation Content API, called through the Supabase `qf-proxy` Edge
 * Function so the client secret never ships in the app. Used only in setup.
 *
 * TODO(day 2): confirm the exact endpoint paths and field names against the
 * Quran Foundation API reference before relying on them.
 */

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
/** Supabase publishable key (sb_publishable_...), which replaced the legacy anon key. */
const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Host that relative recitation URLs (e.g. "Alafasy/mp3/067001.mp3") resolve against. */
export const QF_AUDIO_HOST = 'https://verses.quran.com/';

export const isProxyConfigured = () => Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

async function qfGet<T>(path: string, query: Record<string, string | number> = {}): Promise<T> {
  if (!isProxyConfigured()) throw new Error('Supabase qf-proxy is not configured');
  const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString();
  const url = `${SUPABASE_URL}/functions/v1/qf-proxy${path}${qs ? `?${qs}` : ''}`;
  // Publishable keys are not JWTs: they go on `apikey`, never `Authorization: Bearer`.
  const res = await fetch(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY! } });
  if (!res.ok) throw new Error(`qf-proxy ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

type Paged = { pagination?: { total_pages?: number; next_page?: number | null } };

export type QfVerse = {
  verse_key: string;
  verse_number: number;
  text_uthmani?: string;
  text_imlaei_simple?: string;
  text_uthmani_simple?: string;
};

export async function fetchVersesByChapter(chapter: number): Promise<QfVerse[]> {
  const out: QfVerse[] = [];
  for (let page = 1; ; page++) {
    const r = await qfGet<{ verses: QfVerse[] } & Paged>(`/verses/by_chapter/${chapter}`, {
      fields: 'text_uthmani,text_imlaei_simple',
      per_page: 50,
      page,
    });
    out.push(...r.verses);
    const total = r.pagination?.total_pages ?? 1;
    if (page >= total) break;
  }
  return out;
}

export type QfAudioFile = { verse_key: string; url: string };

export async function fetchRecitationByChapter(recitationId: number, chapter: number): Promise<QfAudioFile[]> {
  const out: QfAudioFile[] = [];
  for (let page = 1; ; page++) {
    const r = await qfGet<{ audio_files: QfAudioFile[] } & Paged>(
      `/recitations/${recitationId}/by_chapter/${chapter}`,
      { per_page: 50, page },
    );
    out.push(...r.audio_files);
    const total = r.pagination?.total_pages ?? 1;
    if (page >= total) break;
  }
  return out;
}

export type QfRecitation = { id: number; reciter_name: string; style?: string | null };

export async function fetchRecitations(): Promise<QfRecitation[]> {
  const r = await qfGet<{ recitations: QfRecitation[] }>('/resources/recitations');
  return r.recitations;
}

export function resolveAudioUrl(url: string): string {
  if (/^https?:\/\//.test(url)) return url;
  if (url.startsWith('//')) return `https:${url}`;
  return QF_AUDIO_HOST + url.replace(/^\//, '');
}
