// TMDB configuration. Safe to import in Node.js, Cloudflare Pages Functions, and browser bundles.
let warnedMissingKey = false;
let runtimeEnv: Record<string, unknown> | null = null;

export function setRuntimeEnv(env: Record<string, unknown> | undefined | null): void {
  runtimeEnv = env || null;
}

function readEnv(name: string): string {
  if (runtimeEnv && runtimeEnv[name]) {
    return String(runtimeEnv[name]);
  }
  if (typeof process !== 'undefined' && process.env && process.env[name]) {
    return String(process.env[name]);
  }
  return '';
}

function cleanValue(raw: string): string {
  return raw.trim().replace(/^['"]|['"]$/g, '').replace(/^Bearer\s+/i, '').trim();
}

export function getApiKey(): string {
  const raw = readEnv('TMDB_READ_ACCESS_TOKEN') || readEnv('TMDB_API_KEY');
  const key = cleanValue(raw);
  if (!key && !warnedMissingKey && typeof window === 'undefined') {
    warnedMissingKey = true;
    console.warn(
      '[d7world] TMDB_API_KEY (or TMDB_READ_ACCESS_TOKEN) is not set. Add it in your host environment variables and restart.'
    );
  }
  return key;
}

export function isBearerToken(token: string): boolean {
  if (!token) return false;
  return token.startsWith('eyJ') || token.split('.').length === 3;
}

export function getBaseUrl(): string {
  const raw = readEnv('TMDB_BASE_URL') || 'https://api.themoviedb.org/3';
  return raw.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
}

export function getTmdbAuth(
  rawUrl: string,
  keyOverride?: string
): { url: string; headers: Record<string, string>; mode: 'bearer' | 'api_key' | 'none' } {
  const token = keyOverride !== undefined ? cleanValue(keyOverride) : getApiKey();
  if (!token) {
    return { url: rawUrl, headers: {}, mode: 'none' };
  }
  if (isBearerToken(token)) {
    return {
      url: rawUrl,
      headers: { Authorization: `Bearer ${token}` },
      mode: 'bearer',
    };
  }
  const sep = rawUrl.includes('?') ? '&' : '?';
  return {
    url: `${rawUrl}${sep}api_key=${encodeURIComponent(token)}`,
    headers: {},
    mode: 'api_key',
  };
}
