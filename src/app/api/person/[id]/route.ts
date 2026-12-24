import { NextRequest, NextResponse } from 'next/server';
import { getApiKey, getBaseUrl } from '@/lib/env';


export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const personId = params.id;

  if (!/^\d+$/.test(personId)) {
    return NextResponse.json({ error: 'Invalid person id' }, { status: 400 });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json({ error: 'Person unavailable' }, { status: 404 });
  }

  try {
    const response = await fetch(
      `${getBaseUrl()}/person/${personId}?api_key=${apiKey}&append_to_response=combined_credits,images`
    );

    if (!response.ok) {
      return NextResponse.json({ error: 'Person not found' }, { status: 404 });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Failed to fetch person' }, { status: 500 });
  }
}

export const runtime = 'edge';
