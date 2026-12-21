# Saved rank-plate designs

Designs kept for later use. Nothing in this folder is served by the website; the live plate is
`public/plate.js` (and its copy in `desktop/ui/plate.js`).

## Faceted fairy butterfly ("HQ. No.1"), 16 December 2026

- `plate-faceted-fairy.js`: the complete plate script, a drop-in replacement for `public/plate.js`.
- `plate-faceted-fairy-closeup.gif`: what it looks like, enlarged.
- `plate-faceted-fairy-vs-reference.gif`: next to the reference recording at the same size.

The owner liked this one and may want it later. What makes it:
- A fairy butterfly with swept-up pointed wings, scalloped edges and two tails per lower wing. The wing cells
  between the veins are cut like gem facets, and a light glint crosses each wing, cut to its outline.
- A violet bar cut into slanted diamond facets, a sharp blue-and-pink-edged glint, crystals that float up.
- Thin X-shaped twinkles, a big uneven X sparkle over the text, and a lens-flare burst by the butterfly.

To use it: copy it over `public/plate.js` and `desktop/ui/plate.js` (same API: `HMPlate.html({ tier, rank, height })`).

## Elegant butterfly (rounded wings, thin cyan border), 16 December 2026

- `plate-elegant.js`: the restrained redesign (Quicksand lettering: copy `fonts/hm-plate-q.woff2` and its licence
  into `public/fonts/` and `desktop/ui/fonts/` to use it). Not chosen; kept
  in case it's wanted later. Same API.

## Premium live plates and ranks (preview only), 20 December 2026

**Status:** live for the owner only since 20 December 2026 (website 2026-12-20.2, app 0.2.59): website
Settings > Rank plates, and a Rank plates card in the app's Settings. The server answers `GET /api/me/ranks`
for the owner only (403 for everyone else); the plates script loads only for the owner. Update notes don't
mention it. These are for a future subscriber tier. Until then only the owner may see premium
features, and owner-only changes are never named in public update notes. The owner's own plate ("HQ. No.1")
is separate: these plates never say "HQ. No.1"; they show the member's rank, such as "Ember II".

Files:
- `plates-premium.js`: all ten plates, `HMPlates.html({ style, title, division, height, key })`. Own class prefix
  (`hmq`), so it can sit beside the live plate without clashing.
- `ranks.js`: the two rank ladders and the rules for counted time, `HMRanks.rankOf(sessions, "games" | "study")`.
  Tests: `node --test design/rank-plates/ranks.test.cjs`.
- Previews: `games-plates-{dark,light}.gif`, `study-plates-{dark,light}.gif`, `plates-true-size.gif`,
  and sharp side-by-side videos `games-plates.mp4`, `study-plates.mp4`.

### How ranks work
Each ladder has five tiers with three divisions (III, then II, then I). Lifetime hours decide the rank;
below the first step a member is unranked and shows no plate.

| tier | Games: title, plate | hours (III / II / I) | Study: title, plate | hours (III / II / I) |
|---|---|---|---|---|
| 1 | Verdant, Verdant Bloom | 10 / 25 / 50 | Apprentice, Lanternlight | 5 / 15 / 30 |
| 2 | Frostbound, Frostbound Crest | 100 / 175 / 250 | Scholar, Inkbound Tome | 60 / 100 / 150 |
| 3 | Ember, Ember Sovereign | 400 / 600 / 800 | Adept, Sands of Focus | 225 / 325 / 450 |
| 4 | Starfall, Starfall Crescent | 1,100 / 1,500 / 2,000 | Sage, Sage's Astrolabe | 600 / 800 / 1,000 |
| 5 | Abyssal, Abyssal Sigil | 2,750 / 3,750 / 5,000 | Luminary, Luminary's Laurel | 1,300 / 1,650 / 2,000 |

What counts: games ladder = the Games category; study ladder = the Studies category. Only time Hourmark measured
(detected games, timers) counts; typed-in and quick-logged time doesn't. A session counts for at most 12 hours
and a day for at most 16 hours per ladder; sessions that overlap count once. **Approved by the owner, 20 December 2026.**

Before release (checked 20 December 2026): members write their sessions straight to their account (Wix Data,
`TrackedSessions`) with their own sign-in, so the `source` label ("desktop", "timer") is set by their own app and
a determined member could write made-up "detected" time. The caps and the overlap rule limit this but don't
stop it. Before ranks go public, measured time should be recorded through the server (which sets the label
itself), and the rank worked out on the server.

