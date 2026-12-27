// /api/... on Cloudflare: the shared handler (src/lib/api-route.js) reaching Wix as the site's admin.
// Chosen way: a Wix API key. WIX_API_KEY is a Cloudflare secret (never in code); WIX_SITE_ID is in wrangler.jsonc.
// Also supported, if set instead: the project's own OAuth client (WIX_CLIENT_ID in wrangler.jsonc + WIX_CLIENT_SECRET).
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { makeHandler, keyedWixFetch, clientCredentialsWixFetch } from "../../../../src/lib/api-route.js";

export const prerender = false;

const e = env as any;
const handler: APIRoute = makeHandler(() => keyedWixFetch(e.WIX_API_KEY, e.WIX_SITE_ID) || clientCredentialsWixFetch(e.WIX_CLIENT_ID, e.WIX_CLIENT_SECRET));

export const GET = handler;
export const POST = handler;
export const DELETE = handler;
