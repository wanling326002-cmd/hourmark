// Verified badges, highest first: the Founder crown (the owner's alone), then wavy seals with a check, cut
// like gems. "red" is shown as Mythic (the key stays "red" so saved badges keep working). The owner and
// admins can carry several; up to three show next to a name. The server decides who has which; this file
// only draws them.
export const BADGES = ["crown", "diamond", "red", "gold", "silver", "bronze", "blue"];
export const BADGE_NAMES = { crown: "Founder", diamond: "Diamond", red: "Mythic", gold: "Gold", silver: "Silver", bronze: "Bronze", blue: "Blue" };
const gemInner = (() => {
  const GEM = {
    diamond: ["#f6fdff", "#b4ecfb", "#4f9dbb", "#163f52"],
    gold:    ["#fff0b3", "#e9a910", "#a56c00", "#573800"],
    silver:  ["#ffffff", "#b9c1ca", "#6e7985", "#363e47"],
    bronze:  ["#f5c79c", "#b8713a", "#7a4119", "#3e1f0a"],
    blue:    ["#c4e8ff", "#1d9bf0", "#0b5e9c", "#062e50"],
    red:     ["#ffc4c4", "#e0353a", "#9b1418", "#4f0507"]
  };
  const N = 16, C = 12, R = 11, A = 0.78;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
  const rOf = (t) => R - A + A * Math.cos(N * t);
  const pt = (t, r) => [C + r * Math.cos(t), C + r * Math.sin(t)];
  const f = (n) => +n.toFixed(2);
  const poly = (ps) => "M" + ps.map((p) => f(p[0]) + " " + f(p[1])).join("L") + "Z";
  const LIGHT = -Math.PI * 0.72; // light from the top left
  // Star facets around the table: never the darkest tone, so the middle stays bright.
  function starShade(pal, t, k) {
    const lit = Math.cos(t - LIGHT);
    const v = 0.62 + 0.28 * lit + (k % 2 ? 0.1 : -0.1);
    return v >= 0.5 ? mix(pal[1], pal[0], Math.min(1, (v - 0.5) * 2)) : mix(pal[2], pal[1], Math.max(0, v / 0.5));
  }
  function shade(pal, t, k) {
    const [hi, mid, lo, deep] = pal;
    const lit = Math.cos(t - LIGHT); // -1..1
    const v = 0.52 + 0.36 * lit + (k % 2 ? 0.12 : -0.12) + (k % 4 === 1 ? -0.14 : 0);
    if (v >= 0.5) return mix(mid, hi, Math.min(1, (v - 0.5) * 2));
    return v > 0.15 ? mix(lo, mid, (v - 0.15) / 0.35) : mix(deep, lo, Math.max(0, v / 0.15));
  }
  const cache = {};
  // The Founder crown: the owner's own badge. A gold crown cut in facets like the seals (lit from the top
  // left): five points, the outer ones flaring out with ruby tips, sapphires set in the inner points, a ruby
  // star on top, and a band set with pearls and coloured stones. It glows and sparkles (see the CSS below).
  const CROWN = {
    tips: [[1.5, 6.2], [7.2, 5.4], [12, 4.4], [16.8, 5.4], [22.5, 6.2]],
    vals: [[5.2, 11.4], [9.7, 10.2], [14.3, 10.2], [18.8, 11.4]],
    top: 14.9, L: 3.3, R: 20.7, bot: 20.4
  };
  CROWN.outline = [[CROWN.L, CROWN.top], CROWN.tips[0], CROWN.vals[0], CROWN.tips[1], CROWN.vals[1], CROWN.tips[2], CROWN.vals[2], CROWN.tips[3], CROWN.vals[3], CROWN.tips[4], [CROWN.R, CROWN.top]];
  CROWN.band = [[CROWN.L - 0.6, CROWN.top + 0.4], [CROWN.R + 0.6, CROWN.top + 0.4], [CROWN.R + 0.2, CROWN.bot], [12, CROWN.bot + 0.7], [CROWN.L - 0.2, CROWN.bot]];
  function crownSVG() {
    const [hi, mid, lo, deep] = GEM.gold, K = CROWN, o = K.outline;
    let out = `<defs><linearGradient id="vbcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient></defs>`;
    const face = (ps, tone) => `<path d="${poly(ps)}" fill="${tone}" stroke="${hi}" stroke-opacity=".35" stroke-width=".2" stroke-linejoin="round"/>`;
    // the points: each cut down a ridge, the side facing the light bright, the far side deep gold
    const base = (x) => [x, K.top];
    for (let i = 0; i < 5; i++) {
      const tip = K.tips[i], lft = i === 0 ? o[0] : K.vals[i - 1], rgt = i === 4 ? o[o.length - 1] : K.vals[i];
      const ridge = base(tip[0] + (i === 0 ? 1.6 : i === 4 ? -1.6 : 0)), lit = 0.85 - i * 0.12;
      out += face([lft, tip, ridge], mix(mid, hi, lit)) + face([tip, rgt, ridge], mix(lo, mid, 0.75 - i * 0.12));
      if (i < 4) out += face([rgt, ridge, base((ridge[0] + (i === 3 ? K.R - 1.6 : K.tips[i + 1][0])) / 2 + 0.0)], mix(lo, mid, 0.5));
    }
    // sapphires in the inner points and on the outer ones
    const gem = (x, y, w, h) => `<path d="${poly([[x, y - h], [x + w, y], [x, y + h], [x - w, y]])}" fill="#2563eb" stroke="#0b2a6b" stroke-width=".3"/><path d="${poly([[x, y - h], [x + w, y], [x, y]])}" fill="#7db4ff"/><path d="${poly([[x - w, y], [x, y - h], [x, y]])}" fill="#4a8cff"/>`;
    out += gem(8.1, 10.6, 1.05, 1.9) + gem(15.9, 10.6, 1.05, 1.9) + gem(4.1, 10.4, 0.7, 1.3) + gem(19.9, 10.4, 0.7, 1.3);
    // the band: a pearl rim, then gold facets set with coloured stones
    out += `<path d="${poly(K.band)}" fill="url(#vbcg)"/>`;
    const n = 7, w = (K.R + 1.2 - K.L) / n;
    for (let k = 0; k < n; k++) { const x0 = K.L - 0.6 + k * w; out += `<path d="M${f(x0)} ${f(K.top + 0.4)}h${f(w)}V${f(K.bot)}h${f(-w)}Z" fill="${k % 2 ? lo : hi}" opacity="${k % 2 ? 0.18 : 0.22}"/>`; }
    out += `<path d="M${f(K.L - 0.6)} ${f(K.top + 0.4)}H${f(K.R + 0.6)}" stroke="#fff6c8" stroke-width=".6"/>`;
    for (let k = 0; k < 7; k++) { const x = K.L + 0.6 + k * ((K.R - K.L - 1.2) / 6); out += `<circle cx="${f(x)}" cy="15.9" r=".62" fill="#fffaf0" stroke="${lo}" stroke-width=".22"/>`; }
    const stones = ["#2563eb", "#e11d48", "#16a34a", "#e11d48", "#2563eb"];
    stones.forEach((c, k) => { const x = 6 + k * 3; out += `<circle cx="${x}" cy="18.2" r=".95" fill="${c}" stroke="${deep}" stroke-opacity=".6" stroke-width=".25"/><circle cx="${f(x - 0.3)}" cy="17.9" r=".32" fill="#fff" opacity=".85"/>`; });
    // ruby orbs on the points, a ruby star on top with a small golden sunburst
    [0, 1, 3, 4].forEach((i) => { const [x, y] = K.tips[i]; out += `<circle cx="${x}" cy="${y}" r="1.05" fill="#dc2626" stroke="#7f1d1d" stroke-width=".3"/><circle cx="${f(x - 0.35)}" cy="${f(y - 0.35)}" r=".35" fill="#fecaca"/>`; });
    const sx = 12, sy = 3.6;
    for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k - 3.5) * 0.32; if (Math.abs(k - 3.5) > 2.6) continue; out += `<path d="M${f(sx + Math.cos(a) * 2.6)} ${f(sy + Math.sin(a) * 2.6)}L${f(sx + Math.cos(a) * 3.6)} ${f(sy + Math.sin(a) * 3.6)}" stroke="#f5c542" stroke-width=".55" stroke-linecap="round"/>`; }
    let st = ""; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 1.05 : 2.4; st += (i ? "L" : "M") + f(sx + Math.cos(a) * r) + " " + f(sy + 0.3 + Math.sin(a) * r); }
    out += `<path d="${st}Z" fill="#dc2626" stroke="#7f1d1d" stroke-width=".3" stroke-linejoin="round"/><path d="M${sx} ${f(sy + 0.3)}L${sx} ${f(sy - 2.1)}L${f(sx - 0.75)} ${f(sy - 0.2)}Z" fill="#fca5a5" opacity=".8"/>`;
    // crisp rim so the shape reads at small sizes
    out += `<path d="${poly(K.outline)}" fill="none" stroke="${deep}" stroke-opacity=".75" stroke-width=".5" stroke-linejoin="round"/><path d="${poly(K.band)}" fill="none" stroke="${deep}" stroke-opacity=".75" stroke-width=".5" stroke-linejoin="round"/>`;
    // sparkle points
    const star = (x, y, s) => `<path d="M${x} ${f(y - s)}Q${x} ${y} ${f(x + s * .32)} ${y}Q${x} ${y} ${x} ${f(y + s)}Q${x} ${y} ${f(x - s * .32)} ${y}Q${x} ${y} ${x} ${f(y - s)}Z" fill="#fff"/>`;
    out += star(10.4, 8.4, 1.6) + star(13.8, 17.2, 0.9);
    return out;
  }
  // the crown's outline, for the light sweep (it follows the badge's shape)
  gemSVG.crownMask = "M" + CROWN.outline.map((p) => f(p[0]) + " " + f(p[1])).join("L") + "Z" + "M" + CROWN.band.map((p) => f(p[0]) + " " + f(p[1])).join("L") + "Z" + CROWN.tips.map(([x, y]) => `M${f(x - 1)} ${f(y)}a1 1 0 1 0 2 0a1 1 0 1 0-2 0Z`).join("");
  function gemSVG(kind) {
    if (kind === "crown") return cache.crown || (cache.crown = crownSVG());
    const pal = GEM[kind];
    if (!pal) return "";
    if (cache[kind]) return cache[kind];
    const start = -Math.PI / 2, step = (2 * Math.PI) / N, SUB = 6;
    let out = "";
    // outer (girdle) facets: wedges from the centre to the wavy edge
    for (let k = 0; k < N; k++) {
      const a0 = start + k * step - step / 2, ps = [[C, C]];
      for (let s = 0; s <= SUB; s++) { const t = a0 + (step * s) / SUB; ps.push(pt(t, rOf(t))); }
      out += `<path d="${poly(ps)}" fill="${shade(pal, a0 + step / 2, k)}" stroke="${pal[0]}" stroke-opacity=".28" stroke-width=".22" stroke-linejoin="round"/>`;
    }
    // star facets: eight points around the table, lit the other way round for sparkle
    const T = 8, tr = 4.9, sr = 8.1;
    for (let k = 0; k < T; k++) {
      const a = start + (k * 2 * Math.PI) / T, b = a + Math.PI / T, c = a + (2 * Math.PI) / T;
      out += `<path d="${poly([pt(a, tr), pt(b, sr), pt(c, tr)])}" fill="${starShade(pal, b, k)}" stroke="${pal[0]}" stroke-opacity=".4" stroke-width=".22" stroke-linejoin="round"/>`;
    }
    // the table: the flat top, brightest
    const table = []; for (let k = 0; k < T; k++) table.push(pt(start + (k * 2 * Math.PI) / T + Math.PI / T, tr));
    out += `<path d="${poly(table)}" fill="${mix(pal[1], pal[0], 0.55)}"/>`;
    out += `<path d="${poly([table[5], table[6], table[7], [C, C]])}" fill="${pal[0]}" opacity=".55"/>`;
    // crisp rim so the shape reads at small sizes
    const rim = []; for (let s = 0; s < N * 6; s++) { const t = (s / (N * 6)) * 2 * Math.PI; rim.push(pt(t, rOf(t))); }
    out += `<path d="${poly(rim)}" fill="none" stroke="${pal[3]}" stroke-opacity=".45" stroke-width=".5"/>`;
    // sparkle points
    const star = (x, y, s) => `<path d="M${x} ${f(y - s)}Q${x} ${y} ${f(x + s * .32)} ${y}Q${x} ${y} ${x} ${f(y + s)}Q${x} ${y} ${f(x - s * .32)} ${y}Q${x} ${y} ${x} ${f(y - s)}Z" fill="#fff"/>`;
    out += star(5.6, 6.2, 2.1) + star(18.6, 9.4, 1.3) + `<circle cx="5.6" cy="6.2" r=".55" fill="#fff"/>`;
    // the check, with a dark edge so it reads on every colour
    out += `<path d="M7.4 12.3l3.1 3.1 6.2-6.3" fill="none" stroke="${pal[3]}" stroke-opacity=".55" stroke-width="3.6" stroke-linecap="square"/>`;
    out += `<path d="M7.4 12.3l3.1 3.1 6.2-6.3" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="square"/>`;
    return (cache[kind] = out);
  }
  return gemSVG;
})();
// The light sweep follows each badge's outline; the crown's isn't round, so it gets its own.
if (typeof document !== "undefined" && !document.getElementById("vb-crown-css")) {
  const m = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${gemInner.crownMask}"/></svg>`)}")`;
  const st = document.createElement("style"); st.id = "vb-crown-css";
  st.textContent = `.vbadge.vb-crown::before{-webkit-mask:${m} center/100% 100% no-repeat;mask:${m} center/100% 100% no-repeat}.vbadge.vb-crown{container-type:size}.vbadge.vb-crown svg{position:relative;z-index:1}.vb-crown .vbx{position:absolute;inset:-45%;pointer-events:none}.vb-crown .vbx>*{position:absolute;display:block}.vb-crown .vbx .gl{inset:20%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,206,84,.6),rgba(255,170,40,.2) 62%,transparent);animation:vbc-glow 1.6s ease-in-out infinite}.vb-crown .vbx .sp{width:22%;height:22%;opacity:0;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%27-10 -10 20 20%27%3E%3CradialGradient id=%27g%27%3E%3Cstop offset=%270%27 stop-color=%27%23fff3c4%27/%3E%3Cstop offset=%27.35%27 stop-color=%27%23ffd76a%27 stop-opacity=%27.55%27/%3E%3Cstop offset=%271%27 stop-color=%27%23ffb020%27 stop-opacity=%270%27/%3E%3C/radialGradient%3E%3Ccircle r=%276%27 fill=%27url(%23g)%27/%3E%3Cpath d=%27M0-10Q0 0 1.4 0Q0 0 0 10Q0 0-1.4 0Q0 0 0-10ZM-10 0Q0 0 0 1.4Q0 0 10 0Q0 0 0-1.4Q0 0-10 0Z%27 fill=%27%23fff%27/%3E%3C/svg%3E") center/contain no-repeat;z-index:2;animation:vbc-tw 1.6s ease-in-out infinite}.vb-crown .vbx .sp:nth-child(2){left:12%;top:26%}.vb-crown .vbx .sp:nth-child(3){left:70%;top:14%;animation-delay:.4s}.vb-crown .vbx .sp:nth-child(4){left:72%;top:66%;animation-delay:.8s}.vb-crown .vbx .sp:nth-child(5){left:8%;top:64%;animation-delay:1.2s}.vb-crown .vbx .cr{width:9%;height:15%;opacity:0;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 20%27%3E%3Cpath d=%27M6 0L12 7L6 20L0 7Z%27 fill=%27%2393c5fd%27/%3E%3Cpath d=%27M6 0L12 7L6 9Z%27 fill=%27%23e0f2fe%27/%3E%3Cpath d=%27M0 7L6 9L6 20Z%27 fill=%27%233b82f6%27/%3E%3Cpath d=%27M6 0L12 7L6 20L0 7Z%27 fill=%27none%27 stroke=%27%23fff%27 stroke-opacity=%27.8%27 stroke-width=%27.6%27/%3E%3C/svg%3E") center/contain no-repeat;z-index:2;animation:vbc-float 1.6s ease-in-out infinite}.vb-crown .vbx .cr:nth-child(6){left:10%;top:40%}.vb-crown .vbx .cr:nth-child(7){left:80%;top:30%;animation-delay:.55s}.vb-crown .vbx .cr:nth-child(8){left:76%;top:74%;animation-delay:1.1s}@keyframes vbc-glow{0%,100%{opacity:.55;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}@keyframes vbc-tw{0%{opacity:0;transform:scale(.2) rotate(0)}30%{opacity:1;transform:scale(1) rotate(45deg)}60%{opacity:0;transform:scale(.3) rotate(90deg)}100%{opacity:0}}@keyframes vbc-float{0%{opacity:0;transform:translateY(30%) rotate(-12deg) scale(.6)}35%{opacity:1}70%{opacity:.9}100%{opacity:0;transform:translateY(-60%) rotate(14deg) scale(1)}}@container (max-width:34px){.vb-crown .vbx .cr{display:none}}@media (prefers-reduced-motion:reduce){.vb-crown .vbx *{animation:none!important}.vb-crown .vbx .sp,.vb-crown .vbx .cr{display:none}}`;
  (document.head || document.documentElement).appendChild(st);
}
const ROLE = { owner: "Owner", admin: "Admin", member: "Member" };
/** One badge or a list (from the server) as a clean list, highest rank first. */
export function badgeList(b) { const l = Array.isArray(b) ? b : b ? [b] : []; return BADGES.filter((k) => l.includes(k)); }
/** "Founder, Diamond and Mythic". */
export function badgeNames(b) { const n = badgeList(b).map((k) => BADGE_NAMES[k]); return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0] || ""; }
/** "Verified · Owner" (or Admin / Member). */
export function badgeLabel(role, badge) { return (BADGE_NAMES[badge] ? BADGE_NAMES[badge] + " · " : "") + "Verified · " + (ROLE[role] || "Member"); }
/** For screen readers: "verified owner, Diamond badge". */
export function badgeSpoken(role, badge) { const l = badgeList(badge); return "verified " + (ROLE[role] || "Member").toLowerCase() + (l.length ? ", " + badgeNames(l) + (l.length > 1 ? " badges" : " badge") : ""); }
/** The seal itself, sized by CSS (.vbadge). Empty string when there's no badge. */
export function badgeSVG(badge) {
  if (!BADGES.includes(badge)) return "";
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${gemInner(badge)}</svg>`;
}
/**
 * The badge next to a name. Hover (or tap, when `focusable`) shows "Verified · Owner".
 * Inside a button, leave `focusable` off: the button's own label says it instead.
 */
