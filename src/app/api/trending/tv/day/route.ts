import { NextResponse } from 'next/server';
import { getTrending } from '@/lib/tmdb';

export async function GET() {
  const data = await getTrending('tv', 'day');
  return NextResponse.json(data);
}

export const runtime = 'edge';
