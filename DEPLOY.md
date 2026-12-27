# Deploying Dreamly7

Environment variables:
- `TMDB_API_KEY` (required, server-side 32-character TMDB v3 API key)
- `TMDB_BASE_URL` (optional, defaults to `https://api.themoviedb.org/3`)
- `VITE_SITE_URL` (optional, frontend site URL)

## Cloudflare Pages (React + Vite + Pages Functions)
- Build command: `bun run build` (or `npm run build`)
- Build output directory: `dist`
- API backend: `functions/api/[[path]].ts` (automatically detected by Cloudflare Pages)
- Config file: `wrangler.toml` (`pages_build_output_dir = "dist"`)

### Setting `TMDB_API_KEY` on Cloudflare Pages
If sections render empty on `https://dreamly7.pages.dev`, open `https://dreamly7.pages.dev/api/health` to verify `keyPresent` and `tmdbOk`.

1. Using Wrangler CLI (recommended when `wrangler.toml` is present):
   ```bash
   npx wrangler pages secret put TMDB_API_KEY --project-name dreamly7
   ```
   (Repeat for preview deployments if needed.)
2. Or in the Cloudflare Pages Dashboard under **Settings → Environment variables**, add `TMDB_API_KEY` for both **Production** and **Preview**, then trigger a new deployment.

## Node.js / Express Hosting
- Build command: `npm run build` (builds `dist/` and `dist-server/server.mjs`)
- Start command: `npm start` (runs `node dist-server/server.mjs` on port `PORT` or `3000`)
- Dev command: `npm run dev` (runs `tsx server.ts` with Vite middleware on port `3000`)

## Syncing `bun.lock` Before Pushing
If `package.json` dependencies change, update and commit `bun.lock` so Cloudflare Pages' `bun install --frozen-lockfile` succeeds:
```bash
bun install
git add bun.lock package.json wrangler.toml functions src/lib/env.ts tsconfig.json DEPLOY.md
git commit -m "Update bun.lock and Cloudflare Pages config"
git push
```
