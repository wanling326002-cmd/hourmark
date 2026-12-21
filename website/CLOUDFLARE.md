# Hourmark on Cloudflare Workers

A second build of the same site, for Cloudflare. The Wix build (astro.config.mjs → dist/) is unchanged and stays live.

- Pages: `public/` (shared). Every file is served at exactly its own address (wrangler.jsonc: html_handling none).
- Server: `src/lib/api-route.js` + `src/lib/admin-core.js` (shared). Cloudflare's entry is `src-cf/pages/api/[...path].ts`;
  Wix's is `src/pages/api/[...path].ts`. `src-cf/pages/index.astro` answers "/", `404.astro` unknown addresses.
- Members, data and downloads stay on Wix. The Worker reaches Wix with a **Wix API key** (the chosen way):
  `WIX_API_KEY` (Cloudflare secret) + `WIX_SITE_ID` (in wrangler.jsonc). The key is limited to this site, with
  Wix Data (read/write) and Members (read) permissions. Chosen over the site's built-in client secret, because
  getting that secret would mean generating a new one in Wix, which could affect the live Wix site.
  (Also supported, if ever set instead: `WIX_CLIENT_SECRET` + `WIX_CLIENT_ID`.)
  Without either, /api answers 503 "isn't set up yet"; the pages still work.

Build: `npm run build:cf` (→ dist-cf/; deletes the local-only dist-cf/server/.dev.vars that the build copies from .env.local)
Run locally: `npm run preview:cf` (wrangler dev; http://localhost:8787)
Deploy: `npx wrangler deploy --config dist-cf/server/wrangler.json` (needs a Cloudflare API token)
Tests: `npm test` (test/api-route.test.mjs covers the shared door and both ways of reaching Wix)

Never upload: dist-cf/, .wrangler/, .env* (keep them out of the Wix source zip too).
