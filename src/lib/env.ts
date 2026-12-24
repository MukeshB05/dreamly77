// TMDB configuration. Values are read lazily (at call time, not at import time)
// because on Cloudflare Pages / Workers the environment variables are only
// available while a request is being handled.
let warnedMissingKey = false;

export function getApiKey(): string {
  const raw = process.env.TMDB_API_KEY || '';
  const key = raw.trim().replace(/^['"]|['"]$/g, '');
  if (!key && !warnedMissingKey) {
    warnedMissingKey = true;
    console.warn(
      '[d7world] TMDB_API_KEY is not set. Add it in your host environment variables and redeploy.'
    );
  }
  return key;
}

export function getBaseUrl(): string {
  const raw = process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3';
  return raw.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
}
