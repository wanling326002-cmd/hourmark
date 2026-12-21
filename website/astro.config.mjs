// @ts-check
import { defineConfig } from "astro/config";
import wix from "@wix/astro";
import wixHostingAdapter from "@wix/astro-wix-hosting-adapter";

// Hourmark: the pages are the files in public/ (served as they are). src/pages/api/ holds the
// small server part (admin tools), which runs on Wix and checks who is asking on every request.
export default defineConfig({
  integrations: [wix()],
  security: { checkOrigin: false },
  adapter: wixHostingAdapter(),
  output: "server",
});
