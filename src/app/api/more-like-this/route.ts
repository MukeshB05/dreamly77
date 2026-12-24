import { NextRequest, NextResponse } from 'next/server';
import { getApiKey, getBaseUrl } from '@/lib/env';


export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const id = searchParams.get('id');
  const type = searchParams.get('type');
  const page = searchParams.get('page') || '1';
  const source = searchParams.get('source') || 'recommendations';

  if (!id || !type) {
    return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
  }

  if (!/^\d+$/.test(id) || !/^\d+$/.test(page)) {
    return NextResponse.json({ error: 'Invalid id or page' }, { status: 400 });
  }

  if (!['movie', 'tv'].includes(type)) {
    return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
  }

  if (!['recommendations', 'similar'].includes(source)) {
    return NextResponse.json({ error: 'Invalid source' }, { status: 400 });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
  }

  try {
    const endpoint = `${getBaseUrl()}/${type}/${id}/${source}?api_key=${apiKey}&page=${page}`;
    const response = await fetch(endpoint, {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return NextResponse.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    }

    const data = await response.json();

    return NextResponse.json({
      results: Array.isArray(data?.results) ? data.results : [],
      page: data?.page || Number(page),
      total_pages: data?.total_pages || 0,
      total_results: data?.total_results || 0,
    });
  } catch {
    return NextResponse.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
  }
}

export const runtime = 'edge';
