// Draws Hourmark's own mouse cursors (our own designs, made here in code) and saves them as PNGs at 1x and 2x
// in ui/cursors/. Run: node build/make-cursors.cjs   (uses the Playwright Chromium).
//   kawaii-* "Kawaii": pastel-pink pixel art, the owner's alone: a short pink arrow with Mochi (our own little mascot, a
//            round mochi face with a heart clip) and a sparkle; over things you can click, a pixel hand pointing up with a
//            pink bow at the wrist; in text fields a pink pixel I-beam.
//   calm-*   "Calm":   a cream rounded arrow with an ink outline and a small dot. The default for everyone else.
//   ink-*    "Ink":    the Calm arrow in charcoal with a cream outline.
//   sky-*    "Sky":    a soft blue rounded arrow with a white sparkle.
//   pixel-*  "Pixel":  a crisp retro pixel arrow; over clickable things a pixel hand pointing up.
//   *-def is the normal cursor; *-ptr shows over things you can click.
// The hotspot (the point that clicks), in a 32 x 32 box: the rounded arrows' tip at 4,4; the pixel arrows' tip at 3,3;
// the pixel hands' fingertip at 9,2; the Kawaii text cursor at the middle of its beam, 15,16. Keep ui/base.css in step.
const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "..", "ui", "cursors");

const TIP = [4.2, 3.6], LOW = [9.6, 24.6], RIGHT = [23.6, 14.4];
const tri = (dx = 0, dy = 0) => `M${TIP[0] + dx} ${TIP[1] + dy}L${LOW[0] + dx} ${LOW[1] + dy}L${RIGHT[0] + dx} ${RIGHT[1] + dy}Z`;
const heart = (x, y, s, fill, line) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 3.2C-.6 2.6-3.4 .9-3.4-1.1-3.4-2.4-2.5-3.2-1.5-3.2-.8-3.2-.3-2.8 0-2.3.3-2.8.8-3.2 1.5-3.2 2.5-3.2 3.4-2.4 3.4-1.1 3.4 .9 .6 2.6 0 3.2Z" fill="${fill}" stroke="${line}" stroke-width="${1.1 / s}" stroke-linejoin="round"/>`;
const sparkle = (x, y, r, fill, line) => `<path transform="translate(${x} ${y})" d="M0 ${-r}Q${r * .22} ${-r * .22} ${r} 0Q${r * .22} ${r * .22} 0 ${r}Q${-r * .22} ${r * .22} ${-r} 0Q${-r * .22} ${-r * .22} 0 ${-r}Z" fill="${fill}" stroke="${line}" stroke-width=".7" stroke-linejoin="round"/>`;

