# Hourmark

Time tracking for games, study and focus: a desktop app for Windows and Linux, and the website.

- `website/`: the site (Astro). Hosted on Wix Headless today (`astro.config.mjs`); a Cloudflare Workers build is
  ready alongside it (`astro.config.cloudflare.mjs`, see `website/CLOUDFLARE.md`). Members, data and downloads are on Wix.
- `desktop/`: the Electron app (Windows installer, Linux AppImage and .deb), with its own updater (full and small updates).

Secrets are never kept here: no `.env` files, keys or tokens. Build output and installers aren't either.
