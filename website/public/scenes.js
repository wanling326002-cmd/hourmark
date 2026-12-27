/* Hourmark seasonal scenes: one engine for every look that isn't Christmas or New Year (those two keep their own
   code in decor.js and app.js). The website (public/scenes.js) and the desktop app (ui/scenes.js) share this file;
   the website's copy also draws the phone stars (MOBILE below), which the desktop app never needs.

   Every look is a whole scene behind the page: a sky (a day sky, or a night one for dark mode and for night-time
   events), things moving in it (snow, leaves, petals, hearts, bats, butterflies, birds, fireflies, fireworks),
   scenery at the end of the page, and a decoration along the top of every card. Everything that moves is a small
   element animated by the browser itself (transform and opacity only), so the graphics chip does the work and
   nothing runs in the page per frame. Nothing moves for people who ask for less motion. */
(function (root) {
  "use strict";

  // ---------- small helpers ----------
  const n2 = (v) => String(Math.round(v * 100) / 100);
  const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
  const span = (r, [a, b]) => a + r() * (b - a);
  const enc = (s) => encodeURIComponent(s).replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29");
  const svgUrl = (vb, body) => `url("data:image/svg+xml,${enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`)}")`;
  const stops = (s) => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ""}/>`).join("");
  const lg = (id, s, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
  const rg = (id, s, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;

  // ---------- shapes ----------
  // a maple leaf, drawn as its right half and mirrored, so it is symmetric
  const MAPLE_R = [[13.6, 5.2], [16.2, 3.9], [15.5, 8.4], [19.2, 6.2], [19.6, 8.6], [22.6, 8.2], [21, 11.8], [22.8, 13.2], [17.8, 16], [18.5, 18.1], [13.4, 17.3]];
  const MAPLE = "M12 1.6" + MAPLE_R.map(([x, y]) => `L${x} ${y}`).join("") + "L12 17.6" + MAPLE_R.slice().reverse().map(([x, y]) => `L${n2(24 - x)} ${y}`).join("") + "Z";
  const HEART = "M12 21.2C5.2 15.8 2 12.2 2 8.3 2 5.3 4.3 3 7.2 3c1.9 0 3.6 1 4.8 2.6C13.2 4 14.9 3 16.8 3 19.7 3 22 5.3 22 8.3 22 12.2 18.8 15.8 12 21.2Z";
  const LEAFLET = "M0 0C-1.1-1.9-4.6-3.4-4.6-6.3-4.6-8.1-3.3-9.2-2.1-9.2-1.2-9.2-.4-8.6 0-7.7.4-8.6 1.2-9.2 2.1-9.2 3.3-9.2 4.6-8.1 4.6-6.3 4.6-3.4 1.1-1.9 0 0Z";
  const PETAL = "M12 22C6.2 15 5.6 8.6 7.8 4.6 9 2.6 10.6 2.4 12 4 13.4 2.4 15 2.6 16.2 4.6 18.4 8.6 17.8 15 12 22Z";
  const CRYSTAL = "M0 0L0 -10.6M0 -4.4L-3.1 -6.9M0 -4.4L3.1 -6.9M0 -7.4L-2.1 -9.3M0 -7.4L2.1 -9.3M0 0L9.18 -5.3M3.81 -2.2L4.43 -6.13M3.81 -2.2L7.53 -0.77M6.41 -3.7L7 -6.47M6.41 -3.7L9.1 -2.83M0 0L9.18 5.3M3.81 2.2L7.53 0.77M3.81 2.2L4.43 6.13M6.41 3.7L9.1 2.83M6.41 3.7L7 6.47M0 0L0 10.6M0 4.4L3.1 6.9M0 4.4L-3.1 6.9M0 7.4L2.1 9.3M0 7.4L-2.1 9.3M0 0L-9.18 5.3M-3.81 2.2L-4.43 6.13M-3.81 2.2L-7.53 0.77M-6.41 3.7L-7 6.47M-6.41 3.7L-9.1 2.83M0 0L-9.18 -5.3M-3.81 -2.2L-7.53 -0.77M-3.81 -2.2L-4.43 -6.13M-6.41 -3.7L-9.1 -2.83M-6.41 -3.7L-7 -6.47";
  function star5(cx, cy, R, r) {
    let d = "";
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; d += (i ? "L" : "M") + n2(cx + Math.cos(a) * rr) + " " + n2(cy + Math.sin(a) * rr); }
    return d + "Z";
  }

  // ---------- the pieces that move (each one a small picture) ----------
  const ART = {
    maple: (c1, c2) => svgUrl("0 0 24 24", lg("g", [[0, c1], [1, c2]], 1, 1) + `<path d="M12 17.4L12.5 23.2" stroke="#5B3518" stroke-width="1.1" stroke-linecap="round"/><path d="${MAPLE}" fill="url(#g)"/><path d="M12 17V5M12 12.5 7.6 8.8M12 12.5 16.4 8.8M12 15.4 7.8 13.9M12 15.4 16.2 13.9" stroke="#000" stroke-opacity=".2" stroke-width=".7" fill="none" stroke-linecap="round"/>`),
    oak: (c1, c2) => svgUrl("0 0 24 24", lg("g", [[0, c1], [1, c2]], 1, 1) + `<path d="M12 1.8C6.6 5.2 5.4 12.4 12 20.6 18.6 12.4 17.4 5.2 12 1.8Z" fill="url(#g)"/><path d="M12 23V3.6M12 8.4 9 6.4M12 8.4 15 6.4M12 12.6 8.2 10.2M12 12.6 15.8 10.2M12 16.6 9 14.6M12 16.6 15 14.6" stroke="#000" stroke-opacity=".22" stroke-width=".75" fill="none" stroke-linecap="round"/>`),
    petal: (c1, c2) => svgUrl("0 0 24 24", lg("g", [[0, "#FFFFFF"], [0.35, c1], [1, c2]]) + `<path d="${PETAL}" fill="url(#g)"/><path d="M12 6.5V18" stroke="${c2}" stroke-opacity=".35" stroke-width=".6" stroke-linecap="round"/>`),
    blossom: (c1, c2) => svgUrl("-12 -12 24 24", rg("g", [[0, c2], [0.5, c1], [1, "#FFFFFF"]]) + [0, 72, 144, 216, 288].map((a) => `<path d="M0 0C-3.6-2.6-5-6.6-3.2-9.4-2.3-10.6-1-10.6 0-9.4 1-10.6 2.3-10.6 3.2-9.4 5-6.6 3.6-2.6 0 0Z" fill="url(#g)" transform="rotate(${a})"/>`).join("") + `<circle r="1.8" fill="#F4C542"/><circle r=".7" cx="1.6" cy="-1.2" fill="#D9A21B"/><circle r=".6" cx="-1.5" cy="1.3" fill="#D9A21B"/>`),
    heart: (c1, c2, glow) => svgUrl("-2 -2 28 28", lg("g", [[0, c1], [1, c2]], 0.6, 1) + (glow ? `<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter><path d="${HEART}" fill="${c1}" opacity=".65" filter="url(#b)"/>` : "") + `<path d="${HEART}" fill="url(#g)"/><ellipse cx="7.6" cy="7.4" rx="2.9" ry="1.8" fill="#fff" opacity=".38" transform="rotate(-32 7.6 7.4)"/>`),
    shamrock: (c1, c2) => svgUrl("-12 -12 24 24", lg("g", [[0, c1], [1, c2]], 1, 1) + `<path d="M0 0C.6 4 2 7.6 4.6 10.6" stroke="${c2}" stroke-width="1.5" fill="none" stroke-linecap="round"/>` + [0, 120, 240].map((a) => `<path d="${LEAFLET}" fill="url(#g)" transform="rotate(${a})"/><path d="M0 0V-6.2" stroke="#fff" stroke-opacity=".35" stroke-width=".6" transform="rotate(${a})"/>`).join("")),
    star: (c, edge) => svgUrl("0 0 24 24", `<path d="${star5(12, 12.6, 11, 4.6)}" fill="${c}"${edge ? ` stroke="${edge}" stroke-width=".8"` : ""}/>`),
    confetti: (c) => svgUrl("0 0 24 12", `<rect x="1" y="2" width="22" height="8" rx="1.4" fill="${c}"/><rect x="1" y="2" width="22" height="3" rx="1.4" fill="#fff" opacity=".22"/>`),
    crystal: (c, edge) => svgUrl("-12 -12 24 24", (edge ? `<path d="${CRYSTAL}" fill="none" stroke="${edge}" stroke-width="3" stroke-linecap="round"/><circle r="3" fill="${edge}"/>` : "") + `<path d="${CRYSTAL}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/><circle r="2.2" fill="${c}"/>`),
    seed: () => svgUrl("-11 -13 22 30", `<path d="M0 -4V13" stroke="#B9B2A2" stroke-width=".7"/><ellipse cx="0" cy="14" rx="1.1" ry="2.4" fill="#8C7A5B"/>` + Array.from({ length: 13 }, (_, i) => { const a = (-168 + i * 13) * Math.PI / 180, x = Math.cos(a) * 9, y = -4 + Math.sin(a) * 8.4; return `<path d="M0 -4L${n2(x)} ${n2(y)}" stroke="#FFFFFF" stroke-opacity=".9" stroke-width=".55"/><circle cx="${n2(x)}" cy="${n2(y)}" r=".7" fill="#fff"/>`; }).join("")),
    dot: (c, soft) => svgUrl("-6 -6 12 12", soft ? rg("g", [[0, c], [0.45, c, 0.8], [1, c, 0]]) + `<circle r="6" fill="url(#g)"/>` : `<circle r="5" fill="${c}"/>`),
    // fliers: one wing (the other is the same picture mirrored) and a body
    batWing: (c) => svgUrl("0 0 20 14", `<path d="M20 5C16 2 11 1 6 1.5 3.5 1.8 1.2 3 0 5.2 2.3 4.8 3.7 5.7 4.2 7.6 5.6 6.4 7.4 6.6 8.3 8.4 9.8 7.2 11.7 7.5 12.6 9.6 14.3 8 17.2 7.8 20 9Z" fill="${c}"/>`),
    batBody: (c) => svgUrl("0 0 8 14", `<path d="M1.9 4.2 1.5 .4 3.3 2.4H4.7L6.5.4 6.1 4.2Z" fill="${c}"/><ellipse cx="4" cy="7.4" rx="2.5" ry="4.4" fill="${c}"/>`),
    flyWing: (c1, c2) => svgUrl("0 0 20 22", lg("g", [[0, c2], [1, c1]], 1, 0) + `<path d="M20 10C17 3 10-1 4 1.5 0 3 1 9 6 11 10 12.5 16 11.5 20 10Z" fill="url(#g)" stroke="#2E2433" stroke-opacity=".55" stroke-width=".6"/><path d="M20 11C15 12 9 14 8 18 7.5 21 11 22.5 14 20 17 18 19 14 20 11Z" fill="url(#g)" stroke="#2E2433" stroke-opacity=".55" stroke-width=".6"/><circle cx="6" cy="5" r="1.3" fill="#fff" opacity=".8"/><circle cx="9.4" cy="3.6" r=".8" fill="#fff" opacity=".7"/><circle cx="11.5" cy="18.2" r="1" fill="#fff" opacity=".7"/>`),
    flyBody: () => svgUrl("0 0 4 20", `<rect x="1.3" y="3" width="1.4" height="15" rx=".7" fill="#2B2420"/><path d="M2 3.5C1.6 1.6.6.6 0 .2M2 3.5C2.4 1.6 3.4.6 4 .2" stroke="#2B2420" stroke-width=".45" fill="none"/>`),
    // a bird seen side-on (like a pigeon in flight): head, beak and fanned tail; the wing sweeps up and back
    // with feathered tips, and flips over at the shoulder as it beats
    sideBody: (c, c2) => svgUrl("0 0 40 20", lg("g", [[0, c2], [1, c]], 0, 1) + `<path d="M1 7.6L10.5 9.4C14 6.2 21.5 5.6 27.6 7C28.6 4.2 32.4 3 34.8 4.9L38.8 6.3L35.6 7.9C35.2 10.2 32.2 13.2 26.2 13.7C20.2 14.6 13.4 13.3 10.4 11.6L1 13.2L3.4 10.4Z" fill="url(#g)"/><path d="M1 7.6L4.6 8.2M1 13.2L4.8 12.4M2.2 10.4H6" stroke="${c}" stroke-width=".6" opacity=".6"/><circle cx="33.6" cy="6.4" r=".7" fill="#fff" opacity=".55"/>`),
    sideWing: (c, c2) => svgUrl("0 0 30 24", lg("g", [[0, c], [1, c2]], 1, 1) + `<path d="M24 23C25.2 14.2 19.6 5.2 2 1L5.6 4.9 3.6 6.7 8.8 7.9 6.9 10 12.1 11 10.8 13.3 15.9 14 15.6 17 20.4 18.9Z" fill="url(#g)"/><path d="M23 21C21.6 13.8 16 7.4 6 3.4" stroke="#fff" stroke-opacity=".14" stroke-width=".8" fill="none"/>`),
    cloud: (seed, top, bot, op) => {
      const r = seeded(seed); let c = "";
      for (let i = 0; i < 7; i++) { const x = 40 + i * 26 + r() * 10, rr = 18 + Math.sin((i / 6) * Math.PI) * 26 + r() * 8; c += `<circle cx="${n2(x)}" cy="${n2(70 - rr * 0.55)}" r="${n2(rr)}"/>`; }
      return svgUrl("0 0 260 90", lg("g", [[0, top], [1, bot]]) + `<filter id="b"><feGaussianBlur stdDeviation="1.6"/></filter><g fill="url(#g)" opacity="${op}" filter="url(#b)">${c}<rect x="34" y="52" width="192" height="22" rx="11"/></g>`);
    }
  };

  // ---------- the falling (or rising, or drifting) things of each look ----------
  // A sprite: a picture (or a plain dot), how often it appears, its size, how long it takes to cross the sky,
  // its opacity, and how it turns as it goes (sway like a leaf, spin, or tumble and show its edge).
  const K = (arts, o) => ({ arts, ...o });
  const KINDS = {
    snow: [K(() => [ART.crystal("#F2F7FD")], { w: 42, s: [8, 15], big: [0.18, 17, 27], d: [11, 20], o: [0.72, 1], turn: "spin" }), K(null, { w: 58, dot: "#EEF5FD", s: [1.5, 4.2], d: [13, 22], o: [0.45, 0.95] })],
    snowDay: [K(() => [ART.crystal("#FFFFFF", "#7FA3CB")], { w: 46, s: [10, 16], big: [0.18, 18, 27], d: [12, 21], o: [0.85, 1], turn: "spin" }), K(() => [ART.dot("#FFFFFF"), ART.dot("#F4F8FC")], { w: 54, s: [3, 6], d: [13, 22], o: [0.7, 1], edge: true })],
    leaves: [K(() => [ART.maple("#F08C00", "#D9480F"), ART.maple("#E8590C", "#C92A2A"), ART.maple("#F2B134", "#E67700"), ART.oak("#D9480F", "#A61E1E"), ART.oak("#F2B134", "#C77700"), ART.oak("#B5651D", "#7A3E12")], { w: 1, s: [14, 24], big: [0.12, 26, 34], d: [10, 18], o: [0.85, 1], turn: "sway", dx: [-160, 160] })],
    harvest: [K(() => [ART.maple("#D9480F", "#8F2A0A"), ART.maple("#E8890C", "#B54708"), ART.oak("#C2410C", "#7C2D12"), ART.oak("#D97706", "#92400E"), ART.maple("#B45309", "#78350F")], { w: 1, s: [14, 24], big: [0.12, 26, 32], d: [10, 18], o: [0.85, 1], turn: "sway", dx: [-160, 160] })],
    duskLeaves: [K(() => [ART.oak("#B45309", "#5B2A0A"), ART.maple("#9A3412", "#4A1A06"), ART.oak("#6B4E2E", "#3A2715")], { w: 1, s: [12, 20], d: [12, 20], o: [0.75, 0.95], turn: "sway", dx: [-120, 120] })],
    petals: [K(() => [ART.petal("#F9C9D9", "#EE8FB0"), ART.petal("#FBD7E3", "#F2A5C0"), ART.petal("#F7B9CD", "#E6739B")], { w: 80, s: [9, 15], big: [0.1, 16, 21], d: [11, 19], o: [0.85, 1], turn: "tumble", dx: [-140, 140] }), K(() => [ART.blossom("#FBD3E1", "#EE8FB0")], { w: 20, s: [14, 20], d: [12, 20], o: [0.9, 1], turn: "spin", dx: [-100, 100] })],
    pastel: [K(() => [ART.petal("#F9D5E5", "#F29BBE"), ART.petal("#E5D9FA", "#B197FC"), ART.petal("#FFF1B8", "#F5C531"), ART.petal("#D3F5E3", "#7FD8A6")], { w: 75, s: [9, 15], big: [0.1, 16, 20], d: [11, 19], o: [0.85, 1], turn: "tumble", dx: [-140, 140] }), K(() => [ART.blossom("#FFFFFF", "#F5C531"), ART.blossom("#EBDFFF", "#9775FA")], { w: 25, s: [13, 19], d: [12, 20], o: [0.9, 1], turn: "spin", dx: [-100, 100] })],
    hearts: [K(() => [ART.heart("#FF6B8B", "#D6336C"), ART.heart("#FF8FAB", "#E64980"), ART.heart("#F03E5E", "#B2194A"), ART.heart("#FFC2D4", "#F783AC")], { w: 1, s: [10, 20], big: [0.12, 22, 30], d: [13, 22], o: [0.75, 1], turn: "sway", sw: 18, rise: true, dx: [-90, 90] })],
    heartsGlow: [K(() => [ART.heart("#FF6B8B", "#D6336C", true), ART.heart("#FF8FAB", "#E64980", true), ART.heart("#FFC2D4", "#F783AC", true)], { w: 1, s: [12, 22], big: [0.12, 24, 32], d: [14, 24], o: [0.7, 1], turn: "sway", sw: 18, rise: true, dx: [-90, 90] })],
    clovers: [K(() => [ART.shamrock("#51CF66", "#2B8A3E"), ART.shamrock("#69DB7C", "#2F9E44"), ART.shamrock("#40C057", "#237032")], { w: 70, s: [12, 20], big: [0.12, 22, 28], d: [11, 19], o: [0.85, 1], turn: "spin", dx: [-120, 120] }), K(() => [ART.dot("#FFD43B", true), ART.dot("#FCC419", true)], { w: 30, s: [5, 9], d: [12, 20], o: [0.7, 1] })],
    seeds: [K(() => [ART.seed()], { w: 1, s: [16, 26], d: [22, 34], o: [0.75, 0.95], turn: "sway", sw: 22, dx: [-260, 260] })],
    confetti: [K(() => [ART.confetti("#E03131"), ART.confetti("#FFFFFF"), ART.confetti("#1C7ED6"), ART.star("#FFFFFF"), ART.star("#E03131"), ART.star("#4DABF7")], { w: 1, s: [8, 14], d: [12, 20], o: [0.75, 1], turn: "tumble", dx: [-120, 120] })]
  };

  // ---------- every look ----------
  // day: the scene in light mode; dark: the scene in dark mode (a dusk or night version). Looks marked night
  // (Halloween, 4th of July) are night in both. sky: three colours from the top down. Counts are relative to
  // the snow of Christmas (1 = as many).
  const CLOUD_DAY = ["#FFFFFF", "#E8F0F8", 0.95], CLOUD_DUSK = ["#3B4A6B", "#2A3550", 0.55];
  const LOOKS = {
    winter: {
      name: "Winter", accent: "#9CC3EC",
      day: { sky: ["#8DB6DE", "#B9D3EC", "#E2ECF7"], hz: ["#C9DCEE", "#DCE8F4"], sun: { x: 82, y: 10, s: 420, c: "#FFFEF6", g: "rgba(255,255,255,.75)", rays: 0.14 }, clouds: [3, CLOUD_DAY], fall: ["snowDay", 1.25], glints: 16 },
      dark: { sky: ["#0A1322", "#132138", "#1F2F4C"], moon: { x: 48, y: 12, r: 32 }, hz: ["#16223A", "#1C2A45"], stars: 0.9, fall: ["snow", 1.1] }
    },
    spring: {
      name: "Spring", accent: "#8FD3A6",
      day: { sky: ["#BFE0F4", "#DDEFF2", "#F6F7EC"], hz: ["#CFE6C4", "#E0EED6"], sun: { x: 14, y: 8, s: 380, c: "#FFFCEB", g: "rgba(255,246,214,.7)", rays: 0.12 }, clouds: [6, CLOUD_DAY], fall: ["petals", 1], fly: ["bird", 5] },
      dark: { sky: ["#0D1730", "#1A2747", "#2C3A5C"], moon: { x: 48, y: 12, r: 26, cres: true }, hz: ["#18273D", "#1F3149"], stars: 0.75, fall: ["petals", 0.8], fire: 16 }
    },
    summer: {
      name: "Summer", accent: "#6FD0DC",
      day: { sky: ["#6FBCE6", "#AEDCF2", "#E8F6F7"], hz: ["#A6D4E8", "#C6E6EF"], sun: { x: 84, y: 9, s: 520, c: "#FFFBE3", g: "rgba(255,236,160,.8)", rays: 0.2 }, clouds: [6, CLOUD_DAY], fall: ["seeds", 0.5], fly: ["gull", 5] },
      dark: { sky: ["#0B1631", "#152A4E", "#25406A"], moon: { x: 48, y: 12, r: 24, cres: true }, hz: ["#122646", "#183052"], stars: 1, fire: 36, fall: ["seeds", 0.25] }
    },
    autumn: {
      name: "Autumn", accent: "#E9A06C",
      day: { sky: ["#F1CFA3", "#F6E1C3", "#FBF1E3"], hz: ["#EBCBA3", "#F2DBBE"], sun: { x: 18, y: 12, s: 440, c: "#FFF4DC", g: "rgba(255,200,120,.55)", rays: 0.1 }, clouds: [4, ["#FFF6EA", "#F3DDC2", 0.85]], fall: ["leaves", 0.7], fly: ["geese", 1] },
      dark: { sky: ["#140F24", "#2A1C36", "#46293C"], moon: { x: 48, y: 12, r: 40, harvest: true }, hz: ["#251A30", "#2E2036"], stars: 0.7, fall: ["leaves", 0.55] }
    },
    valentines: {
      name: "Valentine's Day", accent: "#F29BB7",
      day: { sky: ["#F7C6D4", "#FADDE3", "#FFF0EB"], hz: ["#F4CAD6", "#F8DCE3"], sun: { x: 50, y: 4, s: 560, c: "#FFF6F2", g: "rgba(255,190,205,.6)", rays: 0.1 }, clouds: [5, ["#FFFFFF", "#FBE2EA", 0.85]], fall: ["hearts", 0.7], glints: 12 },
      dark: { sky: ["#1A0F26", "#341838", "#52223F"], moon: { x: 48, y: 12, r: 26, cres: true }, hz: ["#2A1430", "#351A39"], stars: 0.8, fall: ["heartsGlow", 0.6] }
    },
    stpatricks: {
      name: "St Patrick's Day", accent: "#8AD497",
      day: { sky: ["#A9D8EE", "#D2ECEA", "#F2F8EC"], hz: ["#BFE2C4", "#D4EDD6"], sun: { x: 84, y: 8, s: 400, c: "#FFFCEB", g: "rgba(255,246,200,.7)", rays: 0.12 }, rainbow: true, clouds: [5, CLOUD_DAY], fall: ["clovers", 0.8] },
      dark: { sky: ["#071A1A", "#0E2B28", "#173C33"], moon: { x: 48, y: 12, r: 26, cres: true }, hz: ["#0D2622", "#12302A"], stars: 0.9, fall: ["clovers", 0.65], glints: 14, glintC: "#FFD43B" }
    },
    easter: {
      name: "Easter", accent: "#C5ADF0",
      day: { sky: ["#D9CDF2", "#ECE5F6", "#FBF6EC"], hz: ["#D5E8CB", "#E3EFDA"], sun: { x: 16, y: 8, s: 400, c: "#FFFCEE", g: "rgba(255,240,200,.7)", rays: 0.12 }, clouds: [5, CLOUD_DAY], fall: ["pastel", 0.9], fly: ["butterfly", 7] },
      dark: { sky: ["#141331", "#262449", "#3D3561"], moon: { x: 48, y: 12, r: 34 }, hz: ["#1C1C3A", "#242446"], stars: 0.8, fall: ["pastel", 0.65], fire: 18 }
    },
    july4: {
      name: "4th of July", accent: "#9DB6EE", night: true,
      dark: { sky: ["#060C1E", "#0D1A36", "#1A2C52"], hz: ["#0A1430", "#0E1A3A"], stars: 1, fall: ["confetti", 0.6], fireworks: ["#FF4D4D", "#FFFFFF", "#4D9DFF", "#FF8A8A", "#9CC8FF", "#FFE3E3"] }
    },
    halloween: {
      name: "Halloween", accent: "#F5A867", night: true,
      dark: { sky: ["#0B0717", "#1E1233", "#3A1D3E"], moon: { x: 48, y: 13, r: 62, spooky: true }, hz: ["#170D26", "#201234"], stars: 0.7, fall: ["duskLeaves", 0.4], fly: ["bat", 9], fog: 6 }
    },
    thanksgiving: {
      name: "Thanksgiving", accent: "#E9A06C",
      day: { sky: ["#F4B98A", "#F8D3AE", "#FCEAD5"], hz: ["#EFC39C", "#F5D6B7"], sun: { x: 50, y: 96, s: 560, c: "#FFF2D6", g: "rgba(255,170,90,.55)", rays: 0.12 }, clouds: [4, ["#FFF3E6", "#F7CFA6", 0.85]], fall: ["harvest", 0.7], fly: ["geese", 1] },
      dark: { sky: ["#170E1E", "#33192A", "#5A2A2C"], moon: { x: 48, y: 12, r: 42, harvest: true }, hz: ["#271520", "#311A27"], stars: 0.7, fall: ["harvest", 0.55] }
    }
  };
  const has = (look) => Object.prototype.hasOwnProperty.call(LOOKS, look);
  // Which version a look shows: night looks always use their night; the rest follow light or dark mode.
  const modeOf = (look, dark) => (LOOKS[look].night || dark ? "dark" : "day");
  const toneOf = (look, dark) => (modeOf(look, dark) === "dark" ? "night" : "day");

  // ---------- the night sky's stars (the same sparkles as Christmas) ----------
  // Phones and tablets (a touch screen, no mouse pointer) get simple twinkling five-pointed stars: small
  // pictures, drawn the same in Safari and every Android browser. Computers keep the four-pointed sparkles.
  const MOBILE = typeof matchMedia === "function" && matchMedia("(hover: none) and (pointer: coarse)").matches;
  const mStar = (x, y, s, d, dl, gold) => `<i class="xn-ms${gold ? " g" : ""}" style="left:${x}%;top:${y}%;width:${s}px;height:${s}px;margin:-${s / 2}px 0 0 -${s / 2}px;--d:${d}s;--dl:-${dl}s"></i>`;
  let skyStarsN = 0;
  const inAvoid = (avoid, x, y) => !!avoid && avoid.some((a) => x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1);
  function skyStars(r, n, topPart, gold, scale = 1, avoid = null) {
    const id = ++skyStarsN, p = (v) => v.toFixed(2);
    // One sparkle per colour: a soft glow, two thin rays that fade toward their tips (always about 1px wide,
    // whatever the size) and a bright centre.
    const kind = (key, col) => `<radialGradient id="xg${key}${id}"><stop offset="0" stop-color="${col}" stop-opacity=".7"/><stop offset=".22" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`
      + `<linearGradient id="xh${key}${id}" gradientUnits="userSpaceOnUse" x1="-1" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset=".5" stop-color="${col}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>`
      + `<linearGradient id="xv${key}${id}" gradientUnits="userSpaceOnUse" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset=".5" stop-color="${col}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>`
      + `<symbol id="xs${key}${id}" overflow="visible"><circle r=".42" fill="url(#xg${key}${id})"/><path d="M-1 0H1" stroke="url(#xh${key}${id})" stroke-width="1.1" vector-effect="non-scaling-stroke"/><path d="M0-1V1" stroke="url(#xv${key}${id})" stroke-width="1.1" vector-effect="non-scaling-stroke"/><circle r=".085" fill="#fff"/></symbol>`;
    let out = `<defs>${kind("w", "#fff")}${gold ? kind("g", "#F2D58A") : ""}</defs>`;
    // The faint dust stays still; each sparkle is its own small element that flickers on its own quick,
    // uneven beat (only its opacity changes, so the graphics chip does it), like a frosty night sky.
    let sp = "";
    const tint = () => (gold && r() < 0.35 ? "#F2D58A" : "#fff");
    const dust = Math.round(n * 1.4);
    for (let i = 0; i < dust; i++) { // star dust: mostly tiny and faint, some a little brighter
      const k = r();
      out += `<circle cx="${p(r() * 100)}%" cy="${p(r() * topPart)}%" r="${p((0.3 + k * k * 1.0) * scale)}" fill="${r() < 0.35 ? "#C8CCDA" : tint()}" opacity="${p(0.2 + r() * 0.6)}"/>`;
    }
    const m = MOBILE ? Math.round(n * 0.7) : Math.max(5, Math.round(n / 4)); // phones: more, simpler stars, like a clear night
    for (let i = 0; i < m; i++) { // sparkles: many small, some medium, a few large with a wide glow
      const t = r(), size = (t < 0.7 ? 3.5 + r() * 3.5 : t < 0.93 ? 7 + r() * 6 : 14 + r() * 12) * scale;
      const key = gold && r() < 0.35 ? "g" : "w";
      let x = r() * 100, y = r() * topPart;
      for (let k = 0; k < 8 && inAvoid(avoid, x, y); k++) { x = r() * 100; y = r() * topPart; } // keep rays off the text
      if (inAvoid(avoid, x, y)) continue;
      const w = size * 2.2, d = 0.5 + r() * 1.2; // the flicker: 0.5 to 1.7 seconds a round, each star its own
      if (MOBILE) { const ms = Math.min(12, 2.5 + size * 0.45); sp += `<i class="xn-ms${key === "g" ? " g" : ""}" style="left:${p(x)}%;top:${p(y)}%;width:${p(ms)}px;height:${p(ms)}px;margin:-${p(ms / 2)}px 0 0 -${p(ms / 2)}px;--d:${p(0.8 + d * 0.5)}s;--dl:-${p(r() * 2)}s;--o:${p(0.6 + r() * 0.4)}"></i>`; continue; }
      sp += `<svg class="xn-sp${r() < 0.5 ? " f2" : ""}" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true" style="left:${p(x)}%;top:${p(y)}%;width:${p(w)}px;height:${p(w)}px;margin:-${p(w / 2)}px 0 0 -${p(w / 2)}px;--d:${p(d)}s;--dl:-${p(r() * d)}s"><use href="#xs${key}${id}" opacity="${p(0.6 + r() * 0.4)}"/></svg>`;
    }
    return [out, sp];
  }
  function starsHtml(n, topPart, avoid, scale, twinkles, seed) {
    const r = seeded(seed || 19), [c, sp] = skyStars(r, n, topPart, false, scale, avoid);
    let tw = "";
    for (let i = 0; i < twinkles; i++) { let x = r() * 100, y = r() * topPart * 0.8; for (let k = 0; k < 8 && inAvoid(avoid, x, y); k++) { x = r() * 100; y = r() * topPart * 0.8; } if (!inAvoid(avoid, x, y)) tw += MOBILE ? mStar(n2(x), n2(y), 11, n2(0.9 + r() * 0.8), n2(r() * 3), false) : `<i class="xn-tw" style="left:${n2(x)}%;top:${n2(y)}%;animation-delay:-${n2(r() * 3)}s;animation-duration:${n2(0.45 + r())}s"></i>`; }
    return `<svg class="xn-stars" aria-hidden="true">${c}</svg>${sp}${tw}`;
  }

  // ---------- building a scene ----------
  // The pictures a scene uses go into CSS variables once, so a hundred leaves don't each carry a picture.
  // px keeps the names of two skies on one page apart (the app has a main sky, a side panel and a sign-in panel)
  function registry(px = "") {
    const list = [];
    return { use(u) { let i = list.indexOf(u); if (i < 0) { list.push(u); i = list.length - 1; } return `var(--sca${px}${i})`; }, css() { return list.length ? `:root{${list.map((u, i) => `--sca${px}${i}:${u}`).join(";")}}` : ""; } };
  }
  const memo = {};
  const artsOf = (kind) => (memo[kind] = memo[kind] || KINDS[kind].map((sp) => (sp.arts ? sp.arts() : null)));

  // Falling, rising or drifting pieces: n of them, spread across the width.
  function fallHtml(kind, n, fall, reg, r) {
    const sprites = KINDS[kind], arts = artsOf(kind), total = sprites.reduce((a, s) => a + s.w, 0);
    let out = "";
    for (let i = 0; i < n; i++) {
      let t = r() * total, k = 0; while (k < sprites.length - 1 && t > sprites[k].w) { t -= sprites[k].w; k++; }
      const sp = sprites[k], big = sp.big && r() < sp.big[0];
      const size = big ? span(r, sp.big.slice(1)) : span(r, sp.s), d = span(r, sp.d) * (big ? 0.8 : 1), dx = span(r, sp.dx || [-40, 40]);
      const st = `left:${n2(r() * 100)}%;width:${n2(size)}px;height:${n2(size)}px;opacity:${n2(span(r, sp.o))};--d:${n2(d)}s;--dl:-${n2(r() * d)}s;--dx:${n2(dx)}px;--fall:${fall}`;
      if (!arts[k]) { out += `<i class="sc-p sc-dot${sp.rise ? " up" : ""}" style="${st};background:${sp.dot}"></i>`; continue; }
      const img = reg.use(pick(r, arts[k])), turn = sp.turn || "none";
      const tp = turn === "sway" ? `;--r0:${n2(r() * 70 - 35)}deg;--sw:${n2((sp.sw || 55) * (r() < 0.5 ? -1 : 1))}deg;--sp:${n2(2.2 + r() * 2.6)}s` : turn === "spin" ? `;--r0:${n2(r() * 90)}deg;--rt:${r() < 0.5 ? "-" : ""}360deg;--sp:${n2(7 + r() * 9)}s` : turn === "tumble" ? `;--r0:${n2(r() * 360)}deg;--sp:${n2(1.6 + r() * 2.4)}s` : "";
      out += `<i class="sc-p t-${turn}${sp.rise ? " up" : ""}${sp.edge ? " edge" : ""}" style="${st};--img:${img}${tp}"><span></span></i>`;
    }
    return out;
  }
  // Fliers cross the sky now and then: bats (erratic), butterflies (meandering), birds and gulls, a V of geese.
  const FLY = {
    bat: { wing: () => ART.batWing("#120C1C"), body: () => ART.batBody("#120C1C"), s: [26, 44], h: 0.62, flap: "fold", fd: [0.16, 0.24], d: [16, 26], y: [8, 55], bob: [26, 60], bd: [1.4, 2.4], tilt: 14 },
    butterfly: { wing: (r) => pick(r, [ART.flyWing("#B197FC", "#E5DBFF"), ART.flyWing("#FFD43B", "#FFF3BF"), ART.flyWing("#74C0FC", "#D0EBFF"), ART.flyWing("#F783AC", "#FFDEEB")]), body: () => ART.flyBody(), s: [22, 32], h: 1.05, flap: "fold", fd: [0.28, 0.4], d: [34, 52], y: [20, 75], bob: [40, 90], bd: [3, 5], tilt: 10 },
    bird: { wing: () => ART.sideWing("#1E2735", "#3A4A62"), body: () => ART.sideBody("#1E2735", "#33425A"), s: [24, 36], h: 0.5, flap: "side", fd: [0.17, 0.24], d: [26, 40], y: [6, 34], bob: [8, 18], bd: [2.4, 4], tilt: 4, scatter: [2, 5] },
    gull: { wing: () => ART.sideWing("#263040", "#46566E"), body: () => ART.sideBody("#263040", "#3E4C62"), s: [30, 42], h: 0.5, flap: "side", fd: [0.26, 0.34], d: [34, 50], y: [6, 28], bob: [12, 26], bd: [3.5, 5.5], tilt: 6, scatter: [1, 3] },
    geese: { wing: () => ART.sideWing("#2A2420", "#4A4038"), body: () => ART.sideBody("#2A2420", "#433830"), s: [24, 30], h: 0.5, flap: "side", fd: [0.22, 0.28], d: [44, 60], y: [8, 24], bob: [5, 10], bd: [4, 6], tilt: 2, flock: 7 }
  };
  function flyHtml(kind, n, reg, r) {
    const F = FLY[kind]; let out = "";
    const body = reg.use(F.body(r));
    for (let i = 0; i < n; i++) {
      const s = span(r, F.s), d = span(r, F.d), ltr = r() < 0.6, wing = reg.use(F.wing(r));
      const one = (x, y, sz) => `<b class="${F.flap}" style="left:${n2(x)}px;top:${n2(y)}px;width:${n2(sz)}px;height:${n2(sz * F.h)}px;--body:${body};--wing:${wing};--fd:${n2(span(r, F.fd))}s;--bob:${n2(span(r, F.bob) * (r() < 0.5 ? -1 : 1))}px;--bd:${n2(span(r, F.bd))}s;--tl:${n2(F.tilt * (r() < 0.5 ? -1 : 1))}deg;--flip:${ltr ? 1 : -1};animation-delay:-${n2(r() * 4)}s"><span class="w1"></span><span class="w2"></span></b>`;
      let birds = "";
      if (F.flock) for (let k = 0; k < F.flock; k++) { const side = k % 2 ? 1 : -1, rank = Math.ceil(k / 2); birds += one(-rank * s * 1.1 * (ltr ? 1 : -1), side * rank * s * 0.55, s * (0.9 + r() * 0.15)); }
      else if (F.scatter) { const n = Math.round(span(r, F.scatter)); for (let k = 0; k < n; k++) birds += one(k ? (r() - 0.5) * s * 4.5 : 0, k ? (r() - 0.5) * s * 2.2 : 0, s * (k ? 0.7 + r() * 0.45 : 1)); }
      else birds = one(0, 0, s);
      // spread out: each flier has its own long cycle, and most of it is spent off screen
      out += `<i class="sc-fly${F.edge ? " edge" : ""}" style="top:${n2(span(r, F.y))}%;${ltr ? "left:-12vw" : "left:112vw"};--run:${ltr ? "" : "-"}130vw;--d:${n2(d)}s;--dl:-${n2(r() * d * 1.6)}s;animation-duration:${n2(d * 1.6)}s">${birds}</i>`;
    }
    return out;
  }
  // fireflies: soft lights that wander and glow
  function fireHtml(n, r) {
    let out = "";
    for (let i = 0; i < n; i++) out += `<i class="sc-ff" style="left:${n2(r() * 100)}%;top:${n2(35 + r() * 60)}%;--d:${n2(9 + r() * 8)}s;--dl:-${n2(r() * 12)}s;--dx:${n2(r() * 120 - 60)}px;--dy:${n2(r() * 80 - 40)}px;--pd:${n2(1.6 + r() * 2.2)}s"><span></span></i>`;
    return out;
  }
  // glints: small sparkles (frost in the air, gold for St Patrick's)
  function glintHtml(n, color, r) {
    let out = "";
    for (let i = 0; i < n; i++) out += MOBILE ? mStar(n2(r() * 100), n2(r() * 85), 9, n2(0.9 + r() * 0.8), n2(r() * 3), /^#FF[CDE]/i.test(color)) : `<i class="xn-tw sc-gl" style="left:${n2(r() * 100)}%;top:${n2(r() * 85)}%;animation-delay:-${n2(r() * 3)}s;animation-duration:${n2(0.6 + r() * 1.2)}s;--tw:${color}"></i>`;
    return out;
  }
  function cloudsHtml(n, colors, reg, r) {
    let out = "";
    for (let i = 0; i < n; i++) {
      const w = 240 + r() * 300, d = 140 + r() * 120, img = reg.use(ART.cloud(31 + i * 7, colors[0], colors[1], colors[2]));
      out += `<i class="sc-cloud" style="top:${n2(1 + r() * 30)}%;width:${n2(w)}px;height:${n2(w * 0.35)}px;--img:${img};--d:${n2(d)}s;--dl:-${n2(r() * d)}s;opacity:${n2(0.75 + r() * 0.25)}"></i>`;
    }
    return out;
  }
  function fogHtml(n, r) {
    let out = "";
    for (let i = 0; i < n; i++) { const w = 500 + r() * 500, d = 70 + r() * 60; out += `<i class="sc-fog" style="top:${n2(55 + r() * 40)}%;width:${n2(w)}px;height:${n2(w * 0.28)}px;--d:${n2(d)}s;--dl:-${n2(r() * d)}s"></i>`; }
    return out;
  }

  // The sky: colours, sun or moon, glow, rainbow, clouds, stars, and everything that moves.
  // o: { width, height, calm (0..1, fewer moving things), reduce (no motion), avoid (areas the stars keep off), seed }
  function sky(look, dark, o) {
    const L = LOOKS[look], m = L[modeOf(look, dark)], reg = registry(o.prefix || ""), r = seeded(o.seed || 23), calm = o.calm == null ? 1 : o.calm;
    const area = (o.width || 1280) * (o.height || 800), base = Math.min(110, Math.max(30, area / 14000));
    const fall = o.fall || "calc(100vh + 60px)";
    let h = "";
    if (m.sun && !o.noSun) h += `<i class="sc-sun" style="left:${m.sun.x}%;top:${m.sun.y}%;--s:${m.sun.s}px;--c:${m.sun.c};--g:${m.sun.g}"></i>` + (m.sun.rays && !o.reduce && !o.noRays ? `<i class="sc-rays" style="left:${m.sun.x}%;top:${m.sun.y}%;--s:${Math.round(m.sun.s * 2.2)}px;--ra:${m.sun.rays}"></i>` : "");
    if (m.hz && !o.noHorizon) { const hr = seeded(41); h += `<svg class="sc-hz" viewBox="0 0 2400 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="${hill(hr, 220, 120, 70, 340)}" fill="${m.hz[0]}"/><path d="${hill(hr, 220, 175, 45, 260)}" fill="${m.hz[1]}"/></svg>`; }
    if (m.rainbow) h += `<i class="sc-rainbow"></i>`;
    // on a phone the moon is smaller and sits in the top corner, clear of the headline
    if (m.moon && !o.noMoon) { const narrow = (o.width || 1280) < 700, mx = o.moonAt ? o.moonAt[0] : narrow ? 88 : m.moon.x, my = o.moonAt ? o.moonAt[1] : narrow ? 9 : m.moon.y, mr = narrow ? Math.round(m.moon.r * 0.55) : m.moon.r; h += `<i class="sc-moon${m.moon.cres ? " cres" : ""}${m.moon.harvest ? " harvest" : ""}${m.moon.spooky ? " spooky" : ""}" style="left:${mx}%;top:${my}%;--r:${mr}px"></i>`; }
    if (m.stars) { const n = Math.round(Math.min(300, Math.max(80, area / 6500)) * m.stars * (o.starScale || 1)); h += starsHtml(n, o.topPart || 100, o.avoid, o.scale || 1, Math.round(Math.min(24, Math.max(8, (o.width || 1280) / 70)) * calm), o.seed); }
    if (m.clouds && !o.noClouds) h += cloudsHtml(Math.max(1, Math.round(m.clouds[0] * (o.cloudScale || 1))), m.clouds[1], reg, r);
    if (!o.reduce) {
      if (m.fog) h += fogHtml(Math.round(m.fog * Math.max(0.5, calm)), r);
      if (m.glints) h += glintHtml(Math.round(m.glints * calm * (o.partScale || 1)), m.glintC || (modeOf(look, dark) === "day" ? "#DCEBFA" : "#FFFFFF"), r);
      if (m.fire) h += fireHtml(Math.round(m.fire * calm * (o.partScale || 1)), r);
      if (m.fall) h += `<div class="sc-fall">${fallHtml(m.fall[0], Math.round(base * m.fall[1] * calm * (o.partScale || 1)), fall, reg, r)}</div>`;
      if (m.fly && !o.noFly) h += flyHtml(m.fly[0], Math.max(1, Math.round(m.fly[1] * Math.max(0.5, calm))), reg, r);
    }
    return { html: h, css: reg.css(), fireworks: !o.reduce && m.fireworks ? m.fireworks : null, bg: `linear-gradient(${m.sky[0]},${m.sky[1]} 55%,${m.sky[2]})`, sky: m.sky };
  }

  // ---------- fireworks (4th of July), the same bursts as New Year in other colours ----------
  function boom(host, x, y, size, colors) {
    const box = document.createElement("div"); box.className = "xn-fw"; box.style.left = x + "px"; box.style.top = y + "px";
    const flash = document.createElement("i"); flash.className = "xn-flash"; box.appendChild(flash);
    const n = 22, c1 = pick(Math.random, colors), c2 = pick(Math.random, colors), R = size * (0.8 + Math.random() * 0.4), sparks = [];
    for (let i = 0; i < n; i++) { const p = document.createElement("i"); p.style.color = i % 2 ? c1 : c2; box.appendChild(p); sparks.push(p); }
    host.appendChild(box);
    flash.animate([{ transform: "scale(.3)", opacity: 1 }, { transform: "scale(1.6)", opacity: 0 }], { duration: 500, easing: "ease-out", fill: "forwards" });
    sparks.forEach((p, i) => {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, rr = R * (0.65 + Math.random() * 0.4), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr;
      p.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx * 1.1}px,${dy * 1.1 + size * 0.35}px) scale(.5)`, opacity: 0 }], { duration: 1500 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
    });
    setTimeout(() => box.remove(), 2300);
  }
  function fireworks(host, o, colors, reduce) {
    let timer = 0;
    const one = () => {
      // no new bursts while the page is hidden or resting in the background (extras.js)
      if (document.hidden || document.documentElement.classList.contains("hm-rest") || (reduce && reduce.matches) || !host.isConnected || !host.clientWidth) return;
      const W = host.clientWidth, H = host.clientHeight, x = W * (0.08 + Math.random() * 0.84), y = H * (o.top + Math.random() * o.span), y0 = H * o.from;
      const t = document.createElement("i"); t.className = "xn-trail"; t.style.left = x + "px"; t.style.top = y0 + "px"; host.appendChild(t);
      t.animate([{ transform: "translateY(0)", opacity: 0.2 }, { transform: `translateY(${y - y0}px)`, opacity: 1 }], { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.25,.7,.4,1)" }).onfinish = () => { t.remove(); boom(host, x, y, o.size, colors); };
    };
    const loop = () => { one(); timer = setTimeout(loop, o.every[0] + Math.random() * (o.every[1] - o.every[0])); };
    timer = setTimeout(loop, 600);
    return () => clearTimeout(timer);
  }

  // ---------- scenery at the end of the page (and at the bottom of the app's side panel) ----------
  // Drawn 2400 wide and cut to the window from the middle; a few live bits (smoke, lantern glow, a boat) are
  // separate little elements on top, so the scenery itself never has to be redrawn.
  function hill(r, h, y0, amp, step) {
    let d = `M-40 ${n2(y0)}`, x = -40;
    while (x < 2440) { const nx = x + step * (0.7 + r() * 0.6), cy = y0 - amp * (0.35 + r() * 0.65); d += ` Q${n2((x + nx) / 2)} ${n2(cy)} ${n2(nx)} ${n2(y0 - amp * r() * 0.35)}`; x = nx; }
    return d + ` V${h + 2} H-40Z`;
  }
  // the y of a hill drawn by hill() is hard to know exactly; things stand on a line slightly below its base
  const P = (p, day, dark) => (p === "dark" ? dark : day);
  const GROUND = {
    winter(h, p, r) {
      const c = P(p, { far: "#BFD3E8", mid: "#DAE6F2", near: "#F8FBFE", tree: "#2E5145", tree2: "#22423A", cap: "#FFFFFF", wall: "#8A5A3B", roof: "#F4F8FC", win: "#FFD27A" }, { far: "#1E2B45", mid: "#2A3A58", near: "#3A4C6C", tree: "#0F1F2E", tree2: "#0B1724", cap: "#8EA4C4", wall: "#3B2A24", roof: "#8EA4C4", win: "#FFC15E" });
      let s = `<path d="${hill(r, h, h * 0.5, h * 0.16, 260)}" fill="${c.far}"/><path d="${hill(r, h, h * 0.7, h * 0.12, 200)}" fill="${c.mid}"/>`;
      const tree = (x, b, th) => { const w = th * 0.42; let t = ""; for (let k = 0; k < 3; k++) { const top = b - th + k * th * 0.24, bot = top + th * 0.42, hw = w * (0.5 + k * 0.25); t += `<path d="M${n2(x)} ${n2(top)}L${n2(x - hw)} ${n2(bot)}L${n2(x + hw)} ${n2(bot)}Z" fill="${k % 2 ? c.tree2 : c.tree}"/><path d="M${n2(x)} ${n2(top)}L${n2(x - hw * 0.42)} ${n2(top + th * 0.18)}Q${n2(x)} ${n2(top + th * 0.14)} ${n2(x + hw * 0.42)} ${n2(top + th * 0.18)}Z" fill="${c.cap}"/>`; } return t + `<rect x="${n2(x - w * 0.06)}" y="${n2(b - th * 0.06)}" width="${n2(w * 0.12)}" height="${n2(th * 0.08)}" fill="${c.tree2}"/>`; };
      for (let x = 0; x < 2400; x += 70 + r() * 120) if (r() < 0.75 && Math.abs(x - 1560) > 120) s += tree(x, h * 0.76, h * (0.2 + r() * 0.22));
      // a cabin with a lit window (its smoke is a live bit)
      const cx = 1560, cb = h * 0.84, cw = h * 0.3, ch = h * 0.17;
      s += `<rect x="${n2(cx - cw / 2)}" y="${n2(cb - ch)}" width="${n2(cw)}" height="${n2(ch)}" fill="${c.wall}"/><rect x="${n2(cx + cw * 0.22)}" y="${n2(cb - ch - h * 0.12)}" width="${n2(cw * 0.1)}" height="${n2(h * 0.1)}" fill="${c.wall}"/><path d="M${n2(cx - cw * 0.62)} ${n2(cb - ch + 2)}L${n2(cx)} ${n2(cb - ch - h * 0.13)}L${n2(cx + cw * 0.62)} ${n2(cb - ch + 2)}Z" fill="${c.roof}"/><rect x="${n2(cx - cw * 0.3)}" y="${n2(cb - ch * 0.7)}" width="${n2(cw * 0.18)}" height="${n2(ch * 0.36)}" fill="${c.win}"/><rect x="${n2(cx + cw * 0.08)}" y="${n2(cb - ch * 0.7)}" width="${n2(cw * 0.18)}" height="${n2(ch * 0.36)}" fill="${c.win}"/>`;
      s += `<path d="${hill(r, h, h * 0.88, h * 0.06, 300)}" fill="${c.near}"/>`;
      return { svg: s, live: [{ k: "smoke", x: cx + cw * 0.25, y: cb - ch - h * 0.12, n: 4 }] };
    },
    spring(h, p, r) {
      const c = P(p, { far: "#B9DBA6", mid: "#9DCB86", near: "#7FB66A", trunk: "#6B4A3A", bloom: ["#F7C6D9", "#F4AFC8", "#FAD7E4", "#F1A3BF"], fl: ["#FFFFFF", "#FFE066", "#F7A8C6"] }, { far: "#1C3530", mid: "#22443A", near: "#2A5242", trunk: "#2A1E1C", bloom: ["#B97D98", "#A86A86", "#C893AA", "#9C5F7C"], fl: ["#C8D0E0", "#C9B35A", "#B9839C"] });
      let s = `<path d="${hill(r, h, h * 0.52, h * 0.16, 280)}" fill="${c.far}"/><path d="${hill(r, h, h * 0.72, h * 0.12, 220)}" fill="${c.mid}"/>`;
      for (let x = 0; x < 2400; x += 140 + r() * 200) {
        const b = h * (0.74 + r() * 0.04), th = h * (0.24 + r() * 0.2), cw = th * 0.75;
        s += `<path d="M${n2(x - th * 0.04)} ${n2(b)}L${n2(x - th * 0.015)} ${n2(b - th * 0.6)}L${n2(x + th * 0.015)} ${n2(b - th * 0.6)}L${n2(x + th * 0.04)} ${n2(b)}Z" fill="${c.trunk}"/><path d="M${n2(x)} ${n2(b - th * 0.45)}L${n2(x - cw * 0.3)} ${n2(b - th * 0.72)}M${n2(x)} ${n2(b - th * 0.5)}L${n2(x + cw * 0.32)} ${n2(b - th * 0.76)}" stroke="${c.trunk}" stroke-width="${n2(th * 0.03)}"/>`;
        for (let k = 0; k < 9; k++) s += `<circle cx="${n2(x + (r() - 0.5) * cw)}" cy="${n2(b - th * (0.66 + r() * 0.32))}" r="${n2(cw * (0.16 + r() * 0.13))}" fill="${pick(r, c.bloom)}"/>`;
      }
      s += `<path d="${hill(r, h, h * 0.88, h * 0.05, 300)}" fill="${c.near}"/>`;
      for (let i = 0; i < 160; i++) s += `<circle cx="${n2(r() * 2400)}" cy="${n2(h * (0.9 + r() * 0.09))}" r="${n2(1.2 + r() * 2.2)}" fill="${pick(r, c.fl)}"/>`;
      return { svg: s, live: [] };
    },
    summer(h, p, r) {
      const c = P(p, { sea1: "#4FA9D6", sea2: "#86CBE6", wave: "#FFFFFF", dune: "#F2DDAE", dune2: "#E9CB8E", grass: "#8E9F4C", palm: "#6B4F2E", leaf: "#3F8A4A" }, { sea1: "#0F2741", sea2: "#1B3C5E", wave: "#8DB2D6", dune: "#3B3C52", dune2: "#31324A", grass: "#273A30", palm: "#151820", leaf: "#16241F" });
      let s = `<defs>${lg("sea", [[0, c.sea1], [1, c.sea2]])}</defs><rect x="-40" y="${n2(h * 0.42)}" width="2480" height="${n2(h * 0.4)}" fill="url(#sea)"/>`;
      for (let i = 0; i < 50; i++) { const x = r() * 2400, y = h * (0.46 + r() * 0.3), w = 20 + r() * 60; s += `<path d="M${n2(x)} ${n2(y)}q${n2(w / 2)} -3 ${n2(w)} 0" stroke="${c.wave}" stroke-opacity="${n2(0.25 + r() * 0.35)}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`; }
      s += `<path d="${hill(r, h, h * 0.8, h * 0.1, 320)}" fill="${c.dune2}"/><path d="${hill(r, h, h * 0.9, h * 0.06, 260)}" fill="${c.dune}"/>`;
      const palm = (x, b, th, lean) => { const tx = x + lean * th * 0.35, ty = b - th; let t = `<path d="M${n2(x)} ${n2(b)}Q${n2(x + lean * th * 0.05)} ${n2(b - th * 0.6)} ${n2(tx)} ${n2(ty)}" stroke="${c.palm}" stroke-width="${n2(th * 0.06)}" fill="none" stroke-linecap="round"/>`; for (let k = 0; k < 7; k++) { const a = (-170 + k * 27) * Math.PI / 180, L = th * (0.42 + (k % 2) * 0.08), ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.5 + L * 0.28; t += `<path d="M${n2(tx)} ${n2(ty)}Q${n2(tx + Math.cos(a) * L * 0.5)} ${n2(ty + Math.sin(a) * L * 0.5 - L * 0.12)} ${n2(ex)} ${n2(ey)}" stroke="${c.leaf}" stroke-width="${n2(th * 0.07)}" fill="none" stroke-linecap="round"/>`; } return t; };
      s += palm(700, h * 0.93, h * 0.62, 0.5) + palm(790, h * 0.94, h * 0.48, -0.35) + palm(1660, h * 0.92, h * 0.56, -0.45) + palm(1180, h * 0.95, h * 0.4, 0.3);
      for (let i = 0; i < 70; i++) { const x = r() * 2400, b = h * (0.86 + r() * 0.1), t = h * (0.05 + r() * 0.06); s += `<path d="M${n2(x)} ${n2(b)}l-4 -${n2(t)}M${n2(x)} ${n2(b)}l1 -${n2(t * 1.2)}M${n2(x)} ${n2(b)}l5 -${n2(t * 0.9)}" stroke="${c.grass}" stroke-width="1.3" stroke-linecap="round"/>`; }
      return { svg: s, live: [{ k: "boat", y: h * 0.47, dark: p === "dark" }, { k: "glints", y0: h * 0.45, y1: h * 0.75, n: 12 }] };
    },
    autumn(h, p, r) {
      const c = P(p, { far: "#E6C094", mid: "#D7A066", near: "#BE8049", trunk: "#5C3A21", leaf: ["#E8590C", "#F08C00", "#D9480F", "#F2B134", "#C92A2A", "#E67700"], fall: ["#E8590C", "#F2B134", "#C92A2A"] }, { far: "#2E2236", mid: "#3B2834", near: "#4A2F2C", trunk: "#1E1416", leaf: ["#7A2E12", "#8A4A10", "#6A2410", "#8C6A1C", "#5A1A1A", "#7A4A0A"], fall: ["#7A2E12", "#8C6A1C", "#5A1A1A"] });
      let s = `<path d="${hill(r, h, h * 0.52, h * 0.15, 260)}" fill="${c.far}"/><path d="${hill(r, h, h * 0.72, h * 0.12, 220)}" fill="${c.mid}"/>`;
      for (let x = 0; x < 2400; x += 90 + r() * 150) {
        const b = h * (0.75 + r() * 0.05), th = h * (0.22 + r() * 0.24), cw = th * 0.7, col = pick(r, c.leaf);
        s += `<rect x="${n2(x - th * 0.03)}" y="${n2(b - th * 0.55)}" width="${n2(th * 0.06)}" height="${n2(th * 0.55)}" fill="${c.trunk}"/>`;
        for (let k = 0; k < 6; k++) s += `<circle cx="${n2(x + (r() - 0.5) * cw * 0.8)}" cy="${n2(b - th * (0.6 + r() * 0.3))}" r="${n2(cw * (0.22 + r() * 0.12))}" fill="${k < 4 ? col : pick(r, c.leaf)}"/>`;
      }
      s += `<path d="${hill(r, h, h * 0.88, h * 0.05, 300)}" fill="${c.near}"/>`;
      for (let i = 0; i < 140; i++) s += `<ellipse cx="${n2(r() * 2400)}" cy="${n2(h * (0.9 + r() * 0.09))}" rx="${n2(2 + r() * 2.5)}" ry="${n2(1 + r() * 1.2)}" fill="${pick(r, c.fall)}"/>`;
      return { svg: s, live: [] };
    },
    valentines(h, p, r) {
      const c = P(p, { far: "#F4C3D2", mid: "#EEA7BD", near: "#E58EAA", trunk: "#7A4B4B", heart: ["#E64980", "#F06595", "#D6336C", "#FA5252"], fl: ["#FFFFFF", "#FFC9D9", "#E64980"] }, { far: "#33182E", mid: "#42203B", near: "#522747", trunk: "#1E1018", heart: ["#A3284F", "#B83A6A", "#8E1F45", "#B02A3A"], fl: ["#C8B0C0", "#9C5A78", "#A3284F"] });
      let s = `<path d="${hill(r, h, h * 0.52, h * 0.15, 280)}" fill="${c.far}"/><path d="${hill(r, h, h * 0.72, h * 0.12, 220)}" fill="${c.mid}"/>`;
      for (let x = 60; x < 2400; x += 150 + r() * 170) {
        const b = h * (0.76 + r() * 0.04), th = h * (0.24 + r() * 0.16), hs = th * 0.6 / 24;
        s += `<rect x="${n2(x - th * 0.025)}" y="${n2(b - th * 0.5)}" width="${n2(th * 0.05)}" height="${n2(th * 0.5)}" fill="${c.trunk}"/><path d="${HEART}" fill="${pick(r, c.heart)}" transform="translate(${n2(x - 12 * hs)} ${n2(b - th * 1.02)}) scale(${n2(hs)})"/>`;
      }
      s += `<path d="${hill(r, h, h * 0.88, h * 0.05, 300)}" fill="${c.near}"/>`;
      for (let i = 0; i < 70; i++) { const hs = 0.25 + r() * 0.25; s += `<path d="${HEART}" fill="${pick(r, c.fl)}" opacity=".9" transform="translate(${n2(r() * 2400)} ${n2(h * (0.88 + r() * 0.08))}) scale(${n2(hs)})"/>`; }
      return { svg: s, live: [] };
    },
    stpatricks(h, p, r) {
      const c = P(p, { far: "#A8D7A6", mid: "#7DC185", near: "#5AA867", wall: "#A9ADA8", wall2: "#8E928D", pot: "#22201E", gold: "#FFD43B" }, { far: "#15332A", mid: "#1B4232", near: "#21503B", wall: "#3D4A45", wall2: "#323D39", pot: "#0A0C0B", gold: "#C9A227" });
      let s = `<path d="${hill(r, h, h * 0.5, h * 0.17, 300)}" fill="${c.far}"/><path d="${hill(r, h, h * 0.7, h * 0.13, 230)}" fill="${c.mid}"/>`;
      // stone walls along the middle hills
      for (let x0 = 0; x0 < 2400; x0 += 900) { let d = ""; for (let x = x0; x <= x0 + 600; x += 20) d += `${x === x0 ? "M" : "L"}${x} ${n2(h * (0.66 + Math.sin(x / 210) * 0.025))}`; s += `<path d="${d}" stroke="${c.wall2}" stroke-width="${n2(h * 0.035)}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${c.wall}" stroke-width="${n2(h * 0.025)}" stroke-dasharray="7 3" fill="none" stroke-linecap="round"/>`; }
      // a little rainbow ending in a pot of gold
      const rx = 1420, rb = h * 0.86, rr = h * 0.62;
      ["#FF6B6B", "#FFA94D", "#FFE066", "#69DB7C", "#4DABF7", "#9775FA"].forEach((col, i) => { const R = rr - i * h * 0.03; s += `<path d="M${n2(rx - R)} ${n2(rb)}A${n2(R)} ${n2(R)} 0 0 1 ${n2(rx + R)} ${n2(rb)}" stroke="${col}" stroke-width="${n2(h * 0.03)}" fill="none" opacity="${p === "dark" ? 0.35 : 0.6}"/>`; });
      const px = rx + rr - h * 0.08, pw = h * 0.16;
      for (let i = 0; i < 9; i++) s += `<circle cx="${n2(px - pw * 0.35 + r() * pw * 0.7)}" cy="${n2(rb - h * 0.1 - r() * h * 0.05)}" r="${n2(h * 0.025)}" fill="${c.gold}" stroke="#E0A800" stroke-width="1"/>`;
      s += `<path d="M${n2(px - pw / 2)} ${n2(rb - h * 0.1)}h${n2(pw)}q${n2(pw * 0.08)} ${n2(h * 0.1)} -${n2(pw * 0.15)} ${n2(h * 0.13)}h-${n2(pw * 0.7)}q-${n2(pw * 0.23)} -${n2(h * 0.03)} -${n2(pw * 0.15)} -${n2(h * 0.13)}Z" fill="${c.pot}"/>`;
      s += `<path d="${hill(r, h, h * 0.9, h * 0.05, 300)}" fill="${c.near}"/>`;
      for (let i = 0; i < 40; i++) { const sc = 0.35 + r() * 0.3; s += `<g transform="translate(${n2(r() * 2400)} ${n2(h * (0.9 + r() * 0.08))}) scale(${n2(sc)})" fill="${p === "dark" ? "#2F6B45" : "#3FA34D"}">${[0, 120, 240].map((a) => `<path d="${LEAFLET}" transform="rotate(${a})"/>`).join("")}</g>`; }
      return { svg: s, live: [{ k: "glints", y0: h * 0.68, y1: h * 0.82, x0: px - pw, x1: px + pw, n: 6, gold: true }] };
    },
    easter(h, p, r) {
      const c = P(p, { far: "#CCE5B8", mid: "#B3D99C", near: "#9ACC82", stem: "#5E9E4A", tulip: ["#F783AC", "#FFD43B", "#B197FC", "#FF8787", "#FFA8C5"], egg: ["#FFC9DE", "#D0BFFF", "#B2F2BB", "#FFEC99", "#A5D8FF"], band: "#FFFFFF" }, { far: "#1F2E2E", mid: "#263A36", near: "#2E463F", stem: "#21382C", tulip: ["#9C4A6A", "#A6862A", "#6E5AA6", "#9C4A4A", "#A45C7A"], egg: ["#8E6A7C", "#6E6492", "#5E8466", "#8E8456", "#5E7892"], band: "#C0C4D0" });
      let s = `<path d="${hill(r, h, h * 0.52, h * 0.15, 280)}" fill="${c.far}"/><path d="${hill(r, h, h * 0.72, h * 0.12, 220)}" fill="${c.mid}"/>`;
      for (let i = 0; i < 90; i++) { const x = r() * 2400, b = h * (0.8 + r() * 0.06), th = h * (0.1 + r() * 0.1), col = pick(r, c.tulip), w = th * 0.22; s += `<path d="M${n2(x)} ${n2(b)}V${n2(b - th)}" stroke="${c.stem}" stroke-width="1.6"/><path d="M${n2(x - w)} ${n2(b - th)}q0 ${n2(-w * 1.6)} ${n2(w * 0.5)} ${n2(-w * 1.8)}l${n2(w * 0.5)} ${n2(w * 0.8)} ${n2(w * 0.5)} ${n2(-w * 0.8)}q${n2(w * 0.5)} ${n2(w * 0.2)} ${n2(w * 0.5)} ${n2(w * 1.8)}Z" fill="${col}"/>`; }
      s += `<path d="${hill(r, h, h * 0.88, h * 0.05, 300)}" fill="${c.near}"/>`;
      for (let i = 0; i < 34; i++) {
        const x = r() * 2400, y = h * (0.88 + r() * 0.06), ew = h * (0.045 + r() * 0.02), eh = ew * 1.35, col = pick(r, c.egg), kind = r();
        const deco = kind < 0.33 ? `<path d="M${n2(x - ew)} ${n2(y)}h${n2(ew * 2)}" stroke="${c.band}" stroke-width="${n2(ew * 0.28)}" opacity=".85"/>` : kind < 0.66 ? `<path d="M${n2(x - ew * 0.95)} ${n2(y - eh * 0.1)}l${n2(ew * 0.32)} ${n2(-eh * 0.18)} ${n2(ew * 0.32)} ${n2(eh * 0.18)} ${n2(ew * 0.32)} ${n2(-eh * 0.18)} ${n2(ew * 0.32)} ${n2(eh * 0.18)} ${n2(ew * 0.32)} ${n2(-eh * 0.18)} ${n2(ew * 0.3)} ${n2(eh * 0.18)}" stroke="${c.band}" stroke-width="1.4" fill="none" opacity=".9"/>` : `<circle cx="${n2(x - ew * 0.35)}" cy="${n2(y - eh * 0.2)}" r="${n2(ew * 0.16)}" fill="${c.band}"/><circle cx="${n2(x + ew * 0.3)}" cy="${n2(y + eh * 0.05)}" r="${n2(ew * 0.16)}" fill="${c.band}"/><circle cx="${n2(x - ew * 0.1)}" cy="${n2(y + eh * 0.35)}" r="${n2(ew * 0.13)}" fill="${c.band}"/>`;
        s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(ew)}" ry="${n2(eh)}" fill="${col}"/>${deco}<path d="M${n2(x - ew * 1.6)} ${n2(y + eh * 0.6)}l${n2(ew * 0.3)} -${n2(eh * 0.6)} ${n2(ew * 0.3)} ${n2(eh * 0.5)} ${n2(ew * 0.4)} -${n2(eh * 0.7)} ${n2(ew * 0.4)} ${n2(eh * 0.6)} ${n2(ew * 0.5)} -${n2(eh * 0.5)} ${n2(ew * 0.4)} ${n2(eh * 0.6)} ${n2(ew * 0.5)} -${n2(eh * 0.7)} ${n2(ew * 0.4)} ${n2(eh * 0.7)}V${n2(y + eh * 1.2)}H${n2(x - ew * 1.6)}Z" fill="${c.near}"/>`;
      }
      return { svg: s, live: [] };
    },
    july4(h, p, r) {
      let s = `<path d="${hill(r, h, h * 0.62, h * 0.1, 160)}" fill="#0E1B33"/>`;
      for (let x = -10; x < 2400;) { const w = 40 + r() * 60, bh = h * (0.16 + r() * 0.18), top = h * 0.86 - bh; s += `<rect x="${n2(x)}" y="${n2(top)}" width="${n2(w)}" height="${n2(bh + h * 0.2)}" fill="#0A1426"/><path d="M${n2(x - 4)} ${n2(top + 1)}L${n2(x + w / 2)} ${n2(top - bh * 0.4)}L${n2(x + w + 4)} ${n2(top + 1)}Z" fill="#0A1426"/>`; for (let wy = top + 8; wy < h * 0.86 - 4; wy += 10) for (let wx = x + 6; wx < x + w - 8; wx += 9) if (r() < 0.22) s += `<rect x="${n2(wx)}" y="${n2(wy)}" width="4" height="5" fill="#FFD48A" opacity="${n2(0.5 + r() * 0.45)}"/>`; x += w + 6 + r() * 30; }
      // a church steeple and flags on poles
      s += `<path d="M1180 ${n2(h * 0.86)}V${n2(h * 0.44)}l14 -${n2(h * 0.2)} 14 ${n2(h * 0.2)}V${n2(h * 0.86)}Z" fill="#0A1426"/>`;
      for (let x = 120; x < 2400; x += 260 + r() * 160) { const b = h * 0.9, ph = h * 0.42, fw = h * 0.16, fh = fw * 0.55, top = b - ph; let fl = ""; for (let k = 0; k < 7; k++) fl += `<rect x="${n2(x + 1.5)}" y="${n2(top + k * fh / 7)}" width="${n2(fw)}" height="${n2(fh / 7)}" fill="${k % 2 ? "#F1F3F5" : "#C92A2A"}"/>`; s += `<path d="M${n2(x)} ${n2(b)}V${n2(top - 3)}" stroke="#AAB4C3" stroke-width="2"/>${fl}<rect x="${n2(x + 1.5)}" y="${n2(top)}" width="${n2(fw * 0.42)}" height="${n2(fh * 4 / 7)}" fill="#1C3D8A"/>`; }
      s += `<path d="${hill(r, h, h * 0.92, h * 0.04, 300)}" fill="#08111F"/>`;
      return { svg: s, live: [] };
    },
    halloween(h, p, r) {
      let s = `<path d="${hill(r, h, h * 0.58, h * 0.14, 300)}" fill="#25183D"/>`;
      // a haunted house on the hill
      const hx = 1460, hb = h * 0.6, hw = h * 0.5, hh = h * 0.36;
      s += `<path d="M${n2(hx - hw / 2)} ${n2(hb)}V${n2(hb - hh)}L${n2(hx - hw * 0.2)} ${n2(hb - hh * 1.5)}L${n2(hx + hw * 0.1)} ${n2(hb - hh)}H${n2(hx + hw / 2)}V${n2(hb)}Z" fill="#120B20"/><path d="M${n2(hx + hw * 0.18)} ${n2(hb - hh)}V${n2(hb - hh * 1.7)}l${n2(hw * 0.08)} -${n2(hh * 0.3)} ${n2(hw * 0.08)} ${n2(hh * 0.3)}V${n2(hb - hh)}Z" fill="#120B20"/>`;
      const wins = [[-0.32, -0.6], [-0.08, -0.6], [0.26, -0.55], [-0.2, -1.12]];
      wins.forEach(([dx, dy]) => { s += `<rect x="${n2(hx + hw * dx)}" y="${n2(hb + hh * dy)}" width="${n2(hw * 0.09)}" height="${n2(hh * 0.18)}" fill="#FFB347"/>`; });
      // crooked trees
      const tree = (x, b, th, dir) => { let t = `<path d="M${n2(x)} ${n2(b)}C${n2(x + dir * th * 0.05)} ${n2(b - th * 0.4)} ${n2(x - dir * th * 0.08)} ${n2(b - th * 0.7)} ${n2(x + dir * th * 0.1)} ${n2(b - th)}" stroke="#0B0716" stroke-width="${n2(th * 0.07)}" fill="none" stroke-linecap="round"/>`; for (let k = 0; k < 5; k++) { const y = b - th * (0.45 + k * 0.11), sd = k % 2 ? 1 : -1, L = th * (0.32 - k * 0.04); t += `<path d="M${n2(x)} ${n2(y)}q${n2(sd * L * 0.5)} -${n2(L * 0.15)} ${n2(sd * L)} -${n2(L * 0.45)}m${n2(-sd * L * 0.3)} ${n2(L * 0.14)}l${n2(sd * L * 0.18)} -${n2(L * 0.32)}" stroke="#0B0716" stroke-width="${n2(th * 0.025)}" fill="none" stroke-linecap="round"/>`; } return t; };
      s += tree(660, h * 0.9, h * 0.72, 1) + tree(960, h * 0.86, h * 0.5, -1) + tree(1780, h * 0.9, h * 0.66, -1);
      s += `<path d="${hill(r, h, h * 0.84, h * 0.06, 260)}" fill="#150E24"/>`;
      // gravestones and a fence
      for (let x = 1020; x < 1340; x += 50 + r() * 40) { const gw = h * (0.06 + r() * 0.03), gh = gw * 1.35, b = h * (0.88 + r() * 0.03); s += `<path d="M${n2(x)} ${n2(b)}V${n2(b - gh + gw / 2)}a${n2(gw / 2)} ${n2(gw / 2)} 0 0 1 ${n2(gw)} 0V${n2(b)}Z" fill="#3A3152" transform="rotate(${n2((r() - 0.5) * 10)} ${n2(x)} ${n2(b)})"/>`; }
      for (let x = 1560; x < 1760; x += 14) s += `<path d="M${n2(x)} ${n2(h * 0.93)}V${n2(h * 0.8)}l3 -6 3 6V${n2(h * 0.93)}Z" fill="#0B0716"/>`;
      s += `<path d="M1560 ${n2(h * 0.84)}H1760M1560 ${n2(h * 0.89)}H1760" stroke="#0B0716" stroke-width="3"/>`;
      // pumpkins with carved faces (their glow is a live bit)
      const pumps = [];
      for (let i = 0; i < 7; i++) {
        const x = 620 + i * 190 + r() * 60, pr = h * (0.06 + r() * 0.03), y = h * 0.95 - pr;
        s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(pr * 1.2)}" ry="${n2(pr)}" fill="#E8590C"/><ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(pr * 0.45)}" ry="${n2(pr)}" fill="#FD7E14" opacity=".55"/><path d="M${n2(x)} ${n2(y - pr)}q2 -${n2(pr * 0.4)} ${n2(pr * 0.35)} -${n2(pr * 0.45)}" stroke="#2B5A1E" stroke-width="${n2(pr * 0.18)}" fill="none" stroke-linecap="round"/>`;
        s += `<path d="M${n2(x - pr * 0.6)} ${n2(y - pr * 0.15)}l${n2(pr * 0.2)} -${n2(pr * 0.3)} ${n2(pr * 0.2)} ${n2(pr * 0.3)}Z M${n2(x + pr * 0.2)} ${n2(y - pr * 0.15)}l${n2(pr * 0.2)} -${n2(pr * 0.3)} ${n2(pr * 0.2)} ${n2(pr * 0.3)}Z M${n2(x - pr * 0.6)} ${n2(y + pr * 0.25)}q${n2(pr * 0.6)} ${n2(pr * 0.45)} ${n2(pr * 1.2)} 0l-${n2(pr * 0.2)} ${n2(pr * 0.06)}-${n2(pr * 0.2)} -${n2(pr * 0.1)}-${n2(pr * 0.2)} ${n2(pr * 0.1)}-${n2(pr * 0.2)} -${n2(pr * 0.1)}-${n2(pr * 0.2)} ${n2(pr * 0.1)}Z" fill="#FFD43B"/>`;
        pumps.push({ x, y, r: pr });
      }
      return { svg: s, live: pumps.map((q) => ({ k: "lantern", x: q.x, y: q.y, s: q.r * 3.4 })).concat(wins.map(([dx, dy]) => ({ k: "lantern", x: hx + hw * dx + hw * 0.045, y: hb + hh * dy + hh * 0.09, s: hw * 0.3, soft: true }))) };
    },
    thanksgiving(h, p, r) {
      const c = P(p, { far: "#E9B27D", mid: "#D99A5B", field: "#E3B25A", stalk: "#C6923A", head: "#E8C46A", barn: "#9E3324", trim: "#F4E9DA", roof: "#5C2A20", bale: "#E6C26E", bale2: "#C9A04C", pump: ["#E8590C", "#F08C00", "#D9480F"], near: "#C98F45" }, { far: "#3A2430", mid: "#45283A", field: "#5A4128", stalk: "#4A3420", head: "#6E5630", barn: "#4A1A16", trim: "#8E8478", roof: "#2A1410", bale: "#6E5A34", bale2: "#5A4828", pump: ["#8A3A10", "#8E5A10", "#7A2E10"], near: "#4A3420" });
      let s = `<path d="${hill(r, h, h * 0.5, h * 0.12, 300)}" fill="${c.far}"/>`;
      // a red barn
      const bx = 1440, bb = h * 0.62, bw = h * 0.42, bh = h * 0.26;
      s += `<path d="M${n2(bx - bw / 2)} ${n2(bb)}V${n2(bb - bh)}L${n2(bx - bw * 0.3)} ${n2(bb - bh * 1.35)}H${n2(bx + bw * 0.3)}L${n2(bx + bw / 2)} ${n2(bb - bh)}V${n2(bb)}Z" fill="${c.barn}"/><path d="M${n2(bx - bw * 0.55)} ${n2(bb - bh + 2)}L${n2(bx - bw * 0.3)} ${n2(bb - bh * 1.4)}H${n2(bx + bw * 0.3)}L${n2(bx + bw * 0.55)} ${n2(bb - bh + 2)}" stroke="${c.roof}" stroke-width="${n2(h * 0.025)}" fill="none"/><rect x="${n2(bx - bw * 0.14)}" y="${n2(bb - bh * 0.62)}" width="${n2(bw * 0.28)}" height="${n2(bh * 0.62)}" fill="none" stroke="${c.trim}" stroke-width="2"/><path d="M${n2(bx - bw * 0.14)} ${n2(bb - bh * 0.62)}L${n2(bx + bw * 0.14)} ${n2(bb)}M${n2(bx + bw * 0.14)} ${n2(bb - bh * 0.62)}L${n2(bx - bw * 0.14)} ${n2(bb)}" stroke="${c.trim}" stroke-width="1.6"/>`;
      s += `<path d="${hill(r, h, h * 0.66, h * 0.05, 320)}" fill="${c.mid}"/><rect x="-40" y="${n2(h * 0.7)}" width="2480" height="${n2(h * 0.32)}" fill="${c.field}"/>`;
      // rows of wheat
      for (let row = 0; row < 3; row++) { const b = h * (0.78 + row * 0.08), th = h * (0.08 + row * 0.03); let st = "", hd = ""; for (let x = r() * 12; x < 2400; x += 9 + r() * 7) { const lean = (r() - 0.5) * 4; st += `M${n2(x)} ${n2(b)}l${n2(lean)} -${n2(th)}`; hd += `M${n2(x + lean)} ${n2(b - th - 1)}l${n2(lean * 0.3)} -6`; } s += `<path d="${st}" stroke="${c.stalk}" stroke-width="1.1"/><path d="${hd}" stroke="${c.head}" stroke-width="3.4" stroke-linecap="round"/>`; }
      // hay bales and pumpkins
      for (let x = 300; x < 2400; x += 520 + r() * 200) { const br = h * 0.07; s += `<ellipse cx="${n2(x)}" cy="${n2(h * 0.86)}" rx="${n2(br * 1.6)}" ry="${n2(br)}" fill="${c.bale}"/><ellipse cx="${n2(x - br * 1.1)}" cy="${n2(h * 0.86)}" rx="${n2(br * 0.5)}" ry="${n2(br)}" fill="${c.bale2}"/><path d="M${n2(x - br * 1.3)} ${n2(h * 0.86)}a${n2(br * 0.25)} ${n2(br * 0.5)} 0 1 1 ${n2(br * 0.4)} 0" stroke="${c.bale}" stroke-width="1.2" fill="none"/>`; }
      for (let i = 0; i < 9; i++) { const x = 120 + i * 270 + r() * 60, pr = h * (0.04 + r() * 0.03), y = h * 0.96 - pr; s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(pr * 1.25)}" ry="${n2(pr)}" fill="${pick(r, c.pump)}"/><path d="M${n2(x)} ${n2(y - pr)}V${n2(y + pr)}M${n2(x - pr * 0.6)} ${n2(y - pr * 0.8)}Q${n2(x - pr * 0.9)} ${n2(y)} ${n2(x - pr * 0.6)} ${n2(y + pr * 0.8)}M${n2(x + pr * 0.6)} ${n2(y - pr * 0.8)}Q${n2(x + pr * 0.9)} ${n2(y)} ${n2(x + pr * 0.6)} ${n2(y + pr * 0.8)}" stroke="#000" stroke-opacity=".18" stroke-width="1.2" fill="none"/><path d="M${n2(x)} ${n2(y - pr)}q1 -${n2(pr * 0.35)} ${n2(pr * 0.3)} -${n2(pr * 0.4)}" stroke="#4A6B22" stroke-width="${n2(pr * 0.2)}" fill="none" stroke-linecap="round"/>`; }
      return { svg: s, live: [] };
    }
  };
  // the scenery as markup: the drawing plus its live bits, sized to the space it sits in
  function ground(look, dark, h, o = {}) {
    const g = GROUND[look](h, modeOf(look, dark), seeded(look.length * 97 + 7));
    let live = "";
    if (!o.reduce) for (const b of g.live) {
      const at = (x) => `left:calc(50% + ${n2(x - 1200)}px)`;
      if (b.k === "smoke") for (let i = 0; i < b.n; i++) live += `<i class="sc-smoke" style="${at(b.x)};top:${n2(b.y)}px;animation-delay:-${n2(i * 1.6)}s"></i>`;
      if (b.k === "lantern") live += `<i class="sc-lantern${b.soft ? " soft" : ""}" style="${at(b.x)};top:${n2(b.y)}px;--s:${n2(b.s)}px;animation-delay:-${n2(Math.random() * 3)}s;animation-duration:${n2(1.6 + Math.random() * 1.6)}s"></i>`;
      if (b.k === "boat") live += `<i class="sc-boat${b.dark ? " dark" : ""}" style="top:${n2(b.y - h * 0.09)}px;--s:${n2(h * 0.12)}px"></i>`;
      if (b.k === "glints") { const r = seeded(5); for (let i = 0; i < b.n; i++) live += MOBILE ? mStar(b.x0 != null ? n2(50) : n2(r() * 100), 0, 8, n2(0.9 + r() * 0.8), n2(r() * 3), b.gold).replace(/left:[^;]*;top:0%/, `${b.x0 != null ? at(b.x0 + r() * (b.x1 - b.x0)) : `left:${n2(r() * 100)}%`};top:${n2(b.y0 + r() * (b.y1 - b.y0))}px`) : `<i class="xn-tw sc-gl" style="${b.x0 != null ? at(b.x0 + r() * (b.x1 - b.x0)) : `left:${n2(r() * 100)}%`};top:${n2(b.y0 + r() * (b.y1 - b.y0))}px;animation-duration:${n2(0.8 + r() * 1.4)}s;animation-delay:-${n2(r() * 2)}s;--tw:${b.gold ? "#FFE066" : "#FFFFFF"}"></i>`; }
    }
    return `<svg class="xn-ground sc-ground" viewBox="0 0 2400 ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style="height:${h}px;bottom:0">${g.svg}</svg>${live}`;
  }

  // ---------- the decoration along the top of every card ----------
  // band: a strip inside the card's top edge (clipped by its rounded corners, behind the text)
  // top: something sitting on top of the card (a row repeated along it, or one piece near a corner)
  function cardArt(look, dark) {
    const night = dark; // cards follow the light or dark theme
    const fa = (a) => (night ? Math.round(a * 30) / 100 : a); // dark cards: the tinted strips stay faint
    switch (look) {
      case "winter": return {
        band: { img: svgUrl("0 0 200 30", lg("f", [[0, "#FFFFFF", fa(0.95)], [0.5, "#EAF3FB", fa(0.6)], [1, "#DCEBF7", 0]]) + `<rect width="200" height="30" fill="url(#f)"/>` + [[18, 9, 7], [64, 6, 5], [104, 11, 8], [150, 7, 6], [184, 12, 5]].map(([x, y, s]) => `<path d="${CRYSTAL}" transform="translate(${x} ${y}) scale(${n2(s / 11)})" fill="none" stroke="${night ? "#B8D4F0" : "#A9C8E6"}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`).join("")), size: "200px 30px", h: 30 },
        top: { kind: "row", img: svgUrl("0 0 120 14", lg("m", [[0, "#FFFFFF"], [1, "#F2F7FC"]]) + `<path d="M0 14V9C10 9 16 4.5 30 4.5S48 9 60 9 74 3.5 90 3.5 108 9 120 9V14Z" fill="url(#m)"/><path d="M0 9C10 9 16 4.5 30 4.5S48 9 60 9 74 3.5 90 3.5 108 9 120 9" stroke="#fff" stroke-width="1" fill="none"/>`), size: "120px 14px", h: 14, top: -11, shadow: "rgba(40,70,110,.14)" }
      };
      case "spring": return {
        band: { img: svgUrl("0 0 160 26", lg("f", [[0, "#DFF2D8", fa(0.9)], [1, "#DFF2D8", 0]]) + `<rect width="160" height="26" fill="url(#f)"/><path d="M0 6C30 12 50 2 80 6S130 12 160 6" stroke="#6BAA5E" stroke-width="1.4" fill="none"/>` + [[22, 8, 20], [58, 5, -30], [100, 8, 25], [136, 9, -20]].map(([x, y, a]) => `<path d="M${x} ${y}q4 -6 10 -5q-3 6 -10 5Z" fill="#7FBF6E" transform="rotate(${a} ${x} ${y})"/>`).join("") + [[40, 5], [86, 7], [124, 8]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.36)">${[0, 72, 144, 216, 288].map((a) => `<path d="M0 0C-3.6-2.6-5-6.6-3.2-9.4-2.3-10.6-1-10.6 0-9.4 1-10.6 2.3-10.6 3.2-9.4 5-6.6 3.6-2.6 0 0Z" fill="#F7B6CD" transform="rotate(${a})"/>`).join("")}<circle r="2" fill="#F4C542"/></g>`).join("")), size: "160px 26px", h: 26 },
        top: { kind: "row", img: svgUrl("0 0 140 18", [[8, 1], [22, 0.8], [44, 1.1], [70, 0.9], [96, 1], [118, 0.8], [132, 1]].map(([x, s]) => `<path d="M${x} 18q-1 -7 -5 -10M${x} 18q1 -8 6 -11M${x} 18v-9" stroke="#5E9E4A" stroke-width="1.4" fill="none" stroke-linecap="round" transform="translate(0 0)"/>`).join("") + [[30, 6], [82, 4], [124, 7]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.42)">${[0, 72, 144, 216, 288].map((a) => `<path d="M0 0C-3.6-2.6-5-6.6-3.2-9.4-2.3-10.6-1-10.6 0-9.4 1-10.6 2.3-10.6 3.2-9.4 5-6.6 3.6-2.6 0 0Z" fill="#F4A6C2" transform="rotate(${a})"/>`).join("")}<circle r="2" fill="#F4C542"/></g><path d="M${x} ${y + 4}V18" stroke="#5E9E4A" stroke-width="1.2"/>`).join("")), size: "140px 18px", h: 18, top: -15 }
      };
      case "summer": return {
        band: { img: svgUrl("0 0 200 34", lg("f", [[0, "#FFD27A", night ? 0.35 : 0.42], [0.45, "#FFE7B0", 0.18], [1, "#FFF3D6", 0]]) + `<rect width="200" height="34" fill="url(#f)"/>` + [[30, 7], [92, 4], [150, 9], [182, 5]].map(([x, y]) => `<path d="M${x} ${y - 4}V${y + 4}M${x - 4} ${y}H${x + 4}" stroke="#FFF7DA" stroke-width="1.1" stroke-linecap="round"/>`).join("")), size: "200px 34px", h: 34 },
        edge: "box-shadow:var(--shadow,none),0 0 0 1px rgba(255,200,110,.35),0 -6px 24px -12px rgba(255,190,90,.6)"
      };
      case "autumn": case "thanksgiving": {
        const cols = look === "autumn" ? [["#F08C00", "#D9480F"], ["#E8590C", "#C92A2A"], ["#F2B134", "#E67700"]] : [["#D9480F", "#8F2A0A"], ["#E8890C", "#B54708"], ["#C2410C", "#7C2D12"]];
        const pile = svgUrl("0 0 160 16", [[6, 12, 20, 0], [22, 9, -30, 1], [36, 12, 60, 2], [52, 8, -10, 0], [68, 11, 35, 1], [84, 9, -50, 2], [100, 12, 15, 0], [116, 8, -25, 1], [132, 11, 50, 2], [148, 9, -15, 0]].map(([x, y, a, k]) => `<g transform="translate(${x - 7} ${y - 8}) rotate(${a} 7 7) scale(.6)"><path d="${MAPLE}" fill="${cols[k][0]}"/><path d="M12 17V5" stroke="${cols[k][1]}" stroke-width="1"/></g>`).join(""));
        const band = { img: svgUrl("0 0 220 30", lg("f", [[0, look === "autumn" ? "#F6D7AE" : "#F2C9A0", fa(0.8)], [1, "#F6D7AE", 0]]) + `<rect width="220" height="30" fill="url(#f)"/>` + [[30, 6, 30, 0], [110, 4, -40, 1], [180, 7, 70, 2]].map(([x, y, a, k]) => `<g transform="translate(${x - 6} ${y - 6}) rotate(${a} 6 6) scale(.5)" opacity=".75"><path d="${MAPLE}" fill="${cols[k][0]}"/></g>`).join("")), size: "220px 30px", h: 30 };
        if (look === "autumn") return { band, top: { kind: "row", img: pile, size: "160px 16px", h: 16, top: -12 } };
        const gourds = svgUrl("0 0 80 34", `<ellipse cx="22" cy="24" rx="16" ry="10" fill="#E8590C"/><path d="M22 14V34M12 16Q8 24 12 32M32 16Q36 24 32 32" stroke="#000" stroke-opacity=".18" stroke-width="1.2" fill="none"/><path d="M22 14q1 -5 5 -6" stroke="#4A6B22" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="48" cy="27" rx="11" ry="7" fill="#F2B134"/><path d="M48 20V34M41 22Q38 27 41 32M55 22Q58 27 55 32" stroke="#000" stroke-opacity=".16" stroke-width="1" fill="none"/><path d="M48 20q1 -4 4 -4" stroke="#4A6B22" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M62 33C60 25 64 18 70 18S77 24 74 33Z" fill="#9C6B2E"/><path d="M70 18q0 -4 3 -5" stroke="#4A6B22" stroke-width="1.8" fill="none" stroke-linecap="round"/><g transform="translate(2 14) rotate(-30 7 7) scale(.55)"><path d="${MAPLE}" fill="#D9480F"/></g>`);
        return { band, top: { kind: "corner", img: gourds, w: 80, h: 34, top: -26, side: "right", inset: 22 } };
      }
      case "valentines": return {
        band: { img: svgUrl("0 0 200 22", lg("f", [[0, "#FFD6E2", fa(0.6)], [1, "#FFD6E2", 0]]) + lg("rb", [[0, "#F06595"], [0.5, "#D6336C"], [1, "#A61E4D"]]) + `<rect width="200" height="22" fill="url(#f)"/><rect y="0" width="200" height="5" fill="url(#rb)"/><rect y=".6" width="200" height="1" fill="#fff" opacity=".35"/>`), size: "200px 22px", h: 22 },
        top: { kind: "corner", img: svgUrl("0 0 46 32", lg("b", [[0, "#F06595"], [1, "#A61E4D"]]) + `<path d="M23 14C16 4 4 2 3 9S12 21 23 15Z" fill="url(#b)"/><path d="M23 14C30 4 42 2 43 9S34 21 23 15Z" fill="url(#b)"/><path d="M21 16L13 31 17 29 19 32 23 17Z" fill="#C2255C"/><path d="M25 16L33 31 29 29 27 32 23 17Z" fill="#C2255C"/><ellipse cx="23" cy="14.5" rx="4" ry="3.6" fill="#D6336C"/><path d="M9 7Q14 6 19 11" stroke="#fff" stroke-opacity=".45" stroke-width="1.2" fill="none"/>`), w: 46, h: 32, top: -18, side: "right", inset: 26 }
      };
      case "stpatricks": return {
        band: { img: svgUrl("0 0 200 24", lg("f", [[0, "#D3F0D8", fa(0.75)], [1, "#D3F0D8", 0]]) + `<rect width="200" height="24" fill="url(#f)"/>` + [[40, 6], [120, 4], [170, 9]].map(([x, y]) => `<path d="M${x} ${y - 3.5}V${y + 3.5}M${x - 3.5} ${y}H${x + 3.5}" stroke="#E0B000" stroke-width="1.1" stroke-linecap="round"/>`).join("")), size: "200px 24px", h: 24 },
        top: { kind: "row", img: svgUrl("0 0 150 16", [[14, 10, 0.5, 10], [50, 9, 0.42, -20], [88, 10, 0.48, 25], [126, 9, 0.44, -10]].map(([x, y, s, a]) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0C.6 4 2 7.6 4.6 10.6" stroke="#2B8A3E" stroke-width="2" fill="none"/>${[0, 120, 240].map((b) => `<path d="${LEAFLET}" fill="${b ? "#40C057" : "#51CF66"}" transform="rotate(${b})"/>`).join("")}</g>`).join("") + [[32, 13], [70, 14], [108, 13], [144, 14]].map(([x, y]) => `<path d="M${x} 16q-1 -4 -3 -6M${x} 16q1 -5 3 -7" stroke="#5FAF68" stroke-width="1.2" fill="none"/>`).join("")), size: "150px 16px", h: 16, top: -12 }
      };
      case "easter": return {
        band: { img: svgUrl("0 0 200 24", lg("f", [[0, "#E9DDFB", fa(0.8)], [1, "#E9DDFB", 0]]) + `<rect width="200" height="24" fill="url(#f)"/>`), size: "200px 24px", h: 24 },
        top: { kind: "row", img: svgUrl("0 0 180 22", `<path d="M0 22V17Q6 13 9 17 13 11 17 17 22 12 26 17 31 13 35 17 40 11 44 17 49 13 53 17 58 12 62 17 67 13 71 17 76 11 80 17 85 13 89 17 94 12 98 17 103 13 107 17 112 11 116 17 121 13 125 17 130 12 134 17 139 13 143 17 148 11 152 17 157 13 161 17 166 12 170 17 175 13 180 17V22Z" fill="#A3D18A"/>` + [[22, "#FFC9DE", 0], [70, "#D0BFFF", 1], [118, "#B2F2BB", 2], [156, "#FFEC99", 0]].map(([x, col, k]) => `<ellipse cx="${x}" cy="12.5" rx="5.8" ry="7.6" fill="${col}" stroke="#000" stroke-opacity=".08" stroke-width=".6"/>` + (k === 0 ? `<path d="M${x - 5.6} 11.5h11.2" stroke="#fff" stroke-width="1.9"/>` : k === 1 ? `<path d="M${x - 5.2} 10l2.6 -2.2 2.6 2.2 2.6 -2.2 2.6 2.2" stroke="#fff" stroke-width="1.3" fill="none"/>` : `<circle cx="${x - 2}" cy="9.5" r="1.2" fill="#fff"/><circle cx="${x + 2.2}" cy="13" r="1.2" fill="#fff"/><circle cx="${x - 1.4}" cy="16" r="1" fill="#fff"/>`)).join("") + `<path d="M0 22V19Q4 16 7 19 10 15 14 19 18 16 21 19 25 15 28 19 32 16 36 19 39 15 43 19 47 16 50 19 54 15 57 19 61 16 65 19 68 15 72 19 76 16 79 19 83 15 86 19 90 16 94 19 97 15 101 19 105 16 108 19 112 15 115 19 119 16 123 19 126 15 130 19 134 16 137 19 141 15 144 19 148 16 152 19 155 15 159 19 163 16 166 19 170 15 173 19 177 16 180 19V22Z" fill="#8CC274"/>`), size: "180px 22px", h: 22, top: -17 }
      };
      case "july4": return {
        band: { img: svgUrl("0 0 180 34", `<path d="M0 3Q45 14 90 3T180 3" stroke="${night ? "#8C95A8" : "#7A8496"}" stroke-width="1" fill="none"/>` + [0, 1, 2, 3, 4, 5].map((i) => { const x = 8 + i * 28.5, y = 3 + Math.sin(((x % 90) / 90) * Math.PI) * 8.2; return `<path d="M${n2(x)} ${n2(y)}L${n2(x + 22)} ${n2(y + (i % 3 === 1 ? 0.4 : 0))}L${n2(x + 11)} ${n2(y + 20)}Z" fill="${["#E03131", "#F8F9FA", "#1C7ED6"][i % 3]}" stroke="${i % 3 === 1 ? "#D0D4DA" : "none"}" stroke-width=".6"/>`; }).join("")), size: "180px 34px", h: 34 }
      };
      case "halloween": {
        const webC = night ? "#C9C2D9" : "#8A8496";
        const web = (flip) => svgUrl("0 0 70 70", `<g transform="${flip ? "translate(70 0) scale(-1 1)" : ""}" stroke="${webC}" stroke-width=".8" fill="none" opacity=".85">${[0, 18, 36, 54, 72, 90].map((a) => { const rr = (a * Math.PI) / 180; return `<path d="M0 0L${n2(Math.cos(rr) * 70)} ${n2(Math.sin(rr) * 70)}"/>`; }).join("")}${[14, 26, 39, 53].map((R) => { let d = ""; for (let i = 0; i < 6; i++) { const a0 = (i * 18 * Math.PI) / 180, a1 = ((i + 1) * 18 * Math.PI) / 180, m = ((i + 0.5) * 18 * Math.PI) / 180; d += `${i ? "" : `M${n2(Math.cos(a0) * R)} ${n2(Math.sin(a0) * R)}`}Q${n2(Math.cos(m) * R * 0.82)} ${n2(Math.sin(m) * R * 0.82)} ${n2(Math.cos(a1) * R)} ${n2(Math.sin(a1) * R)}`; } return `<path d="${d}"/>`; }).join("")}</g>`);
        return {
          band: { img: `${web(false)} left top/64px 64px no-repeat,${web(true)} right top/64px 64px no-repeat`, raw: true, h: 64 },
          top: { kind: "corner", img: svgUrl("0 0 34 28", `<ellipse cx="17" cy="18" rx="15" ry="10" fill="#E8590C"/><ellipse cx="17" cy="18" rx="6" ry="10" fill="#FD7E14" opacity=".6"/><path d="M17 8q1 -5 5 -6" stroke="#2B5A1E" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M8 16l3 -4 3 4Z M20 16l3 -4 3 4Z M9 21q8 6 16 0l-3 1-2 -1-3 1-3 -1-2 1Z" fill="#3A1A05"/>`), w: 34, h: 28, top: -20, side: "right", inset: 26 }
        };
      }
    }
    return {};
  }
  // CSS for the card decoration. sel: { iso: cards that get their own layer, band: [[selector, pseudo]], top: [[selector, pseudo]] }
  function cardCss(look, dark, sel) {
    const a = cardArt(look, dark), H = `html.xn-${look}`;
    let css = `${H} :is(${sel.iso}){position:relative;isolation:isolate}`;
    const fade = "-webkit-mask:linear-gradient(90deg,transparent,#000 26px,#000 calc(100% - 26px),transparent);mask:linear-gradient(90deg,transparent,#000 26px,#000 calc(100% - 26px),transparent)";
    if (a.band) for (const [s, ps] of sel.band) css += `${H} :is(${s})${ps}{content:"";position:absolute;left:-1px;right:-1px;top:-1px;height:${a.band.h}px;z-index:-1;pointer-events:none;border-top-left-radius:inherit;border-top-right-radius:inherit;background:${a.band.raw ? a.band.img : `${a.band.img} 0 0/${a.band.size} repeat-x`}${dark ? ";opacity:.85" : ""}}`;
    if (a.top) for (const [s, ps] of sel.top) {
      const t = a.top;
      css += t.kind === "row"
        ? `${H} :is(${s})${ps}{content:"";position:absolute;left:18px;right:18px;top:${t.top}px;height:${t.h}px;z-index:1;pointer-events:none;background:${t.img} 0 100%/${t.size} repeat-x;${fade}${t.shadow && !dark ? `;filter:drop-shadow(0 -1px 1px ${t.shadow})` : ""}${dark ? ";opacity:.9" : ""}}`
        : `${H} :is(${s})${ps}{content:"";position:absolute;${t.side}:${t.inset}px;top:${t.top}px;width:${t.w}px;height:${t.h}px;z-index:1;pointer-events:none;background:${t.img} center/contain no-repeat}`;
    }
    if (a.edge) css += `${H} :is(${sel.iso}){${a.edge}}`;
    return css;
  }

  // ---------- the greeting in the header on the day itself ----------
  const ICON = {
    valentines: `<path d="${HEART}" transform="translate(-6 -6) scale(.5)"/>`, stpatricks: [0, 120, 240].map((a) => `<path d="${LEAFLET}" transform="rotate(${a}) scale(.62)"/>`).join(""),
    easter: `<ellipse rx="4" ry="5.4"/>`, july4: `<path d="${star5(0, 0.4, 6, 2.5)}"/>`, halloween: `<ellipse cy="1" rx="5.6" ry="4.4"/><path d="M0-3.4q.5-2 2-2.4" stroke="currentColor" stroke-width="1.2" fill="none"/>`, thanksgiving: `<path d="${MAPLE}" transform="translate(-6 -6) scale(.5)"/>`
  };
  function pill(look, now = new Date()) {
    const m = now.getMonth(), d = now.getDate(), wd = now.getDay();
    let t = null;
    if (look === "valentines" && m === 1 && d === 14) t = "Happy Valentine's Day";
    if (look === "stpatricks" && m === 2 && d === 17) t = "Happy St Patrick's Day";
    if (look === "easter") { const y = now.getFullYear(), a = y % 19, b = Math.floor(y / 100), c = y % 100, e = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - e - (c % 4)) % 7, mm = Math.floor((a + 11 * e + 22 * l) / 451), mo = Math.floor((e + l - 7 * mm + 114) / 31) - 1, dd = ((e + l - 7 * mm + 114) % 31) + 1, sun = new Date(y, mo, dd), diff = Math.round((new Date(y, m, d) - sun) / 86400000); if (diff === 0 || diff === 1) t = "Happy Easter"; }
    if (look === "july4" && m === 6 && d === 4) t = "Happy 4th of July";
    if (look === "halloween" && m === 9) t = d === 31 ? "Happy Halloween" : `${31 - d} night${31 - d === 1 ? "" : "s"} to Halloween`;
    if (look === "thanksgiving" && m === 10 && wd === 4 && d >= 22 && d <= 28) t = "Happy Thanksgiving";
    return t ? { text: t, icon: `<svg viewBox="-6 -6 12 12" aria-hidden="true">${ICON[look] || ""}</svg>` } : null;
  }

  // ---------- a little burst from the logo when it's clicked ----------
  function burst(look, dark, x, y, host) {
    const m = LOOKS[look][modeOf(look, dark)], kind = m.fall && m.fall[0], arts = kind ? artsOf(kind).filter(Boolean).flat() : [];
    if (!arts.length) return;
    const up = KINDS[kind][0].rise;
    for (let i = 0; i < 18; i++) {
      const el = document.createElement("i"), sz = 9 + Math.random() * 10;
      el.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${sz}px;height:${sz}px;background:${pick(Math.random, arts)} center/contain no-repeat`;
      host.appendChild(el);
      const dx = (Math.random() - 0.3) * 240, dy = (up ? -1 : 1) * (120 + Math.random() * 200), t = 1300 + Math.random() * 1200;
      el.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${dx * 0.4}px,${up ? -30 : -40}px) rotate(${Math.random() * 180}deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 540}deg)`, opacity: 0 }], { duration: t, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards" });
    }
  }

  // ---------- the styles every scene shares ----------
  const CSS = `.sc-sky{animation:sc-in .8s ease-out both}
@keyframes sc-in{from{opacity:0}}
.sc-sun{position:absolute;width:var(--s);height:var(--s);margin:calc(var(--s) / -2) 0 0 calc(var(--s) / -2);border-radius:50%;background:radial-gradient(circle,var(--c) 0 9%,var(--g) 15%,transparent 62%);pointer-events:none}
.sc-rays{position:absolute;width:var(--s);height:var(--s);margin:calc(var(--s) / -2) 0 0 calc(var(--s) / -2);border-radius:50%;background:repeating-conic-gradient(rgba(255,255,255,var(--ra)) 0 4deg,transparent 4deg 15deg);-webkit-mask:radial-gradient(circle,#000 6%,transparent 58%);mask:radial-gradient(circle,#000 6%,transparent 58%);will-change:transform;animation:sc-turn 150s linear infinite}
@keyframes sc-turn{to{transform:rotate(360deg)}}
.sc-moon{position:absolute;width:calc(var(--r) * 2);height:calc(var(--r) * 2);margin:calc(var(--r) * -1) 0 0 calc(var(--r) * -1);border-radius:50%;background:radial-gradient(circle at 62% 30%,rgba(0,0,0,.07) 0 9%,transparent 10%),radial-gradient(circle at 36% 62%,rgba(0,0,0,.06) 0 12%,transparent 13%),radial-gradient(circle at 38% 36%,#FFFDF2,#F1E8CC 62%,#DCCFA6);box-shadow:0 0 36px 8px rgba(255,246,220,.22),0 0 140px 50px rgba(255,240,200,.1)}
.sc-moon.cres{background:none;box-shadow:inset calc(var(--r) * -.42) calc(var(--r) * .16) 0 0 #F4ECD2;filter:drop-shadow(0 0 12px rgba(255,240,200,.45))}
.sc-moon.harvest{background:radial-gradient(circle at 62% 30%,rgba(120,50,0,.1) 0 9%,transparent 10%),radial-gradient(circle at 36% 62%,rgba(120,50,0,.08) 0 12%,transparent 13%),radial-gradient(circle at 38% 36%,#FFE8B8,#F7C77A 60%,#E79A4A);box-shadow:0 0 50px 12px rgba(255,180,90,.28),0 0 180px 70px rgba(255,150,70,.12)}
.sc-moon.spooky{background:radial-gradient(circle at 62% 30%,rgba(90,40,0,.12) 0 9%,transparent 10%),radial-gradient(circle at 34% 64%,rgba(90,40,0,.1) 0 13%,transparent 14%),radial-gradient(circle at 70% 66%,rgba(90,40,0,.08) 0 7%,transparent 8%),radial-gradient(circle at 40% 36%,#FFF6D6,#F9DE9A 58%,#EDB35C);box-shadow:0 0 60px 18px rgba(255,190,100,.3),0 0 220px 90px rgba(255,140,60,.14)}
.sc-hz{position:absolute;left:0;right:0;bottom:0;width:100%;height:22vh}
.sc-rainbow{position:absolute;right:-30vw;bottom:-66vw;width:100vw;height:100vw;border-radius:50%;background:radial-gradient(circle,transparent 60%,#FF6B6B 60.6%,#FFA94D 62.2%,#FFE066 63.8%,#69DB7C 65.4%,#4DABF7 67%,#9775FA 68.6%,transparent 69.4%);opacity:.3;-webkit-mask:linear-gradient(#000 26%,transparent 58%);mask:linear-gradient(#000 26%,transparent 58%);animation:sc-shim 10s ease-in-out infinite}
@keyframes sc-shim{50%{opacity:.44}}
.sc-cloud{position:absolute;left:-30vw;background:var(--img) center/contain no-repeat;will-change:transform;animation:sc-run var(--d) linear var(--dl) infinite;--run:160vw}
@keyframes sc-run{to{transform:translate3d(var(--run),0,0)}}
.sc-fog{position:absolute;left:-40vw;border-radius:50%;background:radial-gradient(closest-side,rgba(200,190,230,.18),rgba(200,190,230,.08) 55%,transparent);will-change:transform;animation:sc-run var(--d) linear var(--dl) infinite;--run:180vw}
.sc-fall{position:absolute;inset:0}
.sc-p{position:absolute;top:-34px;will-change:transform;animation:sc-fall var(--d) linear var(--dl) infinite}
.sc-p.up{top:auto;bottom:-34px;animation-name:sc-rise}
.sc-p>span{content:"";position:absolute;inset:0;background:var(--img) center/contain no-repeat}
.sc-dot{border-radius:50%}
.sc-dot::before{display:none}
.sc-p.t-sway>span{animation:sc-sway var(--sp) ease-in-out infinite}
.sc-p.t-spin>span{transform:rotate(var(--r0));animation:sc-spin var(--sp) linear infinite}
.sc-p.t-tumble>span{animation:sc-tumble var(--sp) ease-in-out infinite}
@keyframes sc-fall{to{transform:translate3d(var(--dx),var(--fall),0)}}
@keyframes sc-rise{to{transform:translate3d(var(--dx),calc(var(--fall) * -1),0)}}
@keyframes sc-sway{0%,100%{transform:rotate(var(--r0))}50%{transform:rotate(calc(var(--r0) + var(--sw))) scaleX(.55)}}
@keyframes sc-spin{to{transform:rotate(calc(var(--r0) + var(--rt)))}}
@keyframes sc-tumble{0%{transform:rotate(var(--r0)) scaleX(1)}50%{transform:rotate(calc(var(--r0) + 140deg)) scaleX(.15)}100%{transform:rotate(calc(var(--r0) + 280deg)) scaleX(1)}}
.sc-fly{position:absolute;width:0;height:0;will-change:transform;animation:sc-run var(--d) linear var(--dl) infinite}
.sc-fly b{position:absolute;margin:-30% 0 0 -50%;background:var(--body) center/24% 70% no-repeat;animation:sc-bob var(--bd) ease-in-out infinite alternate}
.sc-fly b>.w1,.sc-fly b>.w2{content:"";position:absolute;top:0;width:50%;height:100%;background:var(--wing) center/contain no-repeat}
.sc-fly b>.w1{left:0;transform-origin:100% 50%}
.sc-fly b>.w2{right:0;transform-origin:0 50%;transform:scaleX(-1)}
.sc-fly b.fold>.w1{animation:sc-fold var(--fd) ease-in-out infinite alternate}
.sc-fly b.fold>.w2{animation:sc-foldr var(--fd) ease-in-out infinite alternate}
.sc-fly b.beat>.w1{animation:sc-beat var(--fd) ease-in-out infinite alternate}
.sc-fly b.beat>.w2{animation:sc-beatr var(--fd) ease-in-out infinite alternate}
.sc-fly b.side{background:var(--body) center/100% 100% no-repeat}
.sc-fly b.side>.w1,.sc-fly b.side>.w2{left:7%;right:auto;top:-47%;width:60%;height:96%;transform-origin:80% 96%}
.sc-fly b.side>.w1{left:11%;top:-50%;filter:brightness(.72);animation:sc-wing var(--fd) ease-in-out calc(var(--fd) * -.35) infinite alternate}
.sc-fly b.side>.w2{transform:none;animation:sc-wing var(--fd) ease-in-out infinite alternate}
@keyframes sc-wing{from{transform:scaleY(1)}to{transform:scaleY(-.8)}}
.sc-fly.edge b{filter:drop-shadow(0 0 1px rgba(40,70,100,.55))}
@keyframes sc-bob{from{transform:translateY(0) rotate(var(--tl)) scaleX(var(--flip))}to{transform:translateY(var(--bob)) rotate(calc(var(--tl) * -1)) scaleX(var(--flip))}}
@keyframes sc-fold{to{transform:scaleX(.22)}}
@keyframes sc-foldr{to{transform:scaleX(-.22)}}
@keyframes sc-beat{from{transform:rotate(18deg)}to{transform:rotate(-26deg)}}
@keyframes sc-beatr{from{transform:scaleX(-1) rotate(18deg)}to{transform:scaleX(-1) rotate(-26deg)}}
.sc-ff{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;will-change:transform;animation:sc-wander var(--d) ease-in-out var(--dl) infinite}
.sc-ff>span{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#FFFBD0 0 18%,rgba(214,255,120,.75) 34%,rgba(214,255,120,0) 70%);animation:sc-pulse var(--pd) ease-in-out infinite alternate}
@keyframes sc-wander{25%{transform:translate(var(--dx),var(--dy))}50%{transform:translate(calc(var(--dx) * -.6),calc(var(--dy) * .8))}75%{transform:translate(calc(var(--dx) * .4),calc(var(--dy) * -1))}}
@keyframes sc-pulse{from{opacity:.12}to{opacity:1}}
.sc-p.edge>span{filter:drop-shadow(0 0 .6px rgba(70,105,150,.7))}
.sc-p.edge.sc-dot{box-shadow:0 0 0 1px rgba(90,125,170,.6)}
.sc-ground{position:absolute;left:0;right:0;width:100%}
.sc-smoke{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:radial-gradient(closest-side,rgba(235,240,248,.7),rgba(235,240,248,0));will-change:transform,opacity;animation:sc-smoke 6.4s linear infinite}
@keyframes sc-smoke{from{transform:translate(0,0) scale(.6);opacity:.9}to{transform:translate(-18px,-70px) scale(3.2);opacity:0}}
.sc-lantern{position:absolute;width:var(--s);height:var(--s);margin:calc(var(--s) / -2) 0 0 calc(var(--s) / -2);border-radius:50%;background:radial-gradient(closest-side,rgba(255,180,70,.55),rgba(255,140,40,.18) 55%,transparent);will-change:opacity;animation:sc-flk 2s ease-in-out infinite}
.sc-lantern.soft{background:radial-gradient(closest-side,rgba(255,190,90,.4),transparent)}
@keyframes sc-flk{0%,100%{opacity:.75}20%{opacity:1}35%{opacity:.55}55%{opacity:.95}70%{opacity:.6}85%{opacity:.9}}
.sc-boat{position:absolute;left:-10vw;width:var(--s);height:var(--s);background:${svgUrl("0 0 40 40", `<path d="M19 4V30" stroke="#5A4632" stroke-width="1.4"/><path d="M20 5Q31 16 33 28H20Z" fill="#FFFFFF"/><path d="M18 8Q10 18 9 28H18Z" fill="#F1F3F5"/><path d="M4 31H36L31 37H9Z" fill="#C2552D"/>`)} center/contain no-repeat;will-change:transform;animation:sc-run 160s linear infinite;--run:125vw}
.sc-boat.dark{opacity:.55;filter:brightness(.55)}
@media (prefers-reduced-motion:reduce){.sc-rays,.sc-rainbow,.sc-cloud,.sc-fog,.sc-p,.sc-fly,.sc-ff,.sc-smoke,.sc-boat,.sc-lantern,.sc-sky{animation:none!important}.sc-p,.sc-fly,.sc-ff,.sc-smoke,.sc-boat{display:none}}
@media print{.sc-sky{display:none}}`;

  root.HMScenes = { LOOKS, has, modeOf, toneOf, sky, ground, cardCss, pill, burst, fireworks, CSS, accent: (look) => LOOKS[look].accent, name: (look) => LOOKS[look].name };
})(typeof window !== "undefined" ? window : globalThis);
