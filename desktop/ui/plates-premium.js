/* Hourmark premium rank plates. Live for the owner only (premium features are the owner's alone until subscriptions open).
   Ten original live plates for a future subscriber tier: five for the game
   ladder and five for the study ladder (see ranks.js). They show the member's rank, e.g. "Ember II";
   "HQ. No.1" belongs to the owner's own plate only and never appears here. They share the
   live plate's build (a bar with a fading left edge, a slanted cap with a curl, an emblem on the left,
   a glint, drifting lights and twinkles) but each has its own material, palette and emblem.
   No animals or insects are drawn. Game emblems: a lotus, a snow crystal, a crown in flame, a crescent
   moon, a rune ring. Study emblems: a paper lantern, an open book, an hourglass, an astrolabe, a laurel wreath.
   Performance rules as the live plate: every moving part is its own element and animates only transform
   and opacity; nothing animates inside an SVG; no animated pseudo-elements.
   Use: HMPlates.html({ style, title, division, label, height, key }), e.g. HMPlates.html({ style: "ember", title: "Ember", division: "II" }) */
(function (root) {
  "use strict";
  // Diamond Nova's flowing violet silk: our own texture (made in code, seamless left to right), not a copied image.
  const SILK = root.HMPlateSilk || (root.location && root.location.protocol === "file:" ? "plate-silk.webp" : "/plate-silk.webp");
  const FONT = root.HMPlateFont || (root.location && root.location.protocol === "file:" ? "fonts/hm-plate.woff2" : "/fonts/hm-plate.woff2");
  const f2 = (n) => Math.round(n * 100) / 100;
  const poly = (ps) => "M" + ps.map((p) => f2(p[0]) + " " + f2(p[1])).join("L") + "Z";
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const pt = (cx, cy, r, deg) => { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };

  // ---------- sparkles (shared shapes; their glow colour comes from the theme) ----------
  const needle = (a, len, w, c) => `<path transform="rotate(${a})" d="M0 ${-len}Q${w} 0 0 ${len}Q${-w} 0 0 ${-len}Z" fill="${c || "#fff"}"/>`;
  const core = (r, halo) => `<circle r="${r * 2.4}" fill="${halo}" opacity=".35"/><circle r="${r}" fill="#fff"/>`;
  const starX = (halo) => `<svg viewBox="-12 -12 24 24" aria-hidden="true">${core(1.4, halo)}${needle(45, 11, 1.3)}${needle(-45, 11, 1.3)}</svg>`;
  const starPlus = (halo) => `<svg viewBox="-12 -12 24 24" aria-hidden="true">${core(1.5, halo)}${needle(0, 11.5, 1.4)}${needle(90, 9, 1.3)}</svg>`;
  const starBig = (halo) => `<svg viewBox="-12 -12 24 24" aria-hidden="true">${core(1.6, halo)}<path transform="rotate(38)" d="M0 -8.5Q1.4 0 0 12.5Q-1.4 0 0 -8.5Z" fill="#fff"/>${needle(-52, 10.5, 1.25)}</svg>`;

  // ---------- the bar and cap, coloured per theme ----------
  function barArt(t) {
    const g = t.bar; // [top, upper, lower, bottom]
    let facets = ""; const cuts = [0, 9, 17, 28, 36, 47, 55, 66, 74, 85, 93, 103];
    for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1]; facets += `<path d="M${a} 4.8L${b} 4.8L${a - 3} 30.6Z" fill="#fff" opacity="${i % 2 ? ".09" : ".05"}"/><path d="M${b} 4.8L${b - 3} 30.6L${a - 3} 30.6Z" fill="${t.shade}" opacity="${i % 2 ? ".08" : ".13"}"/>`; }
    const grad = (id) => `<linearGradient id="${id}" x1="0" y1="3" x2="0" y2="33" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${g[0]}"/><stop offset=".28" stop-color="${g[1]}"/><stop offset=".6" stop-color="${g[2]}"/><stop offset="1" stop-color="${g[3]}"/></linearGradient>`;
    const mid = `<svg class="hmq-midbg" viewBox="0 3 100 30" preserveAspectRatio="none" aria-hidden="true"><defs>${grad("hmqmf")}
<radialGradient id="hmqmh" cx=".3" cy=".45" r=".55"><stop offset="0" stop-color="${t.sheen}" stop-opacity=".42"/><stop offset="1" stop-color="${t.sheen}" stop-opacity="0"/></radialGradient></defs>
<rect x="0" y="3" width="100" height="30" fill="url(#hmqmf)"/>${facets}<rect x="0" y="3" width="100" height="30" fill="url(#hmqmh)"/><rect x="0" y="4.6" width="100" height="9" fill="#fff" opacity=".08"/>
<path d="M0 3H100M0 33H100" stroke="${t.edge}" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="M0 4.4H100" stroke="${t.top}" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="M0 31.4H100" stroke="${t.low}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
    const cap = `<svg viewBox="0 0 36 36" aria-hidden="true"><defs>${grad("hmqcf")}</defs>
<path d="M-2 3H33.4C34.7 3 35.3 4 34.9 5.2L28.6 31.2C28.2 32.4 27.2 33 25.8 33H-2Z" fill="url(#hmqcf)"/>
<path d="M4 4.8H13L1 30.6Z" fill="#fff" opacity=".09"/><path d="M13 4.8 10 30.6H1Z" fill="${t.shade}" opacity=".08"/><path d="M13 4.8H24L10 30.6Z" fill="#fff" opacity=".05"/><path d="M24 4.8 21 30.6H10Z" fill="${t.shade}" opacity=".13"/><path d="M-2 4.6H34V13.6H-2Z" fill="#fff" opacity=".08"/>
<path d="M-2 3H33.4C34.7 3 35.3 4 34.9 5.2L28.6 31.2C28.2 32.4 27.2 33 25.8 33H-2" fill="none" stroke="${t.edge}" stroke-width="1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
<path d="M-2 4.4H32.6C33.4 4.4 33.7 5 33.5 5.6L27.6 29.8" fill="none" stroke="${t.top}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
<path d="M-2 31.4H21.5C25 31.4 27 29.4 26.8 26.6 26.6 23.6 23.6 22.4 21.7 23.9 20.1 25.2 21 27.7 23 27.3" fill="none" stroke="${t.low}" stroke-width="1.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M31.6 10.6C28.6 10.4 26.6 12.9 27.7 15.2 28.6 17 30.9 16.7 31 14.9" fill="none" stroke="${t.curl}" stroke-width="1.1" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M13 28.5C17 28 19.3 26.4 20.3 24" fill="none" stroke="${t.curl}" stroke-width=".8" stroke-linecap="round" opacity=".65" vector-effect="non-scaling-stroke"/>
<circle cx="22.4" cy="25.4" r="1.2" fill="${t.dot}"/></svg>`;
    return { mid, cap };
  }

  // ---------- emblems (drawn on a 120 x 90 grid; each layer is its own element) ----------
  const svg = (body, vb) => `<svg viewBox="${vb || "0 0 120 90"}" aria-hidden="true">${body}</svg>`;

  // Ember Sovereign: a gold crown set with a ruby, a two-layer flame burning behind it
  const FLAME_BACK = "M60 66C43 66 33 56 35 43 36 35 41 30 43 22 46 30 48 34 51 35 50 25 54 14 60 3 63 14 70 22 69 33 72 31 74 27 75 21 80 29 85 38 84 47 83 58 74 66 60 66Z";
  const FLAME_FRONT = "M60 64C51 64 45 58 46 50 47 44 51 41 52 35 54 40 56 43 58 43 57 36 60 29 63 22 66 31 69 38 70 45 72 43 73 40 73 36 77 42 78 48 77 53 76 60 69 64 60 64Z";
  const CROWN = "M37 71 32 40 43 54 47 33 54 50 60 25 66 50 73 33 77 54 88 40 83 71Z";
  const crownArt = () => {
    const tips = [[32, 40], [47, 33], [60, 25], [73, 33], [88, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#FFF4CC" stroke="#6A3608" stroke-width=".6"/>`).join("");
    return `<defs><linearGradient id="hmqcg" x1="0" y1="25" x2="0" y2="72" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFF3C0"/><stop offset=".45" stop-color="#F4BC45"/><stop offset="1" stop-color="#B26A16"/></linearGradient>
<linearGradient id="hmqrb" x1="0" y1="42" x2="0" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FF8A9A"/><stop offset="1" stop-color="#A80F2A"/></linearGradient></defs>
<path d="${CROWN}" fill="url(#hmqcg)"/><path d="M60 25 66 50 73 33 77 54 88 40 83 71H60Z" fill="#7A3A06" opacity=".22"/><path d="M47 33 54 50 60 25V50L54 56Z" fill="#fff" opacity=".22"/>
<path d="${CROWN}" fill="none" stroke="#5A2A06" stroke-width="1" stroke-linejoin="round"/>
<rect x="35" y="62" width="50" height="10" rx="2" fill="#D9932A" stroke="#5A2A06" stroke-width="1"/><rect x="36" y="63.2" width="48" height="2.4" rx="1" fill="#FFE6A0" opacity=".8"/>
<path d="M60 41 65 49 60 58 55 49Z" fill="url(#hmqrb)" stroke="#4A0410" stroke-width=".8"/><path d="M60 41 65 49H55Z" fill="#FFC4CC" opacity=".55"/>
<path d="M60 63.5 63 67 60 70.5 57 67Z" fill="#E8243A" stroke="#4A0410" stroke-width=".6"/><circle cx="46" cy="67" r="2" fill="#FF5A3A" stroke="#4A0410" stroke-width=".5"/><circle cx="74" cy="67" r="2" fill="#FF5A3A" stroke="#4A0410" stroke-width=".5"/>${tips}`;
  };
  const flame = (d, id, a, b, c) => `<defs><linearGradient id="${id}" x1="0" y1="66" x2="0" y2="3" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}" stop-opacity=".85"/></linearGradient></defs><path d="${d}" fill="url(#${id})"/>`;

  // Frostbound Crest: a six-armed snow crystal turning slowly round a faceted ice hexagon
  const snowArt = () => {
    let arms = "";
    for (let k = 0; k < 6; k++) {
      const a = k * 60, c = [60, 45], tip = pt(60, 45, 38, a);
      const br = (r, len) => { const b = pt(60, 45, r, a); return [pt(b[0], b[1], len, a - 50), pt(b[0], b[1], len, a + 50)].map((e) => `M${f2(b[0])} ${f2(b[1])}L${f2(e[0])} ${f2(e[1])}`).join(""); };
      arms += `M${c[0]} ${c[1]}L${f2(tip[0])} ${f2(tip[1])}` + br(17, 9) + br(27, 7) + br(34, 4);
    }
    const tips = [0, 60, 120, 180, 240, 300].map((a) => { const p = pt(60, 45, 39.5, a); return `<circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="1.8" fill="#fff"/>`; }).join("");
    return `<path d="${arms}" fill="none" stroke="#2F6FC0" stroke-width="4.2" stroke-linecap="round" opacity=".55"/><path d="${arms}" fill="none" stroke="#EEFAFF" stroke-width="1.8" stroke-linecap="round"/>${tips}`;
  };
  const hexArt = () => {
    let s = ""; const C = [60, 45];
    for (let k = 0; k < 6; k++) {
      const a = pt(60, 45, 15, k * 60), b = pt(60, 45, 15, k * 60 + 60);
      const lit = [.95, .75, .45, .3, .5, .8][k];
      s += `<path d="${poly([C, a, b])}" fill="${["#E9F8FF", "#B9E6FF", "#7DBBF0", "#4D86D2", "#8CC8F5", "#CDEEFF"][k]}" opacity="${lit > .4 ? 1 : .95}"/>`;
    }
    const hex = poly([0, 60, 120, 180, 240, 300].map((a) => pt(60, 45, 15, a)));
    const inner = poly([0, 60, 120, 180, 240, 300].map((a) => pt(60, 45, 7, a + 30)));
    return `${s}<path d="${inner}" fill="#fff" opacity=".5"/><path d="${hex}" fill="none" stroke="#123E86" stroke-width="1"/><path d="${hex}" fill="none" stroke="#fff" stroke-width=".5" opacity=".6"/>`;
  };

  // Starfall Crescent: a gold crescent moon with a small orbiting star on a tilted ring
  const moonArt = () => `<defs><linearGradient id="hmqmg" x1="0" y1="18" x2="0" y2="72" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFF6D2"/><stop offset=".5" stop-color="#F2C860"/><stop offset="1" stop-color="#B4801E"/></linearGradient>
<mask id="hmqmm" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="90"><rect width="120" height="90" fill="#fff"/><circle cx="71" cy="38" r="21" fill="#000"/></mask></defs>
<g mask="url(#hmqmm)"><circle cx="58" cy="45" r="26" fill="url(#hmqmg)"/><circle cx="46" cy="52" r="3.2" fill="#C9962E" opacity=".55"/><circle cx="41" cy="40" r="2" fill="#C9962E" opacity=".5"/><circle cx="52" cy="63" r="2.2" fill="#C9962E" opacity=".45"/>
<path d="M34 34C38 26 46 21 54 20" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".75"/><circle cx="58" cy="45" r="26" fill="none" stroke="#6A4508" stroke-width="1"/></g>
<path d="M78 30 80 36.5 86.5 38.5 80 40.5 78 47 76 40.5 69.5 38.5 76 36.5Z" fill="#FFF6D2" stroke="#8A5A0E" stroke-width=".5"/>`;
  const orbitArt = () => `<circle cx="50" cy="50" r="44" fill="none" stroke="#F3D488" stroke-width="1.2" opacity=".75"/><circle cx="50" cy="50" r="44" fill="none" stroke="#fff" stroke-width=".5" opacity=".5"/><circle cx="94" cy="50" r="4.5" fill="#FFF8E0"/><circle cx="94" cy="50" r="8" fill="#FFE9A8" opacity=".35"/>`;

  // Verdant Bloom: a jade lotus, back petals breathing, a gold heart glowing
  const petal = (x, y, len, w, rot, fill, id) => {
    const d = `M0 0C${w} ${-len * .35} ${w * .6} ${-len * .8} 0 ${-len}C${-w * .6} ${-len * .8} ${-w} ${-len * .35} 0 0Z`;
    const half = `M0 0C${w} ${-len * .35} ${w * .6} ${-len * .8} 0 ${-len}Z`;
    return `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="${d}" fill="${fill}"/><path d="${half}" fill="#06281F" opacity=".16"/><path d="M0 -2V${-len + 4}" stroke="#fff" stroke-width=".6" opacity=".45"/><path d="${d}" fill="none" stroke="#0B3A2C" stroke-width=".8" stroke-linejoin="round"/></g>`;
  };
  const lotusGrad = `<defs><linearGradient id="hmqpa" x1="0" y1="0" x2="0" y2="-40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#19885F"/><stop offset=".6" stop-color="#6FD9A8"/><stop offset="1" stop-color="#FFE3F1"/></linearGradient>
<linearGradient id="hmqpb" x1="0" y1="0" x2="0" y2="-40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0F5E44"/><stop offset=".7" stop-color="#3FB585"/><stop offset="1" stop-color="#C8F7DF"/></linearGradient></defs>`;
  const lotusBack = () => lotusGrad + petal(60, 64, 36, 11, -58, "url(#hmqpb)") + petal(60, 64, 36, 11, 58, "url(#hmqpb)") + petal(60, 64, 40, 11, -30, "url(#hmqpb)") + petal(60, 64, 40, 11, 30, "url(#hmqpb)");
  const lotusFront = () => lotusGrad
    + `<path d="M24 70C36 62 50 64 60 70 70 64 84 62 96 70 84 76 70 76 60 72 50 76 36 76 24 70Z" fill="#0F6A4C" stroke="#0B3A2C" stroke-width=".8"/><path d="M28 70C40 66 50 67 58 70" fill="none" stroke="#9FF0C8" stroke-width=".7" opacity=".7"/>`
    + petal(60, 66, 34, 10, -14, "url(#hmqpa)") + petal(60, 66, 34, 10, 14, "url(#hmqpa)") + petal(60, 66, 44, 12, 0, "url(#hmqpa)")
    + `<circle cx="60" cy="62" r="3" fill="#FFD66A" stroke="#7A5208" stroke-width=".6"/><circle cx="55" cy="63" r="1.6" fill="#FFE59A"/><circle cx="65" cy="63" r="1.6" fill="#FFE59A"/>`;

  // Abyssal Sigil: a rune ring turning one way, a cut square the other, a dark gem with a glowing core
  const runeRing = () => {
    let marks = "";
    for (let k = 0; k < 12; k++) {
      const a = k * 30 + 15, p = pt(60, 45, 33.5, a), q = pt(60, 45, 31.5, a), r = pt(60, 45, 35.5, a);
      if (k % 3 === 0) marks += `<circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="1.5" fill="#F3B6FF"/>`;
      else if (k % 3 === 1) marks += `<path d="M${f2(q[0])} ${f2(q[1])}L${f2(r[0])} ${f2(r[1])}" stroke="#F3B6FF" stroke-width="1.3" stroke-linecap="round"/>`;
      else { const l = pt(60, 45, 33.5, a - 3), m = pt(60, 45, 33.5, a + 3); marks += `<path d="${poly([r, l, m])}" fill="#E68CFF"/>`; }
    }
    return `<circle cx="60" cy="45" r="37" fill="none" stroke="#B85CFF" stroke-width="1.4"/><circle cx="60" cy="45" r="30" fill="none" stroke="#B85CFF" stroke-width=".8" opacity=".8"/><circle cx="60" cy="45" r="37" fill="none" stroke="#FFD8FF" stroke-width=".5" opacity=".6" stroke-dasharray="14 9"/>${marks}`;
  };
  const sigilSquare = () => { const sq = poly([0, 90, 180, 270].map((a) => pt(60, 45, 26, a))); const sq2 = poly([45, 135, 225, 315].map((a) => pt(60, 45, 20, a))); return `<path d="${sq}" fill="none" stroke="#D77BFF" stroke-width="1.1" opacity=".9"/><path d="${sq2}" fill="none" stroke="#D77BFF" stroke-width=".7" opacity=".6"/>`; };
  const voidGem = () => `<defs><linearGradient id="hmqvg" x1="0" y1="27" x2="0" y2="63" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5A2280"/><stop offset=".5" stop-color="#2A0A44"/><stop offset="1" stop-color="#12041E"/></linearGradient></defs>
<path d="M60 27 70 36V54L60 63 50 54V36Z" fill="url(#hmqvg)" stroke="#0A0212" stroke-width="1"/><path d="M60 27 70 36 60 41 50 36Z" fill="#C77DFF" opacity=".55"/><path d="M50 36 60 41V63L50 54Z" fill="#000" opacity=".25"/><path d="M60 41 70 36V54L60 63Z" fill="#8A3CC0" opacity=".35"/>
<path d="M60 27 70 36V54L60 63 50 54V36Z" fill="none" stroke="#F0B8FF" stroke-width=".6" opacity=".8"/>`;


  // ---------- study emblems ----------
  // Lanternlight: a paper lantern that sways from its cord, its light breathing inside
  const LANTERN = "M60 19C41 19 36 33 36 46 36 59 41 73 60 73 79 73 84 59 84 46 84 33 79 19 60 19Z";
  const lanternArt = () => {
    const ribs = [-16, -8, 0, 8, 16].map((k) => `M${f2(60 + k * .5)} 19.5Q${f2(60 + k * 1.3)} 46 ${f2(60 + k * .5)} 72.5`).join("");
    return `<defs><radialGradient id="hmqlg" cx=".5" cy=".48" r=".6"><stop offset="0" stop-color="#FFF6D2"/><stop offset=".45" stop-color="#FFC25A"/><stop offset="1" stop-color="#D9541C"/></radialGradient></defs>
<path d="M60 0V15" stroke="#3A2210" stroke-width="1.2"/><rect x="49" y="13.5" width="22" height="6" rx="1.6" fill="#5A2E12" stroke="#2A1206" stroke-width=".8"/><path d="M50.5 15.2H69.5" stroke="#FFCF7A" stroke-width=".7" opacity=".8"/>
<path d="${LANTERN}" fill="url(#hmqlg)"/><path d="${ribs}" fill="none" stroke="#A8441A" stroke-width=".9" opacity=".55"/><path d="M42 34C44 27 50 23 56 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
<path d="${LANTERN}" fill="none" stroke="#6A2A0C" stroke-width="1"/>
<rect x="51" y="72.5" width="18" height="5.5" rx="1.6" fill="#5A2E12" stroke="#2A1206" stroke-width=".8"/><path d="M60 78V83" stroke="#B02A1A" stroke-width="1.2"/><path d="M56.5 83H63.5L62.4 89H57.6Z" fill="#D8362A" stroke="#6A0E08" stroke-width=".6"/>`;
  };
  // Inkbound Tome: an open book whose page turns, its light rising
  const PAGE_R = "M60 36C70 29 86 28 98 33L97 69C86 65 70 66 60 72Z";
  const PAGE_L = "M60 36C50 29 34 28 22 33L23 69C34 65 50 66 60 72Z";
  const pageLines = (left) => [0, 1, 2, 3, 4, 5].map((i) => { const y = 39 + i * 5, a = left ? 27 : 65, b = left ? 55 : 93; return `M${a} ${y + (left ? 0 : 1)}Q${(a + b) / 2} ${y - 3} ${b} ${y + (left ? 1 : 0)}`; }).join("");
  const tomeArt = () => `<defs><linearGradient id="hmqpg" x1="0" y1="30" x2="0" y2="72" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFBEA"/><stop offset="1" stop-color="#E8D4A4"/></linearGradient></defs>
<path d="M16 34 60 41 104 34 102 72 60 79 18 72Z" fill="#0F5458" stroke="#052A2C" stroke-width="1"/><path d="M18 71.5 60 78.3 102 71.5" fill="none" stroke="#E2B252" stroke-width="1.1"/><path d="M16.6 36 23 37M103.4 36 97 37" stroke="#E2B252" stroke-width="1.4"/>
<path d="${PAGE_L}" fill="url(#hmqpg)" stroke="#6A5428" stroke-width=".8"/><path d="${PAGE_R}" fill="url(#hmqpg)" stroke="#6A5428" stroke-width=".8"/>
<path d="${pageLines(true)}${pageLines(false)}" fill="none" stroke="#8A7448" stroke-width=".7" opacity=".55"/><path d="M60 36V72" stroke="#6A5428" stroke-width="1"/>
<path d="M63 72V86L66 83 69 86V70.6" fill="#C8302A" stroke="#5A0C08" stroke-width=".6"/>`;
  const turningPage = () => `<path d="${PAGE_R}" fill="#FFF8E2" stroke="#6A5428" stroke-width=".8"/><path d="${pageLines(false)}" fill="none" stroke="#8A7448" stroke-width=".7" opacity=".45"/>`;
  // Sands of Focus: an hourglass that runs, then turns over
  const GLASS = "M46 14C46 30 56 38 58.6 45 56 52 46 60 46 76H74C74 60 64 52 61.4 45 64 38 74 30 74 14Z";
  const hourglassFrame = () => `<path d="${GLASS}" fill="#E4F6FF" opacity=".22"/><path d="${GLASS}" fill="none" stroke="#FFFFFF" stroke-width=".9" opacity=".75"/><path d="M50 18C50 28 55 34 57 38" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>
<defs><linearGradient id="hmqwd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7A4420"/><stop offset=".5" stop-color="#C98A4A"/><stop offset="1" stop-color="#6A3818"/></linearGradient></defs>
<rect x="40.5" y="13" width="3.2" height="64" rx="1" fill="url(#hmqwd)" stroke="#3A1C08" stroke-width=".6"/><rect x="76.3" y="13" width="3.2" height="64" rx="1" fill="url(#hmqwd)" stroke="#3A1C08" stroke-width=".6"/>
<rect x="36" y="7.5" width="48" height="6.5" rx="2" fill="#E2B252" stroke="#5A3A08" stroke-width=".9"/><rect x="36" y="76" width="48" height="6.5" rx="2" fill="#E2B252" stroke="#5A3A08" stroke-width=".9"/><path d="M37.5 9.2H82.5M37.5 77.7H82.5" stroke="#FFF0B8" stroke-width=".8" opacity=".8"/>`;
  const SAND = `<defs><linearGradient id="hmqsd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE3A0"/><stop offset="1" stop-color="#E0A040"/></linearGradient></defs>`;
  const sandTop = () => `${SAND}<path d="M49.4 27C51.4 34 57 40 59.3 45H60.7C63 40 68.6 34 70.6 27Z" fill="url(#hmqsd)"/>`;
  const sandLow = () => `${SAND}<path d="M47.2 75.6C49.5 67 55.5 62.4 60 60.6 64.5 62.4 70.5 67 72.8 75.6Z" fill="url(#hmqsd)"/>`;
  const sandStream = () => `<rect x="59.45" y="45" width="1.1" height="30" fill="#F2C46A"/>`;
  // Sage's Astrolabe: a brass astrolabe whose star map and rule turn opposite ways
  const astroBase = () => {
    let ticks = ""; for (let k = 0; k < 24; k++) { const a = k * 15, p = pt(60, 48, 33.5, a), q = pt(60, 48, k % 2 ? 30.5 : 29, a); ticks += `M${f2(p[0])} ${f2(p[1])}L${f2(q[0])} ${f2(q[1])}`; }
    return `<defs><radialGradient id="hmqad" cx=".45" cy=".4" r=".65"><stop offset="0" stop-color="#1F5560"/><stop offset="1" stop-color="#0A242C"/></radialGradient><linearGradient id="hmqab" x1="0" y1="10" x2="0" y2="84" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFE7A0"/><stop offset=".5" stop-color="#D9A441"/><stop offset="1" stop-color="#94641A"/></linearGradient></defs>
<circle cx="60" cy="9" r="4.6" fill="none" stroke="url(#hmqab)" stroke-width="2"/><path d="M55 14.5H65L63 17H57Z" fill="url(#hmqab)" stroke="#4A3008" stroke-width=".6"/>
<circle cx="60" cy="48" r="34" fill="url(#hmqad)"/><circle cx="60" cy="48" r="34" fill="none" stroke="url(#hmqab)" stroke-width="3.4"/><circle cx="60" cy="48" r="35.8" fill="none" stroke="#4A3008" stroke-width=".7"/>
<path d="${ticks}" stroke="#E8C06A" stroke-width=".8"/><circle cx="60" cy="48" r="28" fill="none" stroke="#E8C06A" stroke-width=".5" opacity=".6"/>`;
  };
  const astroRete = () => {
    const stars = [[0, 22], [80, 18], [150, 24], [215, 16], [290, 21]].map(([a, r]) => { const p = pt(60, 48, r, a), b = pt(60, 48, r - 4, a); return `<path d="M${f2(b[0])} ${f2(b[1])}L${f2(p[0])} ${f2(p[1])}" stroke="#F2CA7A" stroke-width=".9"/><circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="1.5" fill="#FFF4D0"/>`; }).join("");
    return `<circle cx="60" cy="48" r="22" fill="none" stroke="#E8B45A" stroke-width="1.3"/><circle cx="60" cy="42" r="13" fill="none" stroke="#E8B45A" stroke-width="1"/><path d="M38 48H82M60 26V70" stroke="#E8B45A" stroke-width=".6" opacity=".6"/>${stars}`;
  };
  const astroRule = () => `<path d="M60 18 62 46H58ZM60 78 62 50H58Z" fill="#FFE29A" stroke="#5A3A08" stroke-width=".6"/><circle cx="60" cy="48" r="3.2" fill="#FFE7A0" stroke="#5A3A08" stroke-width=".7"/><circle cx="60" cy="48" r="1" fill="#5A3A08"/>`;
  // Luminary's Laurel: a gold laurel wreath round a radiant star, its rays turning
  const laurelArt = () => {
    const leaf = "M0 0C3.2 -3 3.4 -8.6 0 -12C-3.4 -8.6 -3.2 -3 0 0Z";
    let leaves = "", stems = "";
    for (const side of [-1, 1]) {
      const pts = []; for (let a = 195; a <= 330; a += 9) pts.push(a);
      const P = (a) => { const p = pt(60, 46, 30, a); return side < 0 ? p : [120 - p[0], p[1]]; };
      stems += "M" + pts.map((a) => P(a).map(f2).join(" ")).join("L");
      pts.forEach((a, i) => {
        const p = P(a), tan = side < 0 ? a + 90 : -(a + 90);
        const tilt = (i % 2 ? 38 : -38);
        leaves += `<path transform="translate(${f2(p[0])} ${f2(p[1])}) rotate(${f2(tan - 180 + tilt)}) scale(${f2(.75 + i / pts.length * .35)})" d="${leaf}" fill="url(#hmqlv)" stroke="#5A3A08" stroke-width=".6"/>`;
      });
    }
    return `<defs><linearGradient id="hmqlv" x1="0" y1="-12" x2="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFF0B0"/><stop offset="1" stop-color="#C98A1E"/></linearGradient></defs>
<path d="${stems}" fill="none" stroke="#8A5A10" stroke-width="1.2"/>${leaves}
<path d="M54 78C57 75 63 75 66 78L63 84 60 80 57 84Z" fill="#C8302A" stroke="#5A0C08" stroke-width=".6"/>`;
  };
  const laurelStar = () => { const ps = []; for (let k = 0; k < 16; k++) ps.push(pt(60, 46, k % 2 ? 5.5 : (k % 4 ? 11 : 16), k * 22.5)); return `<defs><radialGradient id="hmqls" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#FFE7A0"/><stop offset="1" stop-color="#E8B040"/></radialGradient></defs><path d="${poly(ps)}" fill="url(#hmqls)" stroke="#7A5208" stroke-width=".7" stroke-linejoin="round"/>`; };
  const laurelRays = () => { let s = ""; for (let k = 0; k < 12; k++) { const a = k * 30, p = pt(60, 46, 27, a), l = pt(60, 46, 9, a - 5), r = pt(60, 46, 9, a + 5); s += `<path d="${poly([l, p, r])}" fill="#FFF2C0" opacity="${k % 2 ? .35 : .6}"/>`; } return s; };


  // ---------- owner-only: Diamond Nova (from the owner's own sketch) ----------
  // A big spiky star cut like a diamond, a zigzag of light across its middle, a dark diamond bar ending in three
  // curved prongs, and small four-point stars above and below the bar that fade out and come back.
  const NOVA_C = [56, 47];
  const NOVA_PTS = (() => { const outer = [[8, 47], [76, 40], [142, 36], [212, 47], [290, 50]], ps = [];
    outer.forEach(([a, r], i) => { const nx = outer[(i + 1) % outer.length][0] + (i === outer.length - 1 ? 360 : 0); ps.push(pt(NOVA_C[0], NOVA_C[1], r, a)); ps.push(pt(NOVA_C[0], NOVA_C[1], 9.5 + (i % 2) * 2, (a + nx) / 2)); });
    return ps; })();
  const NOVA_STAR = poly(NOVA_PTS);
  const novaArt = () => {
    const C = NOVA_C, n = NOVA_PTS.length; let facets = "";
    const LIGHT = ["#FFFFFF", "#F2FBFF", "#FFFFFF", "#F6F0FF", "#FFFFFF"], DARK = ["#9DB6FF", "#B49BFF", "#8FD8FF", "#C7A3FF", "#A6C4FF"];
    for (let i = 0; i < n; i += 2) {
      const o = NOVA_PTS[i], inL = NOVA_PTS[(i - 1 + n) % n], inR = NOVA_PTS[i + 1], k = i / 2;
      facets += `<path d="${poly([C, inL, o])}" fill="${LIGHT[k]}"/><path d="${poly([C, o, inR])}" fill="${DARK[k]}"/>`;
      const m = lerp(C, o, .55); facets += `<path d="M${f2(C[0])} ${f2(C[1])}L${f2(o[0])} ${f2(o[1])}" stroke="#fff" stroke-width=".7" opacity=".8"/><circle cx="${f2(m[0])}" cy="${f2(m[1])}" r=".9" fill="#fff"/>`;
    }
    return `<defs><radialGradient id="hmqnv" cx=".5" cy=".52" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#E6F4FF" stop-opacity=".3"/><stop offset="1" stop-color="#7A6CFF" stop-opacity="0"/></radialGradient></defs>
${facets}<path d="${NOVA_STAR}" fill="url(#hmqnv)"/>
<path d="${NOVA_STAR}" fill="none" stroke="#1E2266" stroke-width="1.2" stroke-linejoin="round"/><path d="${NOVA_STAR}" fill="none" stroke="#fff" stroke-width=".5" stroke-linejoin="round" opacity=".7"/>
<path d="M41 52 45.5 44.5 49 51.5 53 42.5 57 51 61.5 43.5 66 50.5 70 45" fill="none" stroke="#1E2266" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="M41 52 45.5 44.5 49 51.5 53 42.5 57 51 61.5 43.5 66 50.5 70 45" fill="none" stroke="#7FE8FF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M41 52 45.5 44.5 49 51.5 53 42.5 57 51 61.5 43.5 66 50.5 70 45" fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  // the right end: the bar's slanted end with three curved prongs sweeping up and out
  const NOVA_CAP = (t) => `<svg viewBox="0 0 36 36" aria-hidden="true"><defs><linearGradient id="hmqncf" x1="0" y1="3" x2="0" y2="33" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${t.bar[0]}"/><stop offset=".28" stop-color="${t.bar[1]}"/><stop offset=".6" stop-color="${t.bar[2]}"/><stop offset="1" stop-color="${t.bar[3]}"/></linearGradient>
</defs>
<path d="M-2 3H27C28.6 3 29.3 4.2 28.8 5.6L23.4 31C23 32.3 22 33 20.6 33H-2Z" fill="url(#hmqncf)"/>
<path d="M4 4.8H13L1 30.6Z" fill="#fff" opacity=".1"/><path d="M13 4.8H22L9 30.6Z" fill="#fff" opacity=".05"/><path d="M-2 4.6H28V13.6H-2Z" fill="#fff" opacity=".08"/>
<path d="M-2 3H27C28.6 3 29.3 4.2 28.8 5.6L23.4 31C23 32.3 22 33 20.6 33H-2" fill="none" stroke="${t.edge}" stroke-width="1" vector-effect="non-scaling-stroke"/>
<path d="M-2 4.4H26.6C27.4 4.4 27.7 5 27.5 5.6L22.4 29.8" fill="none" stroke="${t.top}" stroke-width="1" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M-2 31.4H20" fill="none" stroke="${t.low}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
</svg><svg class="hmq-prongs" viewBox="0 0 36 36" aria-hidden="true"><defs><linearGradient id="hmqnpr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C9D8FF"/><stop offset=".55" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E9DCFF"/></linearGradient></defs><path d="M25.5 9C31 7.5 36.5 4 40.5 -2.5 39.6 5.5 34.5 11.2 27.2 13.6Z" fill="url(#hmqnpr)" stroke="#1E2266" stroke-width=".6"/>
<path d="M27 16.8C33 16.6 38.8 14.6 44.5 10.5 41.6 17.6 35.4 21 26.4 21.4Z" fill="url(#hmqnpr)" stroke="#1E2266" stroke-width=".6"/>
<path d="M25.4 24.6C30.6 25.4 35.8 24.8 40.6 22.6 37.6 28.4 32 30.6 24.4 29.4Z" fill="url(#hmqnpr)" stroke="#1E2266" stroke-width=".6"/>
<path d="M28 11.4C32 9.6 35.6 6.6 38.4 2.2M29 18.8C33.6 18.2 37.8 16.4 41.6 13.4M27 27C31 27.2 34.6 26.4 37.8 24.6" fill="none" stroke="#fff" stroke-width=".7" stroke-linecap="round" opacity=".9"/></svg>`;

  // ---------- the themes: five for games, five for study ----------
  const T = {
    ember: { ladder: "games", title: "Ember", name: "Ember Sovereign", spoken: "Ember Sovereign",
      bar: ["#C2452C", "#962A22", "#741C1C", "#4C0F12"], sheen: "#FFB890", shade: "#2A0508", edge: "#2A0608", top: "#FFDE94", low: "#FF9440", curl: "#FFC86E", dot: "#FFF3CC",
      vars: "--tg1:rgba(255,236,200,.95);--tg2:rgba(255,150,70,.75);--tsh:rgba(70,10,6,.9);--sp1:rgba(120,40,0,.9);--sp2:rgba(255,150,60,.7);--em:rgba(255,110,30,.85);--cg:rgba(255,210,150,.6);--glA:rgba(255,220,150,.3);--glB:rgba(255,140,90,.3);--pk:#FFC46A;--pk2:rgba(255,120,40,.85)",
      halo: "#FFE2B0", parts: "rise",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(255,150,60,.9)"></span>`
        + `<span class="hmq-l hmq-flick" style="--d:2s">${svg(flame(FLAME_BACK, "hmqfa", "#E5301C", "#FF8A2A", "#FFD77A"))}</span>`
        + `<span class="hmq-l hmq-flick2" style="--d:1.5s">${svg(flame(FLAME_FRONT, "hmqfb", "#FF7A1E", "#FFC24A", "#FFF4C8"))}</span>`
        + `<span class="hmq-l">${svg(crownArt())}</span>`
        + `<span class="hmq-l hmq-sweepbox" style="--m:${mask(CROWN)}"><i></i></span>` },
    frost: { ladder: "games", title: "Frostbound", name: "Frostbound Crest", spoken: "Frostbound Crest",
      bar: ["#6FA3E2", "#4A7BC8", "#355FAC", "#203E84"], sheen: "#D4F2FF", shade: "#0A1C44", edge: "#0E2350", top: "#F4FDFF", low: "#8FE6FF", curl: "#C4F4FF", dot: "#FFFFFF",
      vars: "--tg1:rgba(235,250,255,.95);--tg2:rgba(120,200,255,.75);--tsh:rgba(8,26,70,.9);--sp1:rgba(20,70,150,.9);--sp2:rgba(140,215,255,.7);--em:rgba(110,190,255,.85);--cg:rgba(220,245,255,.6);--glA:rgba(190,240,255,.32);--glB:rgba(220,230,255,.3);--pk:#FFFFFF;--pk2:rgba(140,215,255,.9)",
      halo: "#DDF4FF", parts: "fall",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(160,225,255,.9)"></span>`
        + `<span class="hmq-l hmq-spin" style="--d:28s;transform-origin:50% 50%">${svg(snowArt())}</span>`
        + `<span class="hmq-l hmq-rspin" style="--d:18s;transform-origin:50% 50%">${svg(hexArt())}</span>`
        + `<span class="hmq-core" style="--gc:rgba(255,255,255,.95)"></span>` },
    crescent: { ladder: "games", title: "Starfall", name: "Starfall Crescent", spoken: "Starfall Crescent",
      bar: ["#454A9C", "#30337E", "#232563", "#151646"], sheen: "#A9B2FF", shade: "#06061E", edge: "#0A0A2A", top: "#FFE6A8", low: "#E9B95E", curl: "#F5D284", dot: "#FFF6D8",
      vars: "--tg1:rgba(255,246,220,.95);--tg2:rgba(170,175,255,.75);--tsh:rgba(8,8,40,.9);--sp1:rgba(40,40,120,.9);--sp2:rgba(255,220,140,.7);--em:rgba(255,205,110,.75);--cg:rgba(255,240,200,.6);--glA:rgba(255,230,170,.3);--glB:rgba(170,180,255,.32);--pk:#FFF4D0;--pk2:rgba(255,215,130,.9)",
      halo: "#FFF0C8", parts: "twinkle",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(255,215,130,.8)"></span>`
        + `<span class="hmq-orbit"><span class="hmq-spin" style="--d:9s">${svg(orbitArt(), "0 0 100 100")}</span></span>`
        + `<span class="hmq-l">${svg(moonArt())}</span>`
        + `<span class="hmq-l hmq-sweepbox" style="--m:${maskBody('<mask id="m"><rect width="120" height="90" fill="#fff"/><circle cx="71" cy="38" r="21"/></mask><circle cx="58" cy="45" r="26" mask="url(#m)"/>')}"><i></i></span>` },
    bloom: { ladder: "games", title: "Verdant", name: "Verdant Bloom", spoken: "Verdant Bloom",
      bar: ["#35AA84", "#21876A", "#186E58", "#0E4C3E"], sheen: "#BFFFE4", shade: "#04261C", edge: "#06281F", top: "#EBFFDC", low: "#86E8AE", curl: "#FFE08A", dot: "#FFF6D0",
      vars: "--tg1:rgba(236,255,244,.95);--tg2:rgba(120,230,170,.75);--tsh:rgba(4,40,28,.9);--sp1:rgba(10,80,50,.9);--sp2:rgba(150,255,200,.65);--em:rgba(90,220,160,.8);--cg:rgba(220,255,235,.6);--glA:rgba(200,255,225,.3);--glB:rgba(255,215,235,.3);--pk:#FFE6F2;--pk2:rgba(255,180,215,.8)",
      halo: "#E4FFF0", parts: "drift",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(140,240,190,.85)"></span>`
        + `<span class="hmq-l hmq-breathe" style="--d:3.4s;transform-origin:50% 72%">${svg(lotusBack())}</span>`
        + `<span class="hmq-l">${svg(lotusFront())}</span>`
        + `<span class="hmq-core" style="--gc:rgba(255,230,140,.95);top:56%"></span>` },
    sigil: { ladder: "games", title: "Abyssal", name: "Abyssal Sigil", spoken: "Abyssal Sigil",
      bar: ["#4A1C66", "#33104A", "#240B38", "#140620"], sheen: "#E58BFF", shade: "#000000", edge: "#05010A", top: "#FFC2F6", low: "#D654FF", curl: "#F294FF", dot: "#FFE6FF",
      vars: "--tg1:rgba(255,230,255,.95);--tg2:rgba(220,90,255,.8);--tsh:rgba(10,0,20,.95);--sp1:rgba(70,0,100,.9);--sp2:rgba(230,120,255,.7);--em:rgba(200,80,255,.85);--cg:rgba(255,200,255,.55);--glA:rgba(240,160,255,.32);--glB:rgba(160,120,255,.3);--pk:#F7C8FF;--pk2:rgba(210,80,255,.9)",
      halo: "#FAD6FF", parts: "wisp",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(200,80,255,.85)"></span>`
        + `<span class="hmq-l hmq-spin" style="--d:30s;transform-origin:50% 50%">${svg(runeRing())}</span>`
        + `<span class="hmq-l hmq-rspin" style="--d:16s;transform-origin:50% 50%">${svg(sigilSquare())}</span>`
        + `<span class="hmq-l">${svg(voidGem())}</span>`
        + `<span class="hmq-core" style="--gc:rgba(255,120,240,.95)"></span>` },
    lantern: { ladder: "study", title: "Apprentice", name: "Lanternlight", spoken: "Lanternlight",
      bar: ["#6A6F92", "#4B5076", "#363A5C", "#212440"], sheen: "#FFD9A0", shade: "#0C0E22", edge: "#0E0F24", top: "#FFE2A8", low: "#FFAA4A", curl: "#FFC779", dot: "#FFF2D6",
      vars: "--tg1:rgba(255,240,215,.95);--tg2:rgba(255,170,80,.7);--tsh:rgba(14,14,40,.9);--sp1:rgba(60,40,10,.9);--sp2:rgba(255,190,100,.7);--em:rgba(255,160,60,.8);--cg:rgba(255,225,170,.6);--glA:rgba(255,225,170,.3);--glB:rgba(200,190,255,.3);--pk:#FFD27A;--pk2:rgba(255,150,40,.85)",
      halo: "#FFE8C0", parts: "rise",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(255,170,70,.85)"></span>`
        + `<span class="hmq-l hmq-sway" style="--d:3.6s">${svg(lanternArt())}<span class="hmq-core" style="--gc:rgba(255,230,160,.95);top:36%"></span></span>` },
    tome: { ladder: "study", title: "Scholar", name: "Inkbound Tome", spoken: "Inkbound Tome",
      bar: ["#2F9A98", "#1E7A7C", "#155F63", "#0B3D42"], sheen: "#B8FFF6", shade: "#03262A", edge: "#04282C", top: "#E6FFF8", low: "#FFD27A", curl: "#FFD27A", dot: "#FFF4D0",
      vars: "--tg1:rgba(230,255,250,.95);--tg2:rgba(110,230,220,.75);--tsh:rgba(2,36,40,.9);--sp1:rgba(10,70,70,.9);--sp2:rgba(140,255,240,.65);--em:rgba(110,230,220,.75);--cg:rgba(220,255,250,.6);--glA:rgba(200,255,245,.3);--glB:rgba(255,225,160,.3);--pk:#E6FFFB;--pk2:rgba(110,230,220,.9)",
      halo: "#E0FFFA", parts: "rise",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(120,240,225,.8)"></span>`
        + `<span class="hmq-l">${svg(tomeArt())}</span>`
        + `<span class="hmq-l hmq-page" style="--d:6s">${svg(turningPage())}</span>`
        + `<span class="hmq-core" style="--gc:rgba(170,255,240,.7);top:34%;width:14%;height:16%;left:43%"></span>` },
    hourglass: { ladder: "study", title: "Adept", name: "Sands of Focus", spoken: "Sands of Focus",
      bar: ["#C27646", "#9A5430", "#7A3E22", "#4E2312"], sheen: "#FFD3A6", shade: "#2A0E04", edge: "#2A1006", top: "#FFE8B4", low: "#F2B85A", curl: "#FFD98A", dot: "#FFF4D6",
      vars: "--tg1:rgba(255,240,210,.95);--tg2:rgba(255,180,90,.7);--tsh:rgba(50,18,4,.9);--sp1:rgba(80,40,0,.9);--sp2:rgba(255,200,110,.7);--em:rgba(255,190,100,.75);--cg:rgba(255,225,170,.6);--glA:rgba(255,230,170,.3);--glB:rgba(255,190,140,.3);--pk:#FFE2A0;--pk2:rgba(240,170,70,.85)",
      halo: "#FFEBC4", parts: "fall",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(255,200,110,.75)"></span>`
        + `<span class="hmq-l hmq-hg" style="--d:8s"><span class="hmq-l hmq-st" style="--d:8s">${svg(sandTop())}</span><span class="hmq-l hmq-sb" style="--d:8s">${svg(sandLow())}</span><span class="hmq-l hmq-ss" style="--d:8s">${svg(sandStream())}</span>${svg(hourglassFrame())}</span>` },
    astrolabe: { ladder: "study", title: "Sage", name: "Sage's Astrolabe", spoken: "Sage's Astrolabe",
      bar: ["#8E3557", "#6E2443", "#551A33", "#33091E"], sheen: "#FFB8D2", shade: "#1A0010", edge: "#1C0412", top: "#FFE3B0", low: "#E2AE4E", curl: "#F2CA7A", dot: "#FFF3D6",
      vars: "--tg1:rgba(255,240,230,.95);--tg2:rgba(255,190,140,.7);--tsh:rgba(40,0,18,.9);--sp1:rgba(80,30,0,.9);--sp2:rgba(255,210,130,.7);--em:rgba(240,190,110,.7);--cg:rgba(255,225,190,.6);--glA:rgba(255,225,180,.3);--glB:rgba(255,170,210,.3);--pk:#FFE7B8;--pk2:rgba(255,200,120,.85)",
      halo: "#FFEFD0", parts: "twinkle",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(230,190,110,.7)"></span>`
        + `<span class="hmq-l">${svg(astroBase())}</span>`
        + `<span class="hmq-l hmq-spin" style="--d:26s;transform-origin:50% 53.33%">${svg(astroRete())}</span>`
        + `<span class="hmq-l hmq-rspin" style="--d:14s;transform-origin:50% 53.33%">${svg(astroRule())}</span>` },
    laurel: { ladder: "study", title: "Luminary", name: "Luminary's Laurel", spoken: "Luminary's Laurel",
      bar: ["#D9A440", "#B07C22", "#8A5C16", "#58390A"], sheen: "#FFF6C8", shade: "#2E1C02", edge: "#3A2404", top: "#FFF8DA", low: "#FFE9A0", curl: "#FFF6D6", dot: "#FFFFFF",
      vars: "--tg1:rgba(255,250,225,.95);--tg2:rgba(255,215,120,.75);--tsh:rgba(60,34,0,.95);--sp1:rgba(90,55,0,.9);--sp2:rgba(255,220,120,.75);--em:rgba(255,215,110,.85);--cg:rgba(255,245,200,.6);--glA:rgba(255,245,200,.35);--glB:rgba(255,220,150,.3);--pk:#FFF6D0;--pk2:rgba(255,210,100,.9)",
      halo: "#FFF4CC", parts: "rise",
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(255,225,130,.9)"></span>`
        + `<span class="hmq-l hmq-spin" style="--d:18s;transform-origin:50% 51.1%">${svg(laurelRays())}</span>`
        + `<span class="hmq-l">${svg(laurelArt())}</span>`
        + `<span class="hmq-l">${svg(laurelStar())}</span>`
        + `<span class="hmq-core" style="--gc:rgba(255,240,180,.95);top:40%"></span>` },
    nova: { ladder: "owner", title: "HQ.", division: "No.1", name: "Diamond Nova", spoken: "Diamond Nova",
      bar: ["#454A9A", "#2D3075", "#1F2058", "#11123A"], sheen: "#DCE6FF", shade: "#05061A", edge: "#05061A", top: "#FFFFFF", low: "#A9EEFF", curl: "#FFFFFF", dot: "#FFFFFF",
      vars: "--tg1:rgba(240,248,255,.95);--tg2:rgba(170,200,255,.8);--tsh:rgba(6,6,30,.95);--sp1:rgba(30,30,110,.9);--sp2:rgba(190,220,255,.8);--em:rgba(200,225,255,.9);--cg:rgba(235,240,255,.65);--glA:rgba(150,240,255,.38);--glB:rgba(255,170,240,.34);--pk:#FFFFFF;--pk2:rgba(180,210,255,.9)",
      halo: "#EEF4FF", parts: "twinkle", noSparkles: true, silk: true, capArt: (t) => NOVA_CAP(t),
      // the small stars from the sketch: three above the bar, three below, each fading out and back on its own beat
      stars: [[1.95, -.24, .36, 3.2, 0], [2.75, -.34, .44, 3.8, 1.3], [3.55, -.22, .38, 3.4, 2.4], [2.25, 1.32, .36, 3.6, .7], [3.05, 1.4, .3, 3, 1.9], [3.85, 1.3, .34, 3.9, 2.9]],
      emblem: () => `<span class="hmq-glow" style="--gc:rgba(200,225,255,.95);left:16%;top:2%;width:64%;height:96%"></span>`
        + `<span class="hmq-l hmq-breathe" style="--d:3.2s;transform-origin:46.7% 52%">${svg(novaArt())}<span class="hmq-l hmq-dsilk" style="--m:${mask(NOVA_STAR)}"><i></i></span><span class="hmq-l hmq-sweepbox" style="--m:${mask(NOVA_STAR)}"><i></i></span></span>`
        + `<span class="hmq-core" style="--gc:rgba(220,240,255,.95);left:38%;top:40%;width:18%;height:24%"></span>` },
  };
  function maskBody(b) { return `url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">${b}</svg>`)}&quot;)`; }
  function mask(d) { return maskBody(`<path d="${d}"/>`); }

  const CSS = `
