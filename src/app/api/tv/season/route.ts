import { NextRequest, NextResponse } from 'next/server';
import { getTVSeasonDetails } from '@/lib/tmdb';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const idStr = searchParams.get('id');
  const seasonStr = searchParams.get('season') || '1';

  if (!idStr) {
    return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 });
  }

  const id = parseInt(idStr, 10);
  const season = parseInt(seasonStr, 10);

  if (isNaN(id) || isNaN(season) || id <= 0 || season < 0) {
    return NextResponse.json({ error: 'Invalid id or season parameter' }, { status: 400 });
  }

  try {
    const data = await getTVSeasonDetails(id, season);
    if (!data || !Array.isArray(data.episodes)) {
      return NextResponse.json({ error: 'Season episodes not found' }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Failed to fetch season details' }, { status: 500 });
  }
}

export const runtime = 'edge';
