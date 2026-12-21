// @ts-check
// Hourmark on Cloudflare Workers: the same pages (public/) and the same server logic (src/lib/) as the Wix
// build (astro.config.mjs), built into dist-cf/. Members, data and downloads stay on Wix; the server reaches
// them with a Wix API key. Build: npm run build:cf
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  srcDir: "./src-cf",
  publicDir: "./public",
  outDir: "./dist-cf",
  security: { checkOrigin: false },
  output: "server",
  session: false, // no sessions: sign-in is Wix's
  adapter: cloudflare({ imageService: "passthrough" }),
});
