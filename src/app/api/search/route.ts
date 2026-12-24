import { NextRequest, NextResponse } from 'next/server';
import { searchMulti } from '@/lib/tmdb';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get('q');

  if (!query) {
    return NextResponse.json({ results: [] });
  }

  const data = await searchMulti(query, 1);
  const filtered = (Array.isArray(data?.results) ? data.results : [])
    .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
    .slice(0, 8);

  return NextResponse.json({ results: filtered });
}

export const runtime = 'edge';