### The plates
| style | name | emblem and motion |
|---|---|---|
| `bloom` | Verdant Bloom | jade lotus, back petals breathing, gold heart glowing, petals drifting |
| `frost` | Frostbound Crest | snow crystal turning round a counter-turning ice hexagon, frost falling |
| `ember` | Ember Sovereign | gold crown with a ruby, two flames flickering behind, embers rising |
| `crescent` | Starfall Crescent | gold crescent moon, a star orbiting on a tilted ring, stars twinkling |
| `sigil` | Abyssal Sigil | rune ring and cut square turning opposite ways round a dark gem, wisps rising |
| `lantern` | Lanternlight | paper lantern swaying on its cord, its light breathing, sparks rising |
| `tome` | Inkbound Tome | open book with a page turning over, a soft glow on the pages |
| `hourglass` | Sands of Focus | hourglass running (sand falls, top empties, bottom fills), then turning over |
| `astrolabe` | Sage's Astrolabe | brass astrolabe, star map and rule turning opposite ways |
| `laurel` | Luminary's Laurel | gold laurel wreath round a radiant star, rays turning |

All ten share the live plate's build and performance rules: every moving part is its own element and only
transform and opacity animate. No animals or insects are drawn; creature art would come from the owner,
with a licence that allows use.

### Owner's plate choice and smoother motion, 20 December 2026 (live: website 2026-12-20.3, app 0.2.60)
- The owner picks which plate shows by their name (website Settings > Rank plates > Your plate, and the Rank
  plates card in the app's Settings): their own "HQ. No.1" plate or any of the ten, shown with that plate's title.
  Saved on the server (`POST /api/me/plate`, owner only; `GET /api/role` returns `plate` for the owner only).
- Calmer motion: twinkles last 2.2-3.4 s and fade in and out instead of popping; the glint, cap glow and sweeps
  run every 5 s; drifting lights, flames, page turn, hourglass and orbit are slower; and each plate starts its
  cycle at its own moment (from its key), so plates side by side don't flash in step.
- Plates no longer restart when part of the page is redrawn (website Settings keeps any plate that hasn't changed).

### Diamond Nova, Preferences-style picker, app Profile tab and frame rate, 20 December 2026 (preview)
- **Diamond Nova** (`nova`, owner only, "HQ. No.1"): from the owner's own sketch. A spiky diamond-cut star with a
  zigzag of light across it, a dark diamond bar with a prismatic glint, three curved prongs at the end, and six small
  four-point stars (three above, three below) that fade out and back on their own beats. Preview: `diamond-nova.gif`.
- **Picker like a game's "Preferences"**: the plate in use on top, then every plate the member may pick with a tick
  box. Members pick from the plates their hours have earned (the tier they're in shows their step, tiers passed show
  "I"); the owner may pick any, plus their own two. The server checks the pick (`POST /api/me/plate`), keeps the
  plate's words with it, and refreshes them when the rank moves up. Premium (who may pick at all) is decided in one
  place on the server, `isPremium()`: the owner only, for now.
- **App**: a new Profile tab (account, badges, plate picker, ranks); Settings keeps tracking, goals, appearance, about.
- **Frame rate (app, Settings > Appearance)**: "Match my screen's refresh rate" (automatic, on by default: the app
  detects the refresh rate of the screen it's on and follows the window between screens), or a limit from 30 to 720.
  Electron can't cap a visible window's frame rate, so a limit below the screen's rate is applied by stepping the
  animations forward at that rate; above the screen's rate it looks the same as the screen's rate.

### Opened to members, 20 December 2026
The owner opened rank plates to every signed-in member: the Rank plates tab on the website, the Profile tab in the
app. Members start with no plate and pick from the plates their measured hours have earned. "HQ. No.1" (the
butterfly) and Diamond Nova stay the owner's alone. Server: `isPremium()` in `src/lib/admin-core.js` now means
"signed in"; narrow it there if plates ever become a subscriber feature.
Known limit (see "Before release" above): members write their own sessions, so a determined member could fake
measured hours; the caps and the overlap rule limit this but don't stop it.

## Diamond Nova: violet silk (owner only)

Diamond Nova carries a slow-flowing violet silk: two layers in the bar (16 s and 23 s loops, the second mirrored)
and a faint layer inside the diamond, kept low so the diamond stays bright. The texture is `public/plate-silk.webp`
(copied to `desktop/ui/`), our own seamless texture made in code in the style of material the owner sent; the
sent image itself is not used. Moves by transform only; measured cost is the same as before (about 0.06% main thread).
Previews: `nova-silk.gif`, `nova-silk-before-after.png`. The HQ butterfly plate is unchanged.
