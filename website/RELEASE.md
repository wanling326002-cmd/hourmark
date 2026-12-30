# Releasing Hourmark

> The checks to run at each step (build check, packaged app check, update rehearsal, live site scan) are in
> [`../tools/README.md`](../tools/README.md), with one-time setup for a new machine.

The app and the website ship together: every app release also updates the website so its preview and
download always match the app people get. This runbook covers both. The desktop app lives in
`../../desktop` (relative to this file); the website is this Astro project (`wix/astro/`).

Site metaSiteId: `1ef96d3a-48ae-4849-80e4-7d00fb050141` · Live: `…wix-site-host.com` ·
Dashboard: `https://manage.wix.com/dashboard/1ef96d3a-48ae-4849-80e4-7d00fb050141`

---

## A. App update (also triggers a website release)

1. **Bump the version in BOTH** `desktop/package.json` and `desktop/build/installer.nsi` (its
   `!define VERSION` default). `npm run dist:from-linux` runs `makensis installer.nsi` without passing the
   version in, so the installer's file name, branding and file-version all come from that `.nsi` default —
   miss it and you ship a build named like the previous release.
2. **Harden the app JS**, then build the installer (see "App code hardening" below). Output:
   `desktop/dist/Hourmark-Setup-<version>.exe`.
3. **Zip the installer** so the updater can verify and unpack it (it looks for `hourmark-setup*.exe` inside):
   `zip -j Hourmark-Setup-<version>.zip Hourmark-Setup-<version>.exe`. Record its `sha256sum` and byte size.
