// Lists every module a page needs in its <head> as <link rel="modulepreload">, so the browser fetches them
// all at once instead of discovering them one level at a time (each level is a full trip to the server).
// Run after changing imports:  node scripts/preload.mjs   (it rewrites the marked block in each page)
import fs from "node:fs";
import path from "node:path";
const PUB = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../public");
// static imports and re-exports, absolute ("/x.js") or relative ("./x.js")
const IMPORT = /(?:^|[;\s}])(?:import|export)\s*(?:[\w*{}\s,$]+\s*from\s*)?["']((?:\.{1,2})?\/[^"']+\.js)["']/g;
function graph(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  const file = path.join(PUB, entry);
  if (!fs.existsSync(file)) throw new Error("missing module " + entry);
  seen.add(entry);
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(IMPORT)) graph(m[1].startsWith("/") ? m[1] : path.posix.join(path.posix.dirname(entry), m[1]), seen);
  return seen;
}
const START = "<!-- modules: fetched together, not one level at a time (scripts/preload.mjs) -->", END = "<!-- /modules -->";
for (const page of fs.readdirSync(PUB).filter((f) => f.endsWith(".html"))) {
  const file = path.join(PUB, page);
  let html = fs.readFileSync(file, "utf8");
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  html = html.replace(new RegExp(`\\n?${esc(START)}[\\s\\S]*?${esc(END)}`, "g"), "");
  const entries = [...html.matchAll(/<script type="module" src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
  if (!entries.length) { fs.writeFileSync(file, html); continue; }
  const all = new Set(); entries.forEach((e) => graph(e, all));
  const links = [...all].filter((m) => !entries.includes(m)).sort().map((m) => `<link rel="modulepreload" href="${m}">`).join("\n");
  html = html.replace("</head>", `${START}\n${links}\n${END}\n</head>`);
  fs.writeFileSync(file, html);
  console.log(page.padEnd(14), entries.join(" "), "→", all.size - entries.length, "modules listed");
}
