import { useEffect, useState } from 'react';
import {
  HeroCarousel,
  HeroSkeleton,
  MediaRow,
  MediaRowSkeleton,
  StudioRow,
  MovieTop10Carousel,
  TVTop10Carousel,
  ContinueWatching,
  PersonalizedRecommendations,
  ChristmasFestiveSection,
  LanguageFeedSection,
} from '@/components/ui';
import { SplashProvider } from '@/components/layout/SplashProvider';
import { MOVIE_STUDIOS, TV_NETWORKS } from '@/lib/tmdb';
import type { Movie, TVShow } from '@/types/tmdb';
import { fetchCachedJson, getCachedJson } from '@/lib/client-cache';
import { site_brand } from '../../config.js';

interface HomeData {
  trendingAll: Array<Movie | TVShow>;
  holidayMovies: Movie[];
  holidayTotal: number;
  langMovies: Movie[];
  langSeries: TVShow[];
  popularMovies: Movie[];
  topRatedMovies: Movie[];
  popularTV: TVShow[];
  topRatedTV: TVShow[];
  actionMovies: Movie[];
  comedyMovies: Movie[];
  dramaMovies: Movie[];
  scifiMovies: Movie[];
  horrorMovies: Movie[];
  comedyTV: TVShow[];
  dramaTV: TVShow[];
  crimeTV: TVShow[];
  scifiTV: TVShow[];
}

const asMovies = (items: Movie[] = []) => items.map((m) => ({ ...m, media_type: 'movie' as const }));
const asTV = (items: TVShow[] = []) => items.map((t) => ({ ...t, media_type: 'tv' as const }));

const HOME_URL = '/api/page/home';

export function HomePage() {
  const cached = getCachedJson<HomeData>(HOME_URL);
  const [data, setData] = useState<HomeData | null>(cached);
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    let active = true;
    document.title = `${site_brand} - Watch Movies, TV Shows & Web Series Online`;
    if (getCachedJson<HomeData>(HOME_URL)) {
      setLoading(false);
      return;
    }
    fetchCachedJson<HomeData>(HOME_URL)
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

  const trendingItems = (data?.trendingAll || []).map((item) => ({
    ...item,
    title: 'title' in item ? item.title : undefined,
    name: 'name' in item ? item.name : undefined,
    media_type: ('media_type' in item ? (item as { media_type?: string }).media_type : 'title' in item ? 'movie' : 'tv') as 'movie' | 'tv',
  }));

  return (
    <SplashProvider>
      <div className="min-h-screen bg-black">
        <h1 className="sr-only">{site_brand} - Watch Movies, TV Shows and Web Series Online</h1>

        {loading ? (
          <HeroSkeleton />
        ) : trendingItems.length > 0 ? (
          <HeroCarousel items={trendingItems.slice(0, 5)} />
        ) : null}

        <div className="relative z-10 pt-4 sm:pt-6">
          <ChristmasFestiveSection
            initialMovies={data?.holidayMovies || []}
            totalCount={data?.holidayTotal || 3000}
          />
        </div>

        <ContinueWatching />
        <PersonalizedRecommendations />

        <div className="relative z-10 space-y-8 pt-6 pb-16">
          {loading ? (
            <>
              <MediaRowSkeleton />
              <MediaRowSkeleton />
            </>
          ) : (
            <>
              <MediaRow title="Trending Now" items={trendingItems} />

              <LanguageFeedSection
                kind="movie"
                title="Movies by Language"
                initialLanguage="ta"
                initialFeed="now-playing"
                initialItems={asMovies(data?.langMovies)}
              />

              <MediaRow title="Popular Movies" items={asMovies(data?.popularMovies)} href="/movie" />
              <MovieTop10Carousel />
              <MediaRow title="Top Rated Movies" items={asMovies(data?.topRatedMovies)} href="/movie" />
              <MediaRow title="Popular TV Shows" items={asTV(data?.popularTV)} href="/tv" />

              <LanguageFeedSection
                kind="tv"
                title="OTT Series by Language"
                initialLanguage="ta"
                initialFeed="airing-today"
                initialItems={asTV(data?.langSeries)}
              />

              <TVTop10Carousel />
              <MediaRow title="Top Rated TV Shows" items={asTV(data?.topRatedTV)} href="/tv" />

              <StudioRow title="Movie Studios" studios={MOVIE_STUDIOS} type="movie" />
              <StudioRow title="TV Networks" studios={TV_NETWORKS} type="tv" />

              <MediaRow title="Action & Adventure Movies" items={asMovies(data?.actionMovies)} href="/genre/28" />
              <MediaRow title="Comedy Movies" items={asMovies(data?.comedyMovies)} href="/genre/35" />
              <MediaRow title="Drama Movies" items={asMovies(data?.dramaMovies)} href="/genre/18" />
              <MediaRow title="Sci-Fi Movies" items={asMovies(data?.scifiMovies)} href="/genre/878" />
              <MediaRow title="Horror Movies" items={asMovies(data?.horrorMovies)} href="/genre/27" />

              <MediaRow title="Comedy TV Shows" items={asTV(data?.comedyTV)} href="/tv/genre/35" />
              <MediaRow title="Drama TV Shows" items={asTV(data?.dramaTV)} href="/tv/genre/18" />
              <MediaRow title="Crime TV Shows" items={asTV(data?.crimeTV)} href="/tv/genre/80" />
              <MediaRow title="Sci-Fi & Fantasy TV Shows" items={asTV(data?.scifiTV)} href="/tv/genre/10765" />
            </>
          )}
        </div>
      </div>
    </SplashProvider>
  );
}
