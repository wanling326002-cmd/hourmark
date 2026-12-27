// @ts-check
// Hourmark on Cloudflare Workers: the same pages (../public/) and the same server logic (../src/lib/) as the
// Wix build, built into cloudflare/dist/. This folder has its own packages on purpose: the Wix build must not
// share Cloudflare's adapter version (a newer one broke the Wix server on 2026-12-27).
// Members, data and downloads stay on Wix; the server reaches them with a Wix API key.
// Build: cd cloudflare && npm ci && npm run build
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  srcDir: "./src",
  publicDir: "../public",
  outDir: "./dist",
  security: { checkOrigin: false },
  output: "server",
  session: false, // no sessions: sign-in is Wix's
  adapter: cloudflare({ imageService: "passthrough" }),
});
