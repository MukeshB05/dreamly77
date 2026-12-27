import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { InfiniteScroll, MediaGridSkeleton } from '@/components/ui';
import { MOVIE_STUDIOS, TV_NETWORKS } from '@/lib/tmdb';
import { fetchCachedJson, getCachedJson } from '@/lib/client-cache';
import { site_brand } from '../../config.js';

interface ListItem {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  media_type?: 'movie' | 'tv';
  genre_ids?: number[];
}

const MOVIE_GENRE_NAMES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
  10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
};

const TV_GENRE_NAMES: Record<number, string> = {
  10759: 'Action & Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 10762: 'Kids', 9648: 'Mystery',
  10763: 'News', 10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10766: 'Soap',
  10767: 'Talk', 10768: 'War & Politics', 37: 'Western',
};

const LANGUAGE_NAMES: Record<string, { name: string; native?: string }> = {
  hi: { name: 'Hindi', native: 'हिन्दी' },
  te: { name: 'Telugu', native: 'తెలుగు' },
  ta: { name: 'Tamil', native: 'தமிழ்' },
  ml: { name: 'Malayalam', native: 'മലയാളം' },
  kn: { name: 'Kannada', native: 'ಕನ್ನಡ' },
  en: { name: 'English' },
  ja: { name: 'Japanese', native: '日本語' },
  ko: { name: 'Korean', native: '한국어' },
  es: { name: 'Spanish', native: 'Español' },
  fr: { name: 'French', native: 'Français' },
  de: { name: 'German', native: 'Deutsch' },
  it: { name: 'Italian', native: 'Italiano' },
  zh: { name: 'Chinese', native: '中文' },
  tr: { name: 'Turkish', native: 'Türkçe' },
  th: { name: 'Thai', native: 'ไทย' },
  pt: { name: 'Portuguese', native: 'Português' },
  ru: { name: 'Russian', native: 'Русский' },
  ar: { name: 'Arabic', native: 'العربية' },
  id: { name: 'Indonesian', native: 'Bahasa Indonesia' },
};

interface PagedResponse {
  results?: ListItem[];
  total_pages?: number;
}

function usePagedList(endpoint: string, pageTitle: string) {
  const firstUrl = `${endpoint}?page=1`;
  const cached = getCachedJson<PagedResponse>(firstUrl);
  const [items, setItems] = useState<ListItem[]>(() =>
    Array.isArray(cached?.results) ? cached!.results : []
  );
  const [totalPages, setTotalPages] = useState(() => cached?.total_pages || 0);
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    let active = true;
    document.title = `${pageTitle} | ${site_brand}`;
    const hit = getCachedJson<PagedResponse>(firstUrl);
    if (hit) {
      setItems(Array.isArray(hit.results) ? hit.results : []);
      setTotalPages(hit.total_pages || 0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setItems([]);
    fetchCachedJson<PagedResponse>(firstUrl)
      .then((data) => {
        if (!active) return;
        setItems(Array.isArray(data?.results) ? data.results : []);
        setTotalPages(data?.total_pages || 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firstUrl, pageTitle]);

  const fetchMore = useCallback(
    async (page: number) => {
      const res = await fetch(`${endpoint}?page=${page}`);
      if (!res.ok) return { results: [], total_pages: 0 };
      return res.json();
    },
    [endpoint]
  );

  return { items, totalPages, loading, fetchMore };
}

export function GenrePage() {
  const { id = '' } = useParams();
  const genreId = parseInt(id, 10);
  const genreName = MOVIE_GENRE_NAMES[genreId] || 'Genre';
  const title = `${genreName} Movies`;
  const { items, totalPages, loading, fetchMore } = usePagedList(`/api/list/genre/movie/${genreId}`, title);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-16 px-4 md:px-8 lg:px-12">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-8">{title}</h1>
      {loading ? (
        <MediaGridSkeleton />
      ) : (
        <InfiniteScroll key={id} initialItems={items} fetchMore={fetchMore} mediaType="movie" totalPages={totalPages} />
      )}
    </div>
  );
}

export function TVGenrePage() {
  const { id = '' } = useParams();
  const genreId = parseInt(id, 10);
  const genreName = TV_GENRE_NAMES[genreId] || 'Genre';
  const title = `${genreName} TV Shows`;
  const { items, totalPages, loading, fetchMore } = usePagedList(`/api/list/genre/tv/${genreId}`, title);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-16 px-4 md:px-8 lg:px-12">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-8">{title}</h1>
      {loading ? (
        <MediaGridSkeleton />
      ) : (
        <InfiniteScroll key={id} initialItems={items} fetchMore={fetchMore} mediaType="tv" totalPages={totalPages} />
      )}
    </div>
  );
}

export function LanguagePage() {
  const { code = '' } = useParams();
  const normalized = code.toLowerCase();
  const lang = LANGUAGE_NAMES[normalized];
  const langName = lang?.name || normalized.toUpperCase();
  const title = `${langName} Movies & TV Shows`;
  const { items, totalPages, loading, fetchMore } = usePagedList(`/api/list/language/${normalized}`, title);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-16 px-4 md:px-8 lg:px-12">
      <div className="flex items-center gap-2 text-sm text-white/50 mb-4">
        <Link to="/categories" className="inline-flex items-center gap-1.5 transition-colors hover:text-white">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          <span>Categories</span>
        </Link>
        <span>/</span>
        <Link to="/categories/all/languages" className="transition-colors hover:text-white">
          Languages
        </Link>
        <span>/</span>
        <span className="text-white/80 font-medium">{langName}</span>
      </div>

      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight flex items-baseline gap-3">
          <span>{title}</span>
          {lang?.native && <span className="text-lg md:text-xl text-primary font-semibold">({lang.native})</span>}
        </h1>
        <p className="mt-1 text-sm md:text-base text-white/60">
          Stream popular, top-rated, and latest releases in {langName}
        </p>
      </div>

      {loading ? (
        <MediaGridSkeleton />
      ) : (
        <InfiniteScroll key={normalized} initialItems={items} fetchMore={fetchMore} totalPages={totalPages} />
      )}
    </div>
  );
}

export function StudioPage() {
  const { id = '' } = useParams();
  const studioId = parseInt(id, 10);
  const studioName = MOVIE_STUDIOS.find((s) => s.id === studioId)?.name || 'Studio';
  const title = `${studioName} Movies`;
  const { items, totalPages, loading, fetchMore } = usePagedList(`/api/list/studio/${studioId}`, title);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-16 px-4 md:px-8 lg:px-12">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-8">{title}</h1>
      {loading ? (
        <MediaGridSkeleton />
      ) : (
        <InfiniteScroll key={id} initialItems={items} fetchMore={fetchMore} mediaType="movie" totalPages={totalPages} />
      )}
    </div>
  );
}

export function NetworkPage() {
  const { id = '' } = useParams();
  const networkId = parseInt(id, 10);
  const networkName = TV_NETWORKS.find((n) => n.id === networkId)?.name || 'Network';
  const title = `${networkName} TV Shows`;
  const { items, totalPages, loading, fetchMore } = usePagedList(`/api/list/network/${networkId}`, title);

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-16 px-4 md:px-8 lg:px-12">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-8">{title}</h1>
      {loading ? (
        <MediaGridSkeleton />
      ) : (
        <InfiniteScroll key={id} initialItems={items} fetchMore={fetchMore} mediaType="tv" totalPages={totalPages} />
      )}
    </div>
  );
}
