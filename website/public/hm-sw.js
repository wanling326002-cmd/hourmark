// Hourmark's service worker (hm-sw.js: Wix's hosting keeps /sw.js for itself): lets the site install like an app, open when the connection drops, and open
// fast on a return visit.
//
// Pages always come fresh from the network (the saved copy is only used when offline).
// Scripts, styles, pictures and fonts of this site are kept on the device and used straight away on the
// next visit, instead of asking the server about each one again (Wix's servers make browsers re-check every
// file on every visit, a full round trip each). They're tied to a release: every page load also asks for
// /version.json, and when that has changed, everything kept is dropped before any file is handed out, so a
// page never mixes old and new files. Each file is also refreshed quietly in the background.
const CACHE = "hourmark-v1";        // offline copies of pages
const ASSETS = "hourmark-assets";   // this release's files
const SHELL = ["/tracker.html", "/site.css", "/auth.css", "/tracker.css", "/settings.css", "/favicon.svg", "/icon-192.png"];
const STATIC = /\.(?:js|css|webp|png|svg|jpe?g|ico|woff2?)$/i;
const NEVER = new Set(["/version.json", "/sw.js", "/hm-sw.js", "/app-version.json", "/manifest.json"]);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ASSETS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Which release the kept files belong to; a new release drops them first.
let releaseCheck = null;
function checkRelease() {
  return (async () => {
    try {
      const r = await fetch("/version.json", { cache: "no-store" });
      if (!r.ok) return;
      const v = String((await r.json()).version || "");
      const c = await caches.open(ASSETS);
      const had = await c.match("/__release");
      const was = had ? await had.text() : "";
      if (v && v !== was) {
        await caches.delete(ASSETS);
        await (await caches.open(ASSETS)).put("/__release", new Response(v));
      }
    } catch (e) { /* offline: keep what's saved */ }
  })();
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  // Only this site's own files. Sign-in and your tracked time (Wix) always go straight to the network.
  // Never keep copies of the server's answers (/api/): they can hold private, signed-in data.
  if (req.method !== "GET" || url.origin !== location.origin || NEVER.has(url.pathname) || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    releaseCheck = checkRelease(); // runs alongside the page request, so it's done by the time files are asked for
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: true });
        return hit || (await caches.match("/tracker.html")) || new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
      })
    );
    return;
  }

  if (!STATIC.test(url.pathname)) return;
  e.respondWith((async () => {
    if (!releaseCheck) releaseCheck = checkRelease(); // the worker was restarted mid-visit
    await releaseCheck;
    const c = await caches.open(ASSETS);
    const hit = await c.match(req);
    const fresh = fetch(req).then((res) => {
      if (res.ok && res.type === "basic") c.put(req, res.clone()).catch(() => {});
      return res;
    });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    try { return await fresh; }
    catch (err) { return (await caches.match(req)) || Response.error(); }
  })());
});
