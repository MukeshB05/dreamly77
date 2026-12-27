// server.ts
import express from "express";
import dns from "node:dns";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// src/lib/env.ts
var warnedMissingKey = false;
var runtimeEnv = null;
function readEnv(name) {
  if (runtimeEnv && runtimeEnv[name]) {
    return String(runtimeEnv[name]);
  }
  if (typeof process !== "undefined" && process.env && process.env[name]) {
    return String(process.env[name]);
  }
  return "";
}
function cleanValue(raw) {
  return raw.trim().replace(/^['"]|['"]$/g, "").replace(/^Bearer\s+/i, "").trim();
}
function getApiKey() {
  const raw = readEnv("TMDB_READ_ACCESS_TOKEN") || readEnv("TMDB_API_KEY");
  const key = cleanValue(raw);
  if (!key && !warnedMissingKey && typeof window === "undefined") {
    warnedMissingKey = true;
    console.warn(
      "[d7world] TMDB_API_KEY (or TMDB_READ_ACCESS_TOKEN) is not set. Add it in your host environment variables and restart."
    );
  }
  return key;
}
function isBearerToken(token) {
  if (!token) return false;
  return token.startsWith("eyJ") || token.split(".").length === 3;
}
function getBaseUrl() {
  const raw = readEnv("TMDB_BASE_URL") || "https://api.themoviedb.org/3";
  return raw.trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
}
function getTmdbAuth(rawUrl, keyOverride) {
  const token = keyOverride !== void 0 ? cleanValue(keyOverride) : getApiKey();
  if (!token) {
    return { url: rawUrl, headers: {}, mode: "none" };
  }
  if (isBearerToken(token)) {
    return {
      url: rawUrl,
      headers: { Authorization: `Bearer ${token}` },
      mode: "bearer"
    };
  }
  const sep = rawUrl.includes("?") ? "&" : "?";
  return {
    url: `${rawUrl}${sep}api_key=${encodeURIComponent(token)}`,
    headers: {},
    mode: "api_key"
  };
}

// src/lib/tmdb.ts
var CACHE_TTL_MS = 5 * 60 * 1e3;
var MAX_CACHE_ENTRIES = 200;
var NETWORK_COOLDOWN_MS = 15 * 1e3;
var AUTH_COOLDOWN_MS = 60 * 1e3;
var REQUEST_TIMEOUT_MS = 7e3;
var responseCache = /* @__PURE__ */ new Map();
var inFlightRequests = /* @__PURE__ */ new Map();
var warnedUnauthorized = false;
var lastNetworkWarnAt = 0;
var cooldownUntil = 0;
var lastKeyFingerprint = "";
function getKeyFingerprint(apiKey) {
  return `${apiKey.length}:${apiKey.slice(0, 4)}:${apiKey.slice(-4)}`;
}
function setCached(cacheKey, data) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== void 0) responseCache.delete(oldestKey);
  }
  responseCache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}
