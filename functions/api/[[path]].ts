import { getApiKey, getBaseUrl, getTmdbAuth, setRuntimeEnv } from '../../src/lib/env';
import {
  getTrending,
  getPopularMovies,
  getTopRatedMovies,
  getNowPlayingMovies,
  getUpcomingMovies,
  getPopularTVShows,
  getTopRatedTVShows,
  getAiringTodayTVShows,
  getOnTheAirTVShows,
  discoverMovies,
  discoverTVShows,
  getHolidayMovies,
  getMovieDetails,
  getTVShowDetails,
  getTVSeasonDetails,
  getWatchProviders,
  getMoviesByGenre,
  getTVByGenre,
  getMoviesByCompany,
  getTVByNetwork,
  getMediaByLanguage,
  searchMulti,
} from '../../src/lib/tmdb';
import { getLanguageMovies, getLanguageSeries } from '../../src/lib/language-feeds';
import { isFeedLanguage, isMovieFeed, isTVFeed } from '../../src/lib/language-feed-config';
import { getDynamicCategories } from '../../src/lib/dynamic-categories';
import {
  createRequestToken,
  validateWithLogin,
  createSession,
  getAccountDetails,
  deleteSession,
  addToFavorites,
  addToWatchlist,
  rateMovie,
  rateTVShow,
  deleteMovieRating,
  deleteTVRating,
  getMovieAccountStates,
  getTVAccountStates,
} from '../../src/lib/auth';

interface PagesEnv {
  TMDB_API_KEY?: string;
  TMDB_BASE_URL?: string;
  [key: string]: unknown;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
  params: { path?: string | string[] };
}

const PUBLIC_CACHE_HEADER = 'public, max-age=120, s-maxage=600, stale-while-revalidate=300';

function json(data: unknown, status = 200, headers?: Record<string, string>, cacheable = false): Response {
  const baseHeaders: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (cacheable && status === 200) {
    baseHeaders['Cache-Control'] = PUBLIC_CACHE_HEADER;
  }
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...baseHeaders,
      ...headers,
    },
  });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const response = await handleRequest(context);
  const url = new URL(context.request.url);
  const method = context.request.method.toUpperCase();
  const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');

  if (
    method === 'GET' &&
    response.status === 200 &&
    route !== 'health' &&
    !route.startsWith('auth/') &&
    !route.startsWith('account/') &&
    !response.headers.has('Cache-Control')
  ) {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', PUBLIC_CACHE_HEADER);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
}

