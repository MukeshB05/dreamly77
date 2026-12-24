import { NextResponse } from 'next/server';
import { getApiKey, getBaseUrl } from '@/lib/env';


export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mediaType = searchParams.get('mediaType');
  const id = searchParams.get('id');

  if (!mediaType || !id) {
    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
  }

  if ((mediaType !== 'movie' && mediaType !== 'tv') || !/^\d+$/.test(id)) {
    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json({ error: 'No trailer found' }, { status: 404 });
  }

  try {
    const response = await fetch(
      `${getBaseUrl()}/${mediaType}/${id}/videos?api_key=${apiKey}`
    );

    if (!response.ok) {
      return NextResponse.json({ error: 'No trailer found' }, { status: 404 });
    }

    const data = await response.json();

    // Find the best trailer (prefer official trailers, then teasers)
    const videos = Array.isArray(data?.results) ? data.results : [];

    // Priority: Official Trailer > Trailer > Teaser > Any video
    const trailer =
      videos.find((v: { type: string; site: string; official: boolean }) =>
        v.type === 'Trailer' && v.site === 'YouTube' && v.official
      ) ||
      videos.find((v: { type: string; site: string }) =>
        v.type === 'Trailer' && v.site === 'YouTube'
      ) ||
      videos.find((v: { type: string; site: string }) =>
        v.type === 'Teaser' && v.site === 'YouTube'
      ) ||
      videos.find((v: { site: string }) => v.site === 'YouTube');

    if (!trailer) {
      return NextResponse.json({ error: 'No trailer found' }, { status: 404 });
    }

    return NextResponse.json({
      key: trailer.key,
      name: trailer.name,
      type: trailer.type,
    });
  } catch {
    return NextResponse.json({ error: 'No trailer found' }, { status: 404 });
  }
}

export const runtime = 'edge';