4. **Upload the installer zip to Wix media** and get a `usrfiles.com` URL:
   - Generate a Media Manager upload URL (`POST /site-media/v1/files/generate-upload-url` with
     `mimeType: application/zip`, `fileName`, `sizeInBytes`), via the Wix MCP (`ExecuteWixAPI`).
   - `curl -X PUT -H "Content-Type: application/zip" --data-binary @<zip>` to that upload URL. The JSON
     response carries `file.url` (the `usrfiles.com/archives/...` link) and a `hash` (the file's **MD5**).
   - Confirm a clean upload with `md5sum <zip>` == that `hash` (and sizes match). The download host isn't
     reachable from the build sandbox, so this is how you verify without re-downloading.
5. **Update `public/app-version.json`**: `version`, `url` (the `usrfiles.com` URL + `?dn=Hourmark-Setup-<version>.zip`),
   `sha256` (of the zip), `size`, and calm `notes`. The desktop updater fetches this file and checks the
   SHA-256 before installing.
   **Private updates:** anything that only the owner sees (the owner's rank plate, premium previews, owner-only
   tools) is never mentioned in `notes`, the site, or release notes: everyone, admins included, sees these notes
   in the app's update window. Describe such a release neutrally (e.g. "Small visual polish.").
   Premium features (the rank plates in `design/rank-plates/`) are for subscribers in future; until then only
   the owner can see them.
6. **Update `public/download.html`**: the download `href` + `download=` filename, the "Version x.y.z" line,
   the two `app-shots/*.webp?v=` cache-busters, and the "Hourmark-Setup-x.y.z" names in the steps.
7. **Regenerate preview shots:** from `desktop/`, `xvfb-run -a npm run site-shots`. Writes
   `wix/astro/public/app-shots/today-{light,dark}.webp` and repoints `index.html` + `download.html` at the
   new `?v=`.
8. **Linux builds** (same version, same hardened code, before restoring the readable source):
   `npm run dist:linux` → `dist/Hourmark-<version>.AppImage` and `dist/Hourmark-<version>-amd64.deb`.
   Wix Media refuses raw `.AppImage`/`.deb` files, so zip each one (`zip -j Hourmark-<version>-Linux-AppImage.zip …`,
   `zip -j Hourmark-<version>-Linux-deb.zip …`), upload both like step 4 (check the MD5), and point the two Linux
   buttons in `download.html` at the new ids. Keep Windows and Linux on the same version.
9. Then do the **website release** (section B) — it picks up all the above.

## B. Website release

The site is a Wix Headless **Astro build** (`output: "server"`), released through the Wix MCP
(`UploadHeadlessWebsiteFiles`), not a static file drop. Any website-only change (copy, layout) also uses
this section. From `wix/astro/`:

1. **Bump `public/version.json`** to a new value (date + counter, e.g. `2026-12-07.7`). The site's
   "Hourmark was updated — Refresh" notice watches this file; skip it and open tabs never hear about the
   release.
2. **Test & build:** `npm test` (17 checks), then `npm run build` (writes `dist/` and `.wix/`).
3. **Harden the shipped browser JS** in `dist/client` — the site's own scripts (copied from `public/`).
   Leave `js/wix/*` (Wix SDK) and `_astro/*` (already-minified bundles) alone. With the obfuscator tools on
   `NODE_PATH`, run from `dist/client`:
   ```
   OBF_TARGET=browser node <path>/harden.mjs \
     account.js admin-api.js admin.js auth-captcha.js badge.js decor.js download.js extras.js \
     login.js profile-store.js scenes.js seasons.js session.js site.js stale-session.js hm-sw.js tracker.js plate.js plates-premium.js insights.js
   ```
   `scripts/harden.mjs` minifies ES modules (imports preserved) and fully obfuscates classic scripts.
   `public/` stays readable; only the build output is hardened, so no backup/restore is needed — a rebuild
   restores it.
4. **Zip the build** from the project root: `zip -r build.zip .wix dist`.
5. **Zip the source** from the project root, minus generated dirs and secrets — never include `.env.local`:
   ```
   zip -r source.zip . -x 'node_modules/*' -x 'dist/*' -x '.wix/*' -x '.astro/*' \
     -x '.wrangler/*' -x '.agents/*' -x '.env*'
   ```
6. **Deploy** with `UploadHeadlessWebsiteFiles`, two calls:
   - `{ siteId, prepare: true, size: <build.zip bytes> }` → returns presigned S3 URLs plus an `uploadKey`,
     a `sourceUploadId`, and `expectedHeadRevisionId`.
   - `curl -X PUT` the build zip (add `-H "content-length: <exact bytes>"`) and the source zip to those URLs.
     The signed URLs are ~1–2 KB and easy to corrupt when pasted inline — **write each URL to a file** and use
     `curl ... "$(cat url.txt)"`, checking the file has no stray spaces/newlines first. The **source URL
     expires in ~5 minutes**, so PUT it first; the build URL lasts an hour.
   - `{ siteId, uploadKey, sourceUploadId, expectedHeadRevisionId, releaseNotes }` → releases it. Include
     `sourceUploadId` so the project source is stored on Wix (that's how this file persists); omit it only if
     the source upload was skipped.
7. **Verify live** at the site URL: `app-version.json` (version + SHA-256 + size), `version.json`,
   `download.html` (version + filename), the preview shots (HTTP 200), and that a shipped script
   (e.g. `site.js`) is obfuscated.

> **Website-only change** (no app update): do step B1 (bump `version.json`), then B2–B7. Section A is only
> for app updates.

## App code hardening

Before packaging the app, the renderer and main-process JS are obfuscated so the shipped code is hard to
read (it is not encryption — real security is server-side). Install the tools once
(`npm i -D javascript-obfuscator esbuild`), keep a readable backup of the source, obfuscate, build, then
restore the backup (the source in git stays readable). From `desktop/`:
  - renderer: `OBF_TARGET=browser node build/harden.mjs ui/app.js ui/popup.js ui/boot.js ui/motion.js ui/common.js ui/scenes.js ui/plate.js ui/plates-premium.js`
  - main: `OBF_TARGET=node node build/harden.mjs main.js preload.js detector.js icons.js updater.js activity.js procwatch.js padwatch.js wellbeing.js foreground.js store.js wix.js data.js demo.js seasons.js startup.js`
  - Every `.js` in `desktop/` and `desktop/ui/` must be in one of these lists; check with `ls desktop/*.js desktop/ui/*.js`.

`harden.mjs` uses `require`, so run it as CommonJS (copy to `harden.cjs` if your Node treats `.mjs` as ESM)
with the obfuscator tools on `NODE_PATH`. After building, confirm the shipped code still parses (extract
`dist/win-unpacked/resources/app.asar` and `node --check` the main files; acorn-parse the renderer files).

## Speed: two rules for every website release
- **Always change `public/version.json`.** The service worker keeps the site's scripts, styles and pictures on
  each visitor's device and only drops them when `version.json` changes. A release without a new version
  would keep serving the previous files (they refresh quietly in the background, one visit later).
- **After changing any `import` in a page script, run `node scripts/preload.mjs`.** It lists every module a
  page needs in that page's `<head>`, so browsers fetch them all at once instead of one level at a time.
