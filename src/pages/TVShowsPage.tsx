import { useEffect, useState } from 'react';
import {
  HeroCarousel,
  HeroSkeleton,
  MediaRow,
  MediaRowSkeleton,
  StudioRow,
  TVTop10Carousel,
  ContinueWatching,
} from '@/components/ui';
import { TV_NETWORKS } from '@/lib/tmdb';
import type { TVShow } from '@/types/tmdb';
import { fetchCachedJson, getCachedJson } from '@/lib/client-cache';
import { site_brand } from '../../config.js';

interface TVData {
  trending: TVShow[];
  airingToday: TVShow[];
  onTheAir: TVShow[];
  popular: TVShow[];
  topRated: TVShow[];
  drama: TVShow[];
  comedy: TVShow[];
  crime: TVShow[];
  scifi: TVShow[];
}

const asTV = (items: TVShow[] = []) => items.map((s) => ({ ...s, media_type: 'tv' as const }));

const TV_URL = '/api/page/tv';

export function TVShowsPage() {
  const cached = getCachedJson<TVData>(TV_URL);
  const [data, setData] = useState<TVData | null>(cached);
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    let active = true;
    document.title = `TV Shows | ${site_brand}`;
    if (getCachedJson<TVData>(TV_URL)) {
      setLoading(false);
      return;
    }
    fetchCachedJson<TVData>(TV_URL)
      .then((json) => {
        if (active && json) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-black">
      {loading ? (
        <HeroSkeleton />
      ) : data?.trending?.length ? (
        <HeroCarousel items={asTV(data.trending.slice(0, 5))} />
      ) : null}

      <ContinueWatching />

      <div className="relative z-10 space-y-8 pt-8 pb-16">
        <TVTop10Carousel />

        {loading ? (
          <>
            <MediaRowSkeleton />
            <MediaRowSkeleton />
          </>
        ) : (
          <>
            <MediaRow title="Airing Today" items={asTV(data?.airingToday)} />
            <StudioRow title="Networks" studios={TV_NETWORKS} type="tv" />
            <MediaRow title="Drama Series" items={asTV(data?.drama)} href="/tv/genre/18" />
            <MediaRow title="Popular TV Shows" items={asTV(data?.popular)} />
            <MediaRow title="On The Air" items={asTV(data?.onTheAir)} />
            <MediaRow title="Sci-Fi & Fantasy" items={asTV(data?.scifi)} href="/tv/genre/10765" />
            <MediaRow title="Top Rated TV Shows" items={asTV(data?.topRated)} />
            <MediaRow title="Comedy Series" items={asTV(data?.comedy)} href="/tv/genre/35" />
            <MediaRow title="Crime Series" items={asTV(data?.crime)} href="/tv/genre/80" />
          </>
        )}
      </div>
    </div>
  );
}
