import { NextRequest, NextResponse } from 'next/server';
import { getApiKey, getBaseUrl } from '@/lib/env';


export async function GET(
  request: NextRequest,
  { params }: { params: { type: string } }
) {
  const searchParams = request.nextUrl.searchParams;
  const page = searchParams.get('page') || '1';
  const genre = searchParams.get('genre');
  const company = searchParams.get('company');
  const network = searchParams.get('network');
  const sort = searchParams.get('sort') || 'popularity.desc';

  const mediaType = params.type === 'tv' ? 'tv' : 'movie';

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) || 1 });
  }

  const queryParams = new URLSearchParams({
    api_key: apiKey,
    page,
    sort_by: sort,
  });

  if (genre) {
    queryParams.set('with_genres', genre);
  }

  if (mediaType === 'movie' && company) {
    queryParams.set('with_companies', company);
  }

  if (mediaType === 'tv' && network) {
    queryParams.set('with_networks', network);
  }

  try {
    const response = await fetch(
      `${getBaseUrl()}/discover/${mediaType}?${queryParams.toString()}`
    );

    if (!response.ok) {
      return NextResponse.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) || 1 });
    }

    const data = await response.json();

    const results = Array.isArray(data?.results)
      ? data.results.map((item: Record<string, unknown>) => ({
          ...item,
          media_type: mediaType,
        }))
      : [];

    return NextResponse.json({
      results,
      total_pages: data?.total_pages || 0,
      total_results: data?.total_results || 0,
      page: data?.page || Number(page) || 1,
    });
  } catch {
    return NextResponse.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) || 1 });
  }
}

export const runtime = 'edge';
