import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { InfiniteScroll, MediaGridSkeleton } from '@/components/ui';
import { site_brand } from '../../config.js';

interface SearchItem {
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
}

export function SearchPage() {
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const [items, setItems] = useState<SearchItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = query ? `Search: ${query} | ${site_brand}` : `Search | ${site_brand}`;
  }, [query]);

  useEffect(() => {
    if (!query.trim()) {
      setItems([]);
      setTotalPages(0);
      setTotalResults(0);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    fetch(`/api/search/multi?q=${encodeURIComponent(query)}&page=1`)
      .then((res) => (res.ok ? res.json() : { results: [], total_pages: 0, total_results: 0 }))
      .then((data) => {
        if (!active) return;
        const filtered: SearchItem[] = Array.isArray(data?.results)
          ? data.results
              .filter((item: SearchItem) => item.media_type === 'movie' || item.media_type === 'tv')
              .map((item: SearchItem) => ({
                id: item.id,
                title: item.title,
                name: item.name,
                overview: item.overview,
                poster_path: item.poster_path,
                backdrop_path: item.backdrop_path,
                vote_average: item.vote_average,
                release_date: item.release_date,
                first_air_date: item.first_air_date,
                media_type: item.media_type as 'movie' | 'tv',
              }))
          : [];
        setItems(filtered);
        setTotalPages(data?.total_pages || 0);
        setTotalResults(data?.total_results || filtered.length);
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
        setTotalPages(0);
        setTotalResults(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query]);

  const fetchMore = async (page: number) => {
    const res = await fetch(`/api/search/multi?q=${encodeURIComponent(query)}&page=${page}`);
    if (!res.ok) return { results: [], total_pages: 0 };
    return res.json();
  };

  return (
    <div className="min-h-screen pt-24 md:pt-28 pb-16">
      <div className="px-4 md:px-8 lg:px-12">
        {!query ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <svg
              className="w-16 h-16 text-white/20 mb-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <h2 className="text-xl font-medium text-white/60 mb-2">Search for movies and TV shows</h2>
            <p className="text-white/40">Enter a title to get started</p>
          </div>
        ) : loading ? (
          <MediaGridSkeleton />
        ) : !items.length ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <svg
              className="w-16 h-16 text-white/20 mb-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <h2 className="text-xl font-medium text-white/60 mb-2">No results found</h2>
            <p className="text-white/40">Try searching for something else</p>
          </div>
        ) : (
          <>
            <p className="text-white/60 mb-6">
              Found {totalResults.toLocaleString()} results for &quot;{query}&quot;
            </p>
            <InfiniteScroll
              key={query}
              initialItems={items}
              fetchMore={fetchMore}
              totalPages={totalPages}
            />
          </>
        )}
      </div>
    </div>
  );
}

export default SearchPage;
