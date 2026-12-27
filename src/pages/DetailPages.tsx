import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getBackdropUrl, getImageUrl } from '@/lib/tmdb';
import { formatDate, formatRuntime } from '@/lib/utils';
import { CastRow, CircularRating, MoreLikeThis, StreamingSection } from '@/components/ui';
import { NotFoundPage } from './NotFoundPage';
import type { MovieDetails, TVShowDetails } from '@/types/tmdb';
import { IconLoader2 } from '@tabler/icons-react';
import { fetchCachedJson, getCachedJson } from '@/lib/client-cache';
import { site_brand } from '../../config.js';

const formatBudget = (amount: number) => {
  if (!amount) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
};

export function MovieDetailPage() {
  const { id = '' } = useParams();
  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [watchProviders, setWatchProviders] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);

  useEffect(() => {
    let active = true;
    const url = `/api/details/movie/${id}`;
    const hit = getCachedJson<{ details?: MovieDetails; watchProviders?: any }>(url);
    if (hit?.details?.id) {
      setMovie(hit.details);
      setWatchProviders(hit.watchProviders || null);
      setNotFoundError(false);
      setLoading(false);
      document.title = `${hit.details.title} | ${site_brand}`;
      return;
    }
    setLoading(true);
    setNotFoundError(false);
    fetchCachedJson<{ details?: MovieDetails; watchProviders?: any }>(url)
      .then((json) => {
        if (!active) return;
        if (!json?.details?.id) {
          setNotFoundError(true);
          return;
        }
        setMovie(json.details);
        setWatchProviders(json.watchProviders || null);
        document.title = `${json.details.title} | ${site_brand}`;
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <IconLoader2 className="w-12 h-12 text-primary animate-spin" />
      </div>
    );
  }
  if (notFoundError || !movie) return <NotFoundPage />;

  return (
    <div className="min-h-screen bg-black">
      <div className="relative h-[50vh] sm:h-[60vh] md:h-[70vh] lg:h-[80vh] w-full overflow-hidden">
        <img
          src={getBackdropUrl(movie.backdrop_path)}
          alt={movie.title}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/40 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 md:hidden">
          <div className="flex items-end gap-4">
            <div className="flex-shrink-0 w-24 sm:w-32">
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/20">
                <img src={getImageUrl(movie.poster_path, 'w342')} alt={movie.title} className="w-full h-full object-cover" />
                <div className="absolute top-2 right-2">
                  <CircularRating rating={movie.vote_average} size="sm" />
                </div>
              </div>
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <span className="inline-block px-2 py-0.5 bg-primary/90 rounded-full text-[10px] font-semibold text-white uppercase">
                Movie
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-white line-clamp-2">{movie.title}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
                <span>{formatDate(movie.release_date)}</span>
                {movie.runtime > 0 && (
                  <>
                    <span>•</span>
                    <span>{formatRuntime(movie.runtime)}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="hidden md:block absolute bottom-0 left-0 right-0 p-8 lg:p-12 xl:p-16">
          <div className="max-w-7xl mx-auto flex gap-8 items-end">
            <div className="flex-shrink-0 w-48 lg:w-56 xl:w-64">
              <div className="relative aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_25px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/10">
                <img src={getImageUrl(movie.poster_path, 'w500')} alt={movie.title} className="w-full h-full object-cover" />
                <div className="absolute top-3 right-3">
                  <CircularRating rating={movie.vote_average} size="md" />
                </div>
              </div>
            </div>
            <div className="flex-1 space-y-4 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-3 py-1 bg-primary/90 backdrop-blur-sm rounded-full text-xs font-semibold text-white uppercase tracking-wide">
                  Movie
                </span>
                {movie.status && (
                  <span className="px-3 py-1 bg-white/10 backdrop-blur-sm rounded-full text-xs font-medium text-white/80">
                    {movie.status}
                  </span>
                )}
              </div>
              <h1 className="text-3xl lg:text-4xl xl:text-5xl font-bold text-white tracking-tight">{movie.title}</h1>
              {movie.tagline && <p className="text-base lg:text-lg text-white/60 italic font-light">&ldquo;{movie.tagline}&rdquo;</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/70">
                <span>{formatDate(movie.release_date)}</span>
                {movie.runtime > 0 && (
                  <>
                    <span className="w-1 h-1 rounded-full bg-white/40" />
                    <span>{formatRuntime(movie.runtime)}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 bg-black">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 pb-16 pt-6 md:pt-8 space-y-6 md:space-y-8">
          {movie.tagline && <p className="md:hidden text-sm text-white/60 italic">&ldquo;{movie.tagline}&rdquo;</p>}

          <StreamingSection
            mediaId={movie.id}
            mediaType="movie"
            title={movie.title}
            overview={movie.overview}
            voteAverage={movie.vote_average}
            genres={movie.genres}
            posterPath={movie.poster_path}
            backdropPath={movie.backdrop_path}
            imdbId={movie.imdb_id}
            watchProviders={watchProviders}
          />

          {(formatBudget(movie.budget) || formatBudget(movie.revenue)) && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {formatBudget(movie.budget) && (
                <div className="p-3 sm:p-4 bg-white/5 rounded-xl border border-white/5">
                  <div className="text-xs sm:text-sm text-white/50 mb-1">Budget</div>
                  <div className="text-sm sm:text-base lg:text-lg font-semibold text-white truncate">{formatBudget(movie.budget)}</div>
                </div>
              )}
              {formatBudget(movie.revenue) && (
                <div className="p-3 sm:p-4 bg-white/5 rounded-xl border border-white/5">
                  <div className="text-xs sm:text-sm text-white/50 mb-1">Revenue</div>
                  <div className="text-sm sm:text-base lg:text-lg font-semibold text-green-400 truncate">{formatBudget(movie.revenue)}</div>
                </div>
              )}
            </div>
          )}

          {movie.production_companies && movie.production_companies.length > 0 && (
            <div className="space-y-2 sm:space-y-3">
              <h3 className="text-xs sm:text-sm font-medium text-white/50 uppercase tracking-wider">Production</h3>
              <div className="flex flex-wrap gap-2">
                {movie.production_companies.slice(0, 4).map((company) => (
                  <Link
                    key={company.id}
                    to={`/studio/${company.id}`}
                    className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/5 hover:bg-white/10 rounded-xl text-xs sm:text-sm text-white/70 hover:text-white transition-all border border-white/5 hover:border-white/10"
                  >
                    {company.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {movie.credits?.cast && movie.credits.cast.length > 0 && (
            <div className="mt-10 sm:mt-12 lg:mt-16">
              <CastRow cast={movie.credits.cast} />
            </div>
          )}

          {((movie.recommendations?.results && movie.recommendations.results.length > 0) ||
            (movie.similar?.results && movie.similar.results.length > 0)) && (
            <MoreLikeThis
              mediaId={movie.id}
              mediaType="movie"
              initialItems={[...(movie.recommendations?.results || []), ...(movie.similar?.results || [])]
                .filter((item, index, self) => index === self.findIndex((t) => t.id === item.id))
                .slice(0, 12)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function TVDetailPage() {
  const { id = '' } = useParams();
  const [show, setShow] = useState<TVShowDetails | null>(null);
  const [watchProviders, setWatchProviders] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);

  useEffect(() => {
    let active = true;
    const url = `/api/details/tv/${id}`;
    const hit = getCachedJson<{ details?: TVShowDetails; watchProviders?: any }>(url);
    if (hit?.details?.id) {
      setShow(hit.details);
      setWatchProviders(hit.watchProviders || null);
      setNotFoundError(false);
      setLoading(false);
      document.title = `${hit.details.name} | ${site_brand}`;
      return;
    }
    setLoading(true);
    setNotFoundError(false);
    fetchCachedJson<{ details?: TVShowDetails; watchProviders?: any }>(url)
      .then((json) => {
        if (!active) return;
        if (!json?.details?.id) {
          setNotFoundError(true);
          return;
        }
        setShow(json.details);
        setWatchProviders(json.watchProviders || null);
        document.title = `${json.details.name} | ${site_brand}`;
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <IconLoader2 className="w-12 h-12 text-primary animate-spin" />
      </div>
    );
  }
  if (notFoundError || !show) return <NotFoundPage />;

  return (
    <div className="min-h-screen bg-black">
      <div className="relative h-[50vh] sm:h-[60vh] md:h-[70vh] lg:h-[80vh] w-full overflow-hidden">
        <img
          src={getBackdropUrl(show.backdrop_path)}
          alt={show.name}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/40 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 md:hidden">
          <div className="flex items-end gap-4">
            <div className="flex-shrink-0 w-24 sm:w-32">
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/20">
                <img src={getImageUrl(show.poster_path, 'w342')} alt={show.name} className="w-full h-full object-cover" />
                <div className="absolute top-2 right-2">
                  <CircularRating rating={show.vote_average} size="sm" />
                </div>
              </div>
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 bg-primary/90 rounded-full text-[10px] font-semibold text-white uppercase">TV Series</span>
                <span className="px-2 py-0.5 bg-white/10 rounded-full text-[10px] text-white/70">{show.status}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white line-clamp-2">{show.name}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
                <span>{formatDate(show.first_air_date)}</span>
                <span>•</span>
                <span>
                  {show.number_of_seasons}S • {show.number_of_episodes}E
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden md:block absolute bottom-0 left-0 right-0 p-8 lg:p-12 xl:p-16">
          <div className="max-w-7xl mx-auto flex gap-8 items-end">
            <div className="flex-shrink-0 w-48 lg:w-56 xl:w-64">
              <div className="relative aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_25px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/10">
                <img src={getImageUrl(show.poster_path, 'w500')} alt={show.name} className="w-full h-full object-cover" />
                <div className="absolute top-3 right-3">
                  <CircularRating rating={show.vote_average} size="md" />
                </div>
              </div>
            </div>
            <div className="flex-1 space-y-4 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-3 py-1 bg-primary/90 backdrop-blur-sm rounded-full text-xs font-semibold text-white uppercase tracking-wide">
                  TV Series
                </span>
                <span className="px-3 py-1 bg-white/10 backdrop-blur-sm rounded-full text-xs font-medium text-white/80">
                  {show.status}
                </span>
              </div>
              <h1 className="text-3xl lg:text-4xl xl:text-5xl font-bold text-white tracking-tight">{show.name}</h1>
              {show.tagline && <p className="text-base lg:text-lg text-white/60 italic font-light">&ldquo;{show.tagline}&rdquo;</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/70">
                <span>{formatDate(show.first_air_date)}</span>
                <span className="w-1 h-1 rounded-full bg-white/40" />
                <span>
                  {show.number_of_seasons} Season{show.number_of_seasons !== 1 ? 's' : ''}
                </span>
                <span className="w-1 h-1 rounded-full bg-white/40" />
                <span>
                  {show.number_of_episodes} Episode{show.number_of_episodes !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 bg-black">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 pb-16 pt-6 md:pt-8 space-y-6 md:space-y-8">
          {show.tagline && <p className="md:hidden text-sm text-white/60 italic">&ldquo;{show.tagline}&rdquo;</p>}

          <StreamingSection
            mediaId={show.id}
            mediaType="tv"
            title={show.name}
            overview={show.overview}
            voteAverage={show.vote_average}
            genres={show.genres}
            posterPath={show.poster_path}
            backdropPath={show.backdrop_path}
            seasons={show.seasons}
            watchProviders={watchProviders}
          />

          {show.networks && show.networks.length > 0 && (
            <div className="space-y-2 sm:space-y-3">
              <h3 className="text-xs sm:text-sm font-medium text-white/50 uppercase tracking-wider">Networks</h3>
              <div className="flex flex-wrap gap-2">
                {show.networks.map((network) => (
                  <Link
                    key={network.id}
                    to={`/network/${network.id}`}
                    className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/5 hover:bg-white/10 rounded-xl text-xs sm:text-sm text-white/70 hover:text-white transition-all border border-white/5 hover:border-white/10"
                  >
                    {network.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {show.created_by && show.created_by.length > 0 && (
            <div className="space-y-2 sm:space-y-3">
              <h3 className="text-xs sm:text-sm font-medium text-white/50 uppercase tracking-wider">Created By</h3>
              <div className="flex flex-wrap gap-2">
                {show.created_by.map((creator) => (
                  <span
                    key={creator.id}
                    className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/5 rounded-xl text-xs sm:text-sm text-white/80 border border-white/5"
                  >
                    {creator.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {show.credits?.cast && show.credits.cast.length > 0 && (
            <div className="mt-10 sm:mt-12 lg:mt-16">
              <CastRow cast={show.credits.cast} />
            </div>
          )}

          {((show.recommendations?.results && show.recommendations.results.length > 0) ||
            (show.similar?.results && show.similar.results.length > 0)) && (
            <MoreLikeThis
              mediaId={show.id}
              mediaType="tv"
              initialItems={[...(show.recommendations?.results || []), ...(show.similar?.results || [])]
                .filter((item, index, self) => index === self.findIndex((t) => t.id === item.id))
                .slice(0, 12)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