@font-face{font-family:"HM Plate";src:url("${FONT}") format("woff2");font-weight:900;font-style:normal;font-display:fallback}
.hmq.hmq{--h:22px;position:relative;display:inline-block;height:calc(var(--h) * 1.62);vertical-align:middle;isolation:isolate;user-select:none;-webkit-user-select:none;line-height:1;font-size:calc(var(--h) * .6);color:#fff;text-align:left;white-space:nowrap}
.hmq.hmq,.hmq.hmq *{box-sizing:border-box;margin:0;padding:0;border:0;text-transform:none;font-style:normal;text-decoration:none;letter-spacing:normal}
.hmq.hmq span,.hmq.hmq i{display:block}
.hmq.hmq .hmq-bar{position:relative;display:flex;align-items:stretch;height:var(--h);margin-top:calc(var(--h) * .31);margin-left:calc(var(--h) * 1.05)}
.hmq.hmq .hmq-mid{position:relative;padding:0 calc(var(--h) * .1) 0 calc(var(--h) * .84)}
.hmq.hmq .hmq-midbg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;-webkit-mask:linear-gradient(90deg,transparent,#000 calc(var(--h) * .7));mask:linear-gradient(90deg,transparent,#000 calc(var(--h) * .7))}
.hmq.hmq .hmq-fx{position:absolute;z-index:1;left:0;right:0;top:calc(var(--h) * .07);bottom:calc(var(--h) * .09);overflow:hidden;clip-path:polygon(0 0,calc(100% - var(--h) * .05) 0,calc(100% - var(--h) * .26) 100%,0 100%)}
.hmq.hmq .hmq-tx{position:relative;z-index:2;display:flex;align-items:center;height:100%;font-family:"HM Plate","Nunito","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif;font-weight:900;font-size:calc(var(--h) * .6);letter-spacing:.03em;color:#fff;
  text-shadow:0 0 1px #fff,0 0 calc(var(--h) * .12) var(--tg1),0 0 calc(var(--h) * .3) var(--tg2),0 1px 1px var(--tsh);padding-top:calc(var(--h) * .03)}
.hmq.hmq .hmq-tx b{display:inline-block;width:.24em}
.hmq.hmq .hmq-cap{position:relative;flex:none;width:calc(var(--h) * 1.2);height:calc(var(--h) * 1.2);margin-top:calc(var(--h) * -.1);margin-left:calc(var(--h) * -.4)}
.hmq.hmq .hmq-cap svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;-webkit-mask:linear-gradient(90deg,transparent,#000 calc(var(--h) * .38));mask:linear-gradient(90deg,transparent,#000 calc(var(--h) * .38))}
.hmq.hmq .hmq-capglow{position:absolute;right:8%;top:18%;width:85%;height:70%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,255,255,.85),var(--cg) 45%,transparent);opacity:0;animation:hmq-capglow 5s ease-in-out calc(var(--ph,0s) + 1s) infinite}
@keyframes hmq-capglow{0%,30%{opacity:0}55%{opacity:.75}100%{opacity:0}}
.hmq.hmq .hmq-glint{position:absolute;top:-10%;bottom:-10%;left:0;width:30%;transform:translateX(-120%) skewX(-20deg);animation:hmq-glint 5s cubic-bezier(.45,.05,.35,1) var(--ph,0s) infinite;
  background:linear-gradient(90deg,rgba(255,255,255,0),var(--glA) 34%,rgba(255,255,255,.85) 48%,rgba(255,255,255,.9) 52%,var(--glB) 66%,rgba(255,255,255,0))}
@keyframes hmq-glint{0%{transform:translateX(-120%) skewX(-20deg)}55%,100%{transform:translateX(420%) skewX(-20deg)}}
.hmq.hmq .hmq-line{position:absolute;left:0;height:1px;width:46%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);opacity:0;animation:hmq-line var(--d) linear var(--dl) infinite}
@keyframes hmq-line{0%{opacity:0;transform:translateX(160%)}20%{opacity:.9}80%{opacity:.6}100%{opacity:0;transform:translateX(-40%)}}
.hmq.hmq .hmq-em{position:absolute;z-index:4;left:calc(var(--h) * -.2);top:calc(var(--h) * -.04);width:calc(var(--h) * 2.08);height:calc(var(--h) * 1.66);filter:drop-shadow(0 0 calc(var(--h) * .1) var(--em))}
.hmq.hmq .hmq-em svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hmq.hmq .hmq-l{position:absolute;inset:0}
.hmq.hmq .hmq-spin{animation:hmq-spin var(--d) linear infinite}
.hmq.hmq .hmq-rspin{animation:hmq-spin var(--d) linear infinite reverse}
@keyframes hmq-spin{to{transform:rotate(360deg)}}
.hmq.hmq .hmq-flick{transform-origin:50% 72%;animation:hmq-flick var(--d) ease-in-out infinite alternate}
.hmq.hmq .hmq-flick2{transform-origin:50% 70%;animation:hmq-flick2 var(--d) ease-in-out infinite alternate}
@keyframes hmq-flick{0%{transform:scale(1,1) skewX(0)}35%{transform:scale(.98,1.04) skewX(1.2deg)}70%{transform:scale(1.02,.97) skewX(-1deg)}100%{transform:scale(.99,1.03) skewX(.6deg)}}
@keyframes hmq-flick2{0%{transform:scale(1,1) skewX(0)}40%{transform:scale(1.02,.95) skewX(-1.8deg)}100%{transform:scale(.97,1.06) skewX(1.5deg)}}
.hmq.hmq .hmq-breathe{animation:hmq-breathe var(--d) ease-in-out infinite alternate}
@keyframes hmq-breathe{from{transform:scale(.94)}to{transform:scale(1.05)}}
.hmq.hmq .hmq-sway{transform-origin:50% 1%;animation:hmq-sway var(--d) ease-in-out infinite alternate}
@keyframes hmq-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
.hmq.hmq .hmq-page{transform-origin:50% 50%;animation:hmq-page var(--d) ease-in-out infinite}
@keyframes hmq-page{0%,35%{transform:scaleX(1);opacity:1}72%{transform:scaleX(-1);opacity:1}80%,100%{transform:scaleX(-1);opacity:0}}
.hmq.hmq .hmq-hg{transform-origin:50% 50%;animation:hmq-hg var(--d) ease-in-out infinite}
@keyframes hmq-hg{0%,86%{transform:rotate(0)}100%{transform:rotate(180deg)}}
.hmq.hmq .hmq-st{transform-origin:50% 50%;animation:hmq-st var(--d) linear infinite}
@keyframes hmq-st{0%{opacity:0;transform:scaleY(1)}5%{opacity:1;transform:scaleY(1)}82%{opacity:1;transform:scaleY(.12)}86%,100%{opacity:0;transform:scaleY(.12)}}
.hmq.hmq .hmq-sb{transform-origin:50% 84.4%;animation:hmq-sb var(--d) linear infinite}
@keyframes hmq-sb{0%{opacity:0;transform:scaleY(.12)}5%{opacity:1;transform:scaleY(.12)}82%{opacity:1;transform:scaleY(1)}86%,100%{opacity:0;transform:scaleY(1)}}
.hmq.hmq .hmq-ss{animation:hmq-ss var(--d) linear infinite}
@keyframes hmq-ss{0%,6%{opacity:0}9%,79%{opacity:1}83%,100%{opacity:0}}
.hmq.hmq .hmq-st4{position:absolute;z-index:6;opacity:0;pointer-events:none;animation:hmq-st4 var(--d) cubic-bezier(.45,0,.55,1) var(--dl) infinite}
.hmq.hmq .hmq-st4 svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 0 .6px var(--sp1)) drop-shadow(0 0 2px var(--sp2))}
@keyframes hmq-st4{0%,100%{opacity:0;transform:scale(.5) rotate(-10deg)}30%,55%{opacity:1;transform:scale(1) rotate(0)}80%{opacity:0;transform:scale(.6) rotate(8deg)}}
.hmq.hmq.hmq-nova{padding-right:calc(var(--h) * .5)}
.hmq.hmq .hmq-cap svg.hmq-prongs{-webkit-mask:none;mask:none;filter:drop-shadow(0 0 calc(var(--h) * .06) rgba(200,225,255,.9))}
.hmq.hmq .hmq-orbit{position:absolute;left:14%;top:4%;width:72%;height:90%;transform:rotate(-16deg) scaleY(.34)}
.hmq.hmq .hmq-orbit>span{position:absolute;inset:0}
.hmq.hmq .hmq-glow{position:absolute;left:22%;top:8%;width:56%;height:84%;border-radius:50%;background:radial-gradient(closest-side,var(--gc),transparent);opacity:.35;animation:hmq-glow 3.6s ease-in-out infinite alternate}
@keyframes hmq-glow{from{opacity:.25;transform:scale(.85)}to{opacity:.7;transform:scale(1.08)}}
.hmq.hmq .hmq-core{position:absolute;left:42%;top:38%;width:16%;height:22%;border-radius:50%;background:radial-gradient(closest-side,#fff,var(--gc) 40%,transparent);animation:hmq-core 2.8s ease-in-out infinite alternate}
@keyframes hmq-core{from{opacity:.4;transform:scale(.7)}to{opacity:1;transform:scale(1.15)}}
.hmq.hmq .hmq-silk{position:absolute;inset:0;overflow:hidden;-webkit-mask:linear-gradient(90deg,transparent,#000 calc(var(--h) * 1.1),#000 calc(100% - var(--h) * .2),transparent);mask:linear-gradient(90deg,transparent,#000 calc(var(--h) * 1.1),#000 calc(100% - var(--h) * .2),transparent)}
.hmq.hmq .hmq-silk i{position:absolute;top:-40%;left:0;width:calc(var(--h) * 28);height:180%;background:url("${SILK}") 0 50%/calc(var(--h) * 7) auto repeat-x;opacity:.62;animation:hmq-silk 16s linear infinite}
.hmq.hmq .hmq-silk i+i{background-size:calc(var(--h) * 9.5) auto;opacity:.4;animation:hmq-silk2 23s linear infinite}
@keyframes hmq-silk{from{transform:translateX(0)}to{transform:translateX(calc(var(--h) * -7))}}
@keyframes hmq-silk2{from{transform:translateX(calc(var(--h) * -9.5)) scaleY(-1)}to{transform:translateX(0) scaleY(-1)}}
.hmq.hmq .hmq-dsilk{overflow:hidden;-webkit-mask:var(--m) center/100% 100% no-repeat;mask:var(--m) center/100% 100% no-repeat;opacity:.28}
.hmq.hmq .hmq-dsilk i{position:absolute;top:-20%;bottom:-20%;left:0;width:calc(var(--h) * 14);background:url("${SILK}") 0 50%/calc(var(--h) * 4.6) auto repeat-x;animation:hmq-dsilk 20s linear infinite}
@keyframes hmq-dsilk{from{transform:translateX(0)}to{transform:translateX(calc(var(--h) * -4.6))}}
.hmq.hmq .hmq-sweepbox{overflow:hidden;-webkit-mask:var(--m) center/100% 100% no-repeat;mask:var(--m) center/100% 100% no-repeat}
.hmq.hmq .hmq-sweepbox i{position:absolute;top:-10%;bottom:-10%;left:0;width:30%;transform:translateX(-130%) skewX(-18deg);animation:hmq-sw 5s cubic-bezier(.45,.05,.35,1) var(--ph,0s) infinite;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.75) 50%,rgba(255,255,255,0))}
@keyframes hmq-sw{0%,40%{transform:translateX(-130%) skewX(-18deg)}70%,100%{transform:translateX(380%) skewX(-18deg)}}
.hmq.hmq .hmq-pt{position:absolute;z-index:3;pointer-events:none;opacity:0;animation:var(--an) var(--d) ease-in-out var(--dl) infinite}
.hmq.hmq .hmq-pt.dot{width:max(2px,calc(var(--h) * .1));height:max(2px,calc(var(--h) * .1));border-radius:50%;background:var(--pk);box-shadow:0 0 2px 1px var(--pk2),0 0 5px 1px var(--pk2)}
.hmq.hmq .hmq-pt.petal{width:calc(var(--h) * .2);height:calc(var(--h) * .12);border-radius:100% 0;background:linear-gradient(135deg,#fff,var(--pk));box-shadow:0 0 3px var(--pk2)}
.hmq.hmq .hmq-pt.wisp{width:calc(var(--h) * .16);height:calc(var(--h) * .42);border-radius:50%;background:radial-gradient(closest-side,var(--pk),var(--pk2) 40%,transparent)}
@keyframes hmq-rise{0%{opacity:0;transform:translate(0,0) scale(.6)}20%{opacity:1}100%{opacity:0;transform:translate(calc(var(--h) * .15),calc(var(--h) * -1.1)) scale(.3)}}
@keyframes hmq-fall{0%{opacity:0;transform:translate(0,calc(var(--h) * -.5))}25%{opacity:1}100%{opacity:0;transform:translate(calc(var(--h) * -.2),calc(var(--h) * .75))}}
@keyframes hmq-drift{0%{opacity:0;transform:translate(0,0) rotate(0)}20%{opacity:1}100%{opacity:0;transform:translate(calc(var(--h) * .9),calc(var(--h) * -.7)) rotate(220deg)}}
@keyframes hmq-wisp{0%{opacity:0;transform:translateY(calc(var(--h) * .2)) scale(.6,.5)}30%{opacity:.85}100%{opacity:0;transform:translateY(calc(var(--h) * -.9)) scale(1,1.2)}}
@keyframes hmq-twk{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:.95;transform:scale(1)}}
.hmq.hmq .hmq-sp{position:absolute;z-index:6;opacity:0;animation:hmq-tw var(--d) cubic-bezier(.45,0,.55,1) var(--dl) infinite;pointer-events:none}
.hmq.hmq .hmq-sp svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 0 .6px var(--sp1)) drop-shadow(0 0 2px var(--sp2))}
@keyframes hmq-tw{0%,100%{opacity:0;transform:scale(.3) rotate(-15deg)}35%{opacity:1;transform:scale(1) rotate(0deg)}60%{opacity:.75;transform:scale(.8) rotate(10deg)}85%{opacity:0;transform:scale(.35) rotate(20deg)}}
.hmq.hmq .hmq-sp.big{animation-name:hmq-twbig}
@keyframes hmq-twbig{0%,100%{opacity:0;transform:scale(.3) rotate(-20deg)}30%{opacity:1;transform:scale(1.05) rotate(0deg)}55%{opacity:.9;transform:scale(.9) rotate(10deg)}85%{opacity:0;transform:scale(.4) rotate(22deg)}}
/* plates scrolled out of view rest (see watch). No will-change anywhere: a page can hold twenty plates, and
   permanent layers for every moving part would make each scrolled frame heavy; running animations get their own. */
.hmq.hmq.hmq-rest i,.hmq.hmq.hmq-rest span{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){.hmq.hmq *{animation:none!important}.hmq.hmq .hmq-glint,.hmq.hmq .hmq-line,.hmq.hmq .hmq-pt,.hmq.hmq .hmq-capglow,.hmq.hmq .hmq-sweepbox{display:none}.hmq.hmq .hmq-sp.big{opacity:.9;transform:scale(.8)}.hmq.hmq .hmq-st4{opacity:.85;transform:none}.hmq.hmq .hmq-silk i+i{transform:scaleY(-1)}.hmq.hmq .hmq-glow{opacity:.5}.hmq.hmq .hmq-core{opacity:.8}.hmq.hmq .hmq-page,.hmq.hmq .hmq-ss{display:none}.hmq.hmq .hmq-st,.hmq.hmq .hmq-sb{opacity:1;transform:scaleY(.55)}}
`;
  // drifting lights per theme: [left %, top %, duration s, delay s] over the whole plate
  const PARTS = {
    rise: { an: "hmq-rise", cls: "dot", at: [[8, 62, 3.4, 0], [18, 70, 3.9, 1.2], [36, 74, 4.2, .6], [55, 70, 3.7, 2.8], [74, 72, 4.3, 1.7], [88, 62, 3.5, 3.3]] },
    fall: { an: "hmq-fall", cls: "dot", at: [[10, 20, 4.8, 0], [22, 10, 5.4, 2], [40, 16, 5, 3.6], [58, 12, 5.6, 1.1], [76, 18, 5.2, 2.8], [90, 14, 4.9, 4.3]] },
    twinkle: { an: "hmq-twk", cls: "dot", at: [[6, 16, 3, 0], [30, 8, 3.6, 1.1], [46, 82, 3.3, 2.1], [64, 10, 3.9, .5], [82, 80, 3.2, 2.6], [94, 20, 3.7, 1.6]] },
    drift: { an: "hmq-drift", cls: "petal", at: [[6, 70, 5, 0], [20, 60, 5.8, 2.2], [38, 76, 5.4, 3.9], [60, 72, 6, 1.3], [78, 66, 5.2, 3.1]] },
    wisp: { an: "hmq-wisp", cls: "wisp", at: [[10, 50, 3.8, 0], [22, 60, 4.3, 1.6], [42, 56, 4, 2.9], [64, 58, 4.6, .9], [84, 52, 3.9, 2.3]] },
  };

  let injected = false;
  function inject() {
    if (injected || typeof document === "undefined") return;
    injected = true;
    if (document.getElementById("hmq-css")) return;
    const s = document.createElement("style"); s.id = "hmq-css"; s.textContent = CSS; document.head.appendChild(s);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function html(o) {
    o = o || {}; inject();
    const t = T[o.style] || T.ember;
    const title = esc(o.title != null ? o.title : t.title), div = o.division ? esc(o.division) : o.title == null && t.division ? esc(t.division) : "";
    const art = barArt(t), mid = art.mid, cap = t.capArt ? t.capArt(t) : art.cap;
    const lines = `<i class="hmq-line" style="top:28%;--d:4.6s;--dl:-.6s"></i><i class="hmq-line" style="top:74%;--d:5.6s;--dl:-2.9s"></i>`;
    const P = PARTS[t.parts];
    const parts = P.at.map(([x, y, d, dl]) => `<i class="hmq-pt ${P.cls}" style="left:${x}%;top:${y}%;--an:${P.an};--d:${d}s;--dl:-${dl}s"></i>`).join("");
    const SP = [
      ["big", "calc(var(--h) * 2.25)", "calc(var(--h) * -.1)", 1.05, 2.6, 0],
      ["x", "calc(100% - var(--h) * .62)", "calc(var(--h) * .02)", .55, 2.2, .9],
      ["x", "calc(var(--h) * 3.4)", "calc(var(--h) * 1.13)", .36, 3, 1.8],
      ["plus", "calc(100% - var(--h) * 1.15)", "calc(var(--h) * 1.14)", .4, 3.4, 2.6]];
    const stars = (t.stars || []).map(([l, tp, sz, d, dl]) => `<i class="hmq-st4" style="left:calc(var(--h) * ${l});top:calc(var(--h) * ${tp});width:calc(var(--h) * ${sz});height:calc(var(--h) * ${sz});--d:${d}s;--dl:-${dl}s">${starPlus(t.halo)}</i>`).join("");
    const sp = t.noSparkles ? stars : SP.map(([k, l, tp, s, d, dl]) => `<i class="hmq-sp${k === "big" ? " big" : ""}" style="left:${l};top:${tp};width:calc(var(--h) * ${s});height:calc(var(--h) * ${s});--d:${d}s;--dl:-${dl}s">${k === "big" ? starBig(t.halo) : k === "plus" ? starPlus(t.halo) : starX(t.halo)}</i>`).join("") + stars;
    const h = o.height ? `--h:${o.height}px;` : "";
    const key = String(o.key || "a").replace(/[^\w-]/g, "");
    let hsh = 0; for (const c of key) hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0;
    const ph = `--ph:-${(hsh % 47) / 10}s;`; // each plate its own moment in the shared cycles
    const out = `<span class="hmq hmq-${o.style in T ? o.style : "ember"}" role="img" aria-label="${esc(o.label || (t.ladder === "owner" ? `Rank plate, ${t.name}: HQ, number 1` : `${t.ladder === "study" ? "Study" : "Game"} rank plate: ${t.title}${o.division ? " " + o.division : ""}`))}" style="${h}${ph}${t.vars}"><span class="hmq-bar"><span class="hmq-mid">${mid}<span class="hmq-tx">${title}${div ? `<b></b>${div}` : ""}</span></span><span class="hmq-cap">${cap}<span class="hmq-capglow"></span></span><span class="hmq-fx">${t.silk ? `<span class="hmq-silk"><i></i><i></i></span>` : ""}${lines}<span class="hmq-glint"></span></span></span>${parts}<span class="hmq-em">${t.emblem()}</span>${sp}</span>`;
    return out.replace(/(id="|url\(#)(hmq[a-z]+)/g, `$1$2-${key}`);
  }
  // Plates out of view stop moving, so a page full of them costs nothing for the ones you can't see.
  let io = null; const seen = new Set();
  function watch(scope) {
    if (typeof IntersectionObserver === "undefined" || !scope) return;
    if (!io) io = new IntersectionObserver((es) => es.forEach((e) => {
      const el = e.target;
      el.classList.toggle("hmq-rest", !e.isIntersecting);
      // coming into view while the page is scrolling: stay still with the rest until it stops (the website's extras.js)
      const held = root.hmHeld;
      if (e.isIntersecting && held && !held.includes(el)) { held.push(el); el.classList.add("hm-hold"); }
    }), { rootMargin: "40px" });
    for (const el of seen) if (!el.isConnected) { io.unobserve(el); seen.delete(el); } // plates redrawn away
    scope.querySelectorAll(".hmq").forEach((el) => { if (!seen.has(el)) { seen.add(el); io.observe(el); } });
  }
  root.HMPlates = { html, watch, css: CSS, styles: Object.keys(T).map((k) => ({ id: k, name: T[k].name, ladder: T[k].ladder, title: T[k].title, division: T[k].division || "" })) };
})(typeof window !== "undefined" ? window : globalThis);
