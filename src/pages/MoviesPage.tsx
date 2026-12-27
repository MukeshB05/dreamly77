import { useEffect, useState } from 'react';
import {
  HeroCarousel,
  HeroSkeleton,
  MediaRow,
  MediaRowSkeleton,
  StudioRow,
  MovieTop10Carousel,
  ContinueWatching,
} from '@/components/ui';
import { MOVIE_STUDIOS } from '@/lib/tmdb';
import type { Movie } from '@/types/tmdb';
import { site_brand } from '../../config.js';

interface MoviesData {
  trending: Movie[];
  nowPlaying: Movie[];
  popular: Movie[];
  upcoming: Movie[];
  topRated: Movie[];
  action: Movie[];
  comedy: Movie[];
  drama: Movie[];
}

const asMovies = (items: Movie[] = []) => items.map((m) => ({ ...m, media_type: 'movie' as const }));

export function MoviesPage() {
  const [data, setData] = useState<MoviesData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    document.title = `Movies | ${site_brand}`;
    fetch('/api/page/movies')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {})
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
        <HeroCarousel items={asMovies(data.trending.slice(0, 5))} />
      ) : null}

      <ContinueWatching />

      <div className="relative z-10 space-y-8 pt-8 pb-16">
        <MovieTop10Carousel />

        {loading ? (
          <>
            <MediaRowSkeleton />
            <MediaRowSkeleton />
          </>
        ) : (
          <>
            <MediaRow title="Now Playing" items={asMovies(data?.nowPlaying)} />
            <StudioRow title="Movie Studios" studios={MOVIE_STUDIOS} type="movie" />
            <MediaRow title="Popular Movies" items={asMovies(data?.popular)} />
            <MediaRow title="Coming Soon" items={asMovies(data?.upcoming)} />
            <MediaRow title="Top Rated Movies" items={asMovies(data?.topRated)} />
            <MediaRow title="Action & Adventure" items={asMovies(data?.action)} href="/genre/28" />
            <MediaRow title="Comedy" items={asMovies(data?.comedy)} href="/genre/35" />
            <MediaRow title="Drama" items={asMovies(data?.drama)} href="/genre/18" />
          </>
        )}
      </div>
    </div>
  );
}
