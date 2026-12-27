# Hourmark on Cloudflare Workers

A second build of the same site, for Cloudflare. The Wix build (astro.config.mjs → dist/) is unchanged and stays live.

- Pages: `public/` (shared). Every file is served at exactly its own address (cloudflare/wrangler.jsonc: html_handling none).
- Server: `src/lib/api-route.js` + `src/lib/admin-core.js` (shared). Cloudflare's entry is `cloudflare/src/pages/api/[...path].ts`;
  Wix's is `src/pages/api/[...path].ts`. `cloudflare/src/pages/index.astro` answers "/", `404.astro` unknown addresses.
- Members, data and downloads stay on Wix. The Worker reaches Wix with a **Wix API key** (the chosen way):
  `WIX_API_KEY` (Cloudflare secret) + `WIX_SITE_ID` (in cloudflare/wrangler.jsonc). The key is limited to this site, with
  Wix Data (read/write) and Members (read) permissions. Chosen over the site's built-in client secret, because
  getting that secret would mean generating a new one in Wix, which could affect the live Wix site.
  (Also supported, if ever set instead: `WIX_CLIENT_SECRET` + `WIX_CLIENT_ID`.)
  Without either, /api answers 503 "isn't set up yet"; the pages still work.

The Cloudflare build lives in `cloudflare/` with its OWN packages (cloudflare/package.json). Never add
@astrojs/cloudflare or wrangler to the main package.json: on 2026-12-27 a newer @astrojs/cloudflare there was
picked up by the Wix adapter too and every /api call on the Wix site failed. The main package.json pins the
Wix adapter's copy (overrides: @astrojs/cloudflare 14.4.9), and `npm run build` now checks that the Wix server
bundle loads (scripts/check-server.mjs) and fails if it doesn't.

Build: `cd cloudflare && npm ci && npm run build` (→ cloudflare/dist/; deletes any local-only .dev.vars)
Run locally: `cd cloudflare && npm run preview` (wrangler dev; http://localhost:8787)
Deploy: `cd cloudflare && npx wrangler deploy --config dist/server/wrangler.json` (needs a Cloudflare API token)
Tests: `npm test` (test/api-route.test.mjs covers the shared door and both ways of reaching Wix)

Never upload: cloudflare/node_modules/, cloudflare/dist/, .wrangler/, .env* (keep them out of the Wix source zip too).
