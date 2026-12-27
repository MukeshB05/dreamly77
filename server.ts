import express, { type Request, type Response } from 'express';
import dns from 'node:dns';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getApiKey, getBaseUrl, getTmdbAuth } from './src/lib/env';

dns.setDefaultResultOrder('ipv4first');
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
} from './src/lib/tmdb';
import { getLanguageMovies, getLanguageSeries } from './src/lib/language-feeds';
import { isFeedLanguage, isMovieFeed, isTVFeed } from './src/lib/language-feed-config';
import { getDynamicCategories } from './src/lib/dynamic-categories';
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
} from './src/lib/auth';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json());

  // Public CDN/browser caching for read-only catalog API routes
  app.use('/api', (req: Request, res: Response, next) => {
    if (req.method === 'GET') {
      const p = req.path;
      if (
        p !== '/health' &&
        !p.startsWith('/auth/') &&
        !p.startsWith('/account/')
      ) {
        res.set('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=300');
      }
    }
    next();
  });

  // --- Health ---
  app.get('/api/health', async (_req: Request, res: Response) => {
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
      ? 'TMDB_API_KEY (or TMDB_READ_ACCESS_TOKEN) is not set. Add a valid TMDB v3 API key (32 chars) or v4 Read Access Token (JWT) and restart.'
      : result.tmdbOk
        ? `Key works (using ${auth.mode} authentication).`
        : `Credential is present (${result.keyLength} chars, mode: ${auth.mode}) but TMDB rejected it (HTTP ${result.tmdbStatus ?? 'error'}).`;

    res.set('Cache-Control', 'no-store').json(result);
  });

  // --- Page data endpoints (aggregate TMDB calls server-side so key stays private) ---
  app.get('/api/page/home', async (_req: Request, res: Response) => {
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

    res.json({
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
  });

  app.get('/api/page/movies', async (_req: Request, res: Response) => {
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

    res.json({
      trending: trending.results || [],
      nowPlaying: nowPlaying.results || [],
      popular: popular.results || [],
      upcoming: upcoming.results || [],
      topRated: topRated.results || [],
      action: action.results || [],
      comedy: comedy.results || [],
      drama: drama.results || [],
    });
  });

  app.get('/api/page/tv', async (_req: Request, res: Response) => {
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

    res.json({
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
  });

  app.get('/api/page/categories', async (_req: Request, res: Response) => {
    const data = await getDynamicCategories();
    res.json(data);
  });

  app.get('/api/details/:type/:id', async (req: Request, res: Response) => {
    const type = String(req.params.type || '');
    const id = parseInt(String(req.params.id || ''), 10);
    if ((type !== 'movie' && type !== 'tv') || !Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid parameters' });
    }
    const [details, providersData] = await Promise.all([
      type === 'movie' ? getMovieDetails(id) : getTVShowDetails(id),
      getWatchProviders(type, id).catch(() => null),
    ]);
    if (!details || !('id' in details) || !details.id) {
      return res.status(404).json({ error: 'Not found' });
    }
    const results = providersData?.results || {};
    const watchProviders = results.IN || results.US || Object.values(results)[0] || null;
    return res.json({ details, watchProviders });
  });

  app.get('/api/list/genre/:mediaType/:id', async (req: Request, res: Response) => {
    const mediaType = String(req.params.mediaType) === 'tv' ? 'tv' : 'movie';
    const id = parseInt(String(req.params.id || ''), 10);
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = mediaType === 'tv' ? await getTVByGenre(id, page) : await getMoviesByGenre(id, page);
    return res.json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: mediaType })),
    });
  });

  app.get('/api/list/language/:code', async (req: Request, res: Response) => {
    const code = String(req.params.code || '').toLowerCase();
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    if (!/^[a-z]{2,3}$/.test(code)) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getMediaByLanguage(code, page);
    return res.json(data);
  });

  app.get('/api/list/studio/:id', async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id || ''), 10);
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getMoviesByCompany(id, page);
    return res.json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: 'movie' })),
    });
  });

  app.get('/api/list/network/:id', async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id || ''), 10);
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getTVByNetwork(id, page);
    return res.json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: 'tv' })),
    });
  });

  // --- Standard /api/* routes (preserving exact Next.js API contracts) ---
  app.get('/api/trending/movie/day', async (_req: Request, res: Response) => {
    res.json(await getTrending('movie', 'day'));
  });

  app.get('/api/trending/tv/day', async (_req: Request, res: Response) => {
    res.json(await getTrending('tv', 'day'));
  });

  app.get('/api/discover/:type', async (req: Request, res: Response) => {
    const mediaType = req.params.type === 'tv' ? 'tv' : 'movie';
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    const genre = req.query.genre ? String(req.query.genre) : '';
    const company = req.query.company ? String(req.query.company) : '';
    const network = req.query.network ? String(req.query.network) : '';
    const sort = req.query.sort ? String(req.query.sort) : 'popularity.desc';
    const lang = req.query.lang ? String(req.query.lang) : '';

    if (lang) {
      const data = await getMediaByLanguage(lang, page);
      return res.json(data);
    }

    const params: Record<string, string> = { sort_by: sort };
    if (genre) params.with_genres = genre;
    if (mediaType === 'movie' && company) params.with_companies = company;
    if (mediaType === 'tv' && network) params.with_networks = network;

    const data = mediaType === 'tv' ? await discoverTVShows(params, page) : await discoverMovies(params, page);
    return res.json({
      results: (data.results || []).map((item) => ({ ...item, media_type: mediaType })),
      total_pages: data.total_pages || 0,
      total_results: data.total_results || 0,
      page: data.page || page,
    });
  });

  app.get('/api/search', async (req: Request, res: Response) => {
    const query = String(req.query.q || '');
    if (!query) return res.json({ results: [] });
    const data = await searchMulti(query, 1);
    const filtered = (Array.isArray(data?.results) ? data.results : [])
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .slice(0, 8);
    return res.json({ results: filtered });
  });

  app.get('/api/search/multi', async (req: Request, res: Response) => {
    const query = String(req.query.q || '');
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    if (!query) return res.json({ results: [], total_pages: 0, total_results: 0, page });
    const data = await searchMulti(query, page);
    const filtered = (Array.isArray(data?.results) ? data.results : []).filter(
      (item) => item.media_type === 'movie' || item.media_type === 'tv'
    );
    return res.json({
      results: filtered,
      total_pages: data?.total_pages || 0,
      total_results: data?.total_results || 0,
      page: data?.page || page,
    });
  });

  app.get('/api/language-feed', async (req: Request, res: Response) => {
    const kind = String(req.query.kind || '');
    const lang = String(req.query.lang || '');
    const feed = String(req.query.feed || '');
    if (!isFeedLanguage(lang)) return res.status(400).json({ error: 'Invalid language' });
    try {
      let results;
      if (kind === 'movie' && isMovieFeed(feed)) {
        results = (await getLanguageMovies(lang, feed)).map((m) => ({ ...m, media_type: 'movie' as const }));
      } else if (kind === 'tv' && isTVFeed(feed)) {
        results = (await getLanguageSeries(lang, feed)).map((s) => ({ ...s, media_type: 'tv' as const }));
      } else {
        return res.status(400).json({ error: 'Invalid kind or feed' });
      }
      return res.json({ results });
    } catch {
      return res.json({ results: [] });
    }
  });

  app.get('/api/images/:type/:id', async (req: Request, res: Response) => {
    const type = String(req.params.type || '');
    const id = String(req.params.id || '');
    if ((type !== 'movie' && type !== 'tv') || !/^\d+$/.test(id)) {
      return res.status(400).json({ logo: null });
    }
    const apiKey = getApiKey();
    if (!apiKey) return res.json({ logo: null });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${type}/${id}/images`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return res.json({ logo: null });
      const data = await r.json();
      const englishLogo = data.logos?.find((l: { iso_639_1: string }) => l.iso_639_1 === 'en');
      const logo = englishLogo?.file_path || data.logos?.[0]?.file_path || null;
      return res.json({ logo });
    } catch {
      return res.json({ logo: null });
    }
  });

  app.get('/api/more-like-this', async (req: Request, res: Response) => {
    const id = String(req.query.id || '');
    const type = String(req.query.type || '');
    const page = String(req.query.page || '1');
    const source = String(req.query.source || 'recommendations');
    if (!id || !type || !/^\d+$/.test(id) || !/^\d+$/.test(page)) {
      return res.status(400).json({ error: 'Invalid parameters' });
    }
    if (!['movie', 'tv'].includes(type) || !['recommendations', 'similar'].includes(source)) {
      return res.status(400).json({ error: 'Invalid type or source' });
    }
    const apiKey = getApiKey();
    if (!apiKey) return res.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${type}/${id}/${source}?page=${page}`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return res.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
      const data = await r.json();
      return res.json({
        results: Array.isArray(data?.results) ? data.results : [],
        page: data?.page || Number(page),
        total_pages: data?.total_pages || 0,
        total_results: data?.total_results || 0,
      });
    } catch {
      return res.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    }
  });

  app.get('/api/person/:id', async (req: Request, res: Response) => {
    const personId = String(req.params.id || '');
    if (!/^\d+$/.test(personId)) return res.status(400).json({ error: 'Invalid person id' });
    const apiKey = getApiKey();
    if (!apiKey) return res.status(404).json({ error: 'Person unavailable' });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/person/${personId}?append_to_response=combined_credits,images`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return res.status(404).json({ error: 'Person not found' });
      return res.json(await r.json());
    } catch {
      return res.status(500).json({ error: 'Failed to fetch person' });
    }
  });

  app.get('/api/trailer', async (req: Request, res: Response) => {
    const mediaType = String(req.query.mediaType || '');
    const id = String(req.query.id || '');
    if ((mediaType !== 'movie' && mediaType !== 'tv') || !/^\d+$/.test(id)) {
      return res.status(400).json({ error: 'Invalid parameters' });
    }
    const apiKey = getApiKey();
    if (!apiKey) return res.status(404).json({ error: 'No trailer found' });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${mediaType}/${id}/videos`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return res.status(404).json({ error: 'No trailer found' });
      const data = await r.json();
      const videos = Array.isArray(data?.results) ? data.results : [];
      const trailer =
        videos.find((v: { type: string; site: string; official: boolean }) => v.type === 'Trailer' && v.site === 'YouTube' && v.official) ||
        videos.find((v: { type: string; site: string }) => v.type === 'Trailer' && v.site === 'YouTube') ||
        videos.find((v: { type: string; site: string }) => v.type === 'Teaser' && v.site === 'YouTube') ||
        videos.find((v: { site: string }) => v.site === 'YouTube');
      if (!trailer) return res.status(404).json({ error: 'No trailer found' });
      return res.json({ key: trailer.key, name: trailer.name, type: trailer.type });
    } catch {
      return res.status(404).json({ error: 'No trailer found' });
    }
  });

  app.get('/api/tv/season', async (req: Request, res: Response) => {
    const id = parseInt(String(req.query.id || ''), 10);
    const season = parseInt(String(req.query.season || '1'), 10);
    if (isNaN(id) || isNaN(season) || id <= 0 || season < 0) {
      return res.status(400).json({ error: 'Invalid id or season parameter' });
    }
    try {
      const data = await getTVSeasonDetails(id, season);
      if (!data || !Array.isArray(data.episodes)) {
        return res.status(404).json({ error: 'Season episodes not found' });
      }
      return res.json(data);
    } catch {
      return res.status(500).json({ error: 'Failed to fetch season details' });
    }
  });

  // --- Auth & Account routes ---
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
      }
      const requestToken = await createRequestToken();
      const validatedToken = await validateWithLogin(username, password, requestToken);
      const sessionId = await createSession(validatedToken);
      const user = await getAccountDetails(sessionId);
      return res.json({ success: true, sessionId, user });
    } catch (error) {
      return res.status(401).json({ error: error instanceof Error ? error.message : 'Login failed' });
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.body || {};
      if (!sessionId) return res.status(400).json({ error: 'Session ID is required' });
      const success = await deleteSession(sessionId);
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: 'Logout failed' });
    }
  });

  app.get('/api/account/lists', async (req: Request, res: Response) => {
    try {
      const accountId = String(req.query.accountId || '');
      const sessionId = String(req.query.sessionId || '');
      const listType = String(req.query.listType || '');
      const mediaType = String(req.query.mediaType || '');
      const page = String(req.query.page || '1');
      if (!accountId || !sessionId || !listType || !mediaType) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
      if (!/^\d+$/.test(accountId) || !/^\d+$/.test(page)) {
        return res.status(400).json({ error: 'Invalid accountId or page' });
      }
      if (mediaType !== 'movies' && mediaType !== 'tv') {
        return res.status(400).json({ error: 'Invalid media type' });
      }
      const segment =
        listType === 'watchlist' ? 'watchlist' : listType === 'favorites' ? 'favorite' : listType === 'rated' ? 'rated' : '';
      if (!segment) return res.status(400).json({ error: 'Invalid list type' });
      const apiKey = getApiKey();
      if (!apiKey) return res.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) });
      const auth = getTmdbAuth(
        `${getBaseUrl()}/account/${accountId}/${segment}/${mediaType}?session_id=${encodeURIComponent(sessionId)}&sort_by=created_at.desc&page=${page}`,
        apiKey
      );
      const r = await fetch(auth.url, { headers: { Accept: 'application/json', ...auth.headers } });
      if (!r.ok) return res.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) });
      return res.json(await r.json());
    } catch {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
  });

  app.get('/api/account/states', async (req: Request, res: Response) => {
    try {
      const mediaType = String(req.query.mediaType || '');
      const mediaId = parseInt(String(req.query.mediaId || ''), 10);
      const sessionId = String(req.query.sessionId || '');
      if (!mediaType || isNaN(mediaId) || !sessionId) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
      const states =
        mediaType === 'movie'
          ? await getMovieAccountStates(mediaId, sessionId)
          : mediaType === 'tv'
            ? await getTVAccountStates(mediaId, sessionId)
            : null;
      if (!states) return res.status(400).json({ error: 'Invalid media type' });
      return res.json(states);
    } catch {
      return res.status(500).json({ error: 'Failed to get account states' });
    }
  });

  app.post('/api/account/favorite', async (req: Request, res: Response) => {
    try {
      const { accountId, mediaType, mediaId, favorite, sessionId } = req.body || {};
      if (!accountId || !mediaType || !mediaId || typeof favorite !== 'boolean' || !sessionId) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
      if (mediaType !== 'movie' && mediaType !== 'tv') {
        return res.status(400).json({ error: 'Invalid media type' });
      }
      const accId = Number(accountId);
      const id = Number(mediaId);
      if (!Number.isInteger(accId) || accId <= 0 || !Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid accountId or mediaId' });
      }
      const success = await addToFavorites(accId, mediaType, id, favorite, String(sessionId));
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: 'Failed to update favorite' });
    }
  });

  app.post('/api/account/watchlist', async (req: Request, res: Response) => {
    try {
      const { accountId, mediaType, mediaId, watchlist, sessionId } = req.body || {};
      if (!accountId || !mediaType || !mediaId || typeof watchlist !== 'boolean' || !sessionId) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
      if (mediaType !== 'movie' && mediaType !== 'tv') {
        return res.status(400).json({ error: 'Invalid media type' });
      }
      const accId = Number(accountId);
      const id = Number(mediaId);
      if (!Number.isInteger(accId) || accId <= 0 || !Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid accountId or mediaId' });
      }
      const success = await addToWatchlist(accId, mediaType, id, watchlist, String(sessionId));
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: 'Failed to update watchlist' });
    }
  });

  app.post('/api/account/rate', async (req: Request, res: Response) => {
    try {
      const { mediaType, mediaId, rating, sessionId } = req.body || {};
      if (!mediaType || !mediaId || !sessionId) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
      if (mediaType !== 'movie' && mediaType !== 'tv') {
        return res.status(400).json({ error: 'Invalid media type' });
      }
      const id = Number(mediaId);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid media id' });
      }
      let success = false;
      if (rating === null || rating === 0) {
        success = mediaType === 'movie' ? await deleteMovieRating(id, sessionId) : await deleteTVRating(id, sessionId);
      } else {
        const value = Number(rating);
        if (!Number.isFinite(value) || value < 0.5 || value > 10 || (value * 2) % 1 !== 0) {
          return res.status(400).json({ error: 'Rating must be 0.5 - 10' });
        }
        success = mediaType === 'movie' ? await rateMovie(id, value, sessionId) : await rateTVShow(id, value, sessionId);
      }
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: 'Failed to rate' });
    }
  });

  // --- Vite dev middleware OR production static files ---
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use(async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) return next();
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const candidateDist = path.resolve(__dirname, 'dist');
    const distDir = fs.existsSync(candidateDist)
      ? candidateDist
      : path.resolve(__dirname, '..', 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) return next();
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[d7world] React (Vite) + Express server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
