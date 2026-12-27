// TMDB configuration. Safe to import in both Node.js server and browser bundles.
let warnedMissingKey = false;

function readEnv(name: string): string {
  if (typeof process !== 'undefined' && process.env && process.env[name]) {
    return String(process.env[name]);
  }
  return '';
}

export function getApiKey(): string {
  const raw = readEnv('TMDB_API_KEY');
  const key = raw.trim().replace(/^['"]|['"]$/g, '');
  if (!key && !warnedMissingKey && typeof window === 'undefined') {
    warnedMissingKey = true;
    console.warn(
      '[d7world] TMDB_API_KEY is not set. Add it in your host environment variables and restart.'
    );
  }
  return key;
}

export function getBaseUrl(): string {
  const raw = readEnv('TMDB_BASE_URL') || 'https://api.themoviedb.org/3';
  return raw.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
}
