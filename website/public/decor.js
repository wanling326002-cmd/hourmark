// Seasonal decorations for Hourmark's public pages: a hand-drawn garland under the header and a few
// slow particles (snow, leaves, petals...) behind the content. Loaded by seasons.js only on public
// pages, only while a seasonal look is showing. No motion for people who ask their device for less.
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const W = 220, H = 52; // one garland tile, repeated across the page

  // ---------- drawing helpers (SVG strings) ----------
  const f = (n) => Math.round(n * 10) / 10;
  const sag = (t, y0 = 5, depth = 16) => y0 + depth * 4 * t * (1 - t); // the dip of a hanging string
  const rope = (y0 = 5, depth = 16, w = 1.4) => `<path d="M0 ${y0} Q${W / 2} ${y0 + depth * 2} ${W} ${y0}" fill="none" stroke="var(--g-rope)" stroke-width="${w}" stroke-linecap="round"/>`;
  const hang = (x, y1, y2) => `<path d="M${f(x)} ${f(y1)}V${f(y2)}" stroke="var(--g-rope)" stroke-width="1" stroke-linecap="round"/>`;
  const at = (t, y0, depth) => [t * W, sag(t, y0, depth)];
  const leaf = (x, y, s, rot, fill) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})"><path d="M0 0C3-5 10-6 15 0C10 6 3 5 0 0Z" fill="${fill}"/><path d="M1 0H13" stroke="rgba(0,0,0,.18)" stroke-width=".8"/></g>`;
  const heart = (x, y, s, fill) => `<path transform="translate(${f(x)} ${f(y)}) scale(${s})" d="M0 3C-4-1-8 2-6 6L0 12L6 6C8 2 4-1 0 3Z" fill="${fill}"/>`;
  const star = (x, y, r, fill) => { let d = ""; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? "L" : "M") + f(x + rr * Math.cos(a)) + " " + f(y + rr * Math.sin(a)); } return `<path d="${d}Z" fill="${fill}"/>`; };
  const sparkle = (x, y, r, fill) => `<path d="M${f(x)} ${f(y - r)}Q${f(x + r * 0.18)} ${f(y - r * 0.18)} ${f(x + r)} ${f(y)}Q${f(x + r * 0.18)} ${f(y + r * 0.18)} ${f(x)} ${f(y + r)}Q${f(x - r * 0.18)} ${f(y + r * 0.18)} ${f(x - r)} ${f(y)}Q${f(x - r * 0.18)} ${f(y - r * 0.18)} ${f(x)} ${f(y - r)}Z" fill="${fill}"/>`;
  const flake = (x, y, r, col) => { let d = ""; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, c = Math.cos(a) * r, s = Math.sin(a) * r; d += `M${f(x - c)} ${f(y - s)}L${f(x + c)} ${f(y + s)}`; for (const k of [-1, 1]) { const bx = x + k * c * 0.55, by = y + k * s * 0.55, b = r * 0.32; d += `M${f(bx)} ${f(by)}l${f(Math.cos(a + k * 2.4) * b)} ${f(Math.sin(a + k * 2.4) * b)}M${f(bx)} ${f(by)}l${f(Math.cos(a - k * 2.4) * b)} ${f(Math.sin(a - k * 2.4) * b)}`; } } return `<path d="${d}" stroke="${col}" stroke-width="1.3" stroke-linecap="round" fill="none"/>`; };
  const bauble = (x, y, r, fill) => `<rect x="${f(x - r * 0.35)}" y="${f(y - r - 2.5)}" width="${f(r * 0.7)}" height="3" rx="1" fill="#C9A43A"/><circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.28)}" fill="#fff" opacity=".55"/>`;
  const pennant = (x1, y1, x2, y2, fill, extra = "") => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + 17; return `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}L${f(mx)} ${f(my)}Z" fill="${fill}"/>${extra ? extra(mx, (y1 + y2) / 2 + 6) : ""}`; };
  const bunting = (colors, y0, depth, decorate) => { const n = colors.length * 2; let s = rope(y0, depth); for (let i = 0; i < n; i++) { const t1 = (i + 0.12) / n, t2 = (i + 0.88) / n; const [x1, y1] = at(t1, y0, depth), [x2, y2] = at(t2, y0, depth); s += pennant(x1, y1, x2, y2, colors[i % colors.length], decorate && decorate(i)); } return s; };
  const flower = (x, y, r, petal, mid = "#F2C94C") => { let s = ""; for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; s += `<ellipse cx="${f(x + Math.cos(a) * r * 0.62)}" cy="${f(y + Math.sin(a) * r * 0.62)}" rx="${f(r * 0.5)}" ry="${f(r * 0.36)}" transform="rotate(${f(a * 180 / Math.PI)} ${f(x + Math.cos(a) * r * 0.62)} ${f(y + Math.sin(a) * r * 0.62)})" fill="${petal}"/>`; } return s + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.3)}" fill="${mid}"/>`; };
  const clover = (x, y, r, fill) => `<g fill="${fill}"><circle cx="${f(x)}" cy="${f(y - r * 0.6)}" r="${f(r * 0.55)}"/><circle cx="${f(x - r * 0.55)}" cy="${f(y + r * 0.2)}" r="${f(r * 0.55)}"/><circle cx="${f(x + r * 0.55)}" cy="${f(y + r * 0.2)}" r="${f(r * 0.55)}"/></g><path d="M${f(x)} ${f(y + r * 0.1)}q1 ${f(r * 0.8)} ${f(r * 0.5)} ${f(r * 1.3)}" stroke="${fill}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  const egg = (x, y, r, fill, band) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * 0.78)}" ry="${f(r)}" fill="${fill}"/><path d="M${f(x - r * 0.74)} ${f(y + 1)}q${f(r * 0.37)} -3 ${f(r * 0.74)} 0t${f(r * 0.74)} 0" stroke="${band}" stroke-width="1.6" fill="none"/>`;
  const pumpkin = (x, y, r) => `<path d="M${f(x)} ${f(y - r)}q1-3 3-3.5" stroke="#5E7A2E" stroke-width="1.6" fill="none" stroke-linecap="round"/><ellipse cx="${f(x - r * 0.45)}" cy="${f(y)}" rx="${f(r * 0.6)}" ry="${f(r * 0.85)}" fill="#D9711C"/><ellipse cx="${f(x + r * 0.45)}" cy="${f(y)}" rx="${f(r * 0.6)}" ry="${f(r * 0.85)}" fill="#D9711C"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * 0.55)}" ry="${f(r * 0.9)}" fill="#EC8A2E"/>`;
  const bat = (x, y, s) => `<path transform="translate(${f(x)} ${f(y)}) scale(${s})" d="M0 0C-2-3-5-3-7-2C-9-4-12-4-14-2C-11-1-10 1-10 3C-8 1-5 1-3 3C-2 2-1 1 0 1C1 1 2 2 3 3C5 1 8 1 10 3C10 1 11-1 14-2C12-4 9-4 7-2C5-3 2-3 0 0Z" fill="var(--g-dark)"/>`;
  const acorn = (x, y) => `<ellipse cx="${f(x)}" cy="${f(y + 3)}" rx="3.4" ry="4.4" fill="#B07A3A"/><path d="M${f(x - 4.2)} ${f(y + 0.5)}a4.2 3 0 0 1 8.4 0z" fill="#6B4A2A"/><path d="M${f(x)} ${f(y - 2.5)}v-2" stroke="#6B4A2A" stroke-width="1.2" stroke-linecap="round"/>`;
  const bulb = (x, y, fill) => `<rect x="${f(x - 2)}" y="${f(y - 1)}" width="4" height="3.5" rx="1" fill="var(--g-rope)"/><ellipse cx="${f(x)}" cy="${f(y + 6.5)}" rx="3.6" ry="5" fill="${fill}"/><ellipse cx="${f(x)}" cy="${f(y + 6.5)}" rx="8" ry="9" fill="${fill}" opacity=".16"/>`;
  // pine branches: lots of short needles along the top, the base of the Christmas garland
  function pine(y = 10) {
    let s = "", seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const yAt = (x) => y + Math.sin((x / W) * Math.PI * 2) * 2.4; // repeats exactly every tile
    let base = `M-6 ${f(yAt(-6))}`; for (let x = -4; x <= W + 6; x += 4) base += `L${x} ${f(yAt(x))}`;
    s += `<path d="${base}" stroke="#2A5233" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    const greens = ["#2F5D3A", "#3F7A4C", "#4E8C5A", "#2A5233"];
    for (let x = -8; x < W + 8; x += 1.8) {
      const yy = yAt(x);
      const a = rnd() * Math.PI * 2, len = 5 + rnd() * 5;
      s += `<path d="M${f(x)} ${f(yy)}l${f(Math.cos(a) * len)} ${f(Math.sin(a) * len * 0.8)}" stroke="${greens[Math.floor(rnd() * 4)]}" stroke-width="1.6" stroke-linecap="round"/>`;
    }
    return s;
  }
  const leafVine = (colors, y0, depth, extra = () => "") => { let s = rope(y0, depth, 1.2); const n = 11; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const [x, y] = at(t, y0, depth); s += leaf(x, y, 0.95 + (i % 3) * 0.12, (i % 2 ? 35 : 145) + (i % 3) * 12, colors[i % colors.length]); s += extra(i, x, y); } return s; };

  // ---------- one garland per look ----------
  const GARLANDS = {
    christmas() {
      let s = pine(9);
      const items = [[22, 28, 6.5, "#B3262B"], [64, 22, 5, "#C9A43A"], [104, 30, 7, "#B3262B"], [146, 23, 5, "#2D5A86"], [188, 29, 6.5, "#B3262B"]];
      for (const [x, y, r, c] of items) s += hang(x, 12, y - r - 2) + bauble(x, y, r, c);
      s += `<path d="M84 13v15a4 4 0 0 1-8 0" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M84 13v15a4 4 0 0 1-8 0" stroke="#C6282E" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-dasharray="2.5 2.5"/>`;
      return s + star(166, 14, 4.2, "#E3B341");
    },
    winter() {
      let s = rope(4, 13);
      [[0.12, 7], [0.32, 5], [0.5, 8], [0.68, 5], [0.88, 7]].forEach(([t, r], i) => { const [x, y] = at(t, 4, 13); const yy = y + (i % 2 ? 10 : 15); s += hang(x, y, yy - r) + flake(x, yy, r, "var(--g-cold)"); });
      return s;
    },
    newyear() {
      let s = rope(4, 14);
      for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; const [x, y] = at(t, 4, 14); s += bulb(x, y, i % 3 === 1 ? "#8E92E6" : "#E4B94A"); }
      const [sx, sy] = at(0.5, 4, 14); return s + sparkle(sx - 70, sy + 22, 4, "#E4B94A") + sparkle(sx + 64, sy + 20, 3.2, "#E4B94A");
    },
    valentines() {
      let s = rope(4, 14);
      [[0.1, 0.9, "#C2456E"], [0.3, 0.7, "#F2A2C4"], [0.5, 1.05, "#C2456E"], [0.7, 0.7, "#F2A2C4"], [0.9, 0.9, "#E06A92"]].forEach(([t, k, c], i) => { const [x, y] = at(t, 4, 14); const yy = y + (i % 2 ? 6 : 10); s += hang(x, y, yy + 2) + heart(x, yy, k, c); });
      return s;
    },
    stpatricks() {
      let s = rope(5, 12, 1.4).replace('stroke="var(--g-rope)"', 'stroke="#5E8F2E"');
      for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8; const [x, y] = at(t, 5, 12); s += clover(x, y + (i % 2 ? 4 : 7), i % 3 === 0 ? 6 : 5, i % 2 ? "#3E8E4A" : "#2C7438"); }
      return s;
    },
    easter() {
      let s = rope(4, 14);
      const cols = [["#F3C4D6", "#E68DB0"], ["#BFD9F2", "#7FAEDB"], ["#F6E3A1", "#E2B94C"], ["#C9E7C1", "#7FBF73"], ["#D9C7F0", "#A88BD6"]];
      cols.forEach(([c, b], i) => { const t = (i + 0.5) / cols.length; const [x, y] = at(t, 4, 14); const yy = y + (i % 2 ? 11 : 14); s += hang(x, y, yy - 8) + egg(x, yy, 7.5, c, b); });
      return s;
    },
    july4() {
      return bunting(["#B3262B", "#FFFFFF", "#284A88"], 4, 10, (i) => (i % 3 === 2 ? (mx, my) => star(mx, my, 3.2, "#fff") : i % 3 === 1 ? (mx, my) => star(mx, my, 3.4, "#B3262B") : null)).replace(/(<path d="[^"]+" fill="#FFFFFF"\/>)/g, (m) => m.replace('fill="#FFFFFF"', 'fill="#FFFFFF" stroke="#D9D4CA" stroke-width=".8" stroke-linejoin="round"'));
    },
    halloween() {
      let s = rope(4, 14);
      [[0.14, "p"], [0.34, "b"], [0.54, "p"], [0.74, "b"], [0.92, "p"]].forEach(([t, k], i) => { const [x, y] = at(t, 4, 14); if (k === "p") { const yy = y + 14; s += hang(x, y, yy - 9) + pumpkin(x, yy, 6.5 + (i % 2)); } else { s += hang(x, y, y + 8) + bat(x, y + 11, 0.62); } });
      return s;
    },
    thanksgiving() { return leafVine(["#B5652B", "#D49A3A", "#8E5418", "#9A6A2A"], 5, 12, (i, x, y) => (i % 4 === 2 ? hang(x, y, y + 6) + acorn(x, y + 9) : "")); },
    autumn() { return leafVine(["#C0612B", "#D9A13B", "#9A4A1C", "#7D8F3A"], 5, 12); },
    spring() {
      let s = rope(5, 12, 1.3).replace('stroke="var(--g-rope)"', 'stroke="#6E9A5A"');
      for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; const [x, y] = at(t, 5, 12); if (i % 2) s += flower(x, y + 2, 6.5, i % 4 === 1 ? "#F2A2C4" : "#FFFFFF"); else s += leaf(x - 3, y + 1, 0.8, i % 4 ? 30 : 150, "#6E9A5A"); }
      return s;
    },
    summer() { return bunting(["#2FA3B3", "#F2C46A", "#F08A6B"], 4, 10); }
  };
  // the darker/neutral bits follow light and dark mode
  // The garland hangs from the bottom edge of the header, so it stays with the header while you scroll.
  // z-index -1 keeps it under the header's own content (like the phone menu) but above the page.
  const css = `.season-garland{position:absolute;left:0;right:0;height:${H}px;pointer-events:none}
.nav>.season-garland{top:100%;margin-top:-1px;z-index:-1}
body>.season-garland{top:0;z-index:40}
.nav:has(.menu-btn[aria-expanded="true"])>.season-garland,body:has(.mnav.open) .season-garland{opacity:0!important}
.season-garland{pointer-events:none;--g-rope:color-mix(in srgb,var(--ink) 38%,transparent);--g-dark:#2B2236;--g-cold:#6E93BA;opacity:0;transition:opacity .6s ease}
.season-garland.in{opacity:1}
.season-garland svg{display:block;width:100%;height:${H}px}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .season-garland{--g-dark:#C9B8E8;--g-cold:#B9D3EE}}
:root[data-theme="dark"] .season-garland{--g-dark:#C9B8E8;--g-cold:#B9D3EE}
@media (max-width:640px){.season-garland,.season-garland svg{height:${Math.round(H * 0.8)}px}}
@media print{.season-garland,.season-sky{display:none}}`;

  // ---------- slow particles ----------
  const P = (shape, colors, o = {}) => ({ shape, colors, ...o });
  const SKY = {
    winter: P("snow", { light: ["#9FB6CE", "#B8C9DB"], dark: ["#FFFFFF", "#DCE8F5"] }),
    christmas: P("snow", { light: ["#A9BED3", "#C4D2E0", "#D9A3A5"], dark: ["#FFFFFF", "#E8EEF5"] }),
    newyear: P("confetti", { light: ["#C9A43A", "#D9B45A", "#A9A9B8", "#B08FD8"], dark: ["#F2C46A", "#FFE7A8", "#D8D8E8", "#C9B8FF"] }, { spin: true, speed: 0.55 }),
    valentines: P("heart", { light: ["#E7A0B8", "#F2C0D2"], dark: ["#F29BB7", "#F7B9CF"] }, { up: true }),
    stpatricks: P("clover", { light: ["#7FB58A", "#A6CC8A"], dark: ["#8AD497", "#B4DE8A"] }, { spin: true }),
    easter: P("petal", { light: ["#F3C4D6", "#BFD9F2", "#F6E3A1", "#C9E7C1"], dark: ["#F3C4D6", "#BFD9F2", "#F6E3A1", "#C9E7C1"] }, { spin: true }),
    july4: P("star", { light: ["#C9555A", "#5D79B5"], dark: ["#F08E92", "#9DB4EC"] }, { twinkle: true, speed: 0.45 }),
    halloween: P("leaf", { light: ["#D9711C", "#9A6BC4", "#C08A3A"], dark: ["#F4A261", "#C9A2EE", "#E8BE5C"] }, { spin: true }),
    thanksgiving: P("leaf", { light: ["#C07A3A", "#D9A13B", "#9A5A22"], dark: ["#E9A06C", "#E8BE5C", "#D08A50"] }, { spin: true }),
    autumn: P("leaf", { light: ["#C0612B", "#D9A13B", "#8E9A3A"], dark: ["#E9A06C", "#E8BE5C", "#B9C46A"] }, { spin: true }),
    spring: P("petal", { light: ["#F2A2C4", "#F7C6DA", "#FFFFFF"], dark: ["#F2A2C4", "#F7C6DA", "#FFFFFF"] }, { spin: true }),
    summer: P("mote", { light: ["#E8B54A", "#6FC3CF"], dark: ["#F2C46A", "#6FD0DC"] }, { up: true, speed: 0.5 })
  };
  const PATHS = {
    leaf: "M0 0C3-5 10-6 15 0C10 6 3 5 0 0Z",
    heart: "M0 3C-4-1-8 2-6 6L0 12L6 6C8 2 4-1 0 3Z",
    petal: "M0 0C3-4 8-4 10 0C8 4 3 4 0 0Z"
  };
  // Each particle is a tiny element moved by the browser's own animation (on the graphics chip), so nothing
  // runs per frame in the page: scrolling stays smooth and the computer stays cool.
  const SHAPES = {
    confetti: `<svg viewBox="0 0 4 8"><rect width="4" height="8" rx="1" fill="currentColor"/></svg>`,
    leaf: `<svg viewBox="-1 -7 17 14"><path d="${PATHS.leaf}" fill="currentColor"/></svg>`,
    petal: `<svg viewBox="-1 -5 12 10"><path d="${PATHS.petal}" fill="currentColor"/></svg>`,
    heart: `<svg viewBox="-8 -1 16 14"><path d="${PATHS.heart}" fill="currentColor"/></svg>`,
    clover: `<svg viewBox="-6 -6 12 12" fill="currentColor"><circle cx="0" cy="-2.2" r="2.1"/><circle cx="-2.1" cy=".9" r="2.1"/><circle cx="2.1" cy=".9" r="2.1"/></svg>`,
    star: `<svg viewBox="-6 -6 12 12">${star(0, 0, 5.6, "currentColor")}</svg>`,
    sparkle: `<svg viewBox="-6 -6 12 12">${sparkle(0, 0, 5.6, "currentColor")}</svg>`
  };
  const skyCss = `.season-sky{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict}
.season-sky i{position:absolute;top:0;display:block;color:var(--c);will-change:transform;animation:hm-fall var(--d) linear var(--dl) infinite}
.season-sky i.up{animation-name:hm-rise}
.season-sky b{display:block;animation:hm-sway var(--sd) ease-in-out var(--dl) infinite alternate}
.season-sky em{display:block;width:var(--s);height:var(--s);opacity:var(--a)}
.season-sky em.spin{animation:hm-spin var(--rd) linear infinite}
.season-sky em.twinkle{animation:hm-twinkle 2.6s ease-in-out var(--dl) infinite alternate}
.season-sky em svg{display:block;width:100%;height:100%;overflow:visible}
.season-sky em.snow{border-radius:50%;background:currentColor}
.season-sky em.flake{background:currentColor;-webkit-mask:var(--xn-crystal) center/contain no-repeat;mask:var(--xn-crystal) center/contain no-repeat;animation:hm-spin var(--rd) linear infinite}
.season-sky em.flake.pl{-webkit-mask-image:var(--xn-plate);mask-image:var(--xn-plate)}
:root{--xn-crystal:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-12 -12 24 24'%3E%3Cpath d='M0 0L0 -10.6M0 -4.4L-3.1 -6.9M0 -4.4L3.1 -6.9M0 -7.4L-2.1 -9.3M0 -7.4L2.1 -9.3M0 0L9.18 -5.3M3.81 -2.2L4.43 -6.13M3.81 -2.2L7.53 -0.77M6.41 -3.7L7 -6.47M6.41 -3.7L9.1 -2.83M-0 0L9.18 5.3M3.81 2.2L7.53 0.77M3.81 2.2L4.43 6.13M6.41 3.7L9.1 2.83M6.41 3.7L7 6.47M-0 0L0 10.6M0 4.4L3.1 6.9M0 4.4L-3.1 6.9M0 7.4L2.1 9.3M0 7.4L-2.1 9.3M0 -0L-9.18 5.3M-3.81 2.2L-4.43 6.13M-3.81 2.2L-7.53 0.77M-6.41 3.7L-7 6.47M-6.41 3.7L-9.1 2.83M0 0L-9.18 -5.3M-3.81 -2.2L-7.53 -0.77M-3.81 -2.2L-4.43 -6.13M-6.41 -3.7L-9.1 -2.83M-6.41 -3.7L-7 -6.47' fill='none' stroke='%23000' stroke-width='1.6' stroke-linecap='round'/%3E%3Ccircle r='2.2'/%3E%3C/svg%3E");--xn-plate:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-12 -12 24 24'%3E%3Ccircle r='5.4'/%3E%3Ccircle cx='0' cy='-7.1' r='2.9'/%3E%3Ccircle cx='6.15' cy='-3.55' r='2.9'/%3E%3Ccircle cx='6.15' cy='3.55' r='2.9'/%3E%3Ccircle cx='0' cy='7.1' r='2.9'/%3E%3Ccircle cx='-6.15' cy='3.55' r='2.9'/%3E%3Ccircle cx='-6.15' cy='-3.55' r='2.9'/%3E%3C/svg%3E")}
.season-sky em.mote{border-radius:50%;background:radial-gradient(closest-side,currentColor,transparent)}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .season-sky i{color:var(--cd)}}
:root[data-theme="dark"] .season-sky i{color:var(--cd)}
@keyframes hm-fall{from{transform:translate3d(0,-40px,0)}to{transform:translate3d(0,calc(100vh + 40px),0)}}
@keyframes hm-rise{from{transform:translate3d(0,calc(100vh + 40px),0)}to{transform:translate3d(0,-40px,0)}}
@keyframes hm-sway{from{transform:translate3d(calc(var(--sw) * -1),0,0)}to{transform:translate3d(var(--sw),0,0)}}
@keyframes hm-spin{to{transform:rotate(360deg)}}
@keyframes hm-twinkle{from{opacity:calc(var(--a) * .35)}to{opacity:var(--a)}}`;
  class Sky {
    constructor(k) {
      const cfg = SKY[k], sh = cfg.shape, speed = cfg.speed || 1;
      this.c = document.createElement("div"); this.c.className = "season-sky"; this.c.setAttribute("aria-hidden", "true");
      const n = Math.max(6, Math.min(18, Math.round(innerWidth / 95))); // very sparse
      const r = Math.random, html = [];
      for (let i = 0; i < n; i++) {
        const fall = (innerHeight + 80) / ((9 + r() * 14) * speed);  // seconds to cross the screen
        const flake = sh === "snow" && r() < 0.5; // half the snow is crystals and rounded flakes, the rest fine specks
        const size = flake ? 9 + r() * 8 : sh === "snow" ? 3 + r() * 4 : sh === "mote" ? 8 + r() * 10 : 8 + r() * 7;
        const cls = flake ? (r() < 0.3 ? "flake pl" : "flake") : sh === "snow" || sh === "mote" ? sh : (cfg.spin ? "spin" : "") + (cfg.twinkle ? " twinkle" : "");
        const ci = Math.floor(r() * 8);
        html.push(`<i class="${cfg.up ? "up" : ""}" style="left:${(r() * 100).toFixed(1)}%;--d:${fall.toFixed(1)}s;--dl:-${(r() * fall).toFixed(1)}s;--c:${cfg.colors.light[ci % cfg.colors.light.length]};--cd:${cfg.colors.dark[ci % cfg.colors.dark.length]}"><b style="--sw:${(6 + r() * 14).toFixed(0)}px;--sd:${(3.5 + r() * 3).toFixed(1)}s"><em class="${cls}" style="--s:${size.toFixed(0)}px;--a:${(0.35 + r() * 0.3).toFixed(2)};--rd:${(6 + r() * 8).toFixed(1)}s">${SHAPES[sh] || ""}</em></b></i>`);
      }
      this.c.innerHTML = html.join("");
      document.body.prepend(this.c);
    }
    stop() { this.c.remove(); }
  }

  // ---------- Christmas ("Midnight pines") and New Year ("Midnight gold"): whole-site night looks ----------
  // Every page becomes the night sky: one sky fixed behind the whole page with twinkling stars, an aurora
  // (Christmas) or a warm glow (New Year), and falling snow or gold confetti. Text on the sky turns light,
  // cards keep the theme's colours (site.css). Every page ends in pines or a skyline, and cards get a snow
  // cap (Christmas) or a gilded edge (New Year). Christmas has an aurora, pines and snow; New Year a city
  // skyline with lit windows and fireworks, plus a countdown on Dec 31. Only transform and opacity move, so
  // the graphics chip does the work; nothing moves for people who ask for less motion.
  const QUIET = /^\/(tracker|account|admin)(\.html)?\/?$/.test(location.pathname);
  const nightCss = `:root{--day-ink:var(--ink);--day-ink-2:var(--ink-2);--day-paper:var(--paper);--day-sheet:var(--sheet);--day-rule:var(--rule);--day-wash:var(--wash);--day-accent:var(--accent)}
html.xn-christmas{--xn-sky1:#0A1120;--xn-sky2:#13213A;--xn-sky3:#1B2B48;--xn-ground:#E8EEF6;--xn-ground2:#D5DFEB}
@media (prefers-color-scheme: dark){html.xn-christmas:not([data-theme="light"]){--xn-ground:#2A3650;--xn-ground2:#1E273B}}
html.xn-christmas[data-theme="dark"]{--xn-ground:#2A3650;--xn-ground2:#1E273B}
html.xn-newyear{--xn-sky1:#06050C;--xn-sky2:#100C20;--xn-sky3:#1F1636;--xn-ground:#07060E;--xn-ground2:#0C0A16}
html.xn-night .nav,html.xn-night .hero,.xn-band,.xn-end{--ink:#F0ECE4;--ink-2:#B8C1D2;--rule:rgba(240,236,228,.17);--paper:#0E1729;--sheet:#17223A;--wash:rgba(240,236,228,.1);--accent:var(--xn-accent,#F2C46A);--on-accent:#1C1B19}
html.xn-night .nav{background:color-mix(in srgb,var(--xn-sky1) 96%,transparent);border-bottom-color:rgba(240,236,228,.08);color:var(--ink)}
html.xn-night .hero{color:var(--ink)}
html.xn-night .nav .acct-menu,html.xn-night .hero .dial-card{--ink:var(--day-ink);--ink-2:var(--day-ink-2);--paper:var(--day-paper);--sheet:var(--day-sheet);--rule:var(--day-rule);--wash:var(--day-wash);--accent:var(--day-accent);color:var(--ink)}
html.xn-night .hero .dial-card{box-shadow:0 0 0 1px rgba(255,255,255,.08),0 0 70px rgba(242,196,106,.22),0 30px 60px -30px rgba(0,0,0,.6)}
.xn-scene{position:absolute;left:0;right:0;top:0;z-index:-1;overflow:hidden;pointer-events:none;background:linear-gradient(var(--xn-sky1),var(--xn-sky2) 55%,var(--xn-sky3))}
.xn-band{position:relative;overflow:hidden;pointer-events:none;height:112px;background:linear-gradient(var(--xn-sky1),var(--xn-sky2) 70%,var(--xn-sky3));margin-top:-1px}
.xn-band.slim{height:72px}
.xn-end{position:relative;overflow:hidden;pointer-events:none;height:230px;margin-top:40px}
.xn-sky{position:fixed;inset:0;z-index:-2;overflow:hidden;pointer-events:none;contain:strict;background:linear-gradient(var(--xn-sky1),var(--xn-sky2) 55%,var(--xn-sky3))}
.xn-sky .xn-aurora{height:62%;opacity:.42}
.xn-sky.calm .xn-sp:nth-of-type(2n){animation:none}
.xn-end.slim{height:150px}
.xn-aurora{position:absolute;left:-15%;right:-15%;top:0;height:70%;opacity:.5;will-change:transform;background:radial-gradient(44% 62% at 28% 45%,rgba(39,207,148,.85),rgba(39,207,148,.32) 38%,rgba(39,207,148,0) 74%),radial-gradient(40% 58% at 60% 35%,rgba(51,191,211,.8),rgba(51,191,211,.3) 38%,rgba(51,191,211,0) 74%),radial-gradient(34% 52% at 86% 55%,rgba(135,120,238,.8),rgba(135,120,238,.3) 38%,rgba(135,120,238,0) 74%);animation:xn-aur 18s ease-in-out infinite alternate}
.xn-band .xn-aurora,.xn-end .xn-aurora{height:120%;top:-10%;opacity:.36}
.xn-glow{position:absolute;inset:0;background:radial-gradient(55% 70% at 70% 0%,rgba(242,196,106,.16),transparent 70%),radial-gradient(45% 60% at 18% 10%,rgba(139,108,240,.22),transparent 70%)}
@keyframes xn-aur{to{transform:translate3d(6%,0,0) skewX(-8deg)}}
.xn-stars{position:absolute;inset:0;width:100%;height:100%}
.xn-tw{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;background:radial-gradient(circle,var(--tw,#fff) 0 1.3px,rgba(255,255,255,.4) 2.4px,transparent 6px),linear-gradient(90deg,transparent,var(--tw,#fff) 50%,transparent) center/100% 1px no-repeat,linear-gradient(0deg,transparent,var(--tw,#fff) 50%,transparent) center/1px 100% no-repeat;animation:xn-tw 3.2s ease-in-out infinite alternate}
@keyframes xn-tw{from{opacity:.2;transform:scale(.55)}to{opacity:1;transform:scale(1)}}
.xn-sp{position:absolute;overflow:visible;pointer-events:none;will-change:opacity;animation:xn-flick var(--d) linear var(--dl) infinite}.xn-sp.f2{animation-name:xn-flick2}
@keyframes xn-flick{0%,100%{opacity:1}9%{opacity:.2}15%{opacity:1}41%{opacity:.7}46%{opacity:.12}52%{opacity:1}76%{opacity:.4}82%{opacity:1}}
@keyframes xn-flick2{0%,100%{opacity:.9}20%{opacity:.15}26%{opacity:1}55%{opacity:.3}60%{opacity:1}86%{opacity:.2}92%{opacity:.95}}
@media (prefers-reduced-motion:reduce){.xn-sp{animation:none!important}}
.xn-ms{position:absolute;background:var(--xn-s5w) center/contain no-repeat;will-change:opacity;animation:xn-mfl var(--d) linear var(--dl) infinite}.xn-ms:nth-of-type(2n){animation-name:xn-mfl2}.xn-ms.g{background-image:var(--xn-s5g)}
@keyframes xn-mfl{0%,100%{opacity:1}16%{opacity:.25}28%{opacity:1}52%{opacity:.6}60%{opacity:.95}78%{opacity:.3}88%{opacity:1}}
@keyframes xn-mfl2{0%,100%{opacity:.85}22%{opacity:.3}34%{opacity:1}58%{opacity:.45}68%{opacity:1}90%{opacity:.6}}
@media (prefers-reduced-motion:reduce){.xn-ms{animation:none!important}}
:root{--xn-s5w:url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAE7klEQVR42u2ZS6gcRRSGv+rue2dyH+ax0CgIasB4o8QniQ/wAaJREDUqolmKK12KLhRE0YW61I0EwY0B3YmuxIXGlSvdiKirYDZu9CbmPmemjwv/CseyZ6Z70gNXuQXFzFR3nTqn6pz//KcGttt2227/6RamIdTMQiLfzi8Ygm1ZAxLFQ2JA7K0aUUzhADIpnjnlc2AQjTCz1owoWt79TD3X8IJ+n9VaA6D0LtXGbrXpjkHKd0MI68CTwHP63tWzrE3XDS3vfgHMADuAc8CXwF7gJo1vAJtAHyjbcKNsCrs/Kze5EbgZuBK4Q+4z2/YpZC3tfnC+35UBjwEdPXtcr3d0ShkQHGptiRPInXIXAw+75w8Al+u9YsucQMXud+TftwP7dBKl4uAuPes4N8ou9BSKmolpWMB75Wec/z+aZGDTiXyqOTMeTs2sKphrZe+iQUZN6UFIXKer3/uAu5MTDgrk/cDPetc0PvBZOvk0b1+VIcUY5bOke5dJkWce6AH3AYtSLCa0gZS+XwYsaDxPDCiT776bmYXUiGJEUEZcn9VnnkCgN7AQ9i8AD1W4XPz+IHBChqLPskLxgXrf542qDJ6N2X0LIZwFzgCrSkQ9Z3wBzAF7FJy3AtdpoSxZx4Br9E4H2K25MflFgza01hmtbR610qAPQ1Al18Ql4Bntwh515CK79M4ccJF2aBew0/l3GpRBm7HsONKqxpeBP/Xu7+qzwAfAjz5evBsNcyHTrpySoNdaoChxbKd6nfaqdJhxJz8aNtULM+ua2aLGj5jZKfu7rZtZ38wGFb208a0cMrcv2aa1jmjtRelSRP1G7pQjZhHb54F14GrgPeCwjrJNVhmDNwe+BZ53cLui3R9UEcBsjMABsCY/Pw0cE4pEeCxbUL50kHpCa5zWmmvjaogwhiLkDiXmHFV4FnjZFSn5hMrHuX3gTeC4ZEYk6unZv4J3bD2QVFjRiK6wfgO4F3gLuGQI6tRxmwD8Bryk2qGjOmLdKV+Oqh1CA7LmjYiwuR94Q9w/NDAiJq3vgFeAnxyspsrbKC4U6iBTRWaeE+YD3AB8NKEBx4DvNbYst9msq3wtOi0BaYrvuYWulZyyYeBmmhvpQs/Jr6V87XrAGVFFuA5dAAIdqpBndZW/kIImpvXdwMERskrHNqvWPSgZg0lzStZQaZ/kNsWV9lagkDkSlutZmcgyzV2SrJTpTqWkDK6u9e5TJtge3/tEZCz6/KAigUU3Kpoq3/RmLi1muqIVJDucA78CbwNfafwbYf2SUz4qelj4X07tBCrqhB5wKXAgQZUM+Bh4AvjcKXoSeAp43/GoaPAB4DLJHMr724qBOGdV+L8ghQrgF1GMF5RdAf4QHR8oSb0OPA384GjIPHC9ZGZNbwyzCRGop1u3KOM48AjwmVxozVVxK1J+RZn8JHAUeNcF/y21+P6kd6OOF81o5zqqkpaBF4GvlZ1NyvdcQsKhUaydM3Ge24B3xKeWxLH6sVZuLZEl8LgKXCWEuRP4QgG9ppJww2XWvlNoU8/O6d0dCu57gA+BKyTbpnUCnp12peycuFHPJa30lqHqEix33KoXQlhR9bfh59c5gdrB4twouNu1lAIMpQJuE0LF1Qw6qfPy6lKJpgZQcVP3j1u0UVeBFTK8DhP9j9Yo6w25K238D+Q4jG/7n8zttt3+z+0v55Vuz9CArLAAAAAASUVORK5CYII=);--xn-s5g:url(data:image/png;base64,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)}
.xn-ground{position:absolute;left:0;right:0;width:100%}
.xn-fade{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(var(--xn-ground),var(--xn-ground2) 40%,var(--day-paper))}
.xn-snow i{position:absolute;top:-28px;color:#EEF5FD;will-change:transform;animation:xn-fall var(--d) linear var(--dl) infinite}
.xn-snow i.sd{border-radius:50%;background:currentColor}
.xn-snow i.sf>b{content:"";position:absolute;inset:0;background:currentColor;-webkit-mask:var(--xn-crystal) center/contain no-repeat;mask:var(--xn-crystal) center/contain no-repeat;transform:rotate(var(--r0));animation:xn-turn var(--sp) linear infinite}
.xn-snow i.sf.pl>b{-webkit-mask-image:var(--xn-plate);mask-image:var(--xn-plate)}
.xn-snow i.sf.tb>b{animation:xn-tumble var(--sp) ease-in-out infinite}
@keyframes xn-turn{to{transform:rotate(calc(var(--r0) + var(--rt)))}}
@keyframes xn-tumble{0%,100%{transform:rotate(var(--r0)) scaleX(1)}50%{transform:rotate(var(--r0)) scaleX(.12)}}
:root{--xn-crystal:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-12 -12 24 24'%3E%3Cpath d='M0 0L0 -10.6M0 -4.4L-3.1 -6.9M0 -4.4L3.1 -6.9M0 -7.4L-2.1 -9.3M0 -7.4L2.1 -9.3M0 0L9.18 -5.3M3.81 -2.2L4.43 -6.13M3.81 -2.2L7.53 -0.77M6.41 -3.7L7 -6.47M6.41 -3.7L9.1 -2.83M-0 0L9.18 5.3M3.81 2.2L7.53 0.77M3.81 2.2L4.43 6.13M6.41 3.7L9.1 2.83M6.41 3.7L7 6.47M-0 0L0 10.6M0 4.4L3.1 6.9M0 4.4L-3.1 6.9M0 7.4L2.1 9.3M0 7.4L-2.1 9.3M0 -0L-9.18 5.3M-3.81 2.2L-4.43 6.13M-3.81 2.2L-7.53 0.77M-6.41 3.7L-7 6.47M-6.41 3.7L-9.1 2.83M0 0L-9.18 -5.3M-3.81 -2.2L-7.53 -0.77M-3.81 -2.2L-4.43 -6.13M-6.41 -3.7L-9.1 -2.83M-6.41 -3.7L-7 -6.47' fill='none' stroke='%23000' stroke-width='1.6' stroke-linecap='round'/%3E%3Ccircle r='2.2'/%3E%3C/svg%3E");--xn-plate:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-12 -12 24 24'%3E%3Ccircle r='5.4'/%3E%3Ccircle cx='0' cy='-7.1' r='2.9'/%3E%3Ccircle cx='6.15' cy='-3.55' r='2.9'/%3E%3Ccircle cx='6.15' cy='3.55' r='2.9'/%3E%3Ccircle cx='0' cy='7.1' r='2.9'/%3E%3Ccircle cx='-6.15' cy='3.55' r='2.9'/%3E%3Ccircle cx='-6.15' cy='-3.55' r='2.9'/%3E%3C/svg%3E")}
@keyframes xn-fall{to{transform:translate3d(var(--dx),var(--fall),0)}}
.xn-fw{position:absolute;width:0;height:0}
.xn-fw i,.xn-trail{position:absolute;left:-1.5px;top:-1.5px;width:3px;height:3px;border-radius:50%;background:currentColor;box-shadow:0 0 7px currentColor}
.xn-trail{color:#FFE7A8;width:2px;height:7px;border-radius:2px}
.xn-flash{position:absolute;left:-30px;top:-30px;width:60px;height:60px;border-radius:50%;background:radial-gradient(closest-side,rgba(255,240,200,.55),transparent)}
.xn-pill{display:inline-flex;align-items:center;gap:7px;margin-left:14px;padding:5px 12px;border-radius:99px;border:1px solid rgba(242,196,106,.45);color:#F2C46A;font:500 .82rem/1 var(--font-body);letter-spacing:.02em;white-space:nowrap;font-variant-numeric:tabular-nums;animation:fade .6s var(--ease-out) both}
.xn-pill svg{width:13px;height:13px;fill:currentColor}
.xn-logo-wrap{display:flex;align-items:center}
@media (max-width:760px){.xn-pill{display:none}.xn-band{height:88px}.xn-band.slim{height:60px}.xn-end{height:170px}}
.xn-burst{position:fixed;left:0;top:0;width:0;height:0;z-index:80;pointer-events:none}
.xn-burst i{position:absolute;border-radius:50%;background:#fff;box-shadow:0 0 4px rgba(160,190,230,.9)}
:root{--xn-band:url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%2236%22 viewBox=%220 0 200 36%22%3E%3Cdefs%3E%3ClinearGradient id=%22s%22 x1=%220%22 y1=%220%22 x2=%220%22 y2=%221%22%3E%3Cstop offset=%220%22 stop-color=%22%23F7FBFE%22/%3E%3Cstop offset=%22.55%22 stop-color=%22%23EAF3FB%22/%3E%3Cstop offset=%221%22 stop-color=%22%23CDE1F2%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22i%22 x1=%220%22 y1=%220%22 x2=%221%22 y2=%220%22%3E%3Cstop offset=%220%22 stop-color=%22%23F6FBFF%22 stop-opacity=%22.98%22/%3E%3Cstop offset=%22.45%22 stop-color=%22%23DDEEFA%22 stop-opacity=%22.95%22/%3E%3Cstop offset=%221%22 stop-color=%22%23A9CBEA%22 stop-opacity=%22.92%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d=%22M5.23 11.09C5.23 16.18 7.64 20.27 8.85 23.78C10.66 19.8 12.77 15.59 12.77 11.09Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M7.49 15.09 L8.4 20.52%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M20.5 10.27C20.5 14.03 23 16.79 24.25 19.16C26.12 16.47 28.3 13.63 28.3 10.27Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M22.84 14.27 L23.78 17.61%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M39.65 9.08C39.65 13.72 42.69 17.35 44.25 20.46C46.5 16.93 49.16 13.2 49.16 9.08Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M42.5 13.08 L43.64 17.79%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M60.88 8.01C60.88 14.75 63.84 20.49 65.35 25.41C67.54 19.83 70.13 13.93 70.13 8.01Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M63.66 12.01 L64.76 20.03%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M78.67 10.09C78.67 13.39 81.28 15.7 82.6 17.67C84.54 15.43 86.83 13.06 86.83 10.09Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M81.11 14.09 L82.09 16.71%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M98.32 10.52C98.32 16.54 100.48 21.57 101.54 25.88C103.18 20.99 105.07 15.82 105.07 10.52Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M100.34 14.52 L101.15 21.41%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M120.64 10.93C120.64 15.94 123.14 19.94 124.4 23.37C126.26 19.48 128.45 15.36 128.45 10.93Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M122.98 14.93 L123.92 20.22%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M137.66 8.35C137.66 15.52 140.8 21.7 142.42 26.99C144.73 20.99 147.48 14.64 147.48 8.35Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M140.61 12.35 L141.79 21.05%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M156.11 8.81C156.11 13.94 158.89 18.06 160.3 21.6C162.36 17.59 164.8 13.35 164.8 8.81Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M158.71 12.81 L159.76 18.3%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M171.09 8.08C171.09 12.19 173.32 15.3 174.43 17.97C176.12 14.94 178.08 11.74 178.08 8.08Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M173.18 12.08 L174.02 15.97%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M183.93 10.12C183.93 14.88 186.36 18.63 187.58 21.85C189.4 18.2 191.52 14.34 191.52 10.12Z%22 fill=%22url(%23i)%22/%3E%3Cpath d=%22M186.21 14.12 L187.12 19.02%22 stroke=%22%23fff%22 stroke-opacity=%22.85%22 stroke-width=%221.1%22 stroke-linecap=%22round%22/%3E%3Cpath d=%22M0 0L200 0L200 11.66L199.5 11.63L199 11.6L198.5 11.58L198 11.56L197.5 11.54L197 11.53L196.5 11.52L196 11.52L195.5 11.53L195 11.56L194.5 11.6L194 11.67L193.5 11.77L193 11.89L192.5 12.04L192 12.21L191.5 12.4L191 12.59L190.5 12.78L190 12.95L189.5 13.09L189 13.18L188.5 13.21L188 13.17L187.5 13.06L187 12.88L186.5 12.64L186 12.33L185.5 11.99L185 11.61L184.5 11.22L184 10.84L183.5 10.47L183 10.14L182.5 9.84L182 9.6L181.5 9.42L181 9.3L180.5 9.24L180 9.26L179.5 9.33L179 9.47L178.5 9.65L178 9.87L177.5 10.12L177 10.38L176.5 10.62L176 10.82L175.5 10.97L175 11.06L174.5 11.07L174 11L173.5 10.86L173 10.66L172.5 10.41L172 10.13L171.5 9.85L171 9.57L170.5 9.32L170 9.11L169.5 8.96L169 8.85L168.5 8.81L168 8.82L167.5 8.89L167 9.01L166.5 9.17L166 9.38L165.5 9.62L165 9.88L164.5 10.16L164 10.45L163.5 10.74L163 11.01L162.5 11.25L162 11.46L161.5 11.63L161 11.75L160.5 11.81L160 11.81L159.5 11.76L159 11.65L158.5 11.5L158 11.31L157.5 11.09L157 10.85L156.5 10.6L156 10.36L155.5 10.12L155 9.9L154.5 9.7L154 9.53L153.5 9.39L153 9.28L152.5 9.21L152 9.16L151.5 9.15L151 9.16L150.5 9.21L150 9.28L149.5 9.38L149 9.51L148.5 9.66L148 9.82L147.5 10L147 10.19L146.5 10.39L146 10.58L145.5 10.77L145 10.94L144.5 11.08L144 11.2L143.5 11.29L143 11.34L142.5 11.35L142 11.32L141.5 11.25L141 11.15L140.5 11.02L140 10.87L139.5 10.7L139 10.51L138.5 10.32L138 10.14L137.5 9.96L137 9.8L136.5 9.65L136 9.53L135.5 9.44L135 9.37L134.5 9.33L134 9.32L133.5 9.35L133 9.4L132.5 9.49L132 9.62L131.5 9.79L131 9.99L130.5 10.24L130 10.52L129.5 10.83L129 11.18L128.5 11.55L128 11.94L127.5 12.33L127 12.7L126.5 13.05L126 13.36L125.5 13.62L125 13.82L124.5 13.94L124 14L123.5 13.99L123 13.91L122.5 13.79L122 13.62L121.5 13.42L121 13.21L120.5 13L120 12.79L119.5 12.6L119 12.43L118.5 12.29L118 12.16L117.5 12.07L117 11.99L116.5 11.93L116 11.88L115.5 11.84L115 11.81L114.5 11.78L114 11.75L113.5 11.72L113 11.69L112.5 11.66L112 11.63L111.5 11.59L111 11.56L110.5 11.52L110 11.49L109.5 11.47L109 11.47L108.5 11.48L108 11.52L107.5 11.59L107 11.69L106.5 11.84L106 12.02L105.5 12.24L105 12.48L104.5 12.74L104 12.99L103.5 13.21L103 13.39L102.5 13.5L102 13.54L101.5 13.49L101 13.35L100.5 13.12L100 12.84L99.5 12.5L99 12.14L98.5 11.76L98 11.4L97.5 11.07L97 10.77L96.5 10.52L96 10.31L95.5 10.15L95 10.02L94.5 9.93L94 9.87L93.5 9.83L93 9.82L92.5 9.82L92 9.85L91.5 9.89L91 9.96L90.5 10.05L90 10.16L89.5 10.3L89 10.47L88.5 10.66L88 10.89L87.5 11.13L87 11.4L86.5 11.68L86 11.97L85.5 12.24L85 12.49L84.5 12.72L84 12.89L83.5 13.02L83 13.08L82.5 13.08L82 13.01L81.5 12.88L81 12.7L80.5 12.47L80 12.21L79.5 11.92L79 11.63L78.5 11.34L78 11.05L77.5 10.79L77 10.55L76.5 10.34L76 10.16L75.5 10.01L75 9.9L74.5 9.82L74 9.77L73.5 9.75L73 9.76L72.5 9.8L72 9.86L71.5 9.95L71 10.06L70.5 10.19L70 10.33L69.5 10.48L69 10.62L68.5 10.76L68 10.88L67.5 10.98L67 11.05L66.5 11.08L66 11.07L65.5 11.01L65 10.91L64.5 10.76L64 10.57L63.5 10.35L63 10.09L62.5 9.82L62 9.54L61.5 9.25L61 8.97L60.5 8.7L60 8.45L59.5 8.22L59 8.02L58.5 7.84L58 7.7L57.5 7.59L57 7.5L56.5 7.45L56 7.42L55.5 7.42L55 7.44L54.5 7.49L54 7.57L53.5 7.67L53 7.8L52.5 7.95L52 8.13L51.5 8.34L51 8.58L50.5 8.84L50 9.12L49.5 9.42L49 9.74L48.5 10.06L48 10.39L47.5 10.7L47 11.01L46.5 11.29L46 11.54L45.5 11.76L45 11.93L44.5 12.06L44 12.14L43.5 12.18L43 12.17L42.5 12.12L42 12.04L41.5 11.92L41 11.79L40.5 11.64L40 11.48L39.5 11.32L39 11.17L38.5 11.02L38 10.89L37.5 10.77L37 10.67L36.5 10.59L36 10.52L35.5 10.47L35 10.44L34.5 10.41L34 10.41L33.5 10.42L33 10.45L32.5 10.49L32 10.56L31.5 10.65L31 10.77L30.5 10.91L30 11.09L29.5 11.29L29 11.52L28.5 11.77L28 12.03L27.5 12.3L27 12.55L26.5 12.79L26 12.99L25.5 13.14L25 13.24L24.5 13.27L24 13.23L23.5 13.13L23 12.97L22.5 12.76L22 12.52L21.5 12.24L21 11.96L20.5 11.68L20 11.42L19.5 11.19L19 10.98L18.5 10.82L18 10.7L17.5 10.62L17 10.59L16.5 10.6L16 10.66L15.5 10.77L15 10.93L14.5 11.13L14 11.38L13.5 11.66L13 11.97L12.5 12.31L12 12.66L11.5 12.99L11 13.31L10.5 13.59L10 13.82L9.5 13.99L9 14.09L8.5 14.11L8 14.06L7.5 13.95L7 13.78L6.5 13.58L6 13.35L5.5 13.1L5 12.86L4.5 12.64L4 12.43L3.5 12.25L3 12.1L2.5 11.97L2 11.87L1.5 11.8L1 11.74L0.5 11.69L0 11.66Z%22 fill=%22url(%23s)%22/%3E%3C/svg%3E");--xn-mound:url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22260%22 height=%2216%22 viewBox=%220 0 260 16%22%3E%3Cdefs%3E%3ClinearGradient id=%22m%22 x1=%220%22 y1=%220%22 x2=%220%22 y2=%221%22%3E%3Cstop offset=%220%22 stop-color=%22%23FFFFFF%22/%3E%3Cstop offset=%22.7%22 stop-color=%22%23FAFCFF%22/%3E%3Cstop offset=%221%22 stop-color=%22%23F7FBFE%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d=%22M30 4.9C21 4.3 10 7 0 15.5L0 16 L30 16 Z%22 fill=%22url(%23m)%22/%3E%3Cpath d=%22M30 4.9L34 5.56L38 6.04L42 6.31L46 6.38L50 6.27L54 6.03L58 5.73L62 5.43L66 5.21L70 5.11L74 5.17L78 5.37L82 5.71L86 6.13L90 6.57L94 6.96L98 7.22L102 7.31L106 7.18L110 6.83L114 6.26L118 5.54L122 4.72L126 3.88L130 3.1L134 2.44L138 1.96L142 1.69L146 1.62L150 1.73L154 1.97L158 2.27L162 2.57L166 2.79L170 2.89L174 2.83L178 2.63L182 2.29L186 1.87L190 1.43L194 1.04L198 0.78L202 0.69L206 0.82L210 1.17L214 1.74L218 2.46L222 3.28L226 4.12L230 4.9L230 16 L30 16 Z%22 fill=%22url(%23m)%22/%3E%3Cg transform=%22translate(260 0) scale(-1 1)%22%3E%3Cpath d=%22M30 4.9C21 4.3 10 7 0 15.5L0 16 L30 16 Z%22 fill=%22url(%23m)%22/%3E%3C/g%3E%3Cpath d=%22M30 6L34 6.66L38 7.14L42 7.41L46 7.48L50 7.37L54 7.13L58 6.83L62 6.53L66 6.31L70 6.21L74 6.27L78 6.47L82 6.81L86 7.23L90 7.67L94 8.06L98 8.32L102 8.41L106 8.28L110 7.93L114 7.36L118 6.64L122 5.82L126 4.98L130 4.2L134 3.54L138 3.06L142 2.79L146 2.72L150 2.83L154 3.07L158 3.37L162 3.67L166 3.89L170 3.99L174 3.93L178 3.73L182 3.39L186 2.97L190 2.53L194 2.14L198 1.88L202 1.79L206 1.92L210 2.27L214 2.84L218 3.56L222 4.38L226 5.22L230 6%22 fill=%22none%22 stroke=%22%23fff%22 stroke-width=%221.2%22 stroke-linecap=%22round%22/%3E%3C/svg%3E")}
html.xn-christmas :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.app-card,.feat,.dl-frame,.cta-box,.auth-aside,.dl-after-in){position:relative;isolation:isolate}
html.xn-christmas .app{overflow:clip;overflow-clip-margin:16px}
html.xn-christmas :is(.set-card,.welcome){margin-bottom:24px}
html.xn-christmas .calm-cats{row-gap:24px}
html.xn-christmas :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.app-card,.feat,.dl-frame,.cta-box,.auth-aside,.dl-after-in)::after{content:"";position:absolute;left:-1px;right:-1px;top:-1px;height:36px;z-index:-1;pointer-events:none;border-top-left-radius:inherit;border-top-right-radius:inherit;background:var(--xn-band) 0 0/200px 36px repeat-x}
html.xn-christmas :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.feat,.dl-after-in)::before{content:"";position:absolute;left:22px;right:22px;top:-13px;height:16px;z-index:1;pointer-events:none;border-style:solid;border-width:0 30px;border-image:var(--xn-mound) 0 30 fill / 0 30px / 0 round stretch;filter:drop-shadow(0 -1px 1px rgba(40,70,110,.12))}
html.xn-christmas[data-theme="dark"] :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.app-card,.feat,.dl-frame,.cta-box,.auth-aside,.dl-after-in)::after,html.xn-christmas[data-theme="dark"] :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.feat,.dl-after-in)::before{opacity:.9;filter:none}
@media (prefers-color-scheme: dark){html.xn-christmas:not([data-theme="light"]) :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.app-card,.feat,.dl-frame,.cta-box,.auth-aside,.dl-after-in)::after,html.xn-christmas:not([data-theme="light"]) :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.feat,.dl-after-in)::before{opacity:.9;filter:none}}
html.xn-christmas header.nav::after{content:"";position:absolute;left:0;right:0;top:100%;height:36px;margin-top:-1px;pointer-events:none;background:var(--xn-band) 0 0/200px 36px repeat-x}
html.xn-newyear :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome){position:relative}
html.xn-newyear :is(.app,.dial-card,.set-card,.auth-card,.acct-card,.welcome)::before{content:"";position:absolute;left:24px;right:24px;top:-1px;height:2px;border-radius:2px;z-index:2;pointer-events:none;background:linear-gradient(90deg,transparent,#D9B45A,#FFF1C2,#D9B45A,transparent)}
@media (prefers-reduced-motion:reduce){.xn-aurora,.xn-tw,.xn-snow i{animation:none!important}.xn-snow{display:none}}
@media print{.xn-sky,.xn-scene,.xn-band,.xn-end,.xn-pill{display:none}}`;
  // A seeded random, so the scenery looks the same on every page load.
  const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // The night sky: faint star dust plus four-pointed sparkles with thin rays and a soft glow, a few of them large.
  // Drawn as one SVG (sharp at any size); a sparkle is defined once and reused.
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
  // A pine: three stacked tiers on a short trunk.
  const pineTree = (x, b, h, fill) => {
    const w = h * 0.36, tri = (top, bot, hw) => `M${f(x)} ${f(top)}L${f(x - hw)} ${f(bot)}L${f(x + hw)} ${f(bot)}Z`;
    return `<path d="${tri(b - h, b - h * 0.5, w * 0.55)}${tri(b - h * 0.78, b - h * 0.24, w * 0.8)}${tri(b - h * 0.55, b - h * 0.04, w)}M${f(x - w * .08)} ${f(b - h * .06)}h${f(w * .16)}V${f(b)}h${f(-w * .16)}Z" fill="${fill}"/>`;
  };
  // Pines on snow. Tree sizes follow the space they have, so it reads the same in a band or a full scene.
  function forestSvg(h) {
    const r = seeded(7), W2 = 2400, ground = Math.max(9, Math.round(h * 0.1)), base = h - ground, room = base; let p = "";
    for (let x = -30; x < W2 + 40; x += Math.max(12, room * 0.2)) p += pineTree(x + r() * room * 0.1, base + 2, room * (0.42 + r() * 0.24), "#13213A");
    for (let x = -20; x < W2 + 40; x += Math.max(18, room * 0.3)) p += pineTree(x + r() * room * 0.16, base + 3, room * (0.58 + r() * 0.36), "#0A1322");
    let g = `M0 ${base}`; for (let x = 0; x <= W2; x += 120) g += ` Q${x + 60} ${f(base - 6 - r() * 6)} ${x + 120} ${f(base - 1 - r() * 3)}`;
    p += `<path d="${g} V${h} H0Z" fill="var(--xn-ground)"/>`;
    return p;
  }
  // A city skyline with a few warm, lit windows.
  function citySvg(h) {
    const r = seeded(11), W2 = 2400; let back = "", front = "", win = "";
    for (let x = -10; x < W2;) { const w = 38 + r() * 70, bh = h * (0.4 + r() * 0.5); back += `<rect x="${f(x)}" y="${f(h - bh)}" width="${f(w)}" height="${f(bh)}" fill="#171230"/>`; if (r() < 0.25) back += `<rect x="${f(x + w / 2 - 1)}" y="${f(h - bh - h * 0.12)}" width="2" height="${f(h * 0.12)}" fill="#171230"/>`; x += w + r() * 5; }
    for (let x = -10; x < W2;) {
      const w = 30 + r() * 58, bh = h * (0.22 + r() * 0.42), top = h - bh; front += `<rect x="${f(x)}" y="${f(top)}" width="${f(w)}" height="${f(bh)}" fill="#07060E"/>`;
      for (let wy = top + 6; wy < h - 6; wy += 8) for (let wx = x + 5; wx < x + w - 6; wx += 7) if (r() < 0.16) win += `<rect x="${f(wx)}" y="${f(wy)}" width="3" height="4" fill="${r() < 0.8 ? "#F2C46A" : "#FFE7A8"}" opacity="${(0.45 + r() * 0.5).toFixed(2)}"/>`;
      x += w + r() * 3;
    }
    return back + front + win;
  }
  function groundSvg(look, h) {
    return `<svg class="xn-ground" viewBox="0 0 2400 ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style="height:${h}px">${look === "newyear" ? citySvg(h) : forestSvg(h)}</svg>`;
  }
  function starsHtml(n, topPart, look, avoid, scale = 1, twinkles = 7) {
    const r = seeded(19), gold = look === "newyear", [c, sp] = skyStars(r, n, topPart, gold, scale, avoid);
    let tw = ""; for (let i = 0; i < twinkles; i++) { let x = r() * 100, y = r() * topPart * 0.8; for (let k = 0; k < 8 && inAvoid(avoid, x, y); k++) { x = r() * 100; y = r() * topPart * 0.8; } if (inAvoid(avoid, x, y)) continue; tw += MOBILE ? mStar(x.toFixed(1), y.toFixed(1), 11, (0.9 + r() * 0.8).toFixed(2), (r() * 3).toFixed(1), gold && i % 2) : `<i class="xn-tw" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;animation-delay:-${(r() * 3).toFixed(1)}s;animation-duration:${(0.45 + r()).toFixed(2)}s${gold && i % 2 ? ";--tw:#F2D58A" : ""}"></i>`; }
    return `<svg class="xn-stars" aria-hidden="true">${c}</svg>${sp}${tw}`;
  }
  // Snow like a still winter night: six-armed crystals and rounded flakes in pale ice-white (a few large and near,
  // more small and far) among fine round specks. Crystals turn slowly as they fall; some tumble and show their edge.
  function snowFlakes(n, fall, mult = 1) {
    const r = Math.random, f1 = (v) => v.toFixed(1), fl = typeof fall === "number" ? fall + "px" : fall; let s = "";
    for (let i = 0; i < n; i++) {
      const crystal = r() < 0.42, big = crystal && r() < 0.18;
      const size = (crystal ? (big ? 17 + r() * 10 : 8 + r() * 7) : 1.5 + r() * 2.7) * mult;
      const d = (crystal ? (big ? 8 : 11) : 13) + r() * 9; // nearer flakes fall a little faster
      const st = `left:${f1(r() * 100)}%;width:${f1(size)}px;height:${f1(size)}px;opacity:${(crystal ? 0.72 + r() * 0.28 : 0.45 + r() * 0.5).toFixed(2)};--d:${f1(d)}s;--dl:-${f1(r() * d)}s;--dx:${(r() * 80 - 40).toFixed(0)}px;--fall:${fl}`;
      if (!crystal) { s += `<i class="sd" style="${st}"></i>`; continue; }
      const tumble = r() < 0.3;
      s += `<i class="sf${r() < 0.3 ? " pl" : ""}${tumble ? " tb" : ""}" style="${st};--r0:${(r() * 60).toFixed(0)}deg;--rt:${r() < 0.5 ? "-" : ""}360deg;--sp:${f1(tumble ? 2.4 + r() * 2.6 : 8 + r() * 10)}s"><b></b></i>`;
    }
    return s;
  }
  const snowHtml = (n, fall) => `<div class="xn-snow">${snowFlakes(n, fall)}</div>`;
  // The sky of a scene: an aurora (Christmas) or a warm glow (New Year), stars, and snow for Christmas.
  const skyHtml = (look, stars, topPart, snowN, fall, avoid, scale) => (look === "newyear" ? '<div class="xn-glow"></div>' : '<div class="xn-aurora"></div>') + starsHtml(stars, topPart, look, avoid, scale) + (look === "christmas" && snowN && !reduce.matches ? snowHtml(snowN, fall) : "");

  // ---------- fireworks (New Year) ----------
  const FW = ["#F2C46A", "#FFE7A8", "#C9B8FF", "#FF9CC0", "#9FE3FF", "#FFFFFF"];
  function boom(host, x, y, size) {
    // built off-page, then added in one go: one style pass per burst instead of one per spark
    const box = document.createElement("div"); box.className = "xn-fw"; box.style.left = x + "px"; box.style.top = y + "px";
    const flash = document.createElement("i"); flash.className = "xn-flash"; box.appendChild(flash);
    const n = 22, c1 = FW[Math.floor(Math.random() * FW.length)], c2 = FW[Math.floor(Math.random() * FW.length)], R = size * (0.8 + Math.random() * 0.4), sparks = [];
    for (let i = 0; i < n; i++) { const p = document.createElement("i"); p.style.color = i % 2 ? c1 : c2; box.appendChild(p); sparks.push(p); }
    host.appendChild(box);
    flash.animate([{ transform: "scale(.3)", opacity: 1 }, { transform: "scale(1.6)", opacity: 0 }], { duration: 500, easing: "ease-out", fill: "forwards" });
    sparks.forEach((p, i) => {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, rr = R * (0.65 + Math.random() * 0.4), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr;
      p.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx * 1.1}px,${dy * 1.1 + size * 0.35}px) scale(.5)`, opacity: 0 }], { duration: 1500 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
    });
    setTimeout(() => box.remove(), 2300);
  }
  // Fireworks rise from the ground of a scene and burst in its sky, every few seconds while it's on screen.
  function fireworks(host, o) {
    let timer = 0, seen = true;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(host);
    const one = () => {
      // no new bursts while out of view, hidden, or resting in the background (extras.js)
      if (!seen || document.hidden || document.documentElement.classList.contains("hm-rest") || reduce.matches) return;
      const W = host.clientWidth, H = host.clientHeight, x = W * (0.08 + Math.random() * 0.84), y = H * (o.top + Math.random() * o.span), y0 = H * o.from;
      const t = document.createElement("i"); t.className = "xn-trail"; t.style.left = x + "px"; t.style.top = y0 + "px"; host.appendChild(t);
      const anim = t.animate([{ transform: "translateY(0)", opacity: 0.2 }, { transform: `translateY(${y - y0}px)`, opacity: 1 }], { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.25,.7,.4,1)" });
      anim.onfinish = () => { t.remove(); boom(host, x, y, o.size); };
    };
    const loop = () => { one(); timer = setTimeout(loop, o.every[0] + Math.random() * (o.every[1] - o.every[0])); };
    timer = setTimeout(loop, 500);
    return () => { clearTimeout(timer); io.disconnect(); };
  }

  // ---------- the header pill: Merry Christmas on Dec 25; on Dec 31 a countdown, then Happy New Year ----------
  const STAR = '<svg viewBox="-6 -6 12 12" aria-hidden="true"><path d="M0-5.6L1.4-1.4 5.6 0 1.4 1.4 0 5.6-1.4 1.4-5.6 0-1.4-1.4Z"/></svg>';
  function pillText(look, now = new Date()) {
    const m = now.getMonth(), d = now.getDate();
    if (look === "christmas") return m === 11 && d === 25 ? "Merry Christmas" : null;
    if (look !== "newyear") return null;
    if (m === 0) return `Happy New Year ${now.getFullYear()}`;
    if (m === 11 && d === 31) {
      const next = new Date(now.getFullYear() + 1, 0, 1), s = Math.max(0, Math.floor((next - now) / 1000));
      const p = (v) => String(v).padStart(2, "0");
      return `${now.getFullYear() + 1} in ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    }
    return null;
  }

  const night = {
    look: null, parts: [], stops: [], ro: null, wrap: null, pill: null, pillTimer: 0,
    start(look) {
      if (this.look === look) return;
      this.stop(); this.look = look;
      const html = document.documentElement; html.classList.add("xn-on", "xn-night", "xn-" + look);
      const head = document.querySelector("header.nav");
      // the sky behind the whole page: aurora (Christmas) or a warm glow (New Year), twinkling stars and, for
      // Christmas, falling snow. Fixed to the window, so it is there wherever you scroll, on every page.
      // the signed-in pages (tracker, account, admin) are for working: a quieter sky, with less snow and fewer flickering stars
      const sky = document.createElement("div"); sky.className = "xn-sky" + (QUIET ? " calm" : ""); sky.setAttribute("aria-hidden", "true");
      const area = innerWidth * innerHeight, stars = Math.round(Math.min(320, Math.max(90, area / 6500))), calm = QUIET ? 0.45 : 1;
      const snow = look === "christmas" && !reduce.matches ? `<div class="xn-snow">${snowFlakes(Math.round(Math.min(110, Math.max(36, area / 14000)) * calm), "calc(100vh + 40px)")}</div>` : "";
      sky.innerHTML = (look === "newyear" ? '<div class="xn-glow"></div>' : '<div class="xn-aurora"></div>') + starsHtml(stars, 100, look, null, 1, Math.round(Math.min(26, Math.max(10, innerWidth / 70)) * calm)) + snow;
      document.body.prepend(sky); this.parts.push(sky);
      if (look === "newyear") this.stops.push(fireworks(sky, { from: 0.9, top: 0.08, span: 0.3, size: QUIET ? 60 : 90, every: QUIET ? [5000, 9000] : [2800, 5600] }));
      // every page ends in a small night scene
      const end = document.createElement("div"); end.className = "xn-end" + (QUIET ? " slim" : ""); end.setAttribute("aria-hidden", "true");
      const eh = QUIET ? 150 : 230, egh = QUIET ? 56 : 90;
      end.innerHTML = groundSvg(look, egh).replace('style="', 'style="bottom:0;');
      document.body.appendChild(end); this.parts.push(end);
      if (look === "newyear") this.stops.push(fireworks(end, { from: 0.9, top: 0.32, span: 0.25, size: QUIET ? 34 : 54, every: [2400, 5200] }));
      // the header pill
      // Made for every night look and shown only on its days, so a page left open (the tracker, say) still
      // greets at midnight. Not a live region: a countdown that changes every second must not be read aloud
      // every second.
      if (head) {
        const logo = head.querySelector(".logo");
        if (logo) {
          this.wrap = document.createElement("span"); this.wrap.className = "xn-logo-wrap"; logo.before(this.wrap); this.wrap.appendChild(logo);
          this.pill = document.createElement("span"); this.pill.className = "xn-pill"; this.pill.hidden = true;
          this.wrap.appendChild(this.pill);
          let last = "";
          const tick = () => { const t = pillText(look); if (t === null) { this.pill.hidden = true; last = ""; return; } this.pill.hidden = false; if (t !== last) { last = t; this.pill.innerHTML = STAR + t; } };
          tick(); this.pillTimer = setInterval(tick, look === "newyear" ? 1000 : 60000);
        }
      }
      document.addEventListener("click", burst, true);
    },
    stop() {
      if (!this.look) return;
      document.documentElement.classList.remove("xn-on", "xn-night", "xn-christmas", "xn-newyear");
      if (this.ro) { this.ro.disconnect(); this.ro = null; }
      this.stops.forEach((fn) => fn()); this.stops = [];
      this.parts.forEach((el) => el.remove()); this.parts = [];
      clearInterval(this.pillTimer); this.pillTimer = 0;
      if (this.pill) { this.pill.remove(); this.pill = null; }
      if (this.wrap) { this.wrap.replaceWith(...this.wrap.childNodes); this.wrap = null; }
      document.removeEventListener("click", burst, true);
      this.look = null;
    }
  };
  // Clicking the logo: a flurry of snow (Christmas) or a small firework (New Year) from it.
  function burst(e) {
    const logo = e.target.closest && e.target.closest(".logo");
    if (!logo || reduce.matches || !night.look) return;
    const r = logo.getBoundingClientRect(), box = document.createElement("div"); box.className = "xn-burst"; box.setAttribute("aria-hidden", "true");
    document.body.appendChild(box); setTimeout(() => box.remove(), 3000);
    if (night.look === "newyear") { boom(box, r.left + 15, r.top + r.height / 2, 70); return; }
    box.style.left = r.left + r.width * 0.25 + "px"; box.style.top = r.top + r.height * 0.6 + "px";
    for (let i = 0; i < 34; i++) {
      const fl = document.createElement("i"), sz = 2 + Math.random() * 4; fl.style.width = fl.style.height = sz + "px"; box.appendChild(fl);
      const dx = (Math.random() - 0.3) * 260, up = -20 - Math.random() * 50, dy = 140 + Math.random() * 220, t = 1400 + Math.random() * 1300;
      fl.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${dx * 0.4}px,${up}px)`, opacity: 1, offset: 0.25 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 0 }], { duration: t, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards" });
    }
  }

  // ---------- every other look: a whole scene from scenes.js ----------
  // Winter, spring, summer, autumn, Valentine's Day, St Patrick's Day, Easter, the 4th of July, Halloween and
  // Thanksgiving: a day sky in light mode (a dusk or night one in dark mode; Halloween and the 4th are always
  // night), things moving in it, scenery at the end of the page and a decoration along the top of each card.
  // The drawing lives in scenes.js (shared with the desktop app), loaded only when one of these looks is on.
  const SCENES = ["winter", "spring", "summer", "autumn", "valentines", "stpatricks", "easter", "july4", "halloween", "thanksgiving"];
  let scenesLoad = null;
  const loadScenes = () => scenesLoad || (scenesLoad = new Promise((ok, fail) => {
    if (window.HMScenes) return ok();
    const sc = document.createElement("script"); sc.src = "/scenes.js"; sc.async = true; sc.onload = ok; sc.onerror = () => { scenesLoad = null; fail(); }; document.head.appendChild(sc);
  }));
  const darkMQ = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : darkMQ.matches; };
  const CARDS = ".app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.app-card,.feat,.dl-frame,.cta-box,.auth-aside,.dl-after-in";
  const TOPPED = ".app,.dial-card,.set-card,.auth-card,.acct-card,.welcome,.calm-cats li,.feat,.dl-after-in";
  const sceneCss = `html.xn-on .app{overflow:clip;overflow-clip-margin:28px}html.xn-on :is(.set-card,.welcome){margin-bottom:24px}html.xn-on .calm-cats{row-gap:28px}`;
  const scene = {
    look: null, dark: null, parts: [], stops: [], style: null, wrap: null, pill: null, pillTimer: 0, watch: null,
    start(look) {
      const S = window.HMScenes, dark = isDark();
      if (!S || (this.look === look && this.dark === dark)) return;
      this.stop(); this.look = look; this.dark = dark;
      const html = document.documentElement, tone = S.toneOf(look, dark), reduced = reduce.matches;
      // the signed-in pages are for working: fewer moving things there
      const s = S.sky(look, dark, { width: innerWidth, height: innerHeight, calm: QUIET ? 0.45 : 1, reduce: reduced, noRays: QUIET, fall: "calc(100vh + 40px)" });
      html.classList.add("xn-on", "xn-" + tone, "xn-" + look);
      html.style.setProperty("--xn-sky1", s.sky[0]); html.style.setProperty("--xn-sky2", s.sky[1]); html.style.setProperty("--xn-sky3", s.sky[2]); html.style.setProperty("--xn-accent", S.accent(look));
      this.style = document.createElement("style"); this.style.textContent = S.CSS + s.css + S.cardCss(look, dark, { iso: CARDS, band: [[CARDS, "::after"]], top: [[TOPPED, "::before"]] }) + sceneCss;
      document.head.appendChild(this.style);
      const sky = document.createElement("div"); sky.className = "xn-sky sc-sky" + (QUIET ? " calm" : ""); sky.setAttribute("aria-hidden", "true");
      sky.style.background = s.bg; sky.innerHTML = s.html;
      document.body.prepend(sky); this.parts.push(sky);
      if (s.fireworks) this.stops.push(S.fireworks(sky, { from: 0.9, top: 0.08, span: 0.3, size: QUIET ? 60 : 90, every: QUIET ? [5000, 9000] : [2800, 5600] }, s.fireworks, reduce));
      // the page ends in a small scene
      const end = document.createElement("div"); end.className = "xn-end" + (QUIET ? " slim" : ""); end.setAttribute("aria-hidden", "true");
      end.innerHTML = S.ground(look, dark, QUIET ? 96 : 160, { reduce: reduced });
      document.body.appendChild(end); this.parts.push(end);
      if (s.fireworks) this.stops.push(S.fireworks(end, { from: 0.9, top: 0.2, span: 0.25, size: QUIET ? 34 : 54, every: [2600, 5400] }, s.fireworks, reduce));
      // the greeting next to the logo on the day itself
      const logo = document.querySelector("header.nav .logo");
      if (logo) {
        this.wrap = document.createElement("span"); this.wrap.className = "xn-logo-wrap"; logo.before(this.wrap); this.wrap.appendChild(logo);
        this.pill = document.createElement("span"); this.pill.className = "xn-pill"; this.pill.hidden = true; this.wrap.appendChild(this.pill);
        let last = "";
        const tick = () => { const t = S.pill(look); if (!t) { this.pill.hidden = true; last = ""; return; } this.pill.hidden = false; if (t.text !== last) { last = t.text; this.pill.innerHTML = t.icon + t.text; } };
        tick(); this.pillTimer = setInterval(tick, 60000);
      }
      document.addEventListener("click", sceneBurst, true);
      // follow the light/dark switch: the scene has a day and a night version
      const again = () => { if (this.look && isDark() !== this.dark) { const k = this.look; this.stop(); this.start(k); } };
      this.watch = new MutationObserver(again); this.watch.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
      darkMQ.addEventListener && darkMQ.addEventListener("change", again); this.unwatch = () => darkMQ.removeEventListener && darkMQ.removeEventListener("change", again);
    },
    stop() {
      if (!this.look) return;
      const html = document.documentElement;
      html.classList.remove("xn-on", "xn-day", "xn-night", "xn-" + this.look);
      ["--xn-sky1", "--xn-sky2", "--xn-sky3", "--xn-accent"].forEach((v) => html.style.removeProperty(v));
      this.stops.forEach((fn) => fn()); this.stops = [];
      this.parts.forEach((el) => el.remove()); this.parts = [];
      if (this.style) { this.style.remove(); this.style = null; }
      clearInterval(this.pillTimer); this.pillTimer = 0;
      if (this.pill) { this.pill.remove(); this.pill = null; }
      if (this.wrap) { this.wrap.replaceWith(...this.wrap.childNodes); this.wrap = null; }
      if (this.watch) { this.watch.disconnect(); this.watch = null; }
      if (this.unwatch) { this.unwatch(); this.unwatch = null; }
      document.removeEventListener("click", sceneBurst, true);
      this.look = null; this.dark = null;
    }
  };
  // Clicking the logo: a little burst of the scene's leaves, petals, hearts or snow.
  function sceneBurst(e) {
    const logo = e.target.closest && e.target.closest(".logo");
    if (!logo || reduce.matches || !scene.look) return;
    const r = logo.getBoundingClientRect(), box = document.createElement("div"); box.className = "xn-burst"; box.setAttribute("aria-hidden", "true");
    document.body.appendChild(box); setTimeout(() => box.remove(), 3000);
    window.HMScenes.burst(scene.look, scene.dark, r.left + r.width * 0.25, r.top + r.height * 0.6, box);
  }

  // ---------- put it on the page ----------
  let style = null, garland = null, sky = null, current = null;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function mount() {
    garland = document.createElement("div"); garland.className = "season-garland"; garland.setAttribute("aria-hidden", "true");
    const head = document.querySelector("header.nav");
    (head || document.body).appendChild(garland);
  }
  function svgFor(k) {
    return `<svg xmlns="${NS}" aria-hidden="true" focusable="false"><defs><pattern id="g-${k}" width="${W}" height="${H}" patternUnits="userSpaceOnUse">${GARLANDS[k]()}</pattern></defs><rect width="100%" height="${H}" fill="url(#g-${k})"/></svg>`;
  }
  function set(k) {
    if (k && !GARLANDS[k]) k = null;
    const NIGHT = k === "christmas" || k === "newyear", SCENE = SCENES.includes(k);
    if (k === current && (!k || SCENE || (!!sky === !reduce.matches))) return;
    current = k;
    if (!style) { style = document.createElement("style"); style.textContent = css + skyCss + nightCss; document.head.appendChild(style); }
    if (sky) { sky.stop(); sky = null; }
    if (garland && (NIGHT || SCENE)) { garland.remove(); garland = null; }
    if (NIGHT) { scene.stop(); night.start(k); if (!reduce.matches && k !== "christmas") sky = new Sky(k); return; }
    night.stop();
    if (SCENE) { loadScenes().then(() => { if (current === k) scene.start(k); }, () => {}); return; }
    scene.stop();
    if (!k) { if (garland) { garland.remove(); garland = null; } return; }
    if (!garland) mount();
    garland.innerHTML = svgFor(k);
    requestAnimationFrame(() => garland && garland.classList.add("in"));
    if (!reduce.matches) sky = new Sky(k);
  }
  reduce.addEventListener && reduce.addEventListener("change", () => { const k = current; current = null; night.stop(); scene.stop(); set(k); });
  window.hourmarkDecor = { set, svgFor, GARLANDS, W, H, css };
})();
