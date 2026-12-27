const DEFAULT_TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 100;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

export function getCachedJson<T>(url: string): T | null {
  const entry = cache.get(url);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(url);
    return null;
  }
  return entry.data as T;
}

function setCachedJson<T>(url: string, data: T, ttlMs: number): void {
  if (cache.size >= MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(url, { data, expiresAt: Date.now() + ttlMs });
}

export function fetchCachedJson<T>(url: string, ttlMs: number = DEFAULT_TTL_MS): Promise<T | null> {
  const hit = getCachedJson<T>(url);
  if (hit !== null) {
    return Promise.resolve(hit);
  }

  const pending = inFlight.get(url);
  if (pending) {
    return pending as Promise<T | null>;
  }

  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const json = (await res.json()) as T;
      if (json !== null && typeof json === 'object') {
        // Avoid caching empty responses caused by transient failures or unconfigured API keys
        const record = json as Record<string, unknown>;
        const isEmptyHome =
          url === '/api/page/home' &&
          Array.isArray(record.trendingAll) &&
          record.trendingAll.length === 0 &&
          Array.isArray(record.popularMovies) &&
          record.popularMovies.length === 0;
        if (!isEmptyHome) {
          setCachedJson(url, json, ttlMs);
        }
      }
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(url);
    });

  inFlight.set(url, promise);
  return promise;
}
