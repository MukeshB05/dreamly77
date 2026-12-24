import { NextResponse } from 'next/server';
import { getApiKey, getBaseUrl } from '@/lib/env';

// Open /api/health on your deployed site to see why TMDB data is empty.
// It never returns the key itself.
export async function GET() {
  const key = getApiKey();
  const result: Record<string, unknown> = {
    keyPresent: key.length > 0,
    keyLength: key.length,
    tmdbStatus: null,
    tmdbOk: false,
  };

  if (key) {
    try {
      const res = await fetch(`${getBaseUrl()}/configuration?api_key=${key}`, {
        cache: 'no-store',
      });
      result.tmdbStatus = res.status;
      result.tmdbOk = res.ok;
    } catch (error) {
      result.error = error instanceof Error ? error.message : 'fetch failed';
    }
  }

  result.hint = !result.keyPresent
    ? 'TMDB_API_KEY is not set in environment variables. Add a valid 32-character TMDB v3 API key and restart the app.'
    : result.tmdbOk
      ? 'Key works. If rows are still empty, restart the server and hard-refresh.'
      : `Key is present (${result.keyLength} chars) but TMDB rejected it (HTTP ${result.tmdbStatus ?? 'error'}). A valid TMDB v3 API key is 32 characters long.`;

  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}

export const runtime = 'edge';