export function badgeHTML(badge, role, { focusable = false, max = 3 } = {}) {
  if (Array.isArray(badge)) return badgeList(badge).slice(0, max).map((k) => badgeHTML(k, role, { focusable })).join("");
  if (!BADGES.includes(badge)) return "";
  const label = badgeLabel(role, badge); // "Diamond · Verified · Owner"
  const a11y = focusable ? `tabindex="0" role="img" aria-label="${label}"` : 'aria-hidden="true"';
  const fx = badge === "crown" ? '<span class="vbx" aria-hidden="true"><i class="gl"></i><i class="sp"></i><i class="sp"></i><i class="sp"></i><i class="sp"></i><i class="cr"></i><i class="cr"></i><i class="cr"></i></span>' : "";
  return `<span class="vbadge vb-${badge}" ${a11y} data-tip="${label}">${fx}${badgeSVG(badge)}</span>`;
}

// The glint: every 6 seconds one light sweep crosses every badge on screen (about a second). Only that
// second does any work; nothing runs while the page is hidden, there's no badge, or motion is reduced.
function startShine() {
  if (typeof window === "undefined" || window.__vbShine) return;
  window.__vbShine = setInterval(() => {
    if (document.hidden || document.documentElement.classList.contains("hm-rest") || !document.querySelector(".vbadge")) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = document.documentElement;
    r.classList.add("vb-shine");
    setTimeout(() => r.classList.remove("vb-shine"), 1200);
  }, 6000);
}
startShine();

// The signed-in person's own badge, remembered in this browser so it shows straight away on the
// next page (no pop-in). The server is asked again on every page and has the final say.
const KEY = "hm-badge";
export function cachedBadge(memberId) {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && v.id === memberId ? v : null; } catch (e) { return null; }
}
export function rememberBadge(memberId, role, badge) {
  try { localStorage.setItem(KEY, JSON.stringify({ id: memberId, role: role || "member", badge: badge || null })); } catch (e) {}
}
export function forgetBadge() { try { localStorage.removeItem(KEY); } catch (e) {} }
