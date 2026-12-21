# Hourmark for Windows

Hourmark's own desktop app: a tracker built for the computer, with automatic game tracking.
It uses the same Hourmark account as the website, so everything shows up in both places.

## What's in it

- **Today**: what's running right now (a detected game or a timer) with a live clock, one-click timers
  for Studies, Focus, Series and YouTube (open-ended or a 25, 50 or 90 minute block that ends itself
  with a notification), a daily goal ring for studies and focus, a breakdown by category, a
  timeline of the day, and today's sessions.
- **Games**: every game you've played with total hours, last played and a 14-day sparkline. Click a
  game for its sessions, averages and the last 8 weeks. **On this PC** lists the games Hourmark
  found (Steam, Epic, GOG), lets you switch any off, and add a game by picking its .exe.
- **History**: a month calendar of the last three months, filters by category, and the sessions of
  any day. **Add time** logs time that already happened.
- **Settings**: account and sync status, game detection, start with Windows, daily goal, an
  optional gaming reminder, and the theme (System, Light, Dark).
- **Tray pop-up**: click Hourmark next to the clock to see what's running, start or switch a timer,
  or pause game detection. Right-click for the menu, including **Quit Hourmark**.

## How it works

- Sign-in opens the website's own sign-in page in a private window. Afterwards the app keeps only
  the account's sign-in tokens, encrypted with Windows' data protection, in `account.bin`.
- Every change is saved on this computer first (`hourmark.json`) and sent to the account in the
  background, so tracking keeps working offline. The app checks the account every 2 minutes and
  when its window is focused.
- Game detection checks the running programs every 10 seconds. Nothing but the game name and the
  start and end times is saved.

Both files are in `%APPDATA%\Hourmark`.

## Develop

- `npm install`, then `npm start`.
- `HOURMARK_DEMO=playing npm start` (or `timer`, `idle`, `signedout`) runs the app with sample data
  and no account, for previews. It keeps its data in a separate temp folder.
- `npm test` runs the detector and sync tests.

## Build the installer

On Windows: `npm run dist`. On Linux (no Wine needed): `npm run dist:from-linux`, which creates
`dist/Hourmark-Setup-<version>.exe`. The installer isn't code-signed yet, so Windows shows
"Windows protected your PC" the first time; choose **More info**, then **Run anyway**.

## Releasing an update

**Private updates:** owner-only changes (the owner's rank plate, premium previews, owner tools) are never named in the
update notes (`wix/astro/public/app-version.json`), which every user and admin sees in the update window.

Every app release also updates the website, so its preview of the app always matches the app people download:

1. Bump the version in **both** `package.json` and `build/installer.nsi` (its `!define VERSION`
   default). `npm run dist:from-linux` runs `makensis installer.nsi` without passing the version in,
   so the installer's file name, branding and file-version all come from that `.nsi` default — miss it
   and you ship a 0.2.N build named like the previous release. Then build the installer and upload it.
2. Update `wix/astro/public/app-version.json` (version, SHA-256, size, download link) and the link in `download.html`.
3. Take new preview pictures of the app: `xvfb-run -a npm run site-shots`. This opens the app with the sample account
   ("Alex", no real data, no game pictures), saves light and dark pictures to `wix/astro/public/app-shots/`, and points
   the homepage and Download page at them with the new version in the address, so browsers fetch the new pictures.
4. Bump `wix/astro/public/version.json` to a new value (the date plus a counter, e.g. `2026-12-06.5`).
   The site's "Hourmark was updated — Refresh" notice watches this file, so bumping it lets anyone who
   already has the site open get nudged to refresh. Skip it and open tabs never hear about the release.
5. Look at the two pictures, then release the website. The full app + website release runbook (build,
   harden, upload the installer, deploy the site, verify) lives in **`wix/astro/RELEASE.md`**.

> Every **website** release needs the `version.json` bump (step 4) and the code hardening below — including a
> website-only change that doesn't touch the app (a copy edit, a layout tweak). For those, do step 4, harden,
> and release; steps 1–3 are only for app updates.

## Credits

The sidebar icons (sun, gamepad-2, calendar-days, settings) are from [Lucide](https://lucide.dev), used under the ISC License:

> Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
>
> Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Releasing (code hardening)
Before packaging, the renderer and main-process JS are obfuscated so the shipped code is hard to read.
Install the tools once: `npm i -D javascript-obfuscator esbuild`, then from the project root:
  - renderer:  `OBF_TARGET=browser node build/harden.mjs ui/app.js ui/popup.js ui/boot.js ui/motion.js ui/common.js ui/scenes.js ui/plate.js ui/plates-premium.js`
  - main:      `OBF_TARGET=node node build/harden.mjs main.js preload.js detector.js icons.js updater.js activity.js procwatch.js foreground.js store.js wix.js data.js demo.js seasons.js startup.js`
Keep a readable backup first and restore it after packaging; the source in git stays readable.
