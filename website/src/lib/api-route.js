// One door for every /api/... request, shared by both ways the site is hosted:
//  - on Wix (src/pages/api/[...path].ts), Wix's own elevated access reaches the site's data;
//  - on Cloudflare (cloudflare/src/pages/api/[...path].ts), a Wix API key kept as a Cloudflare secret does.
// The real checks (who is asking, what they may do) are in admin-core.js. Admin reads and writes happen
// only after the member's own sign-in token has been verified with Wix.
import { createAdmin } from "./admin-core.js";

const MAX_BODY = 10_000;

/** getWixFetch() returns the fetch that carries the site's own access to Wix's APIs (called per request). */
export function makeHandler(getWixFetch) {
  // Shared by every request this copy of the server handles: a 30-second memory for the season look and
  // the announcement (see admin-core.js).
  const MEMO = new Map();
  return async ({ request, url }) => {
    const method = request.method.toUpperCase();
    let body = {};
    if (method === "GET") {
      body = Object.fromEntries(url.searchParams.entries());
    } else {
      const text = await request.text();
      if (text.length > MAX_BODY) return json(413, { error: "That request is too large." }, true);
      if (text) {
        try { body = JSON.parse(text); } catch { return json(400, { error: "That request isn't valid JSON." }, true); }
      }
    }
    const wixFetch = getWixFetch();
    if (!wixFetch) return json(503, { error: "Hourmark's server isn't set up yet. Please try again later." }, true);
    const admin = createAdmin({ wixFetch, userFetch: (u, init) => fetch(u, init), memo: MEMO });
    const result = await admin.handle(method, url.pathname, { authorization: request.headers.get("authorization") || "", "user-agent": request.headers.get("user-agent") || "" }, body);
    return json(result.status, result.body, url.pathname !== "/api/announcement" && url.pathname !== "/api/site-theme");
  };
}

export function json(status, data, noStore) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": noStore ? "no-store" : "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * A fetch that acts as the site itself, with the project's own OAuth client (Wix's recommended way for a headless
 * project's admin calls): the client id and secret are exchanged for a 4-hour access token, kept and reused, and
 * renewed a few minutes before it runs out. Used where Wix's built-in access isn't available (Cloudflare).
 */
const TOKEN_URL = "https://www.wixapis.com/oauth2/token";
let tokenCache = null; // { key, token, until, pending }
export function clientCredentialsWixFetch(clientId, clientSecret, baseFetch = fetch, now = Date.now) {
  if (!clientId || !clientSecret) return null;
  const key = clientId + ":" + clientSecret.length;
  const token = async () => {
    const c = tokenCache;
    if (c && c.key === key && c.token && now() < c.until) return c.token;
    if (c && c.key === key && c.pending) return c.pending;
    const pending = (async () => {
      const res = await baseFetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }) });
      const j = res.ok ? await res.json().catch(() => null) : null;
      if (!j || !j.access_token) { tokenCache = null; throw new Error("Wix didn't give the site an access token (" + res.status + ")"); }
      const life = Math.max(60, Number(j.expires_in) || 14400) * 1000;
      tokenCache = { key, token: j.access_token, until: now() + life - Math.min(5 * 60000, life / 4) };
      return j.access_token;
    })();
    tokenCache = { key, pending };
    return pending;
  };
  return async (url, init = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set("Authorization", await token());
    return baseFetch(url, { ...init, headers });
  };
}

/** A fetch that adds a Wix API key to every call to Wix (the other way, if an API key is used instead). */
export function keyedWixFetch(apiKey, siteId, baseFetch = fetch) {
  if (!apiKey || !siteId) return null;
  return (url, init = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set("Authorization", apiKey);
    headers.set("wix-site-id", siteId);
    return baseFetch(url, { ...init, headers });
  };
}