async function handleRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  setRuntimeEnv(env);

  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const segments = url.pathname
    .replace(/^\/api\/?/, '')
    .split('/')
    .filter(Boolean);
  const route = segments.join('/');
  const q = url.searchParams;

  // --- Health ---
  if (method === 'GET' && route === 'health') {
    const key = getApiKey();
    const auth = getTmdbAuth(`${getBaseUrl()}/configuration`, key);
    const result: Record<string, unknown> = {
      keyPresent: key.length > 0,
      keyLength: key.length,
      authMode: auth.mode,
      tmdbStatus: null,
      tmdbOk: false,
    };

    if (key) {
      try {
        const r = await fetch(auth.url, {
          headers: { Accept: 'application/json', ...auth.headers },
        });
        result.tmdbStatus = r.status;
        result.tmdbOk = r.ok;
      } catch (err) {
        result.error = err instanceof Error ? err.message : 'fetch failed';
      }
    }

    result.hint = !result.keyPresent
      ? 'TMDB_API_KEY (or TMDB_READ_ACCESS_TOKEN) is not set. Add a valid TMDB v3 API key (32 chars) or v4 Read Access Token (JWT) and redeploy.'
      : result.tmdbOk
        ? `Key works (using ${auth.mode} authentication).`
        : `Credential is present (${result.keyLength} chars, mode: ${auth.mode}) but TMDB rejected it (HTTP ${result.tmdbStatus ?? 'error'}).`;

    return json(result, 200, { 'Cache-Control': 'no-store' });
  }

  // --- Page data endpoints ---
  if (method === 'GET' && route === 'page/home') {
    const [
      trendingAll,
      holiday,
      langMovies,
      langSeries,
      popularMovies,
      topRatedMovies,
      popularTV,
      topRatedTV,
      actionMovies,
      comedyMovies,
      dramaMovies,
      scifiMovies,
      horrorMovies,
      comedyTV,
      dramaTV,
      crimeTV,
      scifiTV,
    ] = await Promise.all([
      getTrending('all', 'day'),
      getHolidayMovies(1),
      getLanguageMovies('ta', 'now-playing'),
      getLanguageSeries('ta', 'airing-today'),
      getPopularMovies(),
      getTopRatedMovies(),
      getPopularTVShows(),
      getTopRatedTVShows(),
      discoverMovies({ with_genres: '28' }),
      discoverMovies({ with_genres: '35' }),
      discoverMovies({ with_genres: '18' }),
      discoverMovies({ with_genres: '878' }),
      discoverMovies({ with_genres: '27' }),
      discoverTVShows({ with_genres: '35' }),
      discoverTVShows({ with_genres: '18' }),
      discoverTVShows({ with_genres: '80' }),
      discoverTVShows({ with_genres: '10765' }),
    ]);

    return json({
      trendingAll: trendingAll.results || [],
      holidayMovies: (holiday.results || []).filter((m) => m.poster_path),
      holidayTotal: holiday.total_results || 0,
      langMovies,
      langSeries,
      popularMovies: popularMovies.results || [],
      topRatedMovies: topRatedMovies.results || [],
      popularTV: popularTV.results || [],
      topRatedTV: topRatedTV.results || [],
      actionMovies: actionMovies.results || [],
      comedyMovies: comedyMovies.results || [],
      dramaMovies: dramaMovies.results || [],
      scifiMovies: scifiMovies.results || [],
      horrorMovies: horrorMovies.results || [],
      comedyTV: comedyTV.results || [],
      dramaTV: dramaTV.results || [],
      crimeTV: crimeTV.results || [],
      scifiTV: scifiTV.results || [],
    });
  }

  if (method === 'GET' && route === 'page/movies') {
    const [trending, nowPlaying, popular, upcoming, topRated, action, comedy, drama] = await Promise.all([
      getTrending('movie', 'day'),
      getNowPlayingMovies(),
      getPopularMovies(),
      getUpcomingMovies(),
      getTopRatedMovies(),
      discoverMovies({ with_genres: '28' }),
      discoverMovies({ with_genres: '35' }),
      discoverMovies({ with_genres: '18' }),
    ]);

    return json({
      trending: trending.results || [],
      nowPlaying: nowPlaying.results || [],
      popular: popular.results || [],
      upcoming: upcoming.results || [],
      topRated: topRated.results || [],
      action: action.results || [],
      comedy: comedy.results || [],
      drama: drama.results || [],
    });
  }

  if (method === 'GET' && route === 'page/tv') {
    const [trending, airingToday, onTheAir, popular, topRated, drama, comedy, crime, scifi] = await Promise.all([
      getTrending('tv', 'day'),
      getAiringTodayTVShows(),
      getOnTheAirTVShows(),
      getPopularTVShows(),
      getTopRatedTVShows(),
      discoverTVShows({ with_genres: '18' }),
      discoverTVShows({ with_genres: '35' }),
      discoverTVShows({ with_genres: '80' }),
      discoverTVShows({ with_genres: '10765' }),
    ]);

    return json({
      trending: trending.results || [],
      airingToday: airingToday.results || [],
      onTheAir: onTheAir.results || [],
      popular: popular.results || [],
      topRated: topRated.results || [],
      drama: drama.results || [],
      comedy: comedy.results || [],
      crime: crime.results || [],
      scifi: scifi.results || [],
    });
  }

  if (method === 'GET' && route === 'page/categories') {
    const data = await getDynamicCategories();
    return json(data);
  }

  if (method === 'GET' && segments[0] === 'details' && segments.length === 3) {
    const type = segments[1];
    const id = parseInt(segments[2], 10);
    if ((type !== 'movie' && type !== 'tv') || !Number.isInteger(id) || id <= 0) {
      return json({ error: 'Invalid parameters' }, 400);
    }
    const [details, providersData] = await Promise.all([
      type === 'movie' ? getMovieDetails(id) : getTVShowDetails(id),
      getWatchProviders(type, id).catch(() => null),
    ]);
    if (!details || !('id' in details) || !details.id) {
      return json({ error: 'Not found' }, 404);
    }
    const results = providersData?.results || {};
    const watchProviders = results.IN || results.US || Object.values(results)[0] || null;
    return json({ details, watchProviders });
  }

  if (method === 'GET' && segments[0] === 'list' && segments[1] === 'genre' && segments.length === 4) {
    const mediaType = segments[2] === 'tv' ? 'tv' : 'movie';
    const id = parseInt(segments[3], 10);
    const page = parseInt(q.get('page') || '1', 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = mediaType === 'tv' ? await getTVByGenre(id, page) : await getMoviesByGenre(id, page);
    return json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: mediaType })),
    });
  }

  if (method === 'GET' && segments[0] === 'list' && segments[1] === 'language' && segments.length === 3) {
    const code = segments[2].toLowerCase();
    const page = parseInt(q.get('page') || '1', 10) || 1;
    if (!/^[a-z]{2,3}$/.test(code)) {
      return json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getMediaByLanguage(code, page);
    return json(data);
  }

  if (method === 'GET' && segments[0] === 'list' && segments[1] === 'studio' && segments.length === 3) {
    const id = parseInt(segments[2], 10);
    const page = parseInt(q.get('page') || '1', 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getMoviesByCompany(id, page);
    return json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: 'movie' })),
    });
  }

  if (method === 'GET' && segments[0] === 'list' && segments[1] === 'network' && segments.length === 3) {
    const id = parseInt(segments[2], 10);
    const page = parseInt(q.get('page') || '1', 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getTVByNetwork(id, page);
    return json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: 'tv' })),
    });
  }

  // --- Standard /api/* routes ---
  if (method === 'GET' && route === 'trending/movie/day') {
    return json(await getTrending('movie', 'day'));
  }

  if (method === 'GET' && route === 'trending/tv/day') {
    return json(await getTrending('tv', 'day'));
  }

  if (method === 'GET' && segments[0] === 'discover' && segments.length === 2) {
    const mediaType = segments[1] === 'tv' ? 'tv' : 'movie';
    const page = parseInt(q.get('page') || '1', 10) || 1;
    const genre = q.get('genre') || '';
    const company = q.get('company') || '';
    const network = q.get('network') || '';
    const sort = q.get('sort') || 'popularity.desc';
    const lang = q.get('lang') || '';

    if (lang) {
      return json(await getMediaByLanguage(lang, page));
    }

    const params: Record<string, string> = { sort_by: sort };
    if (genre) params.with_genres = genre;
    if (mediaType === 'movie' && company) params.with_companies = company;
    if (mediaType === 'tv' && network) params.with_networks = network;

    const data = mediaType === 'tv' ? await discoverTVShows(params, page) : await discoverMovies(params, page);
    return json({
      results: (data.results || []).map((item) => ({ ...item, media_type: mediaType })),
      total_pages: data.total_pages || 0,
      total_results: data.total_results || 0,
      page: data.page || page,
    });
  }

  if (method === 'GET' && route === 'search') {
    const query = q.get('q') || '';
    if (!query) return json({ results: [] });
    const data = await searchMulti(query, 1);
    const filtered = (Array.isArray(data?.results) ? data.results : [])
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .slice(0, 8);
    return json({ results: filtered });
  }

  if (method === 'GET' && route === 'search/multi') {
    const query = q.get('q') || '';
    const page = parseInt(q.get('page') || '1', 10) || 1;
    if (!query) return json({ results: [], total_pages: 0, total_results: 0, page });
    const data = await searchMulti(query, page);
    const filtered = (Array.isArray(data?.results) ? data.results : []).filter(
      (item) => item.media_type === 'movie' || item.media_type === 'tv'
    );
    return json({
      results: filtered,
      total_pages: data?.total_pages || 0,
      total_results: data?.total_results || 0,
      page: data?.page || page,
    });
  }

  if (method === 'GET' && route === 'language-feed') {
    const kind = q.get('kind') || '';
    const lang = q.get('lang') || '';
    const feed = q.get('feed') || '';
    if (!isFeedLanguage(lang)) return json({ error: 'Invalid language' }, 400);
    try {
      let results;
      if (kind === 'movie' && isMovieFeed(feed)) {
        results = (await getLanguageMovies(lang, feed)).map((m) => ({ ...m, media_type: 'movie' as const }));
      } else if (kind === 'tv' && isTVFeed(feed)) {
        results = (await getLanguageSeries(lang, feed)).map((s) => ({ ...s, media_type: 'tv' as const }));
      } else {
        return json({ error: 'Invalid kind or feed' }, 400);
      }
      return json({ results });
    } catch {
      return json({ results: [] });
    }
  }

  if (method === 'GET' && segments[0] === 'images' && segments.length === 3) {
    const type = segments[1];
    const id = segments[2];
    if ((type !== 'movie' && type !== 'tv') || !/^\d+$/.test(id)) {
      return json({ logo: null }, 400);
    }
    const apiKey = getApiKey();
    if (!apiKey) return json({ logo: null });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${type}/${id}/images`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return json({ logo: null });
      const data = (await r.json()) as { logos?: Array<{ iso_639_1: string; file_path: string }> };
      const englishLogo = data.logos?.find((l) => l.iso_639_1 === 'en');
      const logo = englishLogo?.file_path || data.logos?.[0]?.file_path || null;
      return json({ logo });
    } catch {
      return json({ logo: null });
    }
  }

  if (method === 'GET' && route === 'more-like-this') {
    const id = q.get('id') || '';
    const type = q.get('type') || '';
    const page = q.get('page') || '1';
    const source = q.get('source') || 'recommendations';
    if (!id || !type || !/^\d+$/.test(id) || !/^\d+$/.test(page)) {
      return json({ error: 'Invalid parameters' }, 400);
    }
    if (!['movie', 'tv'].includes(type) || !['recommendations', 'similar'].includes(source)) {
      return json({ error: 'Invalid type or source' }, 400);
    }
    const apiKey = getApiKey();
    if (!apiKey) return json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${type}/${id}/${source}?page=${page}`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
      const data = (await r.json()) as { results?: unknown[]; page?: number; total_pages?: number; total_results?: number };
      return json({
        results: Array.isArray(data?.results) ? data.results : [],
        page: data?.page || Number(page),
        total_pages: data?.total_pages || 0,
        total_results: data?.total_results || 0,
      });
    } catch {
      return json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    }
  }

  if (method === 'GET' && segments[0] === 'person' && segments.length === 2) {
    const personId = segments[1];
    if (!/^\d+$/.test(personId)) return json({ error: 'Invalid person id' }, 400);
    const apiKey = getApiKey();
    if (!apiKey) return json({ error: 'Person unavailable' }, 404);
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/person/${personId}?append_to_response=combined_credits,images`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return json({ error: 'Person not found' }, 404);
      return json(await r.json());
    } catch {
      return json({ error: 'Failed to fetch person' }, 500);
    }
  }

  if (method === 'GET' && route === 'trailer') {
    const mediaType = q.get('mediaType') || '';
    const id = q.get('id') || '';
    if ((mediaType !== 'movie' && mediaType !== 'tv') || !/^\d+$/.test(id)) {
      return json({ error: 'Invalid parameters' }, 400);
    }
    const apiKey = getApiKey();
    if (!apiKey) return json({ error: 'No trailer found' }, 404);
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${mediaType}/${id}/videos`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return json({ error: 'No trailer found' }, 404);
      const data = (await r.json()) as {
        results?: Array<{ type: string; site: string; official?: boolean; key: string; name: string }>;
      };
      const videos = Array.isArray(data?.results) ? data.results : [];
      const trailer =
        videos.find((v) => v.type === 'Trailer' && v.site === 'YouTube' && v.official) ||
        videos.find((v) => v.type === 'Trailer' && v.site === 'YouTube') ||
        videos.find((v) => v.type === 'Teaser' && v.site === 'YouTube') ||
        videos.find((v) => v.site === 'YouTube');
      if (!trailer) return json({ error: 'No trailer found' }, 404);
      return json({ key: trailer.key, name: trailer.name, type: trailer.type });
    } catch {
      return json({ error: 'No trailer found' }, 404);
    }
  }

  if (method === 'GET' && route === 'tv/season') {
    const id = parseInt(q.get('id') || '', 10);
    const season = parseInt(q.get('season') || '1', 10);
    if (isNaN(id) || isNaN(season) || id <= 0 || season < 0) {
      return json({ error: 'Invalid id or season parameter' }, 400);
    }
    try {
      const data = await getTVSeasonDetails(id, season);
      if (!data || !Array.isArray(data.episodes)) {
        return json({ error: 'Season episodes not found' }, 404);
      }
      return json(data);
    } catch {
      return json({ error: 'Failed to fetch season details' }, 500);
    }
  }

  // --- Auth & Account routes ---
  if (method === 'POST' && route === 'auth/login') {
    try {
      const { username, password } = await readJsonBody(request);
      if (!username || !password) {
        return json({ error: 'Username and password are required' }, 400);
      }
      const requestToken = await createRequestToken();
      const validatedToken = await validateWithLogin(String(username), String(password), requestToken);
      const sessionId = await createSession(validatedToken);
      const user = await getAccountDetails(sessionId);
      return json({ success: true, sessionId, user });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Login failed' }, 401);
    }
  }

  if (method === 'POST' && route === 'auth/logout') {
    try {
      const { sessionId } = await readJsonBody(request);
      if (!sessionId) return json({ error: 'Session ID is required' }, 400);
      const success = await deleteSession(String(sessionId));
      return json({ success });
    } catch {
      return json({ error: 'Logout failed' }, 500);
    }
  }

  if (method === 'GET' && route === 'account/lists') {
    try {
      const accountId = q.get('accountId') || '';
      const sessionId = q.get('sessionId') || '';
      const listType = q.get('listType') || '';
      const mediaType = q.get('mediaType') || '';
      const page = q.get('page') || '1';
      if (!accountId || !sessionId || !listType || !mediaType) {
        return json({ error: 'Missing required fields' }, 400);
      }
      if (!/^\d+$/.test(accountId) || !/^\d+$/.test(page)) {
        return json({ error: 'Invalid accountId or page' }, 400);
      }
      if (mediaType !== 'movies' && mediaType !== 'tv') {
        return json({ error: 'Invalid media type' }, 400);
      }
      const segment =
        listType === 'watchlist' ? 'watchlist' : listType === 'favorites' ? 'favorite' : listType === 'rated' ? 'rated' : '';
      if (!segment) return json({ error: 'Invalid list type' }, 400);
      const apiKey = getApiKey();
      if (!apiKey) return json({ results: [], total_pages: 0, total_results: 0, page: Number(page) });
      const auth = getTmdbAuth(
        `${getBaseUrl()}/account/${accountId}/${segment}/${mediaType}?session_id=${encodeURIComponent(sessionId)}&sort_by=created_at.desc&page=${page}`,
        apiKey
      );
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return json({ results: [], total_pages: 0, total_results: 0, page: Number(page) });
      return json(await r.json());
    } catch {
      return json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
  }

  if (method === 'GET' && route === 'account/states') {
    try {
      const mediaType = q.get('mediaType') || '';
      const mediaId = parseInt(q.get('mediaId') || '', 10);
      const sessionId = q.get('sessionId') || '';
      if (!mediaType || isNaN(mediaId) || !sessionId) {
        return json({ error: 'Missing required fields' }, 400);
      }
      const states =
        mediaType === 'movie'
          ? await getMovieAccountStates(mediaId, sessionId)
          : mediaType === 'tv'
            ? await getTVAccountStates(mediaId, sessionId)
            : null;
      if (!states) return json({ error: 'Invalid media type' }, 400);
      return json(states);
    } catch {
      return json({ error: 'Failed to get account states' }, 500);
    }
  }

  if (method === 'POST' && route === 'account/favorite') {
    try {
      const { accountId, mediaType, mediaId, favorite, sessionId } = await readJsonBody(request);
      if (!accountId || !mediaType || !mediaId || typeof favorite !== 'boolean' || !sessionId) {
        return json({ error: 'Missing required fields' }, 400);
      }
      if (mediaType !== 'movie' && mediaType !== 'tv') {
        return json({ error: 'Invalid media type' }, 400);
      }
      const accId = Number(accountId);
      const id = Number(mediaId);
      if (!Number.isInteger(accId) || accId <= 0 || !Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid accountId or mediaId' }, 400);
      }
      const success = await addToFavorites(accId, mediaType, id, favorite, String(sessionId));
      return json({ success });
    } catch {
      return json({ error: 'Failed to update favorite' }, 500);
    }
  }

  if (method === 'POST' && route === 'account/watchlist') {
    try {
      const { accountId, mediaType, mediaId, watchlist, sessionId } = await readJsonBody(request);
      if (!accountId || !mediaType || !mediaId || typeof watchlist !== 'boolean' || !sessionId) {
        return json({ error: 'Missing required fields' }, 400);
      }
      if (mediaType !== 'movie' && mediaType !== 'tv') {
        return json({ error: 'Invalid media type' }, 400);
      }
      const accId = Number(accountId);
      const id = Number(mediaId);
      if (!Number.isInteger(accId) || accId <= 0 || !Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid accountId or mediaId' }, 400);
      }
      const success = await addToWatchlist(accId, mediaType, id, watchlist, String(sessionId));
      return json({ success });
    } catch {
      return json({ error: 'Failed to update watchlist' }, 500);
    }
  }

  if (method === 'POST' && route === 'account/rate') {
    try {
      const { mediaType, mediaId, rating, sessionId } = await readJsonBody(request);
      if (!mediaType || !mediaId || !sessionId) {
        return json({ error: 'Missing required fields' }, 400);
      }
      if (mediaType !== 'movie' && mediaType !== 'tv') {
        return json({ error: 'Invalid media type' }, 400);
      }
      const id = Number(mediaId);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid media id' }, 400);
      }
      let success = false;
      if (rating === null || rating === 0) {
        success =
          mediaType === 'movie'
            ? await deleteMovieRating(id, String(sessionId))
            : await deleteTVRating(id, String(sessionId));
      } else {
        const value = Number(rating);
        if (!Number.isFinite(value) || value < 0.5 || value > 10 || (value * 2) % 1 !== 0) {
          return json({ error: 'Rating must be 0.5 - 10' }, 400);
        }
        success =
          mediaType === 'movie'
            ? await rateMovie(id, value, String(sessionId))
            : await rateTVShow(id, value, String(sessionId));
      }
      return json({ success });
    } catch {
      return json({ error: 'Failed to rate' }, 500);
    }
  }

  return json({ error: 'API route not found' }, 404);
}
