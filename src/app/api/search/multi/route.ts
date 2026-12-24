import { NextRequest, NextResponse } from 'next/server';
import { searchMulti } from '@/lib/tmdb';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get('q');
  const page = Number(searchParams.get('page') || '1') || 1;

  if (!query) {
    return NextResponse.json({ results: [], total_pages: 0, total_results: 0, page });
  }

  const data = await searchMulti(query, page);
  const filtered = (Array.isArray(data?.results) ? data.results : []).filter(
    (item) => item.media_type === 'movie' || item.media_type === 'tv'
  );

  return NextResponse.json({
    results: filtered,
    total_pages: data?.total_pages || 0,
    total_results: data?.total_results || 0,
    page: data?.page || page,
  });
}

export const runtime = 'edge';