function formatFetchError(error) {
  if (error instanceof Error) {
    const cause = error.cause;
    if (cause?.code) return cause.code;
    if (cause?.name) return cause.name;
    return error.message;
  }
  return "network error";
}
async function fetchTMDB(endpoint, params = {}) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return getFallbackForEndpoint(endpoint);
  }
  const fingerprint = getKeyFingerprint(apiKey);
  if (fingerprint !== lastKeyFingerprint) {
    lastKeyFingerprint = fingerprint;
    warnedUnauthorized = false;
    cooldownUntil = 0;
    responseCache.clear();
  }
  const sortedParams = new URLSearchParams(
    Object.entries(params).sort(([a], [b]) => a.localeCompare(b))
  );
  const cacheKey = `${getBaseUrl()}${endpoint}?${sortedParams.toString()}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  if (Date.now() < cooldownUntil) {
    return getFallbackForEndpoint(endpoint);
  }
  const pending = inFlightRequests.get(cacheKey);
  if (pending) {
    return pending;
  }
  const searchParams = new URLSearchParams(params);
  const queryStr = searchParams.toString();
  const baseEndpointUrl = `${getBaseUrl()}${endpoint}${queryStr ? `?${queryStr}` : ""}`;
  const auth = getTmdbAuth(baseEndpointUrl, apiKey);
  const requestPromise = (async () => {
    try {
      const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : void 0;
      const response = await fetch(auth.url, {
        headers: {
          Accept: "application/json",
          ...auth.headers
        },
        signal
      });
      if (!response.ok) {
        if (response.status === 401) {
          cooldownUntil = Date.now() + AUTH_COOLDOWN_MS;
          if (!warnedUnauthorized) {
            warnedUnauthorized = true;
            console.warn(
              "[d7world] TMDB API returned 401 Unauthorized. Check that TMDB_API_KEY is a valid TMDB v3 API key (32 chars) or v4 Read Access Token (JWT)."
            );
          }
        } else {
          console.warn(`[d7world] TMDB API Error: ${response.status} for ${endpoint}`);
        }
        return getFallbackForEndpoint(endpoint);
      }
      const data = await response.json();
      cooldownUntil = 0;
      setCached(cacheKey, data);
      return data;
    } catch (error) {
      cooldownUntil = Date.now() + NETWORK_COOLDOWN_MS;
      const now = Date.now();
      if (now - lastNetworkWarnAt > NETWORK_COOLDOWN_MS) {
        lastNetworkWarnAt = now;
        console.warn(
          `[d7world] TMDB connection error for ${endpoint}: ${formatFetchError(error)}. Retrying after brief cooldown.`
        );
      }
      return getFallbackForEndpoint(endpoint);
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();
  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
}
function getFallbackForEndpoint(endpoint) {
  if (endpoint.includes("/trending/") || endpoint.includes("/popular") || endpoint.includes("/top_rated") || endpoint.includes("/now_playing") || endpoint.includes("/airing_today") || endpoint.includes("/on_the_air") || endpoint.includes("/upcoming") || endpoint.includes("/discover") || endpoint.includes("/search") || endpoint.includes("/recommendations") || endpoint.includes("/similar")) {
    return {
      page: 1,
      results: [],
      total_pages: 0,
      total_results: 0
    };
  }
  return {};
}
async function getTrending(mediaType = "all", timeWindow = "day") {
  return fetchTMDB(`/trending/${mediaType}/${timeWindow}`);
}
async function getPopularMovies(page = 1) {
  return fetchTMDB("/movie/popular", { page: String(page) });
}
async function getPopularTVShows(page = 1) {
  return fetchTMDB("/tv/popular", { page: String(page) });
}
async function getTopRatedMovies(page = 1) {
  return fetchTMDB("/movie/top_rated", { page: String(page) });
}
async function getTopRatedTVShows(page = 1) {
  return fetchTMDB("/tv/top_rated", { page: String(page) });
}
async function getNowPlayingMovies(page = 1) {
  return fetchTMDB("/movie/now_playing", { page: String(page) });
}
async function getUpcomingMovies(page = 1) {
  return fetchTMDB("/movie/upcoming", { page: String(page) });
}
async function getAiringTodayTVShows(page = 1) {
  return fetchTMDB("/tv/airing_today", { page: String(page) });
}
async function getOnTheAirTVShows(page = 1) {
  return fetchTMDB("/tv/on_the_air", { page: String(page) });
}
async function getMovieDetails(id) {
  return fetchTMDB(`/movie/${id}`, { append_to_response: "credits,similar,recommendations,release_dates,images" });
}
async function getTVShowDetails(id) {
  return fetchTMDB(`/tv/${id}`, { append_to_response: "credits,similar,recommendations,images" });
}
async function getTVSeasonDetails(id, seasonNumber) {
  return fetchTMDB(`/tv/${id}/season/${seasonNumber}`);
}
async function getWatchProviders(mediaType, id) {
  return fetchTMDB(`/${mediaType}/${id}/watch/providers`);
}
async function searchMulti(query, page = 1) {
  return fetchTMDB("/search/multi", { query, page: String(page) });
}
async function discoverMovies(params = {}, page = 1) {
  return fetchTMDB("/discover/movie", { ...params, page: String(page) });
}
async function discoverTVShows(params = {}, page = 1) {
  return fetchTMDB("/discover/tv", { ...params, page: String(page) });
}
async function getHolidayMovies(page = 1) {
  return fetchTMDB("/discover/movie", {
    with_keywords: "207317",
    sort_by: "popularity.desc",
    page: String(page)
  });
}
async function getMediaByLanguage(languageCode, page = 1) {
  const [movies, tv] = await Promise.all([
    discoverMovies({ with_original_language: languageCode, sort_by: "popularity.desc" }, page),
    discoverTVShows({ with_original_language: languageCode, sort_by: "popularity.desc" }, page)
  ]);
  const combined = [
    ...(movies.results || []).map((m) => ({ ...m, media_type: "movie" })),
    ...(tv.results || []).map((t) => ({ ...t, media_type: "tv" }))
  ].sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0));
  return {
    page,
    results: combined,
    total_pages: Math.max(movies.total_pages || 0, tv.total_pages || 0),
    total_results: (movies.total_results || 0) + (tv.total_results || 0)
  };
}
async function getMoviesByCompany(companyId, page = 1) {
  return fetchTMDB("/discover/movie", { with_companies: String(companyId), page: String(page) });
}
async function getTVByNetwork(networkId, page = 1) {
  return fetchTMDB("/discover/tv", { with_networks: String(networkId), page: String(page) });
}
async function getMoviesByGenre(genreId, page = 1) {
  return fetchTMDB("/discover/movie", { with_genres: String(genreId), page: String(page) });
}
async function getTVByGenre(genreId, page = 1) {
  return fetchTMDB("/discover/tv", { with_genres: String(genreId), page: String(page) });
}

// src/lib/language-feeds.ts
var REGION = "IN";
var TIMEZONE = "Asia/Kolkata";
function istDate(offsetDays = 0) {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1e3;
  const ms = Date.now() + IST_OFFSET_MS + offsetDays * 24 * 60 * 60 * 1e3;
  return new Date(ms).toISOString().slice(0, 10);
}
async function getLanguageMovies(lang, feed, page = 1) {
  const base = {
    with_original_language: lang,
    region: REGION
  };
  let params;
  switch (feed) {
    case "now-playing":
      params = {
        ...base,
        with_release_type: "2|3",
        "release_date.gte": istDate(-45),
        "release_date.lte": istDate(0),
        sort_by: "popularity.desc"
      };
      break;
    case "theatrical":
      params = {
        ...base,
        with_release_type: "2|3",
        "release_date.gte": istDate(-120),
        "release_date.lte": istDate(90),
        sort_by: "popularity.desc"
      };
      break;
    case "premiere":
      params = {
        ...base,
        with_release_type: "1",
        "release_date.gte": istDate(-180),
        "release_date.lte": istDate(90),
        sort_by: "popularity.desc"
      };
      break;
    case "digital":
      params = {
        ...base,
        with_release_type: "4",
        "release_date.gte": istDate(-90),
        "release_date.lte": istDate(0),
        sort_by: "primary_release_date.desc"
      };
      break;
    case "all":
    default:
      params = {
        ...base,
        with_release_type: "1|2|3|4",
        "release_date.gte": istDate(-60),
        "release_date.lte": istDate(30),
        sort_by: "popularity.desc"
      };
      break;
  }
  const res = await discoverMovies(params, page);
  return (res?.results || []).filter((m) => m.poster_path);
}
async function getLanguageSeries(lang, feed, page = 1) {
  const base = {
    with_original_language: lang,
    timezone: TIMEZONE
  };
  let params;
  switch (feed) {
    case "airing-today":
      params = {
        ...base,
        "air_date.gte": istDate(0),
        "air_date.lte": istDate(0),
        sort_by: "popularity.desc"
      };
      break;
    case "on-tv":
      params = {
        ...base,
        "air_date.gte": istDate(0),
        "air_date.lte": istDate(7),
        sort_by: "popularity.desc"
      };
      break;
    case "upcoming":
      params = {
        ...base,
        "first_air_date.gte": istDate(1),
        "first_air_date.lte": istDate(180),
        sort_by: "first_air_date.asc"
      };
      break;
    case "popular":
    default:
      params = {
        ...base,
        sort_by: "popularity.desc",
        "vote_count.gte": "3"
      };
      break;
  }
  const res = await discoverTVShows(params, page);
  return (res?.results || []).filter((s) => s.poster_path);
}

// src/lib/language-feed-config.ts
var FEED_LANGUAGES = [
  { code: "ta", name: "Tamil" },
  { code: "ml", name: "Malayalam" },
  { code: "te", name: "Telugu" },
  { code: "kn", name: "Kannada" },
  { code: "hi", name: "Hindi" }
];
var MOVIE_FEEDS = [
  { id: "now-playing", label: "Now Playing" },
  { id: "theatrical", label: "Theatrical" },
  { id: "premiere", label: "Premiere" },
  { id: "digital", label: "Digital" },
  { id: "all", label: "All Releases" }
];
var TV_FEEDS = [
  { id: "airing-today", label: "Airing Today" },
  { id: "on-tv", label: "On TV" },
  { id: "upcoming", label: "Upcoming" },
  { id: "popular", label: "Popular" }
];
function isFeedLanguage(code) {
  return FEED_LANGUAGES.some((l) => l.code === code);
}
function isMovieFeed(id) {
  return MOVIE_FEEDS.some((f) => f.id === id);
}
function isTVFeed(id) {
  return TV_FEEDS.some((f) => f.id === id);
}

// src/lib/categories-data.ts
var BROWSE_CATEGORIES = [
  {
    id: "trending",
    name: "Trending",
    subtitle: "What Everyone is Watching Right Now",
    badge: "Hot This Week",
    backdrop: "/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    fallbackBackdrop: "/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    href: "/movie"
  },
  {
    id: "popular",
    name: "Popular",
    subtitle: "Most Watched Movies & TV Shows",
    badge: "Top Hits",
    backdrop: "/AaV1YIdWKnjAIAOe8UUKBFm327v.jpg",
    fallbackBackdrop: "/AaV1YIdWKnjAIAOe8UUKBFm327v.jpg",
    href: "/movie"
  },
  {
    id: "top-rated",
    name: "Top Rated",
    subtitle: "Highest Rated Films & Series",
    badge: "Critically Acclaimed",
    backdrop: "/dqK9Hag1054tghRQSqLSfrkvQnA.jpg",
    fallbackBackdrop: "/dqK9Hag1054tghRQSqLSfrkvQnA.jpg",
    href: "/movie"
  },
  {
    id: "latest",
    name: "Latest",
    subtitle: "New Releases & In Theatres",
    badge: "Fresh Releases",
    backdrop: "/or06FN3Dka5tukK1e9sl16pB3iy.jpg",
    fallbackBackdrop: "/or06FN3Dka5tukK1e9sl16pB3iy.jpg",
    href: "/movie"
  },
  {
    id: "famous",
    name: "Famous",
    subtitle: "Global Blockbusters & Legendary Titles",
    badge: "Blockbusters",
    backdrop: "/13kblIK8DnxMurcRDkeyy2sGR7v.jpg",
    fallbackBackdrop: "/13kblIK8DnxMurcRDkeyy2sGR7v.jpg",
    href: "/movie"
  },
  {
    id: "anime",
    name: "Anime",
    subtitle: "Shonen, Fantasy & Acclaimed Films",
    badge: "Animation",
    backdrop: "/m4TUa2ciEWSlk37rOsjiSIvZDXE.jpg",
    fallbackBackdrop: "/m4TUa2ciEWSlk37rOsjiSIvZDXE.jpg",
    href: "/genre/16"
  },
  {
    id: "tv",
    name: "TV",
    subtitle: "Binge-Worthy Series, Dramas & Hits",
    badge: "All Series",
    backdrop: "/uDgy6hyPd82kOHh6I95FLtLnj6p.jpg",
    fallbackBackdrop: "/uDgy6hyPd82kOHh6I95FLtLnj6p.jpg",
    href: "/tv"
  },
  {
    id: "sparks",
    name: "Sparks",
    subtitle: "Viral Clips, Short Films & Specials",
    badge: "Shorts & Specials",
    backdrop: "/4HodYYKEIsGOdinkGi2Ucz6X9i0.jpg",
    fallbackBackdrop: "/4HodYYKEIsGOdinkGi2Ucz6X9i0.jpg",
    href: "/search?q=sparks"
  },
  {
    id: "sports",
    name: "Sports",
    subtitle: "Tournaments, Live Events & Docs",
    badge: "Events & Docs",
    backdrop: "/gMJngTNfaqCSCqGD4y8lVMZXKDn.jpg",
    fallbackBackdrop: "/gMJngTNfaqCSCqGD4y8lVMZXKDn.jpg",
    href: "/search?q=sports"
  }
];
var STUDIO_CATEGORIES = [
  {
    id: "hotstar",
    name: "Hotstar Specials",
    subtitle: "Original Blockbusters & Thrillers",
    backdrop: "/t2rAdgjSh0WYbXzdOB5zTDqzdCI.jpg",
    href: "/network/3919",
    badge: "Originals"
  },
  {
    id: "disney-plus",
    name: "Disney+",
    subtitle: "Disney, Marvel, Star Wars & Pixar",
    logo: "/gJ8VX6JSu3ciXHuC2dDGAo2lvwM.png",
    backdrop: "/fSCb3lzRbHknuKD7apdH4RYJLkc.jpg",
    href: "/network/2739"
  },
  {
    id: "hbo-max",
    name: "HBO Max",
    subtitle: "Iconic Warner Bros. & Max Series",
    logo: "/6mSHSquNpfLgDdv6VnOOvC5Uz2h.png",
    backdrop: "/1yhQGQH7pfKdIY2xJSYNdp8ReD6.jpg",
    href: "/network/453"
  },
  {
    id: "peacock",
    name: "Peacock",
    subtitle: "Universal, NBC & Premium Originals",
    backdrop: "/6yG7sdAnOC9yAljcUPaw2Ixp6wf.jpg",
    href: "/network/3353",
    badge: "NBCUniversal"
  },
  {
    id: "netflix",
    name: "Netflix",
    subtitle: "Global Phenomenons & Original Series",
    logo: "/wwemzKWzjKYJFfCeiB57q3r4Bcm.png",
    backdrop: "/9P4IIMYY3HifqeruZq0ZZ9g7YUi.jpg",
    href: "/network/213",
    preserveColor: true
  },
  {
    id: "amazon",
    name: "Amazon Prime Video",
    subtitle: "Prime Originals, Movies & Series",
    logo: "/ifhbNuuVnlwYy5oXA5VIb2YR8AZ.png",
    backdrop: "/bq28ajZaoMyzEIm6REelqyqtEDZ.jpg",
    href: "/network/1024",
    preserveColor: true
  },
  {
    id: "apple-tv",
    name: "Apple TV+",
    subtitle: "Award-Winning Premium Stories",
    logo: "/4KAy34EHvRM25Ih8wb82AuGU7zJ.png",
    backdrop: "/ixgFmf1X59PUZam2qbAfskx2gQr.jpg",
    href: "/network/2552"
  },
  {
    id: "marvel",
    name: "Marvel Studios",
    subtitle: "Cinematic Universe Superheroes",
    logo: "/hUzeosd33nzE5MCNsZxCGEKTXaQ.png",
    backdrop: "/gHLs7Fy3DzLmLsD4lmfqL55KGcl.jpg",
    href: "/studio/420",
    preserveColor: true
  },
  {
    id: "warner-bros",
    name: "Warner Bros.",
    subtitle: "Legendary Franchise Cinema",
    logo: "/zhD3hhtKB5qyv7ZeL4uLpNxgMVU.png",
    backdrop: "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
    href: "/studio/174",
    preserveColor: true
  },
  {
    id: "universal",
    name: "Universal Pictures",
    subtitle: "Action, Animation & Blockbusters",
    logo: "/8lvHyhjr8oUKOOy2dKXoALWKdp0.png",
    backdrop: "/hwNtEmmugU5Yd7hpfprNWI0DGIn.jpg",
    href: "/studio/33"
  },
  {
    id: "disney-pictures",
    name: "Walt Disney Pictures",
    subtitle: "Timeless Magic & Family Stories",
    logo: "/wdrCwmRnLFJhEoH8GSfymY85KHT.png",
    backdrop: "/uRNgkJSkNBFbbn9fPsEjDIy8Sh3.jpg",
    href: "/studio/2"
  },
  {
    id: "paramount",
    name: "Paramount",
    subtitle: "Iconic Cinema & Modern Blockbusters",
    logo: "/gz66EfNoYPqHTYI4q9UEN4CbHRc.png",
    backdrop: "/66Kn4XWhkuPkJxOJyPEx4U2CUfN.jpg",
    href: "/studio/4"
  },
  {
    id: "paramount-plus",
    name: "Paramount+",
    subtitle: "Mountain of Entertainment",
    backdrop: "/tUtXfyVy54BY7eJnRtI8Xnmr1ZL.jpg",
    href: "/network/4330",
    badge: "Network"
  },
  {
    id: "hbo",
    name: "HBO",
    subtitle: "Groundbreaking Prestigious Television",
    logo: "/tuomPhY2UtuPTqqFnKMVHvSb724.png",
    backdrop: "/zZqpAXxVSBtxV9qPBcscfXBcL2w.jpg",
    href: "/network/49"
  },
  {
    id: "hulu",
    name: "Hulu",
    subtitle: "Fresh Comedies, Dramas & Originals",
    logo: "/pqUTCleNUiTLAVlelGxUgWn1ELh.png",
    backdrop: "/aJcUU3LMlqMKBi8L3eaxGfAbd4G.jpg",
    href: "/network/3186",
    preserveColor: true
  },
  {
    id: "20th-century",
    name: "20th Century Studios",
    subtitle: "Avatar, Planet of the Apes & More",
    logo: "/qZCc1lty5FzX30aOCVRBLzaVmcp.png",
    backdrop: "/vL5LR6WdxWPjLPFRLe133jXWsh5.jpg",
    href: "/studio/25"
  },
  {
    id: "sony",
    name: "Sony Pictures",
    subtitle: "Spider-Man, Action & Great Stories",
    logo: "/GagSvqWlyPdkFHMfQ3pNq6ix9P.png",
    backdrop: "/xXBnM6uSTk6qqCf0SRZKXcga9Ba.jpg",
    href: "/studio/34",
    preserveColor: true
  },
  {
    id: "dc",
    name: "DC Studios",
    subtitle: "Batman, Superman & The Multiverse",
    logo: "/2Tc1P3Ac8M479naPp1kYT3izLS5.png",
    backdrop: "/rWYtghaUJSDvQm4jmXiCPXBHUdQ.jpg",
    href: "/studio/9993",
    preserveColor: true
  },
  {
    id: "pixar",
    name: "Pixar",
    subtitle: "Heartfelt Animation Masterpieces",
    logo: "/1TjvGVDMYsj6JBxOAkUHpPEwLf7.png",
    backdrop: "/jJKZaTBNenlFclQyjrnvzkRmvWE.jpg",
    href: "/studio/3"
  },
  {
    id: "dreamworks",
    name: "DreamWorks",
    subtitle: "Shrek, How to Train Your Dragon & Kung Fu Panda",
    logo: "/vru2SssLX3FPhnKZGtYw00pVIS9.png",
    backdrop: "/Ar7QuJ7sJEiC0oP3I8fKBKIQD9u.jpg",
    href: "/studio/7"
  },
  {
    id: "mgm",
    name: "Metro-Goldwyn-Mayer",
    subtitle: "James Bond, Creed & Hollywood Classics",
    logo: "/usUnaYV6hQnlVAXP6r4HwrlLFPG.png",
    backdrop: "/xyXmtuvsoM5J3yNad0nvcetpBdY.jpg",
    href: "/studio/21",
    preserveColor: true
  },
  {
    id: "lionsgate",
    name: "Lionsgate",
    subtitle: "John Wick, Hunger Games & Saw",
    logo: "/cisLn1YAUuptXVBa0xjq7ST9cH0.png",
    backdrop: "/2Biv1mSzaaxWOqvcnDZn4GcYEAb.jpg",
    href: "/studio/521",
    preserveColor: true
  },
  {
    id: "columbia",
    name: "Columbia Pictures",
    subtitle: "A Century of Cinematic Legends",
    logo: "/71BqEFAF4V3qjjMPCpLuyJFB9A.png",
    backdrop: "/14QbnygCuTO0vl7CAFmPf1fgZfV.jpg",
    href: "/studio/5"
  },
  {
    id: "lucasfilm",
    name: "Lucasfilm",
    subtitle: "Star Wars & Indiana Jones",
    logo: "/o86DbpburjxrqAzEDhXZcyE8pDb.png",
    backdrop: "/zqkmTXzjkAgXmEWLRsY4UpTWCeo.jpg",
    href: "/studio/1"
  },
  {
    id: "showtime",
    name: "Showtime",
    subtitle: "Courageous, Provocative Dramas",
    logo: "/Allse9kbjiP6ExaQrnSpIhkurEi.png",
    backdrop: "/nS5ZSmrX92lu1GYAlXZye1mkDfd.jpg",
    href: "/network/67",
    preserveColor: true
  },
  {
    id: "starz",
    name: "Starz",
    subtitle: "Outlander, Power & Hit Series",
    logo: "/8GJjw3HHsAJYwIWKIPBPfqMxlEa.png",
    backdrop: "/zbfXS4o6UykeXsD8djFTyV7Cj4N.jpg",
    href: "/network/318"
  },
  {
    id: "amc",
    name: "AMC",
    subtitle: "The Walking Dead, Breaking Bad & Mad Men",
    logo: "/pmvRmATOCaDykE6JrVoeYxlFHw3.png",
    backdrop: "/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg",
    href: "/network/174",
    preserveColor: true
  },
  {
    id: "bbc-one",
    name: "BBC One",
    subtitle: "British Mysteries, Dramas & Docs",
    logo: "/mVn7xESaTNmjBUyUtGNvDQd3CT1.png",
    backdrop: "/dzq83RHwQcnP6WGJ6YkenIqeaa5.jpg",
    href: "/network/4"
  },
  {
    id: "cbs",
    name: "CBS",
    subtitle: "Procedurals, Primetime & Top Hits",
    logo: "/nm8d7P7MJNiBLdgIzUK0gkuEA4r.png",
    backdrop: "/rwYvhVv0vwbulMwxOfEsuAr1JrT.jpg",
    href: "/network/16"
  },
  {
    id: "nbc",
    name: "NBC",
    subtitle: "Classic Comedies & Drama Hits",
    logo: "/o3OedEP0f9mfZr33jz2BfXOUK5.png",
    backdrop: "/l0qVZIpXtIo7km9u5Yqh0nKPOr5.jpg",
    href: "/network/6",
    preserveColor: true
  },
  {
    id: "abc",
    name: "ABC",
    subtitle: "Beloved Dramas & Network Television",
    logo: "/ndAvF4JLsliGreX87jAc9GdjmJY.png",
    backdrop: "/f3cin9kOz4nOrlYEMxGFQhv4bdN.jpg",
    href: "/network/2"
  },
  {
    id: "fox",
    name: "FOX",
    subtitle: "Animation Domination & Live Action",
    logo: "/1DSpHrWyOORkL9N2QHX7Adt31mQ.png",
    backdrop: "/ta5oblpMlEcIPIS2YGcq9XEkWK2.jpg",
    href: "/network/19"
  },
  {
    id: "new-line",
    name: "New Line Cinema",
    subtitle: "Lord of the Rings & Iconic Horror",
    logo: "/iaYpEp3LQmb8AfAtmTvpqd4149c.png",
    backdrop: "/oiwc338EoBgS4sEI2ixAny4KQKg.jpg",
    href: "/studio/12"
  },
  {
    id: "legendary",
    name: "Legendary Pictures",
    subtitle: "Dune, Godzilla vs. Kong & Epics",
    logo: "/5UQsZrfbfG2dYJbx8DxfoTr2Bvu.png",
    backdrop: "/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg",
    href: "/studio/923"
  }
];
var LANGUAGE_CATEGORIES = [
  {
    id: "en",
    name: "English",
    subtitle: "Hollywood & Global Cinema",
    badge: "English",
    backdrop: "/xJHokMbljvjADYdit5fK5VQsXEG.jpg",
    href: "/language/en"
  },
  {
    id: "hi",
    name: "Hindi",
    subtitle: "Bollywood & Hindi Originals",
    badge: "\u0939\u093F\u0902\u0926\u0940",
    backdrop: "/7VDLEHli74eLsYLNcq9djn1Gw76.jpg",
    href: "/language/hi"
  },
  {
    id: "te",
    name: "Telugu",
    subtitle: "Tollywood & Pan-India Epics",
    badge: "\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41",
    backdrop: "/i0Y0wP8H6SRgjr6QmuwbtQbS24D.jpg",
    href: "/language/te"
  },
  {
    id: "ta",
    name: "Tamil",
    subtitle: "Kollywood Action & Cinema",
    badge: "\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD",
    backdrop: "/ot1UteJ1TL3xWuhkLRNzBULw4KJ.jpg",
    href: "/language/ta"
  },
  {
    id: "ml",
    name: "Malayalam",
    subtitle: "Mollywood Acclaimed Stories",
    badge: "\u0D2E\u0D32\u0D2F\u0D3E\u0D33\u0D02",
    backdrop: "/hAv1GwwatyWV1RFXOfaASxgUVm4.jpg",
    href: "/language/ml"
  },
  {
    id: "kn",
    name: "Kannada",
    subtitle: "Sandalwood Blockbusters",
    badge: "\u0C95\u0CA8\u0CCD\u0CA8\u0CA1",
    backdrop: "/4i1ofsSpfTuswHXcgPtXbZrSnoe.jpg",
    href: "/language/kn"
  },
  {
    id: "ja",
    name: "Japanese",
    subtitle: "Anime & Japanese Cinema",
    badge: "\u65E5\u672C\u8A9E",
    backdrop: "/ezbrL1dMymKQZw7mDEWa2ZTzN7d.jpg",
    href: "/language/ja"
  },
  {
    id: "ko",
    name: "Korean",
    subtitle: "K-Dramas & Korean Cinema",
    badge: "\uD55C\uAD6D\uC5B4",
    backdrop: "/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg",
    href: "/language/ko"
  },
  {
    id: "es",
    name: "Spanish",
    subtitle: "Ibero-American Hits & Series",
    badge: "Espa\xF1ol",
    backdrop: "/6G6nqSW9S7EHA9HrYl0Z8uo2H7f.jpg",
    href: "/language/es"
  },
  {
    id: "fr",
    name: "French",
    subtitle: "French Cinema & Art House",
    badge: "Fran\xE7ais",
    backdrop: "/q6OGlZ1KMEb14AC8KbPCxyNOal6.jpg",
    href: "/language/fr"
  },
  {
    id: "de",
    name: "German",
    subtitle: "German Thrillers & Series",
    badge: "Deutsch",
    backdrop: "/xBwtP27cx8WfjHJVFkpuV6F1RES.jpg",
    href: "/language/de"
  },
  {
    id: "it",
    name: "Italian",
    subtitle: "Italian Classics & Modern Hits",
    badge: "Italiano",
    backdrop: "/6aNKD81RHR1DqUUa8kOZ1TBY1Lp.jpg",
    href: "/language/it"
  },
  {
    id: "zh",
    name: "Chinese",
    subtitle: "Chinese Cinema, Wuxia & Epics",
    badge: "\u4E2D\u6587",
    backdrop: "/nSm9cij9VRrGDoZoS16CPnX0FqK.jpg",
    href: "/language/zh"
  },
  {
    id: "mr",
    name: "Marathi",
    subtitle: "Acclaimed Regional Cinema",
    badge: "\u092E\u0930\u093E\u0920\u0940",
    backdrop: "/vBId5iBnayC6yyqKFeX9shSaoCQ.jpg",
    href: "/language/mr"
  },
  {
    id: "bn",
    name: "Bengali",
    subtitle: "Classic & Modern Storytelling",
    badge: "\u09AC\u09BE\u0982\u09B2\u09BE",
    backdrop: "/wadoNHCMPElgYuOqLxqDQqXpTMx.jpg",
    href: "/language/bn"
  },
  {
    id: "pa",
    name: "Punjabi",
    subtitle: "Punjabi Comedy & Blockbusters",
    badge: "\u0A2A\u0A70\u0A1C\u0A3E\u0A2C\u0A40",
    backdrop: "/tSDkwJLx6Qv7X90fJYbueFNWWoA.jpg",
    href: "/language/pa"
  }
];
var GENRE_CATEGORIES = [
  {
    id: 28,
    name: "Action",
    subtitle: "High-Octane Stunts, Chases & Fights",
    badge: "Movies",
    backdrop: "/icmmSD4vTTDKOq2vvdulafOGw93.jpg",
    href: "/genre/28"
  },
  {
    id: 12,
    name: "Adventure",
    subtitle: "Expeditions, Quests & Hidden Worlds",
    badge: "Movies",
    backdrop: "/8sNiAPPYU14PUepFNeSNGUTiHW.jpg",
    href: "/genre/12"
  },
  {
    id: 16,
    name: "Animation",
    subtitle: "Animated Classics & Visual Wonders",
    badge: "Movies & Series",
    backdrop: "/xg27NrXi7VXCGUr7MG75UqLl6Vg.jpg",
    href: "/genre/16"
  },
  {
    id: 35,
    name: "Comedy",
    subtitle: "Laugh-Out-Loud Films & Sitcoms",
    badge: "Movies & Series",
    backdrop: "/rFj9IKlL75B2pXhZA60jkNWvxeW.jpg",
    href: "/genre/35"
  },
  {
    id: 80,
    name: "Crime",
    subtitle: "Heists, Mobsters & Detective Thrillers",
    badge: "Movies & Series",
    backdrop: "/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg",
    href: "/genre/80"
  },
  {
    id: 99,
    name: "Documentary",
    subtitle: "True Stories, Nature & Real Life",
    badge: "Docs & Specials",
    backdrop: "/8rft8A9nH43IReybFtYt21ezfMK.jpg",
    href: "/genre/99"
  },
  {
    id: 18,
    name: "Drama",
    subtitle: "Powerful Stories, Emotions & Masterpieces",
    badge: "Movies & Series",
    backdrop: "/hZkgoQYus5vegHoetLkCJzb17zJ.jpg",
    href: "/genre/18"
  },
  {
    id: 10751,
    name: "Family",
    subtitle: "Heartwarming Stories For All Ages",
    badge: "All Ages",
    backdrop: "/askg3SMvhqEl4OL52YuvdtY40Yb.jpg",
    href: "/genre/10751"
  },
  {
    id: 14,
    name: "Fantasy",
    subtitle: "Mythical Realms, Magic & Legends",
    badge: "Movies",
    backdrop: "/bfh9Z3Ghz4FOJAfLOAhmc3ccnHU.jpg",
    href: "/genre/14"
  },
  {
    id: 36,
    name: "History",
    subtitle: "Historic Battles, Eras & Biopics",
    badge: "Period & True",
    backdrop: "/8FCHJ21JBQOgATY2WI8vwYAiXg8.jpg",
    href: "/genre/36"
  },
  {
    id: 27,
    name: "Horror",
    subtitle: "Spooky Chills, Slashers & Supernatural",
    badge: "Spooky & Dark",
    backdrop: "/qVGpxnjrGlHaSTCqTQI6viBDSfp.jpg",
    href: "/genre/27"
  },
  {
    id: 10402,
    name: "Music",
    subtitle: "Musicals, Concerts & Biopics",
    badge: "Musical",
    backdrop: "/g7CHF8gTLGooTbP4GznIGwaqAGL.jpg",
    href: "/genre/10402"
  },
  {
    id: 9648,
    name: "Mystery",
    subtitle: "Whodunits, Twists & Puzzles",
    badge: "Suspense",
    backdrop: "/lavdyiJWciCJvyLG37ZOs6HJijg.jpg",
    href: "/genre/9648"
  },
  {
    id: 10749,
    name: "Romance",
    subtitle: "Love Stories, Heartfelt Tales & Rom-Coms",
    badge: "Love & Drama",
    backdrop: "/qdIMHd4sEfJSckfVJfKQvisL02a.jpg",
    href: "/genre/10749"
  },
  {
    id: 878,
    name: "Science Fiction",
    subtitle: "Futuristic Worlds, Space & Tech",
    badge: "Sci-Fi",
    backdrop: "/63y4XSVTZ7mRzAzkqwi3o0ajDZZ.jpg",
    href: "/genre/878"
  },
  {
    id: 53,
    name: "Thriller",
    subtitle: "Edge-of-Your-Seat Suspense",
    badge: "Tension",
    backdrop: "/cfT29Im5VDvjE0RpyKOSdCKZal7.jpg",
    href: "/genre/53"
  },
  {
    id: 10752,
    name: "War",
    subtitle: "Epic Conflicts & Heroic Courage",
    badge: "War Epics",
    backdrop: "/nb3xI8XI3w4pMVZ38VijbsyBqP4.jpg",
    href: "/genre/10752"
  },
  {
    id: 37,
    name: "Western",
    subtitle: "Gunslingers, Frontiers & Outlaws",
    badge: "Frontier",
    backdrop: "/2oZklIzUbvZXXzIFzv7Hi68d6xf.jpg",
    href: "/genre/37"
  },
  {
    id: 10764,
    name: "Reality",
    subtitle: "Competitions, Unscripted Drama & Shows",
    badge: "TV Shows",
    backdrop: "/oUHVXnV7x5Lr3jxEQTedkFvXv2b.jpg",
    href: "/tv/genre/10764"
  },
  {
    id: 10759,
    name: "Action & Adventure",
    subtitle: "High-Stakes Episodes & Epics",
    badge: "TV Series",
    backdrop: "/2OMB0ynKlyIenMJWI2Dy9IWT4c.jpg",
    href: "/tv/genre/10759"
  },
  {
    id: 10765,
    name: "Sci-Fi & Fantasy",
    subtitle: "Otherworldly Series & Dimensions",
    badge: "TV Series",
    backdrop: "/56v2KjBlU4XaOv9rVYEQypROD7P.jpg",
    href: "/tv/genre/10765"
  },
  {
    id: 10768,
    name: "War & Politics",
    subtitle: "Political Intrigues & Military Series",
    badge: "TV Series",
    backdrop: "/tmU7GeKVybMWFButWEGl2M4GeiP.jpg",
    href: "/tv/genre/10768"
  }
];

// src/lib/dynamic-categories.ts
async function getDynamicCategories() {
  try {
    const [
      trendingAll,
      popularMovies,
      popularTV,
      topRatedMovies,
      nowPlayingMovies
    ] = await Promise.all([
      getTrending("all", "week").catch(() => ({ results: [] })),
      getPopularMovies(1).catch(() => ({ results: [] })),
      getPopularTVShows(1).catch(() => ({ results: [] })),
      getTopRatedMovies(1).catch(() => ({ results: [] })),
      getNowPlayingMovies(1).catch(() => ({ results: [] }))
    ]);
    const pool = [
      ...trendingAll.results || [],
      ...popularMovies.results || [],
      ...popularTV.results || [],
      ...nowPlayingMovies.results || [],
      ...topRatedMovies.results || []
    ].filter((item) => Boolean(item && item.backdrop_path));
    const usedBackdrops = /* @__PURE__ */ new Set();
    STUDIO_CATEGORIES.forEach((s) => {
      if (s.backdrop) usedBackdrops.add(s.backdrop);
    });
    const pickUnused = (candidates) => {
      for (const item of candidates) {
        if (item?.backdrop_path && !usedBackdrops.has(item.backdrop_path)) {
          usedBackdrops.add(item.backdrop_path);
          return item.backdrop_path;
        }
      }
      return null;
    };
    const updatedBrowse = BROWSE_CATEGORIES.map((item) => {
      let dynamicBackdrop = item.backdrop;
      if (item.id === "trending") {
        const picked = pickUnused(trendingAll.results || []);
        if (picked) dynamicBackdrop = picked;
      } else if (item.id === "popular") {
        const picked = pickUnused(popularMovies.results || []);
        if (picked) dynamicBackdrop = picked;
      } else if (item.id === "top-rated") {
        const picked = pickUnused(topRatedMovies.results || []);
        if (picked) dynamicBackdrop = picked;
      } else if (item.id === "latest") {
        const picked = pickUnused(nowPlayingMovies.results || []);
        if (picked) dynamicBackdrop = picked;
      } else if (item.id === "famous") {
        const picked = pickUnused(popularMovies.results?.slice(1) || []);
        if (picked) dynamicBackdrop = picked;
      } else if (item.id === "anime") {
        const picked = pickUnused(pool.filter((m) => m.genre_ids?.includes(16)));
        if (picked) dynamicBackdrop = picked;
      } else if (item.id === "tv") {
        const picked = pickUnused(popularTV.results || []);
        if (picked) dynamicBackdrop = picked;
      }
      usedBackdrops.add(dynamicBackdrop);
      return {
        ...item,
        backdrop: dynamicBackdrop,
        fallbackBackdrop: item.fallbackBackdrop || item.backdrop
      };
    });
    const updatedGenres = GENRE_CATEGORIES.map((genre) => {
      const genreId = typeof genre.id === "number" ? genre.id : parseInt(String(genre.id), 10);
      const matches = pool.filter((m) => m.genre_ids?.includes(genreId));
      const picked = pickUnused(matches) || genre.backdrop;
      usedBackdrops.add(picked);
      return {
        ...genre,
        backdrop: picked,
        fallbackBackdrop: genre.fallbackBackdrop || genre.backdrop
      };
    });
    const updatedLanguages = LANGUAGE_CATEGORIES.map((lang) => {
      const code = String(lang.id).toLowerCase();
      const matches = pool.filter(
        (m) => m.original_language?.toLowerCase() === code
      );
      const picked = pickUnused(matches) || lang.backdrop;
      usedBackdrops.add(picked);
      return {
        ...lang,
        backdrop: picked,
        fallbackBackdrop: lang.fallbackBackdrop || lang.backdrop
      };
    });
    const updatedStudios = STUDIO_CATEGORIES.map((studio) => ({
      ...studio,
      fallbackBackdrop: studio.fallbackBackdrop || studio.backdrop
    }));
    return {
      browseCategories: updatedBrowse,
      studioCategories: updatedStudios,
      languageCategories: updatedLanguages,
      genreCategories: updatedGenres
    };
  } catch (error) {
    console.error("Error fetching dynamic categories data:", error);
    return {
      browseCategories: BROWSE_CATEGORIES,
      studioCategories: STUDIO_CATEGORIES,
      languageCategories: LANGUAGE_CATEGORIES,
      genreCategories: GENRE_CATEGORIES
    };
  }
}

// src/lib/auth.ts
async function tmdbFetch(path2, init) {
  const { url, headers } = getTmdbAuth(`${getBaseUrl()}${path2}`);
  return fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...headers,
      ...init?.headers || {}
    }
  });
}
async function createRequestToken() {
  const response = await tmdbFetch("/authentication/token/new");
  const data = await response.json();
  if (!data.success) {
    throw new Error(data.status_message || "Failed to create request token");
  }
  return data.request_token;
}
async function validateWithLogin(username, password, requestToken) {
  const response = await tmdbFetch("/authentication/token/validate_with_login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      password,
      request_token: requestToken
    })
  });
  const data = await response.json();
  if (!data.success) {
    throw new Error(data.status_message || "Invalid username or password");
  }
  return data.request_token;
}
async function createSession(requestToken) {
  const response = await tmdbFetch("/authentication/session/new", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ request_token: requestToken })
  });
  const data = await response.json();
  if (!data.success) {
    throw new Error(data.status_message || "Failed to create session");
  }
  return data.session_id;
}
async function getAccountDetails(sessionId) {
  const response = await tmdbFetch(`/account?session_id=${encodeURIComponent(sessionId)}`);
  const data = await response.json();
  if (data.status_code) {
    throw new Error(data.status_message || "Failed to get account details");
  }
  return data;
}
async function deleteSession(sessionId) {
  const response = await tmdbFetch("/authentication/session", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId })
  });
  const data = await response.json();
  return data.success;
}
async function rateMovie(movieId, rating, sessionId) {
  const response = await tmdbFetch(`/movie/${movieId}/rating?session_id=${encodeURIComponent(sessionId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value: rating })
  });
  const data = await response.json();
  return data.success;
}
async function deleteMovieRating(movieId, sessionId) {
  const response = await tmdbFetch(`/movie/${movieId}/rating?session_id=${encodeURIComponent(sessionId)}`, {
    method: "DELETE"
  });
  const data = await response.json();
  return data.success;
}
async function rateTVShow(tvId, rating, sessionId) {
  const response = await tmdbFetch(`/tv/${tvId}/rating?session_id=${encodeURIComponent(sessionId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value: rating })
  });
  const data = await response.json();
  return data.success;
}
async function deleteTVRating(tvId, sessionId) {
  const response = await tmdbFetch(`/tv/${tvId}/rating?session_id=${encodeURIComponent(sessionId)}`, {
    method: "DELETE"
  });
  const data = await response.json();
  return data.success;
}
async function addToWatchlist(accountId, mediaType, mediaId, watchlist, sessionId) {
  const response = await tmdbFetch(`/account/${accountId}/watchlist?session_id=${encodeURIComponent(sessionId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: mediaType,
      media_id: mediaId,
      watchlist
    })
  });
  const data = await response.json();
  return data.success;
}
async function addToFavorites(accountId, mediaType, mediaId, favorite, sessionId) {
  const response = await tmdbFetch(`/account/${accountId}/favorite?session_id=${encodeURIComponent(sessionId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: mediaType,
      media_id: mediaId,
      favorite
    })
  });
  const data = await response.json();
  return data.success;
}
async function getMovieAccountStates(movieId, sessionId) {
  const response = await tmdbFetch(`/movie/${movieId}/account_states?session_id=${encodeURIComponent(sessionId)}`);
  const data = await response.json();
  return {
    rated: data.rated ? data.rated.value : false,
    watchlist: data.watchlist || false,
    favorite: data.favorite || false
  };
}
async function getTVAccountStates(tvId, sessionId) {
  const response = await tmdbFetch(`/tv/${tvId}/account_states?session_id=${encodeURIComponent(sessionId)}`);
  const data = await response.json();
  return {
    rated: data.rated ? data.rated.value : false,
    watchlist: data.watchlist || false,
    favorite: data.favorite || false
  };
}

// server.ts
dns.setDefaultResultOrder("ipv4first");
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var isProd = process.env.NODE_ENV === "production";
var PORT = Number(process.env.PORT || 3e3);
async function startServer() {
  const app = express();
  app.use(express.json());
  app.get("/api/health", async (_req, res) => {
    const key = getApiKey();
    const auth = getTmdbAuth(`${getBaseUrl()}/configuration`, key);
    const result = {
      keyPresent: key.length > 0,
      keyLength: key.length,
      authMode: auth.mode,
      tmdbStatus: null,
      tmdbOk: false
    };
    if (key) {
      try {
        const r = await fetch(auth.url, {
          headers: { Accept: "application/json", ...auth.headers }
        });
        result.tmdbStatus = r.status;
        result.tmdbOk = r.ok;
      } catch (err) {
        result.error = err instanceof Error ? err.message : "fetch failed";
      }
    }
    result.hint = !result.keyPresent ? "TMDB_API_KEY (or TMDB_READ_ACCESS_TOKEN) is not set. Add a valid TMDB v3 API key (32 chars) or v4 Read Access Token (JWT) and restart." : result.tmdbOk ? `Key works (using ${auth.mode} authentication).` : `Credential is present (${result.keyLength} chars, mode: ${auth.mode}) but TMDB rejected it (HTTP ${result.tmdbStatus ?? "error"}).`;
    res.set("Cache-Control", "no-store").json(result);
  });
  app.get("/api/page/home", async (_req, res) => {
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
      scifiTV
    ] = await Promise.all([
      getTrending("all", "day"),
      getHolidayMovies(1),
      getLanguageMovies("ta", "now-playing"),
      getLanguageSeries("ta", "airing-today"),
      getPopularMovies(),
      getTopRatedMovies(),
      getPopularTVShows(),
      getTopRatedTVShows(),
      discoverMovies({ with_genres: "28" }),
      discoverMovies({ with_genres: "35" }),
      discoverMovies({ with_genres: "18" }),
      discoverMovies({ with_genres: "878" }),
      discoverMovies({ with_genres: "27" }),
      discoverTVShows({ with_genres: "35" }),
      discoverTVShows({ with_genres: "18" }),
      discoverTVShows({ with_genres: "80" }),
      discoverTVShows({ with_genres: "10765" })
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
      scifiTV: scifiTV.results || []
    });
  });
  app.get("/api/page/movies", async (_req, res) => {
    const [trending, nowPlaying, popular, upcoming, topRated, action, comedy, drama] = await Promise.all([
      getTrending("movie", "day"),
      getNowPlayingMovies(),
      getPopularMovies(),
      getUpcomingMovies(),
      getTopRatedMovies(),
      discoverMovies({ with_genres: "28" }),
      discoverMovies({ with_genres: "35" }),
      discoverMovies({ with_genres: "18" })
    ]);
    res.json({
      trending: trending.results || [],
      nowPlaying: nowPlaying.results || [],
      popular: popular.results || [],
      upcoming: upcoming.results || [],
      topRated: topRated.results || [],
      action: action.results || [],
      comedy: comedy.results || [],
      drama: drama.results || []
    });
  });
  app.get("/api/page/tv", async (_req, res) => {
    const [trending, airingToday, onTheAir, popular, topRated, drama, comedy, crime, scifi] = await Promise.all([
      getTrending("tv", "day"),
      getAiringTodayTVShows(),
      getOnTheAirTVShows(),
      getPopularTVShows(),
      getTopRatedTVShows(),
      discoverTVShows({ with_genres: "18" }),
      discoverTVShows({ with_genres: "35" }),
      discoverTVShows({ with_genres: "80" }),
      discoverTVShows({ with_genres: "10765" })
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
      scifi: scifi.results || []
    });
  });
  app.get("/api/page/categories", async (_req, res) => {
    const data = await getDynamicCategories();
    res.json(data);
  });
  app.get("/api/details/:type/:id", async (req, res) => {
    const type = String(req.params.type || "");
    const id = parseInt(String(req.params.id || ""), 10);
    if (type !== "movie" && type !== "tv" || !Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid parameters" });
    }
    const [details, providersData] = await Promise.all([
      type === "movie" ? getMovieDetails(id) : getTVShowDetails(id),
      getWatchProviders(type, id).catch(() => null)
    ]);
    if (!details || !("id" in details) || !details.id) {
      return res.status(404).json({ error: "Not found" });
    }
    const results = providersData?.results || {};
    const watchProviders = results.IN || results.US || Object.values(results)[0] || null;
    return res.json({ details, watchProviders });
  });
  app.get("/api/list/genre/:mediaType/:id", async (req, res) => {
    const mediaType = String(req.params.mediaType) === "tv" ? "tv" : "movie";
    const id = parseInt(String(req.params.id || ""), 10);
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = mediaType === "tv" ? await getTVByGenre(id, page) : await getMoviesByGenre(id, page);
    return res.json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: mediaType }))
    });
  });
  app.get("/api/list/language/:code", async (req, res) => {
    const code = String(req.params.code || "").toLowerCase();
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    if (!/^[a-z]{2,3}$/.test(code)) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getMediaByLanguage(code, page);
    return res.json(data);
  });
  app.get("/api/list/studio/:id", async (req, res) => {
    const id = parseInt(String(req.params.id || ""), 10);
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getMoviesByCompany(id, page);
    return res.json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: "movie" }))
    });
  });
  app.get("/api/list/network/:id", async (req, res) => {
    const id = parseInt(String(req.params.id || ""), 10);
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    if (!Number.isInteger(id) || id <= 0) {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
    const data = await getTVByNetwork(id, page);
    return res.json({
      ...data,
      results: (data.results || []).map((item) => ({ ...item, media_type: "tv" }))
    });
  });
  app.get("/api/trending/movie/day", async (_req, res) => {
    res.json(await getTrending("movie", "day"));
  });
  app.get("/api/trending/tv/day", async (_req, res) => {
    res.json(await getTrending("tv", "day"));
  });
  app.get("/api/discover/:type", async (req, res) => {
    const mediaType = req.params.type === "tv" ? "tv" : "movie";
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    const genre = req.query.genre ? String(req.query.genre) : "";
    const company = req.query.company ? String(req.query.company) : "";
    const network = req.query.network ? String(req.query.network) : "";
    const sort = req.query.sort ? String(req.query.sort) : "popularity.desc";
    const lang = req.query.lang ? String(req.query.lang) : "";
    if (lang) {
      const data2 = await getMediaByLanguage(lang, page);
      return res.json(data2);
    }
    const params = { sort_by: sort };
    if (genre) params.with_genres = genre;
    if (mediaType === "movie" && company) params.with_companies = company;
    if (mediaType === "tv" && network) params.with_networks = network;
    const data = mediaType === "tv" ? await discoverTVShows(params, page) : await discoverMovies(params, page);
    return res.json({
      results: (data.results || []).map((item) => ({ ...item, media_type: mediaType })),
      total_pages: data.total_pages || 0,
      total_results: data.total_results || 0,
      page: data.page || page
    });
  });
  app.get("/api/search", async (req, res) => {
    const query = String(req.query.q || "");
    if (!query) return res.json({ results: [] });
    const data = await searchMulti(query, 1);
    const filtered = (Array.isArray(data?.results) ? data.results : []).filter((item) => item.media_type === "movie" || item.media_type === "tv").slice(0, 8);
    return res.json({ results: filtered });
  });
  app.get("/api/search/multi", async (req, res) => {
    const query = String(req.query.q || "");
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    if (!query) return res.json({ results: [], total_pages: 0, total_results: 0, page });
    const data = await searchMulti(query, page);
    const filtered = (Array.isArray(data?.results) ? data.results : []).filter(
      (item) => item.media_type === "movie" || item.media_type === "tv"
    );
    return res.json({
      results: filtered,
      total_pages: data?.total_pages || 0,
      total_results: data?.total_results || 0,
      page: data?.page || page
    });
  });
  app.get("/api/language-feed", async (req, res) => {
    const kind = String(req.query.kind || "");
    const lang = String(req.query.lang || "");
    const feed = String(req.query.feed || "");
    if (!isFeedLanguage(lang)) return res.status(400).json({ error: "Invalid language" });
    try {
      let results;
      if (kind === "movie" && isMovieFeed(feed)) {
        results = (await getLanguageMovies(lang, feed)).map((m) => ({ ...m, media_type: "movie" }));
      } else if (kind === "tv" && isTVFeed(feed)) {
        results = (await getLanguageSeries(lang, feed)).map((s) => ({ ...s, media_type: "tv" }));
      } else {
        return res.status(400).json({ error: "Invalid kind or feed" });
      }
      return res.json({ results });
    } catch {
      return res.json({ results: [] });
    }
  });
  app.get("/api/images/:type/:id", async (req, res) => {
    const type = String(req.params.type || "");
    const id = String(req.params.id || "");
    if (type !== "movie" && type !== "tv" || !/^\d+$/.test(id)) {
      return res.status(400).json({ logo: null });
    }
    const apiKey = getApiKey();
    if (!apiKey) return res.json({ logo: null });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${type}/${id}/images`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: "application/json", ...auth.headers } });
      if (!r.ok) return res.json({ logo: null });
      const data = await r.json();
      const englishLogo = data.logos?.find((l) => l.iso_639_1 === "en");
      const logo = englishLogo?.file_path || data.logos?.[0]?.file_path || null;
      return res.json({ logo });
    } catch {
      return res.json({ logo: null });
    }
  });
  app.get("/api/more-like-this", async (req, res) => {
    const id = String(req.query.id || "");
    const type = String(req.query.type || "");
    const page = String(req.query.page || "1");
    const source = String(req.query.source || "recommendations");
    if (!id || !type || !/^\d+$/.test(id) || !/^\d+$/.test(page)) {
      return res.status(400).json({ error: "Invalid parameters" });
    }
    if (!["movie", "tv"].includes(type) || !["recommendations", "similar"].includes(source)) {
      return res.status(400).json({ error: "Invalid type or source" });
    }
    const apiKey = getApiKey();
    if (!apiKey) return res.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${type}/${id}/${source}?page=${page}`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: "application/json", ...auth.headers } });
      if (!r.ok) return res.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
      const data = await r.json();
      return res.json({
        results: Array.isArray(data?.results) ? data.results : [],
        page: data?.page || Number(page),
        total_pages: data?.total_pages || 0,
        total_results: data?.total_results || 0
      });
    } catch {
      return res.json({ results: [], page: Number(page), total_pages: 0, total_results: 0 });
    }
  });
  app.get("/api/person/:id", async (req, res) => {
    const personId = String(req.params.id || "");
    if (!/^\d+$/.test(personId)) return res.status(400).json({ error: "Invalid person id" });
    const apiKey = getApiKey();
    if (!apiKey) return res.status(404).json({ error: "Person unavailable" });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/person/${personId}?append_to_response=combined_credits,images`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: "application/json", ...auth.headers } });
      if (!r.ok) return res.status(404).json({ error: "Person not found" });
      return res.json(await r.json());
    } catch {
      return res.status(500).json({ error: "Failed to fetch person" });
    }
  });
  app.get("/api/trailer", async (req, res) => {
    const mediaType = String(req.query.mediaType || "");
    const id = String(req.query.id || "");
    if (mediaType !== "movie" && mediaType !== "tv" || !/^\d+$/.test(id)) {
      return res.status(400).json({ error: "Invalid parameters" });
    }
    const apiKey = getApiKey();
    if (!apiKey) return res.status(404).json({ error: "No trailer found" });
    try {
      const auth = getTmdbAuth(`${getBaseUrl()}/${mediaType}/${id}/videos`, apiKey);
      const r = await fetch(auth.url, { headers: { Accept: "application/json", ...auth.headers } });
      if (!r.ok) return res.status(404).json({ error: "No trailer found" });
      const data = await r.json();
      const videos = Array.isArray(data?.results) ? data.results : [];
      const trailer = videos.find((v) => v.type === "Trailer" && v.site === "YouTube" && v.official) || videos.find((v) => v.type === "Trailer" && v.site === "YouTube") || videos.find((v) => v.type === "Teaser" && v.site === "YouTube") || videos.find((v) => v.site === "YouTube");
      if (!trailer) return res.status(404).json({ error: "No trailer found" });
      return res.json({ key: trailer.key, name: trailer.name, type: trailer.type });
    } catch {
      return res.status(404).json({ error: "No trailer found" });
    }
  });
  app.get("/api/tv/season", async (req, res) => {
    const id = parseInt(String(req.query.id || ""), 10);
    const season = parseInt(String(req.query.season || "1"), 10);
    if (isNaN(id) || isNaN(season) || id <= 0 || season < 0) {
      return res.status(400).json({ error: "Invalid id or season parameter" });
    }
    try {
      const data = await getTVSeasonDetails(id, season);
      if (!data || !Array.isArray(data.episodes)) {
        return res.status(404).json({ error: "Season episodes not found" });
      }
      return res.json(data);
    } catch {
      return res.status(500).json({ error: "Failed to fetch season details" });
    }
  });
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: "Username and password are required" });
      }
      const requestToken = await createRequestToken();
      const validatedToken = await validateWithLogin(username, password, requestToken);
      const sessionId = await createSession(validatedToken);
      const user = await getAccountDetails(sessionId);
      return res.json({ success: true, sessionId, user });
    } catch (error) {
      return res.status(401).json({ error: error instanceof Error ? error.message : "Login failed" });
    }
  });
  app.post("/api/auth/logout", async (req, res) => {
    try {
      const { sessionId } = req.body || {};
      if (!sessionId) return res.status(400).json({ error: "Session ID is required" });
      const success = await deleteSession(sessionId);
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: "Logout failed" });
    }
  });
  app.get("/api/account/lists", async (req, res) => {
    try {
      const accountId = String(req.query.accountId || "");
      const sessionId = String(req.query.sessionId || "");
      const listType = String(req.query.listType || "");
      const mediaType = String(req.query.mediaType || "");
      const page = String(req.query.page || "1");
      if (!accountId || !sessionId || !listType || !mediaType) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      if (!/^\d+$/.test(accountId) || !/^\d+$/.test(page)) {
        return res.status(400).json({ error: "Invalid accountId or page" });
      }
      if (mediaType !== "movies" && mediaType !== "tv") {
        return res.status(400).json({ error: "Invalid media type" });
      }
      const segment = listType === "watchlist" ? "watchlist" : listType === "favorites" ? "favorite" : listType === "rated" ? "rated" : "";
      if (!segment) return res.status(400).json({ error: "Invalid list type" });
      const apiKey = getApiKey();
      if (!apiKey) return res.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) });
      const auth = getTmdbAuth(
        `${getBaseUrl()}/account/${accountId}/${segment}/${mediaType}?session_id=${encodeURIComponent(sessionId)}&sort_by=created_at.desc&page=${page}`,
        apiKey
      );
      const r = await fetch(auth.url, { headers: { Accept: "application/json", ...auth.headers } });
      if (!r.ok) return res.json({ results: [], total_pages: 0, total_results: 0, page: Number(page) });
      return res.json(await r.json());
    } catch {
      return res.json({ results: [], total_pages: 0, total_results: 0, page: 1 });
    }
  });
  app.get("/api/account/states", async (req, res) => {
    try {
      const mediaType = String(req.query.mediaType || "");
      const mediaId = parseInt(String(req.query.mediaId || ""), 10);
      const sessionId = String(req.query.sessionId || "");
      if (!mediaType || isNaN(mediaId) || !sessionId) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      const states = mediaType === "movie" ? await getMovieAccountStates(mediaId, sessionId) : mediaType === "tv" ? await getTVAccountStates(mediaId, sessionId) : null;
      if (!states) return res.status(400).json({ error: "Invalid media type" });
      return res.json(states);
    } catch {
      return res.status(500).json({ error: "Failed to get account states" });
    }
  });
  app.post("/api/account/favorite", async (req, res) => {
    try {
      const { accountId, mediaType, mediaId, favorite, sessionId } = req.body || {};
      if (!accountId || !mediaType || !mediaId || typeof favorite !== "boolean" || !sessionId) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      if (mediaType !== "movie" && mediaType !== "tv") {
        return res.status(400).json({ error: "Invalid media type" });
      }
      const accId = Number(accountId);
      const id = Number(mediaId);
      if (!Number.isInteger(accId) || accId <= 0 || !Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid accountId or mediaId" });
      }
      const success = await addToFavorites(accId, mediaType, id, favorite, String(sessionId));
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: "Failed to update favorite" });
    }
  });
  app.post("/api/account/watchlist", async (req, res) => {
    try {
      const { accountId, mediaType, mediaId, watchlist, sessionId } = req.body || {};
      if (!accountId || !mediaType || !mediaId || typeof watchlist !== "boolean" || !sessionId) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      if (mediaType !== "movie" && mediaType !== "tv") {
        return res.status(400).json({ error: "Invalid media type" });
      }
      const accId = Number(accountId);
      const id = Number(mediaId);
      if (!Number.isInteger(accId) || accId <= 0 || !Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid accountId or mediaId" });
      }
      const success = await addToWatchlist(accId, mediaType, id, watchlist, String(sessionId));
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: "Failed to update watchlist" });
    }
  });
  app.post("/api/account/rate", async (req, res) => {
    try {
      const { mediaType, mediaId, rating, sessionId } = req.body || {};
      if (!mediaType || !mediaId || !sessionId) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      if (mediaType !== "movie" && mediaType !== "tv") {
        return res.status(400).json({ error: "Invalid media type" });
      }
      const id = Number(mediaId);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid media id" });
      }
      let success = false;
      if (rating === null || rating === 0) {
        success = mediaType === "movie" ? await deleteMovieRating(id, sessionId) : await deleteTVRating(id, sessionId);
      } else {
        const value = Number(rating);
        if (!Number.isFinite(value) || value < 0.5 || value > 10 || value * 2 % 1 !== 0) {
          return res.status(400).json({ error: "Rating must be 0.5 - 10" });
        }
        success = mediaType === "movie" ? await rateMovie(id, value, sessionId) : await rateTVShow(id, value, sessionId);
      }
      return res.json({ success });
    } catch {
      return res.status(500).json({ error: "Failed to rate" });
    }
  });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith("/api/")) return next();
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      try {
        const indexPath = path.resolve(process.cwd(), "index.html");
        const template = fs.readFileSync(indexPath, "utf-8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    const candidateDist = path.resolve(__dirname, "dist");
    const distDir = fs.existsSync(candidateDist) ? candidateDist : path.resolve(__dirname, "..", "dist");
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.originalUrl.startsWith("/api/")) return next();
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[d7world] React (Vite) + Express server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer();
