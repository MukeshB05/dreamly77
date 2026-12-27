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
