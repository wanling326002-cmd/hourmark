# Release and check-up tools

These scripts run the checks done before every release and in every check-up. They live in the repo so a fresh
machine can run them straight away. None of them uses a real account, changes the live site, or sends anything
anywhere: the app runs in demo mode, and the website checks only load pages.

| Script | What it checks |
|---|---|
| `app-check.cjs` | Every view under all 13 seasonal looks, as member and owner (26 runs), then Settings (sections, menus, search, saving), Ctrl + 1 to 6, Insights, a timer, and the tray pop-up. |
| `verify-build.sh <version>` | A finished build: the installer and the small update carry exactly the built app, Windows and Linux match, the version is right, and the hardened code parses. |
| `update-rehearsal.cjs` | A real build of the previous version is offered the new one, downloads the real small update, checks it and starts the small installer. |
| `update-window-shots.cjs` | Screenshots of the update window: small update ready, downloading, full update ready. |
| `web-check.cjs` | All 9 live pages, in light and dark, at desktop and phone width: page errors, failed requests, sideways overflow. |
| `web-search-check.cjs` | Website Settings search, signed in as a simulated member and owner. |
| `web-fit-check.cjs` | The homepage example tracker fits whole in the window on a 1920 × 1080 screen at 100–150% scaling. |

## One-time setup on a new machine

```bash
apt-get install -y nsis p7zip-full zip
```

```bash
cd desktop && npm ci && cd ../website && npm ci && cd cloudflare && npm ci
```

Playwright with Chromium must be on `NODE_PATH`. Cloud sessions have it preinstalled. On Linux, the app checks
need `xvfb-run`.

The code hardening (`desktop/build/harden.mjs`, the same as `website/scripts/harden.mjs`) needs
`javascript-obfuscator` and `esbuild`. Install them outside the repo, then copy the script to a `.cjs` file:

```bash
mkdir -p /tmp/obf && cd /tmp/obf && npm init -y && npm i javascript-obfuscator esbuild
```

```bash
cp desktop/build/harden.mjs /tmp/obf/harden.cjs
```

## Check-up

From the repo root:

```bash
cd desktop && xvfb-run -a npm test && cd ../website && npm test
```

```bash
xvfb-run -a node tools/app-check.cjs
```

```bash
node tools/web-check.cjs
```

```bash
node tools/web-search-check.cjs
```

```bash
node tools/web-fit-check.cjs
```

The website build needs the site's client ID. It's public (every browser loads it from
`public/js/wix/config.js`), but it's normally read from `.env`, which is never committed:

```bash
cd website && WIX_CLIENT_ID=34a7ee7c-ad96-4e19-9b2a-73b8de8a292e npm run build
```

## Release day: the checks, in order

The full steps are in `website/RELEASE.md`. These are the checks to run along the way:

1. After hardening, run `cd desktop && xvfb-run -a npm test`. The tests must pass on the hardened code too.
2. After building and restoring the readable source, run `tools/verify-build.sh <version>`.
3. Check the packaged build:
   ```bash
   HM_BIN=desktop/dist/linux-unpacked/hourmark xvfb-run -a node tools/app-check.cjs
   ```
4. Build the previous release's commit as a Linux folder (the steps are at the top of `update-rehearsal.cjs`), then:
   ```bash
   xvfb-run -a node tools/update-rehearsal.cjs <old binary> <version> <small-update zip> desktop/dist/Hourmark-Update-<version>.exe
   ```
   It must print `RESULT PASS`.
5. After uploading, Wix's `hash` for each file must equal `md5sum` of the zip.
6. After the website release, run `web-check.cjs` and `web-search-check.cjs` against the live site, and compare
   the live `app-version.json` with `website/public/app-version.json`.

## Lessons from earlier releases

- **Wix upload URL:** the media upload address has no `?`, so add the file name with `?filename=`, not
  `&filename=`. With `&` the address is wrong and every upload gets a 401.
- **Long signed URLs:** the URLs Wix returns are 1–3 KB long. Write them to a file and use `"$(cat url.txt)"`;
  never retype them. The website's source upload URL expires after about 5 minutes, so upload the source first.
- **What the update window shows:** the update window is drawn by the version people already have. A change to it
  reaches people one update later.
- **Comparing a rebuilt site with the live one:** rebuilt website files match the live ones byte for byte,
  except a few server files that record the project folder, Astro's random per-build key, and the name of the
  program that started the build. Classic scripts are scrambled with new random names on every run, so their
  bytes always differ.
