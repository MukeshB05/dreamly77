# Deploying Dreamly7

Environment variables:
- `TMDB_API_KEY` (required, server-side 32-character TMDB v3 API key **or** TMDB v4 Read Access Token)
- `TMDB_READ_ACCESS_TOKEN` (optional alternative variable name for a TMDB v4 Read Access Token)
- `TMDB_BASE_URL` (optional, defaults to `https://api.themoviedb.org/3`)
- `VITE_SITE_URL` (optional, frontend site URL)

## Cloudflare Pages (React + Vite + Pages Functions)
- Build command: `bun run build` (or `npm run build`)
- Build output directory: `dist`
- API backend: `functions/api/[[path]].ts` (automatically detected by Cloudflare Pages)
- Config file: `wrangler.toml` (`pages_build_output_dir = "dist"`, `keep_vars = true`)

### Fixing Empty Content on `https://dreamly7.pages.dev`
Open `https://dreamly7.pages.dev/api/health` to verify `keyPresent`, `authMode`, and `tmdbOk`.

If `keyPresent` is `false`:
1. In **Cloudflare Dashboard → Workers & Pages → dreamly7 → Settings → Variables and Secrets**, add `TMDB_API_KEY` (or `TMDB_READ_ACCESS_TOKEN`) as a **Secret** for **both Production and Preview** — **or** run:
   ```bash
   npx wrangler pages secret put TMDB_API_KEY --project-name dreamly7
   ```
2. Push your latest code from this workspace to GitHub (`MukeshB05/dreamly77`) so Cloudflare deploys the updated `functions/api/[[path]].ts` and `wrangler.toml`.
3. Trigger a fresh deployment after saving the secret (Cloudflare Pages applies new secrets on the next deploy).

## Node.js / Express Hosting
- Build command: `npm run build` (builds `dist/` and `dist-server/server.mjs`)
- Start command: `npm start` (runs `node dist-server/server.mjs` on port `PORT` or `3000`)
- Dev command: `npm run dev` (runs `tsx server.ts` with Vite middleware on port `3000`)
