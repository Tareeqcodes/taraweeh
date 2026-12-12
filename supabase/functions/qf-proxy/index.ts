// qf-proxy: holds the Quran Foundation client secret so it never ships in the
// app, and forwards an allow-listed set of read-only Content API paths.
//
// Secrets (supabase secrets set ...): QF_CLIENT_ID, QF_CLIENT_SECRET,
// QF_ENV = "prelive" | "production", optional QF_SCOPE (space-separated).
//
// Call: GET {SUPABASE_URL}/functions/v1/qf-proxy/verses/by_chapter/67?per_page=50

const ENVS = {
  prelive: { auth: 'https://prelive-oauth2.quran.foundation', api: 'https://apis-prelive.quran.foundation' },
  production: { auth: 'https://oauth2.quran.foundation', api: 'https://apis.quran.foundation' },
} as const;

const env = ENVS[(Deno.env.get('QF_ENV') ?? 'prelive') as keyof typeof ENVS] ?? ENVS.prelive;
const CLIENT_ID = Deno.env.get('QF_CLIENT_ID') ?? '';
const CLIENT_SECRET = Deno.env.get('QF_CLIENT_SECRET') ?? '';

// Read-only paths the app needs, relative to /content/api/v4.
const ALLOW: RegExp[] = [
  /^\/verses\/by_chapter\/\d{1,3}$/,
  /^\/recitations\/\d{1,4}\/by_chapter\/\d{1,3}$/,
  /^\/resources\/recitations$/,
  /^\/chapters(\/\d{1,3})?$/,
];
const ALLOWED_PARAMS = new Set(['fields', 'per_page', 'page', 'language', 'words', 'word_fields', 'audio']);

// Publishable keys this project accepts. Supabase injects SUPABASE_PUBLISHABLE_KEYS
// (JSON of named keys) in deployed functions; the CLI sets SUPABASE_PUBLISHABLE_KEY locally.
function publishableKeys(): Set<string> {
  const keys = new Set<string>();
  try {
    const named = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}') as Record<string, string>;
    for (const k of Object.values(named)) if (k) keys.add(k);
  } catch {
    // ignore malformed value
  }
  const single = Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (single) keys.add(single);
  return keys;
}
const PUBLISHABLE_KEYS = publishableKeys();

let token: { value: string; expiresAt: number } | null = null;

/**
 * Scopes to request. Apps created since QF's scope change get granular read
 * scopes and are refused the legacy `content` scope (invalid_scope); older
 * apps hold only `content`. We need chapters/verses (quran) and recitations
 * (audio). Override with the QF_SCOPE secret if your app's scopes differ.
 */
const SCOPES = [Deno.env.get('QF_SCOPE') ?? 'content.quran.read content.audio.read', 'content'];
let scopeIndex = 0;

async function requestToken(scope: string) {
  return fetch(`${env.auth}/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope }).toString(),
  });
}

/** QF's OAuth error code and description only (e.g. "invalid_client"), never credentials. */
async function oauthError(res: Response): Promise<string> {
  try {
    const e = (await res.json()) as { error?: string; error_description?: string };
    return [e.error, e.error_description].filter(Boolean).join(': ');
  } catch {
    return '';
  }
}

async function getToken(force = false): Promise<string> {
  if (!force && token && Date.now() < token.expiresAt - 60_000) return token.value;
  let res = await requestToken(SCOPES[scopeIndex]);
  let detail = res.ok ? '' : await oauthError(res);
  // New-style scopes refused? Older apps only hold the legacy `content` scope.
  if (!res.ok && detail.startsWith('invalid_scope') && scopeIndex < SCOPES.length - 1) {
    scopeIndex++;
    res = await requestToken(SCOPES[scopeIndex]);
    detail = res.ok ? '' : await oauthError(res);
  }
  if (!res.ok) {
    const envName = env === ENVS.production ? 'production' : 'prelive';
    throw new Error(`token request failed: ${res.status}${detail ? ` (${detail})` : ''} [env: ${envName}]`);
  }
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 };
  return token.value;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'GET') return json(405, { error: 'method not allowed' });
  if (!CLIENT_ID || !CLIENT_SECRET) return json(500, { error: 'proxy not configured' });

  // The app sends the project's publishable key on `apikey`. verify_jwt is off
  // for this function (publishable keys are not JWTs), so check it here.
  const apikey = req.headers.get('apikey') ?? '';
  if (PUBLISHABLE_KEYS.size === 0 || !PUBLISHABLE_KEYS.has(apikey)) return json(401, { error: 'invalid api key' });

  const url = new URL(req.url);
  const path = url.pathname.replace(/^.*\/qf-proxy/, '') || '/';
  if (!ALLOW.some((re) => re.test(path))) return json(403, { error: 'path not allowed' });

  const qs = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (ALLOWED_PARAMS.has(k)) qs.set(k, v);
  const target = `${env.api}/content/api/v4${path}${qs.size ? `?${qs}` : ''}`;

  const call = async (force: boolean) =>
    fetch(target, { headers: { 'x-auth-token': await getToken(force), 'x-client-id': CLIENT_ID, Accept: 'application/json' } });

  try {
    let res = await call(false);
    if (res.status === 401) res = await call(true); // token expired early: refresh once, retry once
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' },
    });
  } catch (e) {
    return json(502, { error: String(e) });
  }
});
