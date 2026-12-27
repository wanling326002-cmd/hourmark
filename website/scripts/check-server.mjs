// Runs after every Wix build: the server bundle must load in plain Node, as it does on Wix's servers.
// On 2026-12-27 a newer Cloudflare adapter put a "cloudflare:" import into it and every /api call failed.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const entry = resolve("dist/server/index.mjs");
try {
  const mod = await import(pathToFileURL(entry).href);
  if (!mod.default) throw new Error("dist/server/index.mjs has no default export");
  console.log("server bundle loads: ok");
  process.exit(0);
} catch (e) {
  console.error("\nThe Wix server bundle does not load, so do not release this build:\n  " + (e && e.message));
  process.exit(1);
}