// ---------- the owner's set: original pastel-pink pixel art ----------
// Drawn on a 16 x 16 pixel grid and shown at 2 screen pixels per art pixel (4 on high-DPI screens), so it stays crisp.
// The arrow is a heart whose point is the click point. No characters.
const PX = { n: "#1C1A17", W: "#FFFFFF", g: "#E4DFD6", K: "#FF6FB0", c: "#FFF9FB", C: "#FBE3EE", e: "#5B3A4A", k: "#FF9EC9", b: "#FF8CC0", B: "#E2669B", o: "#E2669B", O: "#C94F86", f: "#FFC9DF", F: "#FFB0D2", s: "#F58DBB", w: "#FFFFFF", p: "#FFE3EF", h: "#FF86BC", y: "#FFF3A8" };
function grid() { return Array.from({ length: 16 }, () => Array(16).fill(".")); }
// a heart tipped over so its point aims up-left: drawn by hand as rows of the half above the diagonal, then mirrored
const HEART_ARROW = { 1: [1, 2], 2: [2, 5], 3: [3, 8], 4: [4, 10], 5: [5, 11], 6: [6, 12], 7: [7, 12], 8: [8, 12], 9: [11, 11] };
function heartArrow(g) { for (const [y, [a, b]] of Object.entries(HEART_ARROW)) for (let x = a; x <= b; x++) { g[+y][x] = "f"; g[x][+y] = "f"; } }
// outline every empty pixel touching the shape; shade the lower-right inner edge; a white shine near the point
function finish(g, ink) {
  const fill = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && "fF".includes(g[y][x]);
  const out = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g[y][x] === "." && (fill(x - 1, y) || fill(x + 1, y) || fill(x, y - 1) || fill(x, y + 1))) out.push([x, y]);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g[y][x] === "f" && (!fill(x + 1, y) || !fill(x, y + 1))) g[y][x] = "s";
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g[y][x] === "f" && x + y > 12) g[y][x] = "F";
  out.forEach(([x, y]) => (g[y][x] = ink));
}
const put = (g, x, y, rows, map) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== "." && g[y + j] && x + i < 16) g[y + j][x + i] = map ? map[c] || c : c; }));
const SMALL_HEART = [".o.o.", "ohoho", "ohhho", ".oho.", "..o.."];
const BIG_HEART = [".oo.oo.", "ohhohho", "ohwhhho", "ohhhhho", ".ohhho.", "..oho..", "...o..."];
const SPARK = [".y.", "yyy", ".y."], SPARK_W = [".p.", "ppp", ".p."];
// draw one outlined piece: rows of colour letters ("." empty); every empty pixel touching it gets the outline colour
function layer(g, rows, x0, y0, ink) {
  const H = rows.length, W = Math.max(...rows.map((r) => r.length)), on = (x, y) => y >= 0 && y < H && x >= 0 && x < rows[y].length && rows[y][x] !== ".";
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    const gx = x0 + x, gy = y0 + y; if (gx < 0 || gy < 0 || gx > 15 || gy > 15) continue;
    if (on(x, y)) g[gy][gx] = rows[y][x];
    else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) g[gy][gx] = ink;
  }
}
// Mochi: Hourmark's own little mascot, a round mochi face with rosy cheeks and a heart clip (not an animal, not anyone's character)
const MOCHI = [
  "..ccccK.K",
  ".cccccKKK",
  "cccccccKc",
  "ccecccecc",
  "ccecccecc",
  "ckkcBckkc",
  ".CcccccC.",
  "..CCCCC..",
];
function owner() {
  const g = grid();
  layer(g, MOCHI, 6, 7, "o");
  layer(g, ["f....", "wf...", "wff..", "fffF.", "ffFFF", "fF...", "F...."], 1, 1, "o"); // a short pink arrow, its tip the click point
  put(g, 13, 1, SPARK);
  return pixelSvg(g);
}
// over clickable things: a cream pixel hand pointing up (the fingertip is the click point) with a pink bow at the wrist
const HAND = [
  "...cc.......",
  "...cc.......",
  "...cc.......",
  "...cc.......",
  "...ccccCcCcc",
  "cc.ccccCcCcc",
  "cccccccccccc",
  "cccccccccccc",
  ".cccccccccc.",
  "..cccccccCc.",
  "..ccccccCC..",
  "...cccccC...",
];
function ownerPtr() {
  const g = grid();
  layer(g, HAND, 1, 1, "o");
  layer(g, ["bb...bb", "bbbkbbb", "bb...bb"], 2, 12, "o");
  put(g, 12, 1, SPARK); put(g, 13, 13, SPARK_W);
  return pixelSvg(g);
}
// text cursor: a pink pixel I-beam with a small heart; its click point is the middle of the beam
function ownerText() {
  const g = grid();
  put(g, 4, 1, ["ooooooo", "opppppo", "ooo.ooo", "..o.o..", "..opo..", "..opo..", "..opo..", "..opo..", "..opo..", "..opo..", "..opo..", "..o.o..", "ooo.ooo", "opppppo", "ooooooo"].map((r) => r.replace(/\./g, (m, i) => m)));
  for (let y = 3; y < 14; y++) g[y][7] = "p";
  put(g, 11, 9, SMALL_HEART);
  return pixelSvg(g);
}
function pixelSvg(g) {
  let r = ""; g.forEach((row, y) => row.forEach((c, x) => { if (c !== "." && PX[c]) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PX[c]}"/>`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${r}</svg>`;
}
function member(ptr) {
  const ink = "#1F1C18";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<path d="${tri(.6, 1)}" fill="#000" stroke="#000" stroke-width="4.6" stroke-linejoin="round" opacity=".2"/>
<path d="${tri()}" fill="${ink}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
<path d="${tri()}" fill="${ptr ? "#E4EEFF" : "#FBF8F2"}" stroke="${ptr ? "#E4EEFF" : "#FBF8F2"}" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M6 7.6 7.5 13.6" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".9"/>
${ptr ? `<circle cx="22.6" cy="24" r="2.9" fill="#FBF8F2" stroke="${ink}" stroke-width="1.5"/><circle cx="22.6" cy="24" r="1.2" fill="${ink}"/>`
      : `<circle cx="21.8" cy="23.2" r="2.1" fill="#FBF8F2" stroke="${ink}" stroke-width="1.5"/>`}
</svg>`;
}

// ---------- more choices for everyone ----------
// "Ink": the Calm arrow turned around: charcoal with a cream outline, so it stands out on light pages.
function ink(ptr) {
  const line = "#FBF8F2", body = ptr ? "#33302B" : "#2A2622";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<path d="${tri(.6, 1)}" fill="#000" stroke="#000" stroke-width="4.6" stroke-linejoin="round" opacity=".22"/>
<path d="${tri()}" fill="${line}" stroke="${line}" stroke-width="4" stroke-linejoin="round"/>
<path d="${tri()}" fill="${body}" stroke="${body}" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M6 7.6 7.5 13.6" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".35"/>
${ptr ? `<circle cx="22.6" cy="24" r="2.9" fill="${body}" stroke="${line}" stroke-width="1.5"/><circle cx="22.6" cy="24" r="1.2" fill="${line}"/>`
      : `<circle cx="21.8" cy="23.2" r="2.1" fill="${body}" stroke="${line}" stroke-width="1.5"/>`}
</svg>`;
}
// "Sky": a soft blue rounded arrow with a small white sparkle; over clickable things a second sparkle appears.
function sky(ptr) {
  const line = "#2C4A7A";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<defs><linearGradient id="s" x1="4" y1="4" x2="20" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#E3F1FF"/><stop offset="1" stop-color="${ptr ? "#86BDFF" : "#A9D1FF"}"/></linearGradient></defs>
<path d="${tri(.6, 1)}" fill="#000" stroke="#000" stroke-width="4.6" stroke-linejoin="round" opacity=".2"/>
<path d="${tri()}" fill="${line}" stroke="${line}" stroke-width="4" stroke-linejoin="round"/>
<path d="${tri()}" fill="url(#s)" stroke="url(#s)" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M6 7.6 7.5 13.6" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".95"/>
${sparkle(23.2, 23.6, ptr ? 3.4 : 2.6, "#FFFFFF", line)}${ptr ? sparkle(27.4, 17.6, 1.7, "#FFFFFF", line) : ""}
</svg>`;
}
// "Pixel": a crisp retro pixel arrow (white with a black outline); over clickable things a pixel hand pointing up.
const PIXEL_ARROW = ["W", "WW", "WWW", "WWWW", "WWWWW", "WWWWWW", "WWWWWWW", "WWWWWWWW", "WWWWW", "WW.WW", "W..WW", "....WW", "....WW"];
function pixelArrow() { const g = grid(); layer(g, PIXEL_ARROW.map((r) => r.replace(/W/g, "W")), 1, 1, "n"); g[2][2] = "W"; return pixelSvg(g); }
function pixelHand() { const g = grid(); layer(g, HAND.map((r) => r.replace(/c/g, "W").replace(/C/g, "g")), 1, 1, "n"); return pixelSvg(g); }

(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const all = { "kawaii-def": owner(), "kawaii-ptr": ownerPtr(), "kawaii-text": ownerText(), "calm-def": member(false), "calm-ptr": member(true),
    "ink-def": ink(false), "ink-ptr": ink(true), "sky-def": sky(false), "sky-ptr": sky(true), "pixel-def": pixelArrow(), "pixel-ptr": pixelHand() };
  for (const [name, svg] of Object.entries(all)) for (const scale of [1, 2]) {
    await p.setViewportSize({ width: 32 * scale, height: 32 * scale });
    await p.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block;image-rendering:pixelated;width:${32 * scale}px;height:${32 * scale}px" src="data:image/svg+xml,${encodeURIComponent(svg)}"></body></html>`);
    await p.waitForTimeout(50);
    await p.screenshot({ path: path.join(OUT, `${name}${scale === 2 ? "@2x" : ""}.png`), omitBackground: true });
  }
  await b.close(); console.log("cursors written to", OUT);
})();
