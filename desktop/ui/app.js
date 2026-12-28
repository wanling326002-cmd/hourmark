// Hourmark for Windows and Linux: the main window. All data comes from the app (window.hm); nothing here talks to the internet.
(function () {
  if (window.HMBoot) HMBoot.step("scripts");
  const { MIN, DAY, CATS, cat, esc, startOfDay, addDays, fmtHM, fmtShort, fmtClock, fmtTime, isoDay, minutesOf, minutesIn, relDay } = HM;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const TIMED = CATS.filter((c) => c.id !== "gaming");
  const safeGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  let S = null; // the latest state from the app
  const ui = {
    setSec: safeGet("hm-setsec") || "tracking",
    view: "today",
    pick: TIMED.some((c) => c.id === safeGet("hm-pick")) ? safeGet("hm-pick") : "focus",
    len: Number(safeGet("hm-len")) || 0,
    gamesTab: "played", game: null, gstatus: "",
    month: startOfDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
    day: startOfDay(Date.now()), filter: null, todayFilter: null, ifilter: null,
    addCat: "gaming"
  };
  document.getElementById("icons").innerHTML = HM.ICONS;

  // ---------- helpers ----------
  // Wording only: a few lines name the operating system or how it behaves there.
  const isLinux = () => !!(S && S.os === "linux");
  const osName = () => (isLinux() ? "Linux" : "Windows");
  const act = async (name, ...args) => { const r = await window.hm.do(name, ...args); return r || { ok: false }; };
  // Only what changed is updated (see motion.js), so things on screen keep their place and glide.
  const put = (el, html) => { if (el && el._html !== html) { el._html = html; HMMotion.morph(el, html); HMMotion.segs(el); } };
  const sessions = () => (S ? S.sessions : []);
  const playing = () => (S && S.detect.playing) || [];
  const autoNow = () => (S && S.detect.auto) || [];
  const running = () => sessions().find((r) => r.running);
  const catVar = (id) => `var(--c-${id})`;
  const say = (t) => { $("#sr").textContent = t; };
  const clockHTML = (start) => `<span data-clock="${start}">${clockParts(Date.now() - start)}</span>`;
  const clockParts = (ms) => { const c = fmtClock(ms); return c.slice(0, 5) + `<span class="s">${c.slice(5)}</span>`; };
  const liveDur = (r) => (r.running ? `<span data-dur="${r.s}">${fmtHM((Date.now() - r.s) / MIN)}</span>` : fmtHM(r.m));
  // Everything that counts for a day, including games being played right now.
  function all(now = Date.now()) {
    const list = sessions().slice();
    for (const g of playing()) list.push({ lid: "play:" + g.name, c: "gaming", title: g.name, s: g.since, running: true, source: "desktop", live: true });
    for (const a of autoNow()) list.push({ lid: "auto:" + a.name, c: a.cat, title: a.name, s: a.since, running: true, source: "desktop", live: true });
    return list;
  }
  // Verified badges, highest first: the Founder crown (the owner's alone), then wavy seals with a check.
  // "red" is shown as Mythic; the key stays "red" so saved badges keep working. The owner and admins can
  // carry several; up to three show next to a name. Drawn the same as the website's (public/badge.js).
  const BADGES = ["crown", "diamond", "red", "gold", "silver", "bronze", "blue"];
  const BADGE_NAMES = { crown: "Founder", diamond: "Diamond", red: "Mythic", gold: "Gold", silver: "Silver", bronze: "Bronze", blue: "Blue" };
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
  const roleName = (role) => ({ owner: "Owner", admin: "Admin" }[role] || "Member");
  // "Diamond · Verified · Owner": the badge's own name first, then what it means.
  const badgeList = (b) => { const l = Array.isArray(b) ? b : b ? [b] : []; return BADGES.filter((k) => l.includes(k)); };
  const badgeNames = (b) => { const n = badgeList(b).map((k) => BADGE_NAMES[k]); return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0] || ""; };
  const badgeLabel = (role, b) => (BADGE_NAMES[b] ? BADGE_NAMES[b] + " · " : "") + "Verified · " + roleName(role);
  const badgeSpoken = (role, b) => { const l = badgeList(b); return "verified " + roleName(role).toLowerCase() + (l.length ? ", " + badgeNames(l) + (l.length > 1 ? " badges" : " badge") : ""); };
  const badgeSVG = (b) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${gemInner(b)}</svg>`;
  const CROWN_FX = '<span class="vbx" aria-hidden="true"><i class="gl"></i><i class="sp"></i><i class="sp"></i><i class="sp"></i><i class="sp"></i><i class="cr"></i><i class="cr"></i><i class="cr"></i></span>';
  const badgeHTML = (b, role, focusable) => Array.isArray(b) ? badgeList(b).slice(0, 3).map((k) => badgeHTML(k, role, focusable)).join("") : BADGES.includes(b) ? `<span class="vbadge vb-${b}" ${focusable ? `tabindex="0" role="img" aria-label="${badgeLabel(role, b)}"` : 'aria-hidden="true"'} data-tip="${badgeLabel(role, b)}">${b === "crown" ? CROWN_FX : ""}${badgeSVG(b)}</span>` : "";
  // The crown's light sweep follows its shape, and it glows and sparkles (as on the website)
  {
    const m = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${gemInner.crownMask}"/></svg>`)}")`;
    const st = document.createElement("style"); st.id = "vb-crown-css";
    st.textContent = `.vbadge.vb-crown::before{-webkit-mask:${m} center/100% 100% no-repeat;mask:${m} center/100% 100% no-repeat}.vbadge.vb-crown{container-type:size}.vbadge.vb-crown svg{position:relative;z-index:1}.vb-crown .vbx{position:absolute;inset:-45%;pointer-events:none}.vb-crown .vbx>*{position:absolute;display:block}.vb-crown .vbx .gl{inset:20%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,206,84,.6),rgba(255,170,40,.2) 62%,transparent);animation:vbc-glow 1.6s ease-in-out infinite}.vb-crown .vbx .sp{width:22%;height:22%;opacity:0;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%27-10 -10 20 20%27%3E%3CradialGradient id=%27g%27%3E%3Cstop offset=%270%27 stop-color=%27%23fff3c4%27/%3E%3Cstop offset=%27.35%27 stop-color=%27%23ffd76a%27 stop-opacity=%27.55%27/%3E%3Cstop offset=%271%27 stop-color=%27%23ffb020%27 stop-opacity=%270%27/%3E%3C/radialGradient%3E%3Ccircle r=%276%27 fill=%27url(%23g)%27/%3E%3Cpath d=%27M0-10Q0 0 1.4 0Q0 0 0 10Q0 0-1.4 0Q0 0 0-10ZM-10 0Q0 0 0 1.4Q0 0 10 0Q0 0 0-1.4Q0 0-10 0Z%27 fill=%27%23fff%27/%3E%3C/svg%3E") center/contain no-repeat;z-index:2;animation:vbc-tw 1.6s ease-in-out infinite}.vb-crown .vbx .sp:nth-child(2){left:12%;top:26%}.vb-crown .vbx .sp:nth-child(3){left:70%;top:14%;animation-delay:.4s}.vb-crown .vbx .sp:nth-child(4){left:72%;top:66%;animation-delay:.8s}.vb-crown .vbx .sp:nth-child(5){left:8%;top:64%;animation-delay:1.2s}.vb-crown .vbx .cr{width:9%;height:15%;opacity:0;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 20%27%3E%3Cpath d=%27M6 0L12 7L6 20L0 7Z%27 fill=%27%2393c5fd%27/%3E%3Cpath d=%27M6 0L12 7L6 9Z%27 fill=%27%23e0f2fe%27/%3E%3Cpath d=%27M0 7L6 9L6 20Z%27 fill=%27%233b82f6%27/%3E%3Cpath d=%27M6 0L12 7L6 20L0 7Z%27 fill=%27none%27 stroke=%27%23fff%27 stroke-opacity=%27.8%27 stroke-width=%27.6%27/%3E%3C/svg%3E") center/contain no-repeat;z-index:2;animation:vbc-float 1.6s ease-in-out infinite}.vb-crown .vbx .cr:nth-child(6){left:10%;top:40%}.vb-crown .vbx .cr:nth-child(7){left:80%;top:30%;animation-delay:.55s}.vb-crown .vbx .cr:nth-child(8){left:76%;top:74%;animation-delay:1.1s}@keyframes vbc-glow{0%,100%{opacity:.55;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}@keyframes vbc-tw{0%{opacity:0;transform:scale(.2) rotate(0)}30%{opacity:1;transform:scale(1) rotate(45deg)}60%{opacity:0;transform:scale(.3) rotate(90deg)}100%{opacity:0}}@keyframes vbc-float{0%{opacity:0;transform:translateY(30%) rotate(-12deg) scale(.6)}35%{opacity:1}70%{opacity:.9}100%{opacity:0;transform:translateY(-60%) rotate(14deg) scale(1)}}@container (max-width:34px){.vb-crown .vbx .cr{display:none}}@media (prefers-reduced-motion:reduce){.vb-crown .vbx *{animation:none!important}.vb-crown .vbx .sp,.vb-crown .vbx .cr{display:none}}`;
    document.head.appendChild(st);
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
  // The owner's rank plate, under their profile photo (only the owner has one for now).
  // The owner's plate: their own "HQ. No.1" plate, or the premium rank plate they chose (with its title).
  let premiumP = null;
  const ensurePremium = () => premiumP || (premiumP = window.HMPlates ? Promise.resolve() : new Promise((res, rej) => { const el = document.createElement("script"); el.src = "plates-premium.js"; el.onload = res; el.onerror = () => { premiumP = null; rej(new Error("Couldn't load the plates.")); }; document.head.appendChild(el); }));
  // Drawing a plate builds a lot of artwork; the same plate is drawn once and reused on every refresh.
  const plateMemo = new Map();
  const memo = (fn, o) => { const k = fn + JSON.stringify(o); let v = plateMemo.get(k); if (v === undefined) { v = fn === "q" ? HMPlates.html(o) : HMPlate.html(o); if (plateMemo.size > 400) plateMemo.clear(); plateMemo.set(k, v); } return v; };
  const onePlate = (choice, h, key, text) => {
    if (choice === "none") return "";
    if (choice && choice !== "hq") {
      if (!window.HMPlates) { ensurePremium().then(() => render(true)).catch(() => {}); return ""; }
      const st = HMPlates.styles.find((x) => x.id === choice);
      if (st && st.ladder === "owner") return memo("q", { style: choice, height: h, key, label: "Rank plate, " + st.name + ": HQ, number 1" });
      if (st) { const t = text || { title: st.title, division: "" }; return memo("q", { style: choice, title: t.title || st.title, division: t.division || "", height: h, key, label: "Rank plate: " + (t.title || st.title) + (t.division ? " " + t.division : "") }); }
    }
    return window.HMPlate ? memo("p", { tier: "HQ.", rank: "No.1", label: "Rank plate: HQ, number 1", height: h, key }) : "";
  };
  const ownerPlate = (h, cls) => { if (!(S && S.account && S.account.premium) || S.account.plate === "none") return ""; const p = onePlate(S.account.plate, h, cls, S.account.plateText); return p ? `<span class="${cls}">${p}</span>` : ""; };
  const avatar = (name, photo) => /^data:image\/(png|jpe?g|webp|gif);base64,/.test(photo || "") ? `<span class="avatar" aria-hidden="true"><img src="${photo}" alt=""></span>` : `<span class="avatar" aria-hidden="true">${esc(String(name || "?").trim().charAt(0).toUpperCase())}</span>`;
  const sumIn = (list, from, to, now, id) => list.reduce((a, r) => (!id || r.c === id ? a + minutesIn(r, from, to, now) : a), 0);
  const hue = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const gameKey = (t) => String(t || "").trim().toLowerCase();
  // Game pictures from the app (Steam's cache or the game's own icon); a letter tile when there's none.
  let ICONS = {}, iconsV = -1;
  const pic = (name) => ICONS[gameKey(name)] || "";
  const cover = (name, cls = "cover") => { const u = pic(name); return u ? `<span class="${cls} has-img" aria-hidden="true"><img src="${u}" alt=""></span>` : `<span class="${cls}" style="--h:${hue(gameKey(name))}" aria-hidden="true">${esc(String(name || "?").trim().charAt(0).toUpperCase())}</span>`; };
  const mini = (name) => { const u = pic(name); return u ? `<img class="gpic" src="${u}" alt="" aria-hidden="true">` : ""; };
  function loadIcons(v) {
    if (v === iconsV) return;
    iconsV = v;
    act("icons").then((r) => { if (r.ok && r.icons) { ICONS = r.icons; $$(".view").forEach((el) => { el._html = null; el._built = false; }); render(true); } });
  }

  // ---------- toast ----------
  let toastTimer, undoData = null;
  function toast(msg, undo) {
    undoData = undo || null;
    $("#toast-msg").textContent = msg;
    $("#toast-undo").hidden = !undo;
    $("#toast").classList.add("on");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $("#toast").classList.remove("on"), 5200);
    say(msg);
  }
  $("#toast-undo").addEventListener("click", async () => {
    const u = undoData; undoData = null; $("#toast").classList.remove("on");
    if (u && (await act("restore", u)).ok) toast("Entry restored.");
  });

  // ---------- navigation ----------
  function go(view) {
    if (view === "games:pc") { ui.gamesTab = "pc"; view = "games"; }
    if (!["today", "games", "history", "insights", "profile", "settings"].includes(view)) return;
    ui.view = view;
    $$(".nav [data-view]").forEach((b) => { if (b.dataset.view === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $$(".view").forEach((v) => { v.hidden = v.dataset.v !== view; });
    requestAnimationFrame(() => HMMotion.glide($(".nav"), '[aria-current="page"]', "nav-pill"));
    $("#main").scrollTop = 0;
    render(true);
  }
  window.hm.onGo(go);
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && !e.shiftKey && !e.altKey && ["1", "2", "3", "4", "5", "6"].includes(e.key)) { e.preventDefault(); go(["today", "games", "history", "insights", "profile", "settings"][+e.key - 1]); }
  });

  // ---------- render ----------
  // ---------- Seasonal looks: Christmas ("Midnight pines") and New Year ("Midnight gold") ----------
  // Which look shows is decided by Hourmark's website (the owner's setting in Admin, or the date), so it
  // changes here without an app update. The sidebar becomes a night sky, a band runs along the top, snow or
  // gold confetti drifts behind the cards, and cards get a snow cap or a gilded edge. New Year adds a city
  // skyline, fireworks and a countdown on Dec 31. Only transform and opacity move; nothing moves for people
  // who ask for less motion, and Settings > Appearance can turn it off.
  const xnSeeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // The night sky: faint star dust plus four-pointed sparkles with thin rays and a soft glow, a few of them large.
  // Drawn as one SVG (sharp at any size); a sparkle is defined once and reused.
  let xnSkyStarsN = 0;
  function xnSkyStars(r, n, topPart, gold, scale = 1, avoid = null) {
    const id = ++xnSkyStarsN, p = (v) => v.toFixed(2);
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
    const m = Math.max(5, Math.round(n / 4));
    for (let i = 0; i < m; i++) { // sparkles: many small, some medium, a few large with a wide glow
      const t = r(), size = (t < 0.7 ? 3.5 + r() * 3.5 : t < 0.93 ? 7 + r() * 6 : 14 + r() * 12) * scale;
      const key = gold && r() < 0.35 ? "g" : "w";
      let x = r() * 100, y = r() * topPart;
      for (let k = 0; k < 8 && xnIn(avoid, x, y); k++) { x = r() * 100; y = r() * topPart; }
      if (xnIn(avoid, x, y)) continue;
      const w = size * 2.2, d = 0.5 + r() * 1.2; // the flicker: 0.5 to 1.7 seconds a round, each star its own
      sp += `<svg class="xn-sp${r() < 0.5 ? " f2" : ""}" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true" style="left:${p(x)}%;top:${p(y)}%;width:${p(w)}px;height:${p(w)}px;margin:-${p(w / 2)}px 0 0 -${p(w / 2)}px;--d:${p(d)}s;--dl:-${p(r() * d)}s"><use href="#xs${key}${id}" opacity="${p(0.6 + r() * 0.4)}"/></svg>`;
    }
    return [out, sp];
  }
  const xnN = (v) => Math.round(v * 10) / 10;
  const xnReduce = matchMedia("(prefers-reduced-motion: reduce)");
  function xnForest(h) {
    const r = xnSeeded(7), W2 = 2400, ground = Math.max(9, Math.round(h * 0.12)), base = h - ground, room = base;
    const tree = (x, b, th, fill) => { const w = th * 0.36, tri = (top, bot, hw) => `M${xnN(x)} ${xnN(top)}L${xnN(x - hw)} ${xnN(bot)}L${xnN(x + hw)} ${xnN(bot)}Z`; return `<path d="${tri(b - th, b - th * 0.5, w * 0.55)}${tri(b - th * 0.78, b - th * 0.24, w * 0.8)}${tri(b - th * 0.55, b - th * 0.04, w)}" fill="${fill}"/>`; };
    let p = "";
    for (let x = -30; x < W2 + 40; x += Math.max(12, room * 0.2)) p += tree(x + r() * room * 0.1, base + 2, room * (0.42 + r() * 0.24), "#13213A");
    for (let x = -20; x < W2 + 40; x += Math.max(18, room * 0.3)) p += tree(x + r() * room * 0.16, base + 3, room * (0.58 + r() * 0.36), "#0A1322");
    let g = `M0 ${base}`; for (let x = 0; x <= W2; x += 120) g += ` Q${x + 60} ${xnN(base - 4 - r() * 5)} ${x + 120} ${xnN(base - 1 - r() * 2)}`;
    return p + `<path d="${g} V${h} H0Z" fill="var(--xn-ground)"/>`;
  }
  function xnCity(h) {
    const r = xnSeeded(11), W2 = 2400; let back = "", front = "", win = "";
    for (let x = -10; x < W2;) { const w = 38 + r() * 70, bh = h * (0.4 + r() * 0.5); back += `<rect x="${xnN(x)}" y="${xnN(h - bh)}" width="${xnN(w)}" height="${xnN(bh)}" fill="#171230"/>`; x += w + r() * 5; }
    for (let x = -10; x < W2;) {
      const w = 30 + r() * 58, bh = h * (0.22 + r() * 0.42), top = h - bh; front += `<rect x="${xnN(x)}" y="${xnN(top)}" width="${xnN(w)}" height="${xnN(bh)}" fill="#07060E"/>`;
      for (let wy = top + 6; wy < h - 6; wy += 8) for (let wx = x + 5; wx < x + w - 6; wx += 7) if (r() < 0.16) win += `<rect x="${xnN(wx)}" y="${xnN(wy)}" width="3" height="4" fill="${r() < 0.8 ? "#F2C46A" : "#FFE7A8"}" opacity="${(0.45 + r() * 0.5).toFixed(2)}"/>`;
      x += w + r() * 3;
    }
    return back + front + win;
  }
  const xnGround = (look, h, cls = "") => `<svg class="xn-ground ${cls}" viewBox="0 0 2400 ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style="height:${h}px">${look === "newyear" ? xnCity(h) : xnForest(h)}</svg>`;
  // Areas (in % of a container) that sparkles keep clear of: the menu and other text, so no ray crosses a word.
  function xnAvoid(box, sel) {
    const b = box && box.getBoundingClientRect(); if (!b || !b.width || !b.height) return null;
    const out = [];
    for (const el of box.querySelectorAll(sel)) { const r = el.getBoundingClientRect(); if (r.width) out.push({ x0: (r.left - b.left - 10) / b.width * 100, x1: (r.right - b.left + 10) / b.width * 100, y0: (r.top - b.top - 10) / b.height * 100, y1: (r.bottom - b.top + 10) / b.height * 100 }); }
    return out.length ? out : null;
  }
  const xnIn = (avoid, x, y) => !!avoid && avoid.some((a) => x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1);
  function xnStars(n, topPart, look, avoid, scale = 1, twinkles = 6) {
    const r = xnSeeded(19), gold = look === "newyear", [c, sp] = xnSkyStars(r, n, topPart, gold, scale, avoid); let tw = "";
    for (let i = 0; i < twinkles; i++) {
      let x = r() * 100, y = r() * topPart * 0.75;
      for (let k = 0; k < 8 && xnIn(avoid, x, y); k++) { x = r() * 100; y = r() * topPart * 0.75; }
      if (!xnIn(avoid, x, y)) tw += `<i class="xn-tw" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;animation-delay:-${(r() * 3).toFixed(1)}s;animation-duration:${(0.45 + r()).toFixed(2)}s${gold && i % 2 ? ";--tw:#F2D58A" : ""}"></i>`;
    }
    return `<svg class="xn-stars" aria-hidden="true">${c}</svg>${sp}${tw}`;
  }
  // Snow like a still winter night: six-armed crystals and rounded flakes in pale ice-white (a few large and near,
  // more small and far) among fine round specks. Crystals turn slowly as they fall; some tumble and show their edge.
  function xnSnow(n, fall, mult = 1) {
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
  function xnFlakes(n, fall, confetti) {
    if (!confetti) return xnSnow(n, fall);
    const r = Math.random, cols = ["#F2C46A", "#FFE7A8", "#D8D8E8", "#C9B8FF"]; let s = "";
    for (let i = 0; i < n; i++) {
      const d = 14 + r() * 12, st = `left:${(r() * 100).toFixed(1)}%;--d:${d.toFixed(1)}s;--dl:-${(r() * d).toFixed(1)}s;--dx:${(r() * 70 - 35).toFixed(0)}px;--fall:${typeof fall === "number" ? fall + "px" : fall};--r:${(r() * 720 - 360).toFixed(0)}deg`;
      s += `<i class="cf" style="${st};background:${cols[i % cols.length]}"></i>`;
    }
    return s;
  }
  const xnSky = (look, stars, topPart, avoid, scale, twinkles) => (look === "newyear" ? '<div class="xn-glow"></div>' : '<div class="xn-aurora"></div>') + xnStars(stars, topPart, look, avoid, scale, twinkles);
  // fireworks: a trail rises, then a burst of sparks falls away
  const XN_FW = ["#F2C46A", "#FFE7A8", "#C9B8FF", "#FF9CC0", "#9FE3FF", "#FFFFFF"];
  function xnBoom(host, x, y, size) {
    // built off-page, then added in one go: one style pass per burst instead of one per spark
    const box = document.createElement("div"); box.className = "xn-fw"; box.style.left = x + "px"; box.style.top = y + "px";
    const flash = document.createElement("i"); flash.className = "xn-flash"; box.appendChild(flash);
    const n = 22, c1 = XN_FW[Math.floor(Math.random() * 6)], c2 = XN_FW[Math.floor(Math.random() * 6)], R = size * (0.8 + Math.random() * 0.4), sparks = [];
    for (let i = 0; i < n; i++) { const p = document.createElement("i"); p.style.color = i % 2 ? c1 : c2; box.appendChild(p); sparks.push(p); }
    host.appendChild(box);
    flash.animate([{ transform: "scale(.3)", opacity: 1 }, { transform: "scale(1.6)", opacity: 0 }], { duration: 500, easing: "ease-out", fill: "forwards" });
    sparks.forEach((p, i) => {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, rr = R * (0.65 + Math.random() * 0.4), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr;
      p.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx * 1.1}px,${dy * 1.1 + size * 0.35}px) scale(.5)`, opacity: 0 }], { duration: 1500 + Math.random() * 600, easing: "cubic-bezier(.12,.7,.3,1)", fill: "forwards" });
    });
    setTimeout(() => box.remove(), 2300);
  }
  function xnFireworks(host, o) {
    let timer = 0;
    const one = () => {
      // no new bursts while the page is hidden or the window rests in the background (common.js)
      if (document.hidden || document.documentElement.classList.contains("hm-rest") || xnReduce.matches || !host.isConnected || !host.clientWidth) return;
      const W = host.clientWidth, H = host.clientHeight, x = W * (0.08 + Math.random() * 0.84), y = H * (o.top + Math.random() * o.span), y0 = H * o.from;
      const t = document.createElement("i"); t.className = "xn-trail"; t.style.left = x + "px"; t.style.top = y0 + "px"; host.appendChild(t);
      t.animate([{ transform: "translateY(0)", opacity: 0.2 }, { transform: `translateY(${y - y0}px)`, opacity: 1 }], { duration: 600 + Math.random() * 250, easing: "cubic-bezier(.25,.7,.4,1)" }).onfinish = () => { t.remove(); xnBoom(host, x, y, o.size); };
    };
    const loop = () => { one(); timer = setTimeout(loop, o.every[0] + Math.random() * (o.every[1] - o.every[0])); };
    timer = setTimeout(loop, 700);
    return () => clearTimeout(timer);
  }
  function xnPill(look, now = new Date()) {
    const m = now.getMonth(), d = now.getDate(), p = (v) => String(v).padStart(2, "0");
    if (look === "christmas") return m === 11 && d === 25 ? "Merry Christmas" : null;
    if (look !== "newyear") return null;
    if (m === 0) return `Happy New Year ${now.getFullYear()}`;
    if (m === 11 && d === 31) { const s = Math.max(0, Math.floor((new Date(now.getFullYear() + 1, 0, 1) - now) / 1000)); return `${now.getFullYear() + 1} in ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; }
    return null;
  }
  const XN_STAR = '<svg viewBox="-6 -6 12 12" aria-hidden="true"><path d="M0-5.6L1.4-1.4 5.6 0 1.4 1.4 0 5.6-1.4 1.4-5.6 0-1.4-1.4Z"/></svg>';
  const XN = { look: null, stops: [], pillTimer: 0, reduce: xnReduce.matches };
  // ---------- every other look (winter, spring, summer, autumn, Valentine's, St Patrick's, Easter, the 4th of
  // July, Halloween, Thanksgiving): a whole scene from scenes.js, shared with the website ----------
  const xnDarkMQ = matchMedia("(prefers-color-scheme: dark)");
  const xnIsDark = () => { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : xnDarkMQ.matches; };
  function clearScene() {
    if (!XN.scene) return;
    const html = document.documentElement;
    html.classList.remove("xn-on", "xn-day", "xn-night", "xn-" + XN.scene);
    ["--xn-sky1", "--xn-sky2", "--xn-sky3", "--xn-accent"].forEach((v) => html.style.removeProperty(v));
    if (XN.sceneStyle) { XN.sceneStyle.remove(); XN.sceneStyle = null; }
    XN.scene = null; XN.sceneDark = null;
  }
  function applyScene(look) {
    const out = document.body.classList.contains("out"), dark = xnIsDark();
    if (XN.look === look && XN.reduce === xnReduce.matches && XN.out === out && XN.sceneDark === dark) return;
    XN.stops.forEach((fn) => fn()); XN.stops = []; clearInterval(XN.pillTimer); XN.pillTimer = 0;
    $$(".xn-side,.xn-band,.xn-mainsky").forEach((el) => el.remove());
    document.documentElement.classList.remove("xn-on", "xn-night", "xn-christmas", "xn-newyear");
    clearScene();
    XN.look = look; XN.reduce = xnReduce.matches; XN.out = out; XN.scene = look; XN.sceneDark = dark;
    const SC = window.HMScenes, html = document.documentElement, reduce = xnReduce.matches;
    // the app sits open all day: a little calmer than the website's front pages
    const main = SC.sky(look, dark, { width: innerWidth, height: innerHeight, calm: 0.6, reduce, fall: "calc(100vh + 60px)", moonAt: [70, 9] });
    html.classList.add("xn-on", "xn-" + SC.toneOf(look, dark), "xn-" + look);
    html.style.setProperty("--xn-sky1", main.sky[0]); html.style.setProperty("--xn-sky2", main.sky[1]); html.style.setProperty("--xn-sky3", main.sky[2]); html.style.setProperty("--xn-accent", SC.accent(look));
    let css = SC.CSS + main.css + SC.cardCss(look, dark, { iso: ".card,.glist,.stat,.now-card", band: [[".card,.glist,.stat", "::after"], [".now-card", "::before"]], top: [[".card,.glist,.stat", "::before"], ["#t-now", "::before"]] }) + "html.xn-on #t-now{position:relative}html.xn-on .stats{margin-bottom:26px}";
    // the side panel and the sign-in panel: the same scene, small, with its scenery along the bottom
    const panel = (box, prefix, gh, sel) => {
      const b = box.getBoundingClientRect(), deco = document.createElement("div"); deco.className = "xn-side"; deco.setAttribute("aria-hidden", "true");
      const s = SC.sky(look, dark, { width: b.width || 240, height: b.height || 700, calm: 0.5, reduce, partScale: 0.6, noFly: true, cloudScale: 0.4, noRays: true, noSun: true, noMoon: true, noHorizon: true, prefix, seed: 31, avoid: xnAvoid(box, sel), starScale: 0.3, scale: 0.8, topPart: 70, fall: "calc(100vh + 40px)" });
      deco.style.background = s.bg; deco.innerHTML = s.html + SC.ground(look, dark, gh, { reduce }); css += s.css;
      box.prepend(deco);
      if (s.fireworks) XN.stops.push(SC.fireworks(deco, { from: 0.86, top: 0.08, span: 0.34, size: 34, every: [4200, 8500] }, s.fireworks, xnReduce));
    };
    const side = $(".side"); if (side) panel(side, "s", 128, ".brand, .nav button");
    const art = $(".signin-art"); if (art) panel(art, "g", 190, "h1, h2, h3, p, li, .brand");
    const mainEl = $("#main");
    if (mainEl) {
      const band = document.createElement("div"); band.className = "xn-band"; band.setAttribute("aria-hidden", "true");
      band.innerHTML = '<span class="xn-pill" hidden></span>'; mainEl.prepend(band);
      const pill = band.querySelector(".xn-pill");
      const tick = () => { const t = SC.pill(look); pill.hidden = !t; if (t) pill.innerHTML = t.icon + t.text; };
      tick(); XN.pillTimer = setInterval(tick, 60000);
    }
    const skyEl = document.createElement("div"); skyEl.className = "xn-mainsky sc-sky"; skyEl.setAttribute("aria-hidden", "true");
    skyEl.style.background = main.bg; skyEl.innerHTML = main.html;
    document.body.appendChild(skyEl);
    if (main.fireworks) XN.stops.push(SC.fireworks(skyEl, { from: 0.9, top: 0.08, span: 0.3, size: 60, every: [3200, 6400] }, main.fireworks, xnReduce));
    XN.sceneStyle = document.createElement("style"); XN.sceneStyle.textContent = css; document.head.appendChild(XN.sceneStyle);
  }
  xnDarkMQ.addEventListener && xnDarkMQ.addEventListener("change", () => S && applySeason(S.season));
  function applySeason(look) {
    if (look && window.HMScenes && HMScenes.has(look)) return applyScene(look);
    look = look === "christmas" || look === "newyear" ? look : null;
    const out = document.body.classList.contains("out"); // rebuilt on sign-in/out, so the sky can see where the menu is
    if (XN.look === look && XN.reduce === xnReduce.matches && XN.out === out) return;
    XN.stops.forEach((fn) => fn()); XN.stops = []; clearInterval(XN.pillTimer); XN.pillTimer = 0;
    $$(".xn-side,.xn-band,.xn-mainsky").forEach((el) => el.remove());
    clearScene();
    document.documentElement.classList.remove("xn-on", "xn-night", "xn-christmas", "xn-newyear");
    XN.look = look; XN.reduce = xnReduce.matches; XN.out = out;
    if (!look) return;
    document.documentElement.classList.add("xn-on", "xn-night", "xn-" + look);
    const fw = look === "newyear";
    // the sidebar: a night sky with pines (or a skyline) behind your name
    const side = $(".side");
    if (side) {
      const deco = document.createElement("div"); deco.className = "xn-side"; deco.setAttribute("aria-hidden", "true");
      deco.innerHTML = xnSky(look, 46, 70, xnAvoid(side, ".brand, .nav button"), 0.75) + (look === "christmas" && !xnReduce.matches ? `<div class="xn-snow">${xnFlakes(20, "calc(100vh + 40px)", false)}</div>` : "") + xnGround(look, 128);
      side.prepend(deco);
      if (fw) XN.stops.push(xnFireworks(deco, { from: 0.86, top: 0.08, span: 0.34, size: 34, every: [4200, 8500] }));
    }
    // the sign-in screen: its left panel becomes the same night, with a taller skyline or forest
    const art = $(".signin-art");
    if (art) {
      const deco = document.createElement("div"); deco.className = "xn-side"; deco.setAttribute("aria-hidden", "true");
      deco.innerHTML = xnSky(look, 70, 60, xnAvoid(art, "h1, h2, h3, p, li, .brand"), 0.85) + (look === "christmas" && !xnReduce.matches ? `<div class="xn-snow">${xnFlakes(26, "calc(100vh + 40px)", false)}</div>` : "") + xnGround(look, 190);
      art.prepend(deco);
      if (fw) XN.stops.push(xnFireworks(deco, { from: 0.9, top: 0.1, span: 0.3, size: 60, every: [2600, 5200] }));
    }
    // the greeting at the top of the main area (Merry Christmas, the New Year countdown)
    const main = $("#main");
    if (main) {
      const band = document.createElement("div"); band.className = "xn-band"; band.setAttribute("aria-hidden", "true");
      band.innerHTML = '<span class="xn-pill" hidden></span>';
      main.prepend(band);
      const pill = band.querySelector(".xn-pill");
      const tick = () => { const t = xnPill(look); pill.hidden = t === null; if (t !== null) pill.innerHTML = XN_STAR + t; };
      // ticks every second for the countdown, every minute otherwise, so an app left open overnight still greets at midnight
      tick(); XN.pillTimer = setInterval(tick, fw ? 1000 : 60000);
    }
    // the night sky behind the whole main area: aurora or glow, twinkling stars, and snow (or gold confetti)
    // falling behind the cards. Fixed to the window, so it is there in every view and wherever you scroll.
    {
      const skyEl = document.createElement("div"); skyEl.className = "xn-mainsky"; skyEl.setAttribute("aria-hidden", "true");
      // a little calmer than the website's front pages: the app sits open all day, so fewer flakes and half the sparkles hold still
      const area = innerWidth * innerHeight, stars = Math.round(Math.min(280, Math.max(80, area / 6500))), calm = 0.6;
      const falling = xnReduce.matches ? "" : fw ? xnFlakes(16, "calc(100vh + 60px)", true) : `<div class="xn-snow">${xnFlakes(Math.round(Math.min(90, Math.max(30, area / 14000)) * calm), "calc(100vh + 60px)", false)}</div>`;
      skyEl.innerHTML = xnSky(look, stars, 100, null, 1, Math.round(Math.min(22, Math.max(8, innerWidth / 70)) * calm)) + falling;
      document.body.appendChild(skyEl);
      if (fw) XN.stops.push(xnFireworks(skyEl, { from: 0.9, top: 0.08, span: 0.3, size: 60, every: [3200, 6400] }));
    }
  }
  xnReduce.addEventListener && xnReduce.addEventListener("change", () => S && applySeason(S.season));
  function render(force) {
    if (!S) return;
    const signedIn = S.account.signedIn;
    if (window.HMBoot) { HMBoot.step("render"); HMBoot.done(); }
    document.body.classList.toggle("out", !signedIn);
    $("#signin").hidden = signedIn; $("#shell").hidden = !signedIn;
    applySeason(S.season);
    if (!signedIn) { renderSignIn(); return; }
    renderSide();
    if (force) $$(".view").forEach((v) => { v._html = null; });
    if (ui.view === "today") renderToday();
    else if (ui.view === "games") renderGames();
    else if (ui.view === "history") renderHistory();
    else if (ui.view === "insights") renderInsights();
    else if (ui.view === "profile") renderProfile();
    else renderSettings();
    tickLive();
  }

  function renderSignIn() {
    $$("[data-osname]").forEach((el) => { el.textContent = "Hourmark for " + osName(); });
    $("#signin-wait").hidden = !S.account.signingIn;
    $("#signin-note").hidden = S.account.signingIn;
    $$("#signin [data-act]").forEach((b) => { b.disabled = S.account.signingIn; });
    const waiting = sessions().filter((r) => r.c === "gaming" && !r.synced).length, now = playing();
    const bits = [];
    if (now.length) bits.push(`You're playing ${now.map((g) => g.name).join(", ")} and it's being tracked.`);
    if (waiting) bits.push(`${waiting} game session${waiting > 1 ? "s are" : " is"} kept on this computer.`);
    $("#signin-kept").hidden = !bits.length;
    $("#signin-kept").textContent = bits.length ? bits.join(" ") + " They're saved to your account once you sign in." : "";
  }

  function renderSide() {
    const r = running(), live = [];
    for (const g of playing()) live.push(`<button type="button" data-view="today" style="--cat:var(--c-gaming)"><span class="dot-live"><i></i></span><span class="nm">${mini(g.name)}${esc(g.name)}</span><span class="mono" data-clockplain="${g.since}">${fmtClock(Date.now() - g.since).slice(0, 5)}</span></button>`);
    for (const a of autoNow()) live.push(`<button type="button" data-view="today" style="--cat:${catVar(a.cat)}"><span class="dot-live"><i></i></span><span class="nm">${esc(a.name)}</span><span class="mono" data-clockplain="${a.since}">${fmtClock(Date.now() - a.since).slice(0, 5)}</span></button>`);
    if (r) live.push(`<button type="button" data-view="today" style="--cat:${catVar(r.c)}"><span class="dot-live"><i></i></span><span class="nm">${esc(r.title || cat(r.c).name)}</span><span class="mono" data-clockplain="${r.s}">${fmtClock(Date.now() - r.s).slice(0, 5)}</span></button>`);
    put($("#side-live"), live.join(""));
    const n = S.account.name || "Your account", sy = S.sync;
    const line = !sy.online ? `<span class="sync off"><i></i>Offline${sy.waiting ? ` · ${sy.waiting} waiting` : ""}</span>`
      : sy.syncing ? `<span class="sync busy"><i></i>Saving…</span>`
      : sy.waiting ? `<span class="sync off"><i></i>${sy.waiting} waiting to save</span>`
      : `<span class="sync"><i></i>Saved to your account</span>`;
    const vb = S.account.badge;
    put($("#side-acct"), `${avatar(n, S.account.photo)}<span class="who"><span class="nmrow"><span class="nm">${esc(n)}</span>${badgeHTML(vb, S.account.role)}</span>${line}</span>${ownerPlate(18, "side-plate")}`);
    $("#side-acct").setAttribute("aria-label", `Settings. Signed in as ${n}${vb ? ", " + badgeSpoken(S.account.role, vb) : ""}.`);
    const rb = $("#refresh-btn");
    if (rb) {
      rb.classList.toggle("busy", refreshing || !!sy.syncing);
      const when = sy.lastSync ? new Date(sy.lastSync).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
      const title = (refreshing || sy.syncing) ? "Refreshing…"
        : !sy.online ? "Offline — Hourmark will sync when you're back online"
        : sy.error ? "Last refresh didn't finish — click to try again"
        : when ? `Refresh now · last synced ${when}` : "Refresh now";
      rb.title = title; rb.setAttribute("aria-label", title);
    }
  }
  let refreshing = false, okT = 0;

  // ---------- Today ----------
  function greeting() { const h = new Date().getHours(); return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }
  // ---------- Weekly goals ----------
  const GOAL_KINDS = { gaming: "max", study: "min", focus: "min", series: "max", youtube: "max" };
  function renderWeekGoals(list, day, now) {
    const el = $("#t-wgoals"); if (!el) return;
    const goals = (S.prefs && S.prefs.goals) || {}, set = CATS.filter((c) => goals[c.id]);
    el.hidden = !set.length;
    if (!set.length) return;
    const from = day - 6 * DAY, to = day + DAY;
    put(el, `<div class="card-head"><h3>Weekly goals</h3><span class="eyebrow wg-span">Last 7 days</span><button type="button" class="link" data-goto="settings:goals">Change</button></div>
      <ul class="wg-list">${set.map((c) => {
        const g = goals[c.id], done = sumIn(list, from, to, now, c.id), target = g.h * 60, pct = Math.min(1, done / target), max = g.k === "max";
        const over = max && done > target, met = !max && done >= target, left = Math.max(0, target - done);
        const note = max ? (over ? `${fmtHM(done - target)} over` : `${fmtHM(left)} left`) : (met ? "Reached" : `${fmtHM(left)} to go`);
        return `<li class="wg-row${over ? " over" : met ? " met" : max && pct >= 0.85 ? " near" : ""}" style="--cat:${catVar(c.id)}"><span class="wg-name"><i></i><span>${c.name}<small>${max ? "at most" : "at least"} ${target % 60 ? fmtHM(target) : fmtShort(target)}</small></span></span><span class="wg-bar" role="img" aria-label="${c.name}: ${fmtHM(done)} of ${fmtHM(target)}"><b style="width:${(pct * 100).toFixed(1)}%"></b></span><span class="wg-num"><strong>${fmtHM(done)}</strong><small>${note}</small></span></li>`;
      }).join("")}</ul>`);
  }
  function goalRowsHTML(goals) {
    return CATS.map((c) => {
      const g = goals[c.id] || { h: "", k: GOAL_KINDS[c.id] };
      return `<div class="wg-edit-row" style="--cat:${catVar(c.id)}"><span class="wg-name"><i></i>${c.name}</span><select class="input" data-wg-k="${c.id}" aria-label="${c.name}: at least or at most"><option value="min"${g.k === "min" ? " selected" : ""}>At least</option><option value="max"${g.k === "max" ? " selected" : ""}>At most</option></select><span class="wg-h"><input class="input" type="number" min="0.5" max="100" step="0.5" inputmode="decimal" data-wg-h="${c.id}" value="${g.h}" placeholder="–" aria-label="${c.name}: hours a week"><span>h a week</span></span></div>`;
    }).join("");
  }
  function readGoals() {
    const out = {};
    $$("[data-wg-h]").forEach((inp) => {
      const id = inp.dataset.wgH, h = Number(inp.value);
      if (inp.value.trim() && h >= 0.5 && h <= 100) { const q = Math.round(h * 4) / 4; if (q !== h) inp.value = q; out[id] = { h: q, k: ($(`[data-wg-k="${id}"]`) || {}).value === "max" ? "max" : "min" }; }
    });
    return out;
  }
  function renderToday() {
    const v = $("#v-today"), now = Date.now(), day = startOfDay(now), list = all(now);
    if (!v._built) {
      v.innerHTML = `<header class="page-head"><div><p class="eyebrow" id="t-date"></p><h1 id="t-hello"></h1></div><div class="head-stat"><span class="eyebrow" id="t-total-label">Tracked today</span><strong id="t-total"></strong></div></header>
        <div class="today-filters" id="t-filters" role="group" aria-label="Show"></div>
        <div class="now" id="t-now"></div>
        <div class="grid-2"><article class="card" id="t-goal"></article><article class="card"><div class="card-head"><h3>Where today went</h3></div><ul class="rows" id="t-rows"></ul></article></div>
        <article class="card wgoals" id="t-wgoals" style="margin-top:16px" hidden></article>
        <article class="card" style="margin-top:16px"><div class="card-head"><h3>Your day</h3><span class="eyebrow" id="t-span"></span></div><div class="lanes" id="t-lanes"></div></article>
        <article class="card" style="margin-top:16px"><div class="card-head"><h3>Today's sessions</h3><button type="button" class="btn ghost" data-add=""><svg><use href="#i-plus"/></svg>Add time</button></div><ul class="list" id="t-list"></ul></article>`;
      v._built = true;
    }
    $("#t-date").textContent = new Date(now).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    $("#t-hello").innerHTML = `${greeting()}, <em>${esc(S.account.name || "there")}</em>.`;
    const tf = ui.todayFilter, flist = tf ? list.filter((r) => r.c === tf) : list;
    put($("#t-filters"), `<button type="button" data-tfilter="" aria-pressed="${!tf}">Everything</button>${CATS.map((c) => `<button type="button" data-tfilter="${c.id}" aria-pressed="${tf === c.id}" style="--cat:${catVar(c.id)}"><i></i>${c.name}</button>`).join("")}`);
    $("#t-total-label").textContent = tf ? "Tracked today · " + cat(tf).name : "Tracked today";
    $("#t-total").innerHTML = `<span data-total>${fmtHM(sumIn(flist, day, day + DAY, now))}</span>`;
    renderNow();
    // goal
    const goal = S.prefs.goal, done = sumIn(list, day, day + DAY, now, "study") + sumIn(list, day, day + DAY, now, "focus");
    const pct = Math.min(1, done / goal), C = 2 * Math.PI * 54;
    put($("#t-goal"), `<div class="card-head"><h3>Daily goal</h3><button type="button" class="link" data-view="settings">Change</button></div>
      <div class="goal"><div class="ring"><svg viewBox="0 0 128 128" aria-hidden="true"><circle class="track" cx="64" cy="64" r="54"/><circle class="val" cx="64" cy="64" r="54" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"/></svg>
      <div class="mid"><strong>${Math.round(pct * 100)}%</strong><span>of ${fmtShort(goal)}</span></div></div>
      <div><b style="font:600 1.25rem var(--body);font-variant-numeric:tabular-nums">${fmtHM(done)}</b><p>of studies and focus today.</p>${done >= goal ? '<p class="done">Goal reached. Well done.</p>' : `<p>${fmtHM(goal - done)} to go.</p>`}</div></div>`);
    // weekly goals (last 7 days), set in Settings or on the website
    renderWeekGoals(list, day, now);
    // totals
    const per = CATS.map((c) => ({ c, m: sumIn(list, day, day + DAY, now, c.id) })), max = Math.max(1, ...per.map((p) => p.m));
    put($("#t-rows"), per.map((p) => `<li class="${p.m < 1 ? "zero" : ""}" style="--cat:${catVar(p.c.id)}"><svg aria-hidden="true"><use href="#${p.c.icon}"/></svg><span>${p.c.name}</span><span class="bar"><i style="transform:translateX(-${(100 - p.m / max * 100).toFixed(1)}%)"></i></span><span class="t">${fmtHM(p.m)}</span></li>`).join(""));
    renderLanes(flist, day, now);
    // sessions
    const today = flist.filter((r) => r.s < day + DAY && (r.running || (r.e || r.s) > day)).sort((a, b) => b.s - a.s);
    const emptyMsg = tf ? `No ${cat(tf).name.toLowerCase()} tracked today yet.` : "Nothing yet today. Start a timer above, or play a game and it shows up here on its own.";
    put($("#t-list"), today.length ? today.map((r) => rowHTML(r, false)).join("") : `<li class="empty" style="display:block">${emptyMsg}</li>`);
  }

  function rowHTML(r, withDay) {
    const c = cat(r.c);
    const tag = r.live ? '<span class="tag">playing</span>' : r.running ? '<span class="tag">running</span>' : r.source === "desktop" ? '<span class="tag">detected</span>' : r.source === "manual" ? '<span class="tag">added</span>' : "";
    const when = r.running ? `since ${fmtTime(r.s)}` : `${fmtTime(r.s)} – ${fmtTime(r.e || r.s)}`;
    const sub = [r.title ? c.name : "", withDay ? relDay(r.s) : "", when].filter(Boolean).join(" · ");
    return `<li style="--cat:${catVar(r.c)}"><span class="bar"></span><span class="what"><b>${r.c === "gaming" && r.title ? mini(r.title) : ""}${esc(r.title || c.name)}${tag}</b><small>${esc(sub)}</small></span>
      <span class="dur">${r.running ? `<span data-dur="${r.s}">${fmtHM((Date.now() - r.s) / MIN)}</span>` : fmtHM(r.m)}</span>
      ${r.running ? "<span></span>" : `<button type="button" class="icon-btn" data-rm="${esc(r.lid)}" aria-label="Remove ${esc(r.title || c.name)}, ${fmtHM(r.m)}"><svg><use href="#i-x"/></svg></button>`}</li>`;
  }

  function renderNow() {
    const el = $("#t-now"), r = running(), games = playing();
    const autos = autoNow();
    const away = (S.detect.away || []);
    const key = JSON.stringify([games.map((g) => [g.name, g.since]), away.map((g) => [g.name, g.since]), autos.map((a) => [a.cat, a.name, a.since]), r && [r.lid, r.c, r.title, r.s, r.planned], ui.pick, ui.len, S.detect.paused, S.detect.supported]);
    if (el._key === key) return;
    el._key = key;
    const title = $("#s-title") ? $("#s-title").value : "";
    let html = games.map((g) => `<div class="now-card live" data-key="g:${esc(g.name)}" style="--cat:var(--c-gaming)">
      <div class="now-top"><span class="dot-live"><i></i></span><span class="eyebrow">Playing now · detected automatically</span></div>
      <div class="now-main"><div><h2 class="now-title">${esc(g.name)}</h2><p class="now-sub">Started ${fmtTime(g.since)}${g.source ? " · " + esc(g.source) : ""}. Saved to your account when you close the game.</p></div><div class="now-clock">${clockHTML(g.since)}</div></div></div>`).join("");
    html += away.map((g) => `<div class="now-card away" data-key="w:${esc(g.name)}" style="--cat:var(--c-gaming)">
      <div class="now-top"><span class="eyebrow">Away · not counting</span></div>
      <div class="now-main"><div><h2 class="now-title">${esc(g.name)}</h2><p class="now-sub">Still open, but you've been away since ${fmtTime(g.since)}, so that time isn't counted. It picks up again when you're back.</p></div></div></div>`).join("");
    html += autos.map((a) => { const c = cat(a.cat); return `<div class="now-card live" data-key="a:${esc(a.cat + a.name)}" style="--cat:${catVar(a.cat)}">
      <div class="now-top"><span class="dot-live"><i></i></span><span class="eyebrow">${esc(c.name)} · noticed automatically</span></div>
      <div class="now-main"><div><h2 class="now-title">${esc(a.name)}</h2><p class="now-sub">Since ${fmtTime(a.since)}. It's saved when you move on to something else. Starting a timer yourself takes over.</p></div><div class="now-clock">${clockHTML(a.since)}</div></div></div>`; }).join("");
    if (r) {
      const c = cat(r.c);
      const others = TIMED.filter((x) => x.id !== r.c).map((x) => `<button type="button" class="chip" style="--cat:${catVar(x.id)}" data-switch="${x.id}"><svg><use href="#${x.icon}"/></svg>${x.name}</button>`).join("");
      html += `<div class="now-card live" data-key="r:${r.lid}" style="--cat:${catVar(r.c)}">
        <div class="now-top"><span class="dot-live"><i></i></span><span class="eyebrow">${c.name} · ${r.planned ? fmtShort(r.planned) + " block" : "running"}</span></div>
        <div class="now-main"><div><h2 class="now-title">${esc(r.title || c.name)}</h2><p class="now-sub">Started ${fmtTime(r.s)}${r.planned ? ` · ends at ${fmtTime(r.s + r.planned * MIN)}, with a notification` : ""}</p></div><div class="now-clock">${clockHTML(r.s)}</div></div>
        ${r.planned ? `<div class="progress"><i data-progress="${r.s}|${r.planned}"></i></div>` : ""}
        <div class="now-actions"><button type="button" class="btn stop" id="t-stop"><svg><use href="#i-stop"/></svg>Stop ${c.name}</button><span class="lbl muted" style="font-size:.84rem">Switch to</span>${others}</div></div>`;
    } else {
      const c = cat(ui.pick), now = Date.now(), day = startOfDay(now), list = all(now);
      html += `<div class="now-card starter" data-key="starter" style="--cat:${catVar(c.id)}">
        <div class="now-top"><span class="eyebrow">${games.length ? "Want to time something else too?" : "Nothing running"}</span></div>
        <h2>What are you starting?</h2>
        <div class="tiles" role="radiogroup" aria-label="What to time">${TIMED.map((x) => `<button type="button" class="tile" role="radio" aria-checked="${x.id === ui.pick}" data-pick="${x.id}" style="--cat:${catVar(x.id)}"><span class="ic"><svg><use href="#${x.icon}"/></svg></span><span><b>${x.name}</b><small>${fmtHM(sumIn(list, day, day + DAY, now, x.id))} today</small></span></button>`).join("")}</div>
        <div class="start-row"><label class="sr" for="s-title">${esc(c.ask)}</label><input class="input" id="s-title" maxlength="80" autocomplete="off" placeholder="${esc(c.ask)} (optional)" value="${esc(title)}">
          <div class="seg" role="radiogroup" aria-label="How long">${[[0, "Open"], [25, "25m"], [50, "50m"], [90, "90m"]].map(([m, l]) => `<button type="button" role="radio" aria-checked="${ui.len === m}" data-len="${m}">${l}</button>`).join("")}</div>
          <button type="button" class="btn" id="s-start"><svg><use href="#i-play"/></svg>Start ${c.name}</button></div>
        <p class="hint">${!S.detect.supported ? "Game detection works on Windows." : S.detect.paused ? 'Game detection is paused. <button type="button" class="link" data-act="setPaused" data-arg="">Turn it back on</button>' : games.length ? "" : Object.values(S.detect.autoTrack.on).some(Boolean) ? "Games, and what you chose in Settings, are noticed on their own." : 'Games don\'t need a timer: Hourmark notices when you start playing. YouTube, shows, study and work apps can be noticed too: <button type="button" class="link" data-goto="settings">turn it on in Settings</button>.'} Played on a console or another computer? <button type="button" class="link" data-add="gaming">Add it by hand</button></p></div>`;
    }
    HMMotion.morph(el, html); HMMotion.segs(el);
  }

  function renderLanes(list, day, now) {
    const items = list.filter((r) => (r.running || (r.e || r.s) > day) && r.s < day + DAY);
    const firstH = items.length ? Math.min(...items.map((r) => new Date(Math.max(r.s, day)).getHours())) : 8;
    const from = Math.max(0, Math.min(7, firstH)), to = 24, span = (to - from) * 3600000, base = day + from * 3600000;
    const pos = (t) => Math.min(100, Math.max(0, ((t - base) / span) * 100));
    $("#t-span").textContent = `${String(from).padStart(2, "0")}:00 – 24:00`;
    let html = CATS.map((c) => `<div class="lane"><span>${c.name}</span><div class="ltrack" style="--hrs:${to - from}">${items.filter((r) => r.c === c.id).map((r) => {
      const s = Math.max(r.s, base), e = r.running ? now : (r.e || r.s + r.m * MIN);
      const tip = `<b>${esc(r.title || c.name)}</b><br>${fmtTime(r.s)} – ${r.running ? "now" : fmtTime(e)} · ${fmtHM(minutesIn(r, day, day + DAY, now))}`;
      return `<i class="blk${r.running ? " live" : ""}" style="--cat:${catVar(c.id)};left:${pos(s).toFixed(2)}%;width:${Math.max(0.35, pos(e) - pos(s)).toFixed(2)}%" data-tip="${esc(tip)}" tabindex="0" aria-label="${esc((r.title || c.name) + ", " + fmtTime(r.s) + ", " + fmtHM(minutesIn(r, day, day + DAY, now)))}">${r.running ? "<b></b>" : ""}</i>`;
    }).join("")}</div></div>`).join("");
    html += `<div class="hours"><i></i><div>${Array.from({ length: Math.floor((to - from) / 3) + 1 }, (_, i) => from + i * 3).filter((h) => h <= 24).map((h) => `<span style="left:${((h - from) / (to - from) * 100).toFixed(2)}%">${String(h % 24).padStart(2, "0")}:00</span>`).join("")}</div></div>`;
    html += `<div class="now-line" style="left:calc(82px + (100% - 82px) * ${(pos(now) / 100).toFixed(4)})"></div>`;
    put($("#t-lanes"), html);
  }

  // ---------- Games ----------
  function library(now) {
    const map = new Map();
    for (const r of all(now)) {
      if (r.c !== "gaming" || !r.title) continue;
      const k = gameKey(r.title);
      if (!map.has(k)) map.set(k, { key: k, name: r.title.trim(), list: [], total: 0, last: 0, live: false });
      const g = map.get(k);
      g.list.push(r); g.total += minutesOf(r, now); g.last = Math.max(g.last, r.running ? now : (r.e || r.s)); if (r.live) g.live = true;
    }
    return [...map.values()].sort((a, b) => (b.live - a.live) || b.last - a.last);
  }
  // Your game library: a status per game and your own estimate of how long it takes to finish (hours).
  const GSTATUS = [["playing", "Playing"], ["finished", "Finished"], ["hold", "On hold"], ["dropped", "Dropped"]];
  const gstatusName = (k) => (GSTATUS.find(([id]) => id === k) || [, ""])[1];
  const libOf = (key) => (S.library || {})[key] || {};
  function renderGames() {
    const v = $("#v-games"), now = Date.now();
    const tabs = `<div class="tabs" role="tablist"><button role="tab" type="button" data-gtab="played" aria-selected="${ui.gamesTab === "played"}">Played</button><button role="tab" type="button" data-gtab="pc" aria-selected="${ui.gamesTab === "pc"}">On this PC</button></div>`;
    const head = `<header class="page-head"><div><p class="eyebrow">Your games</p><h1>Games</h1></div>${tabs}</header>`;
    if (ui.gamesTab === "pc") { put(v, head + detectionHTML()); return; }
    const lib = library(now), day = startOfDay(now), list = all(now).filter((r) => r.c === "gaming");
    const weekStart = addDays(day, -6), monthStart = startOfDay(new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1));
    const week = sumIn(list, weekStart, day + DAY, now), month = sumIn(list, monthStart, day + DAY, now), ever = list.reduce((a, r) => a + minutesOf(r, now), 0);
    const top = lib.slice().sort((a, b) => b.total - a.total)[0];
    let html = head + `<div class="stats">
      <div class="stat"><span class="eyebrow">Last 7 days</span><strong>${fmtHM(week)}</strong><small>${fmtHM(week / 7)} a day on average</small></div>
      <div class="stat"><span class="eyebrow">This month</span><strong>${fmtHM(month)}</strong><small>${new Date(now).toLocaleDateString([], { month: "long" })}</small></div>
      <div class="stat"><span class="eyebrow">All time</span><strong>${fmtShort(ever)}</strong><small>${lib.length} game${lib.length === 1 ? "" : "s"} played</small></div>
      <div class="stat"><span class="eyebrow">Most played</span><strong style="font-size:1.35rem;margin-top:12px">${top ? esc(top.name) : "–"}</strong><small>${top ? fmtShort(top.total) + " in total" : "Play something to see it here"}</small></div></div>`;
    if (!lib.length) {
      html += `<div class="card"><p class="empty">No games yet. Start any game on this PC and Hourmark tracks it on its own. You'll see it here when you close the game.<br><br><button type="button" class="btn ghost" data-gtab="pc">See the games Hourmark found</button></p></div>`;
      put(v, html); return;
    }
    if (ui.game && !lib.some((g) => g.key === ui.game)) ui.game = null;
    const counts = Object.fromEntries(GSTATUS.map(([id]) => [id, lib.filter((g) => libOf(g.key).s === id).length]));
    if (ui.gstatus && !counts[ui.gstatus]) ui.gstatus = "";
    const shown = ui.gstatus ? lib.filter((g) => libOf(g.key).s === ui.gstatus) : lib;
    const filters = `<div class="history-filters gfilters" role="group" aria-label="Show"><button type="button" data-gstatusf="" aria-pressed="${!ui.gstatus}">All games</button>${GSTATUS.filter(([id]) => counts[id]).map(([id, n]) => `<button type="button" data-gstatusf="${id}" aria-pressed="${ui.gstatus === id}">${n}<small>${counts[id]}</small></button>`).join("")}</div>`;
    const rows = shown.map((g) => {
      const spark = Array.from({ length: 14 }, (_, i) => { const d = addDays(day, i - 13); return sumIn(g.list, d, d + DAY, now); });
      const sm = Math.max(30, ...spark);
      return `<li><button type="button" data-game="${esc(g.key)}" aria-pressed="${ui.game === g.key}">${cover(g.name)}
        <span style="min-width:0"><b>${esc(g.name)}${g.live ? '<span class="live-pill"><span class="dot-live" style="width:6px;height:6px"><i></i></span>playing</span>' : ""}</b><small>${libOf(g.key).s ? `<span class="gst gst-${libOf(g.key).s}">${gstatusName(libOf(g.key).s)}</span> · ` : ""}${g.live ? "Right now" : "Last played " + relDay(g.last).replace(/^(Today|Yesterday)$/, (m) => m.toLowerCase())} · ${g.list.length} session${g.list.length === 1 ? "" : "s"}</small></span>
        <span class="spark" aria-hidden="true" title="Last 14 days">${spark.map((m) => `<i class="${m < 1 ? "z" : ""}" style="height:${m < 1 ? 2 : Math.max(12, (m / sm) * 100).toFixed(0)}%"></i>`).join("")}</span>
        <span class="tot">${fmtShort(g.total)}</span></button></li>`;
    }).join("");
    const g = lib.find((x) => x.key === ui.game);
    html += filters + `<div class="games-split${g ? " open" : ""}"><ul class="glist" aria-label="Games you've played">${rows}</ul>${g ? gameDetail(g, now) : ""}</div>`;
    put(v, html);
  }
  function gameDetail(g, now) {
    const done = g.list.filter((r) => !r.running), longest = done.reduce((a, r) => Math.max(a, r.m), 0), first = Math.min(...g.list.map((r) => r.s));
    const wk0 = (() => { const d = new Date(startOfDay(now)); const dow = (d.getDay() + 6) % 7; return addDays(d.getTime(), -dow); })();
    const weeks = Array.from({ length: 8 }, (_, i) => { const s = addDays(wk0, (i - 7) * 7); return { s, m: sumIn(g.list, s, addDays(s, 7), now) }; });
    const wm = Math.max(60, ...weeks.map((w) => w.m));
    const recent = g.list.slice().sort((a, b) => b.s - a.s).slice(0, 12);
    return `<aside class="card gdetail" aria-label="${esc(g.name)}"><div class="card-head" style="margin:0"><span class="eyebrow">${g.live ? "Playing now" : "Game"}</span><button type="button" class="icon-btn" data-game="" aria-label="Close"><svg><use href="#i-x"/></svg></button></div>
      <div class="gtitle">${cover(g.name, "cover lg")}<h2>${esc(g.name)}</h2></div>
      ${gameLibHTML(g)}
      <div class="facts"><div><small>Total</small><strong>${fmtHM(g.total)}</strong></div><div><small>Sessions</small><strong>${g.list.length}</strong></div>
      <div><small>Average session</small><strong>${done.length ? fmtHM(done.reduce((a, r) => a + r.m, 0) / done.length) : "–"}</strong></div><div><small>Longest</small><strong>${longest ? fmtHM(longest) : "–"}</strong></div>
      <div><small>First played</small><strong>${new Date(first).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</strong></div><div><small>Last played</small><strong>${g.live ? "Now" : relDay(g.last)}</strong></div></div>
      <p class="eyebrow" style="margin-bottom:10px">Last 8 weeks</p>
      <div class="weeks">${weeks.map((w, i) => `<div title="Week of ${new Date(w.s).toLocaleDateString([], { month: "short", day: "numeric" })}: ${fmtHM(w.m)}"><i class="${w.m < 1 ? "z" : ""}" style="height:${w.m < 1 ? 3 : Math.max(6, (w.m / wm) * 100).toFixed(0)}%;animation-delay:${i * 40}ms"></i><span>${i === 7 ? "This wk" : new Date(w.s).toLocaleDateString([], { month: "numeric", day: "numeric" })}</span></div>`).join("")}</div>
      <p class="eyebrow" style="margin:22px 0 4px">Recent sessions</p><ul class="list">${recent.map(gameRow).join("")}</ul></aside>`;
  }
  function gameLibHTML(g) {
    const e = libOf(g.key), h = e.h || 0, pct = h ? Math.min(1, g.total / (h * 60)) : 0;
    const editing = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.ghours === g.key;
    const note = !h ? "Add how long it takes to finish, and see how far along you are."
      : e.s === "finished" ? `Finished in ${fmtShort(g.total)}${g.total > h * 60 ? `, ${fmtShort(g.total - h * 60)} more than you expected` : ""}.`
      : g.total >= h * 60 ? `${fmtShort(g.total)} played, past your ${h}h estimate.` : `${fmtShort(g.total)} of about ${h}h · ${Math.round(pct * 100)}%`;
    return `<div class="glib"><div class="seg gstatus" role="radiogroup" aria-label="Status of ${esc(g.name)}">${GSTATUS.map(([id, n]) => `<button type="button" role="radio" aria-checked="${e.s === id}" data-gstatus="${esc(g.key)}" data-gs="${id}">${n}</button>`).join("")}</div>
      <div class="glen"><label for="gh-${esc(g.key)}">Time to finish</label><span class="glen-in"><input class="input" id="gh-${esc(g.key)}" type="number" min="1" max="5000" step="1" inputmode="numeric" placeholder="–" value="${editing ? esc(document.activeElement.value) : h || ""}" data-ghours="${esc(g.key)}" aria-label="Hours to finish ${esc(g.name)}"><span>hours</span></span></div>
      ${h ? `<div class="gprog" role="img" aria-label="${esc(note)}"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>` : ""}<p class="gnote">${esc(note)}</p></div>`;
  }
  function gameRow(r) {
    const tag = r.live ? '<span class="tag">playing</span>' : r.source === "desktop" ? '<span class="tag">detected</span>' : r.source === "manual" ? '<span class="tag">added</span>' : "";
    const when = r.running ? "since " + fmtTime(r.s) : fmtTime(r.s) + " – " + fmtTime(r.e || r.s);
    return `<li style="--cat:var(--c-gaming)"><span class="bar"></span><span class="what"><b>${esc(relDay(r.s))}${tag}</b><small>${when}</small></span><span class="dur">${r.running ? `<span data-dur="${r.s}">${fmtHM((Date.now() - r.s) / MIN)}</span>` : fmtHM(r.m)}</span>
      ${r.running ? "<span></span>" : `<button type="button" class="icon-btn" data-rm="${esc(r.lid)}" aria-label="Remove this session, ${fmtHM(r.m)}"><svg><use href="#i-x"/></svg></button>`}</li>`;
  }
  function detectionHTML() {
    const d = S.detect, ign = new Set(d.ignored);
    const activeRename = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.rename : null;
    if (activeRename) return $("#v-games")._html; // don't redraw under the cursor while a name is being edited
    return `<div class="detect-grid"><div class="stack">
      <article class="card"><div class="setrow"><div><strong>Track games automatically</strong><small>Hourmark checks every few seconds which game is open. Nothing else about your PC is saved.</small></div><input type="checkbox" class="switch" role="switch" data-toggle="setPaused" aria-label="Track games automatically"${d.paused ? "" : " checked"}${d.supported ? "" : " disabled"}></div>
        <div class="setrow"><div><strong>Playing now</strong>${d.paused ? "<small>Paused.</small>" : !d.playing.length ? "<small>No game open right now.</small>" : ""}</div></div>
        ${d.playing.length ? `<ul class="plist">${d.playing.map((g) => `<li class="playing"><span class="dot-live"><i></i></span>${cover(g.name, "cover sm")}<span class="nm">${esc(g.name)}</span><span class="mono muted" data-clockplain="${g.since}">${fmtClock(Date.now() - g.since).slice(0, 5)}</span></li>`).join("")}</ul>` : ""}</article>
      <article class="card"><div class="card-head"><h3>Added by you</h3><button type="button" class="btn ghost" data-act="addProgram"><svg><use href="#i-plus"/></svg>Add a game</button></div>
        <p class="muted" style="margin:0 0 10px;font-size:.88rem">A game Hourmark doesn't find on its own? Pick its program (the .exe) and give it a name.</p>
        <ul class="plist">${d.custom.length ? d.custom.map((c) => `<li><input type="text" class="input" maxlength="60" value="${esc(c.name)}" data-rename="${esc(c.exe)}" title="${esc(c.exe)}" aria-label="Name for ${esc(c.exe)}"><button type="button" class="link danger" data-rmprog="${esc(c.exe)}">Remove</button></li>`).join("") : '<li class="muted" style="font-size:.88rem">Nothing added yet.</li>'}</ul></article></div>
      <article class="card"><div class="card-head"><h3>Found on this PC</h3><button type="button" class="link" data-act="rescan">Look again</button></div>
        <p class="muted" style="margin:0 0 10px;font-size:.88rem">From Steam, Epic and GOG. Xbox, Riot, EA and Ubisoft games are recognised when they start. Turn off any you don't want tracked.</p>
        <ul class="plist">${d.library.length ? d.library.map((g) => `<li>${cover(g.name, "cover sm")}<span class="nm">${esc(g.name)}</span><span class="src">${esc(g.source)}</span><input type="checkbox" class="switch" role="switch" data-track="${esc(g.name)}" aria-label="Track ${esc(g.name)}"${ign.has(g.name) ? "" : " checked"}></li>`).join("") : `<li class="muted" style="font-size:.88rem">${d.supported ? (isLinux() ? "No Steam or Heroic games found." : "No Steam, Epic or GOG games found.") : "Game detection works on Windows."}</li>`}</ul></article></div>`;
  }

  // ---------- History ----------
  function renderHistory() {
    const v = $("#v-history"), now = Date.now(), today = startOfDay(now);
    const list = all(now).filter((r) => !ui.filter || r.c === ui.filter);
    const m0 = ui.month, mDate = new Date(m0), m1 = startOfDay(new Date(mDate.getFullYear(), mDate.getMonth() + 1, 1));
    const earliest = startOfDay(new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 2, 1));
    const lead = (mDate.getDay() + 6) % 7, days = Math.round((m1 - m0) / DAY);
    const totals = Array.from({ length: days }, (_, i) => { const d = addDays(m0, i); return sumIn(list, d, addDays(d, 1), now); });
    const maxD = Math.max(60, ...totals);
    const cells = Array.from({ length: lead }, () => "<span></span>").concat(totals.map((m, i) => {
      const d = addDays(m0, i), future = d > today, vv = future ? 0 : Math.min(1, m / maxD);
      return `<button type="button" class="day${d === today ? " today" : ""}${vv > .55 ? " hot" : ""}" style="--v:${vv.toFixed(3)}" data-day="${d}" aria-pressed="${ui.day === d}"${future ? " disabled" : ""} aria-label="${new Date(d).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}: ${fmtHM(m)}"><span class="n">${i + 1}</span><span class="h">${m >= 1 ? fmtShort(m) : ""}</span></button>`;
    })).join("");
    const past = totals.filter((_, i) => addDays(m0, i) <= today), sum = past.reduce((a, b) => a + b, 0);
    const best = past.length ? past.indexOf(Math.max(...past)) : -1;
    const mix = CATS.map((c) => ({ c, m: sumIn(all(now), m0, m1, now, c.id) })).filter((x) => !ui.filter || x.c.id === ui.filter);
    const mixSum = mix.reduce((a, x) => a + x.m, 0);
    // selected day
    const d = ui.day, dl = list.filter((r) => r.s < addDays(d, 1) && (r.running || (r.e || r.s) > d)).sort((a, b) => a.s - b.s);
    const dTot = sumIn(list, d, addDays(d, 1), now), dMix = CATS.map((c) => ({ c, m: sumIn(list, d, addDays(d, 1), now, c.id) })).filter((x) => x.m >= 1);
    put(v, `<header class="page-head"><div><p class="eyebrow">The last three months</p><h1>History</h1></div><button type="button" class="btn" data-add=""><svg><use href="#i-plus"/></svg>Add time</button></header>
      <div class="history-filters" role="group" aria-label="Show"><button type="button" data-filter="" aria-pressed="${!ui.filter}">Everything</button>${CATS.map((c) => `<button type="button" data-filter="${c.id}" aria-pressed="${ui.filter === c.id}" style="--cat:${catVar(c.id)}"><i></i>${c.name}</button>`).join("")}</div>
      <div class="hist"><article class="card"><div class="cal-head"><button type="button" class="icon-btn" data-month="-1" aria-label="Previous month"${m0 <= earliest ? " disabled" : ""}><svg><use href="#i-left"/></svg></button><h3>${mDate.toLocaleDateString([], { month: "long", year: "numeric" })}</h3><button type="button" class="icon-btn" data-month="1" aria-label="Next month"${m1 > today ? " disabled" : ""}><svg><use href="#i-right"/></svg></button></div>
        <div class="cal">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => `<span class="wd">${w}</span>`).join("")}${cells}</div>
        <div class="mix" aria-hidden="true">${mixSum ? mix.filter((x) => x.m > 0).map((x) => `<i style="--cat:${catVar(x.c.id)};width:${(x.m / mixSum * 100).toFixed(2)}%" title="${x.c.name} ${fmtHM(x.m)}"></i>`).join("") : ""}</div>
        <div class="month-sum"><div><small>Total</small><strong>${fmtHM(sum)}</strong></div><div><small>Daily average</small><strong>${fmtHM(past.length ? sum / past.length : 0)}</strong></div><div><small>Best day</small><strong>${best >= 0 && past[best] >= 1 ? new Date(addDays(m0, best)).toLocaleDateString([], { month: "short", day: "numeric" }) + " · " + fmtShort(past[best]) : "–"}</strong></div></div></article>
        <article class="card"><span class="eyebrow">${relDay(d)}</span><h3 style="font-size:1.6rem;margin-top:6px">${new Date(d).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</h3>
          <p class="muted" style="margin:4px 0 0">${dTot >= 1 ? fmtHM(dTot) + " tracked" : "Nothing tracked"}${ui.filter ? " · " + cat(ui.filter).name : ""}</p>
          ${dMix.length ? `<div class="mix">${dMix.map((x) => `<i style="--cat:${catVar(x.c.id)};width:${(x.m / dTot * 100).toFixed(2)}%" title="${x.c.name} ${fmtHM(x.m)}"></i>`).join("")}</div>` : '<div style="height:16px"></div>'}
          <ul class="list">${dl.length ? dl.map((r) => rowHTML(r, false)).join("") : '<li class="empty" style="display:block">No sessions on this day.</li>'}</ul></article></div>`);
  }

  // ---------- Insights ----------
  // Patterns in your time, worked out here from your own sessions: streaks, a year of days, the last 7 days
  // next to the 7 before, when in the day and week your time goes, and your games of the last 30 days.
  // Days older than History's three months come as totals per day (S.older), kept by the app.
  const YEAR = 364;
  function perDay(list, now, id) {
    const out = new Map();
    for (const r of list) {
      if (id && r.c !== id) continue;
      const end = r.running ? now : (r.e || r.s + (r.m || 0) * MIN);
      for (let d = startOfDay(r.s); d < end; d = addDays(d, 1)) {
        const m = minutesIn(r, d, addDays(d, 1), now);
        if (m > 0) { const k = isoDay(d); out.set(k, (out.get(k) || 0) + m); }
      }
    }
    for (const [k, cats] of Object.entries(S.older || {})) {
      const m = id ? (cats[id] || 0) : Object.values(cats).reduce((a, b) => a + b, 0);
      if (m > 0) out.set(k, (out.get(k) || 0) + m);
    }
    return out;
  }
  function streaks(days, today) {
    const has = (t) => (days.get(isoDay(t)) || 0) >= 1;
    const todayDone = has(today);
    let cur = 0;
    for (let d = todayDone ? today : addDays(today, -1); has(d) && cur <= YEAR; d = addDays(d, -1)) cur++;
    let best = 0, run = 0, bestEnd = 0;
    for (let i = YEAR; i >= 0; i--) { const t = addDays(today, -i); if (has(t)) { run++; if (run > best) { best = run; bestEnd = t; } } else run = 0; }
    return { cur, todayDone, best, bestEnd };
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;
  const dateShort = (t) => new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
  function heatHTML(days, today, id) {
    const monday = (t) => addDays(t, -((new Date(t).getDay() + 6) % 7));
    const start = addDays(monday(today), -52 * 7), earliest = startOfDay(new Date(new Date(today).getFullYear(), new Date(today).getMonth() - 2, 1));
    const vals = [...days.entries()].filter(([k, m]) => m >= 1).map(([, m]) => m).sort((a, b) => a - b);
    const ref = vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.9))] : 60;
    const level = (m) => (m < 1 ? 0 : m < ref * 0.25 ? 1 : m < ref * 0.5 ? 2 : m < ref * 0.8 ? 3 : 4);
    let cells = "", lastMonth = -1; const labels = [];
    for (let w = 0; w < 53; w++) {
      const wk = addDays(start, w * 7), mo = new Date(wk).getMonth();
      if (mo !== lastMonth && w < 51) { labels.push([w, new Date(wk).toLocaleDateString([], { month: "short" })]); lastMonth = mo; }
      for (let d = 0; d < 7; d++) {
        const t = addDays(wk, d);
        if (t > today) { cells += '<i class="fut"></i>'; continue; }
        const m = days.get(isoDay(t)) || 0, l = level(m), open = t >= earliest;
        cells += `<i style="--l:${l}"${open ? ` data-hday="${t}"` : ""} data-tip="<b>${esc(new Date(t).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" }))}</b><br>${m >= 1 ? fmtHM(m) : "Nothing tracked"}"${t === today ? ' class="today"' : ""}></i>`;
      }
    }
    // a month that only just shows at the start would squeeze its label against the next one: keep the later
    const months = labels.filter((l, i) => !labels[i + 1] || labels[i + 1][0] - l[0] >= 3).map(([w, n]) => `<span style="grid-column:${w + 1}">${n}</span>`).join("");
    const what = id ? cat(id).name.toLowerCase() : "tracked time";
    return `<div class="heat" style="--hc:${id ? catVar(id) : "var(--accent)"}"><div class="heat-months" aria-hidden="true">${months}</div>
      <div class="heat-body"><div class="heat-wd" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
      <div class="heat-grid" role="img" aria-label="Every day of the last year, darker on days with more ${esc(what)}.">${cells}</div></div>
      <div class="heat-legend" aria-hidden="true"><span>Less</span>${[0, 1, 2, 3, 4].map((l) => `<i style="--l:${l}"></i>`).join("")}<span>More</span></div></div>`;
  }
  function weekCompareHTML(list, today, now) {
    const a0 = addDays(today, -6), a1 = addDays(today, 1), b0 = addDays(today, -13);
    const rows = CATS.map((c) => ({ c, now: sumIn(list, a0, a1, now, c.id), before: sumIn(list, b0, a0, now, c.id) })).filter((x) => x.now >= 1 || x.before >= 1);
    const tNow = rows.reduce((s, x) => s + x.now, 0), tBefore = rows.reduce((s, x) => s + x.before, 0);
    const diff = (n, b) => { const d = Math.round(n - b); return Math.abs(d) < 5 ? "about the same" : `${fmtHM(Math.abs(d))} ${d > 0 ? "more" : "less"}`; };
    const mx = Math.max(60, ...rows.map((x) => Math.max(x.now, x.before)));
    return `<div class="card-head"><h3>Your week</h3><span class="eyebrow">Last 7 days · the 7 before</span></div>
      ${rows.length ? `<p class="wk-total"><strong>${fmtHM(tNow)}</strong> in the last 7 days, ${diff(tNow, tBefore)}${Math.abs(Math.round(tNow - tBefore)) < 5 ? " as" : " than"} the 7 days before.</p>
      <ul class="wk-list">${rows.map((x) => `<li style="--cat:${catVar(x.c.id)}"><span class="wk-name"><i></i>${x.c.name}</span>
        <span class="wk-bars" role="img" aria-label="${x.c.name}: ${fmtHM(x.now)} in the last 7 days, ${fmtHM(x.before)} in the 7 before"><b style="width:${(x.now / mx * 100).toFixed(1)}%"></b><s style="width:${(x.before / mx * 100).toFixed(1)}%"></s></span>
        <span class="wk-num"><strong>${fmtHM(x.now)}</strong><small>${diff(x.now, x.before)}</small></span></li>`).join("")}</ul>
      <p class="wk-key" aria-hidden="true"><span><i class="k-now"></i>Last 7 days</span><span><i class="k-before"></i>The 7 before</span></p>`
      : '<p class="empty">Nothing tracked in the last two weeks yet.</p>'}`;
  }
  function rhythmHTML(list, today, now, id) {
    const from = addDays(today, -83), to = addDays(today, 1); // 12 weeks
    const hours = Array(24).fill(0), wd = Array(7).fill(0);
    for (const r of list) {
      if (id && r.c !== id) continue;
      const s = Math.max(r.s, from), e = Math.min(r.running ? now : (r.e || r.s + (r.m || 0) * MIN), to);
      for (let t = s; t < e; ) {
        const d = new Date(t), next = new Date(d); next.setMinutes(0, 0, 0); next.setHours(d.getHours() + 1);
        const m = (Math.min(e, next.getTime()) - t) / MIN;
        hours[d.getHours()] += m; wd[(d.getDay() + 6) % 7] += m;
        t = next.getTime();
      }
    }
    const total = hours.reduce((a, b) => a + b, 0);
    if (total < 30) return `<div class="card-head"><h3>When your time goes</h3><span class="eyebrow">Last 12 weeks</span></div><p class="empty">Once you've tracked a little more, this shows the hours and days you're most active.</p>`;
    // the busiest three hours in a row (wrapping past midnight)
    let peak = 0, at = 0;
    for (let h = 0; h < 24; h++) { const m = hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24]; if (m > peak) { peak = m; at = h; } }
    const hh = (h) => String(h % 24).padStart(2, "0") + ":00";
    const hm = Math.max(...hours), wm = Math.max(...wd), names = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
    const topDay = wd.indexOf(wm);
    return `<div class="card-head"><h3>When your time goes</h3><span class="eyebrow">Last 12 weeks</span></div>
      <p class="rh-say">Busiest between <strong>${hh(at)} and ${hh(at + 3)}</strong>, and on <strong>${names[topDay]}</strong> (${fmtHM(wm / 12)} on average).</p>
      <div class="rh-hours" role="img" aria-label="Time by hour of the day">${hours.map((m, h) => `<i class="${m < 1 ? "z" : ""}" style="height:${m < 1 ? 3 : Math.max(6, (m / hm) * 100).toFixed(0)}%" data-tip="${String(h).padStart(2, "0")}:00 – ${String((h + 1) % 24).padStart(2, "0")}:00<br>${fmtHM(m / 12)} a week on average"></i>`).join("")}</div>
      <div class="rh-axis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
      <div class="rh-days" role="img" aria-label="Time by day of the week">${wd.map((m, i) => `<div data-tip="${names[i]}: ${fmtHM(m / 12)} on average"><i class="${m < 1 ? "z" : ""}" style="height:${m < 1 ? 3 : Math.max(6, (m / wm) * 100).toFixed(0)}%"></i><span>${names[i].slice(0, 3)}</span></div>`).join("")}</div>`;
  }
  function topGamesHTML(now, today) {
    const from = addDays(today, -29), to = addDays(today, 1);
    const games = library(now).map((g) => {
      const list = g.list.filter((r) => minutesIn(r, from, to, now) > 0), done = list.filter((r) => !r.running);
      return { g, m: sumIn(list, from, to, now), n: list.length, avg: done.length ? done.reduce((a, r) => a + r.m, 0) / done.length : 0 };
    }).filter((x) => x.m >= 1).sort((a, b) => b.m - a.m).slice(0, 5);
    const mx = Math.max(1, ...games.map((x) => x.m));
    return `<div class="card-head"><h3>Your games</h3><span class="eyebrow">Last 30 days</span></div>
      ${games.length ? `<ul class="tg-list">${games.map((x) => `<li><button type="button" data-igame="${esc(x.g.key)}">${cover(x.g.name, "cover sm")}<span class="tg-name"><b>${esc(x.g.name)}</b><small>${plural(x.n, "session")}${x.avg ? " · " + fmtHM(x.avg) + " on average" : ""}</small></span><span class="tg-bar"><i style="width:${(x.m / mx * 100).toFixed(1)}%"></i></span><span class="tg-tot">${fmtHM(x.m)}</span></button></li>`).join("")}</ul>`
      : '<p class="empty">No games in the last 30 days.</p>'}`;
  }
  function renderInsights() {
    const v = $("#v-insights"), now = Date.now(), today = startOfDay(now), f = ui.ifilter, list = all(now);
    const days = perDay(list, now, f), st = streaks(days, today);
    const keys = [...days.keys()].filter((k) => days.get(k) >= 1).sort(), first = keys.length ? startOfDay(new Date(keys[0] + "T00:00")) : today;
    const span = Math.min(YEAR + 1, Math.round((today - Math.max(first, addDays(today, -YEAR))) / DAY) + 1);
    const active = keys.filter((k) => startOfDay(new Date(k + "T00:00")) >= addDays(today, -YEAR)).length;
    const name = f ? cat(f).name.toLowerCase() : "tracked time";
    const fl = `<div class="history-filters" role="group" aria-label="Show"><button type="button" data-ifilter="" aria-pressed="${!f}">Everything</button>${CATS.map((c) => `<button type="button" data-ifilter="${c.id}" aria-pressed="${f === c.id}" style="--cat:${catVar(c.id)}"><i></i>${c.name}</button>`).join("")}</div>`;
    const stats = `<div class="stats">
      <div class="stat"><span class="eyebrow">Current streak</span><strong>${plural(st.cur, "day")}</strong><small>${!st.cur ? "None going right now" : st.todayDone ? "In a row, including today" : "In a row, up to yesterday"}</small></div>
      <div class="stat"><span class="eyebrow">Best streak</span><strong>${plural(st.best, "day")}</strong><small>${!st.best ? "In the last year" : st.best === st.cur && st.cur ? "That's this one" : "Ended " + dateShort(st.bestEnd)}</small></div>
      <div class="stat"><span class="eyebrow">Active days</span><strong>${active}</strong><small>${span > YEAR ? "of the last 365" : `of ${plural(span, "day")} since you started`}</small></div>
      <div class="stat"><span class="eyebrow">Daily average</span><strong>${fmtHM(active ? [...days.entries()].filter(([k]) => startOfDay(new Date(k + "T00:00")) >= addDays(today, -YEAR)).reduce((a, [, m]) => a + m, 0) / active : 0)}</strong><small>On days with ${esc(name)}</small></div></div>`;
    put(v, `<header class="page-head"><div><p class="eyebrow">Patterns in your time</p><h1>Insights</h1></div></header>${fl}${stats}
      <article class="card"><div class="card-head"><h3>The last year</h3><span class="eyebrow">${f ? esc(cat(f).name) : "Everything"}</span></div>${heatHTML(days, today, f)}</article>
      <div class="ins-grid"><article class="card">${weekCompareHTML(list, today, now)}</article><article class="card">${rhythmHTML(list, today, now, f)}</article></div>
      ${!f || f === "gaming" ? `<article class="card" style="margin-top:16px">${topGamesHTML(now, today)}</article>` : ""}`);
  }

  // ---------- Settings ----------
  // Settings: what else Hourmark notices on its own (off until turned on, per category).
  const AUTO_TEXT = {
    youtube: ["YouTube", "YouTube in any browser, or the YouTube app."],
    series: ["Series and shows", "Netflix, Disney+, Prime Video, Max and more."],
    study: ["Studies", "Anki, Quizlet, Duolingo, Khan Academy and more."],
    focus: ["Focus", "VS Code, Word, Excel, Figma, Notion and more."]
  };
  function autoCardHTML() {
    const d = S.detect, at = d.autoTrack, off = new Set(at.off);
    const rows = d.autoCatalog.map(({ cat: id, rules }) => {
      const [label, sub] = AUTO_TEXT[id], on = !!at.on[id], mine = at.custom.filter((c) => c.cat === id);
      const list = on ? `<details class="auto-list" data-open-key="${id}"${ui.autoOpen === id ? " open" : ""}><summary>What counts as ${esc(label.toLowerCase())} (${rules.filter((r) => !off.has(r.id)).length + mine.length})</summary>
        <ul class="plist">${rules.map((r) => `<li><span class="nm">${esc(r.name)}</span><span class="src">${esc(r.how)}</span><input type="checkbox" class="switch" role="switch" data-autorule="${esc(r.id)}" aria-label="Count ${esc(r.name)}"${off.has(r.id) ? "" : " checked"}></li>`).join("")}
        ${mine.map((c) => `<li><span class="nm">${esc(c.name)}</span><span class="src">added by you · ${c.kind === "app" ? "app" : "website"}</span><button type="button" class="link danger" data-auto-remove="${esc(c.id)}">Remove</button></li>`).join("")}</ul>
        <div class="auto-add"><label class="sr" for="auto-site-${id}">Website to count as ${esc(label)}</label><input class="input" id="auto-site-${id}" data-auto-site-input="${id}" maxlength="40" placeholder="A website, like Moodle" autocomplete="off"><button type="button" class="btn ghost" data-auto-site="${id}">Add website</button><button type="button" class="btn ghost" data-auto-app="${id}">Add an app</button></div></details>` : "";
      return `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#${cat(id).icon}"/></svg></span><div><strong>${esc(label)}</strong><small>${esc(sub)}</small></div><input type="checkbox" class="switch" role="switch" data-auto="${id}" aria-label="Notice ${esc(label)} automatically"${on ? " checked" : ""}${d.autoSupported ? "" : " disabled"}></div>${list}`;
    }).join("");
    return `<article class="card set-list" id="auto-card" data-title="Tracking"><h3>Also track automatically</h3>
      <p class="muted auto-intro">Hourmark can notice these the way it notices games. It only looks at the window you're using, and saves the category and the app or site name. Never page titles, video names or web addresses. Studies and focus pause after 5 minutes away from the keyboard, and a timer you start yourself always takes over.${d.autoSupported ? "" : d.autoReason === "wayland" ? " On Linux this needs an X11 desktop session: Wayland, which this desktop uses, doesn't let apps see which window is in front. Timers you start yourself still work."
        : d.autoReason === "noxprop" ? " On Linux this needs the small xprop tool (the x11-utils package) installed." : " This works on Windows."}</p>${rows}</article>`;
  }

  // ---------- premium rank plates (owner only for now) ----------
  // The plates script loads only for the owner, the first time Settings is opened; the server works out the ranks.
  const plates = { data: null, err: "", busy: false };
  function loadPlates() {
    if (plates.data || plates.busy) return;
    plates.busy = true; plates.err = "";
    Promise.all([ensurePremium(), act("ranks")]).then(([, r]) => { if (r.ok) plates.data = r.ranks; else plates.err = r.error || "Couldn't load your ranks."; })
      .catch((e) => { plates.err = e.message || "Couldn't load your ranks."; })
      .finally(() => { plates.busy = false; render(true); });
  }
  const hrs = (h, up) => { const r = (x) => (up ? Math.ceil(x - 1e-9) : Math.floor(x + 1e-9)); return (h >= 10 ? r(h).toLocaleString() : (r(h * 10) / 10).toLocaleString()) + " h"; };
  function platesCardHTML() {
    const head = `<h3>Rank plates</h3><p class="muted rk-intro">Earned from the hours Hourmark measures: games it detected, and timers. Time typed in by hand doesn't count.</p>`;
    if (!plates.data || !window.HMPlates) { if (!plates.err) loadPlates(); return `<article class="card">${head}<p class="muted" role="status">${plates.err ? esc(plates.err) + ' <button type="button" class="link" data-plates-retry>Try again</button>' : "Loading your ranks…"}</p></article>`; }
    const P = window.HMPlates, d = plates.data;
    const box = (r, key) => `<div class="rk"><p class="rk-label">${esc(r.label)}</p><div class="rk-plate">${r.ranked ? memo("q", { style: r.plate, title: r.title, division: r.division, height: 22, key }) : '<span class="muted">Not ranked yet</span>'}</div>
      <p class="rk-hours"><strong>${hrs(r.hours)}</strong> · ${r.top ? "The highest rank." : `${hrs(Math.max(0, r.next.at - r.hours), true)} to ${esc(r.next.title)} ${esc(r.next.division)}`}</p><div class="rk-bar" role="progressbar" aria-label="${esc(r.label)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.progress * 100)}"><i style="transform:scaleX(${r.progress.toFixed(3)})"></i></div></div>`;
    const list = (L, key) => L.tiers.map((t, i) => `<li><span class="rk-plate">${memo("q", { style: t.plate, title: t.title, height: 17, key: key + i })}</span><span><strong>${esc((P.styles.find((x) => x.id === t.plate) || {}).name || t.title)}</strong><small>Tier ${i + 1} · III ${t.at[0].toLocaleString()} h · II ${t.at[1].toLocaleString()} h · I ${t.at[2].toLocaleString()} h</small></span></li>`).join("");
    const ORDER = ["none", "hq", "nova", "bloom", "frost", "ember", "crescent", "sigil", "lantern", "tome", "hourglass", "astrolabe", "laurel"], cur = S.account.plate || "hq";
    const choices = (d.choices || []).slice().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    const nameOf = (id) => id === "none" ? "No plate" : id === "hq" ? "HQ. No.1 butterfly" : ((P.styles.find((x) => x.id === id) || {}).name || id);
    const inUse = choices.find((c) => c.id === cur) || { id: "none", none: true };
    const prev = (c, h, key, text) => c.none ? `<span class="pc-none">No plate</span>` : onePlate(c.id, h, key, c.owner ? null : text || c);
    const pick = `<article class="card pc-card"><h3 id="pc-h">Your plate</h3>
      <div class="pc-use"><div class="pc-big">${prev(inUse, 22, "pcuse", S.account.plateText)}</div><span class="pc-inuse">In use</span><strong>${esc(nameOf(inUse.id))}</strong></div>
      <div class="pc-grid" role="radiogroup" aria-labelledby="pc-h">${choices.map((c) => `<button type="button" role="radio" class="pc-opt" data-plate-opt="${c.id}" data-plate-title="${esc(c.title)}" data-plate-div="${esc(c.division || "")}" aria-checked="${cur === c.id}" aria-label="${esc(nameOf(c.id))}"><span class="pc-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></span><span class="pc-prev">${prev(c, 15, "pc" + c.id)}</span></button>`).join("")}</div>
      <p class="muted pc-note">${S.account.role === "owner" ? "As the owner you can pick any plate; members pick from the plates they've earned." : choices.length > 1 ? "You can pick any plate you've earned." : "Your first plate comes at 10 hours of games or 5 hours of studying, counted from the time Hourmark measures."} A rank plate shows your step in it, and moves up with you.</p></article>`;
    return pick + `<article class="card">${head}<div class="rk-grid">${box(d.games, "rkg")}${box(d.study, "rks")}</div>
      <details class="rk-all"><summary>All plates</summary><p class="rk-sub">Games</p><ul class="rk-list">${list(d.ladders.games, "lg")}</ul><p class="rk-sub">Studies</p><ul class="rk-list">${list(d.ladders.study, "ls")}</ul></details></article>`;
  }

  // ---------- Profile: the account, badges, and (premium) rank plates ----------
  // Frame rate: automatic (the screen's own refresh rate) or a limit up to 720 frames a second.
  const FPS_OPTS = [30, 60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 280, 300, 360, 480, 500, 540, 600, 720];
  function fpsRowsHTML(p) {
    const hz = (S.display && S.display.hz) || 60, auto = p.fpsAuto !== false, lim = Number(p.fpsLimit) || 60;
    const list = [...new Set([...FPS_OPTS, hz, lim])].filter((x) => x >= 15 && x <= 720).sort((a, b) => a - b);
    const note = auto ? "Turn automatic off to choose your own limit." : lim > hz ? `This screen shows up to ${hz} frames a second, so above ${hz} looks the same as ${hz}.` : lim === hz ? "The same as this screen's refresh rate." : "Animations update at most this many times a second.";
    return `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-fps"/></svg></span><div><strong>Match my screen's refresh rate</strong><small>Automatic. This screen: ${hz} Hz. Follows the window when you move it to another screen.</small></div><input type="checkbox" class="switch" role="switch" data-toggle="fpsAuto" aria-label="Match my screen's refresh rate"${auto ? " checked" : ""}></div>
        <div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-gauge"/></svg></span><div><strong>Frame rate limit</strong><small>${note}</small></div><select class="input" data-fps aria-label="Frame rate limit"${auto ? " disabled" : ""}>${list.map((x) => `<option value="${x}"${x === (auto ? hz : lim) ? " selected" : ""}>${x} fps${x === hz ? " (this screen)" : ""}</option>`).join("")}</select></div>`;
  }

  // ---------- Cursor picker (Profile) ----------
  // Each choice shows its normal arrow and its "clickable" look; resting the mouse on a choice tries it on.
  const CURSOR_SETS = [
    { id: "calm", name: "Calm", about: "Cream with an ink outline" },
    { id: "ink", name: "Ink", about: "Charcoal with a cream outline" },
    { id: "sky", name: "Sky", about: "Soft blue with a sparkle" },
    { id: "pixel", name: "Pixel", about: "Crisp retro pixels" },
    { id: "kawaii", name: "Kawaii", about: "Pink pixels with Mochi · only yours", owner: true },
    { id: "system", name: "Normal pointer", about: "Your computer's own" }
  ];
  const HOT = { calm: ["4 4", "4 4"], ink: ["4 4", "4 4"], sky: ["4 4", "4 4"], pixel: ["3 3", "9 2"], kawaii: ["3 3", "9 2"] };
  const curImg = (id, k) => `<img src="cursors/${id}-${k}.png" srcset="cursors/${id}-${k}@2x.png 2x" width="32" height="32" alt="" draggable="false">`;
  const curTry = (id) => HOT[id] ? `cursor:-webkit-image-set(url('cursors/${id}-def.png') 1x,url('cursors/${id}-def@2x.png') 2x) ${HOT[id][0]},default` : "cursor:default";
  function cursorCardHTML() {
    const owner = S.account && S.account.role === "owner", cur = cursorStyleOf(S);
    const sets = CURSOR_SETS.filter((c) => !c.owner || owner);
    return `<article class="card" id="cursor-card"><h3 id="cur-h">Your cursor</h3><p class="muted cur-intro">The mouse pointer inside Hourmark. Rest on one to try it; your choice is kept on this computer.</p>
      <div class="cur-grid" role="radiogroup" aria-labelledby="cur-h">${sets.map((c) => `<button type="button" role="radio" class="cur-opt" data-cursor-opt="${c.id}" aria-checked="${cur === c.id}" style="${curTry(c.id)}">
        <span class="pc-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></span>
        <span class="cur-prev" aria-hidden="true">${c.id === "system" ? `<svg viewBox="0 0 32 32" class="cur-sys"><path d="M7 4v20l5.2-5 3.6 8 3-1.4-3.6-7.8H22Z"/></svg>` : curImg(c.id, "def") + curImg(c.id, "ptr")}</span>
        <span class="cur-txt"><strong>${c.name}</strong><small>${c.about}</small></span></button>`).join("")}</div></article>`;
  }

  function renderProfile() {
    const v = $("#v-profile"), sy = S.sync, n = S.account.name || "Your account";
    const syncText = !sy.online ? `You're offline. ${sy.waiting ? `${sy.waiting} change${sy.waiting > 1 ? "s are" : " is"} kept on this computer and saved when you're back online.` : "Everything is kept on this computer until you're back online."}`
      : sy.syncing ? "Saving to your account…" : sy.waiting ? `${sy.waiting} change${sy.waiting > 1 ? "s" : ""} waiting to be saved.` : `Everything is saved to your account${sy.lastSync ? ", last checked " + fmtTime(sy.lastSync) : ""}.`;
    // built once, then each part refreshes on its own (so a badge tap doesn't re-check every plate's drawing)
    if (!v.querySelector("#pf-acct")) { v.innerHTML = `<header class="page-head"><div><p class="eyebrow">Your account</p><h1>Profile</h1></div></header><div class="settings"><div id="pf-acct"></div><div id="pf-plates"></div><div id="pf-cursor"></div></div>`; v._html = null; }
    put($("#pf-acct"), `      <article class="card"><div class="acct">${avatar(n, S.account.photo)}<div><b>${esc(n)}${badgeHTML(S.account.badge, S.account.role, true)}</b><small>${esc(S.account.email)}</small></div>${ownerPlate(20, "acct-plate")}</div>
        ${S.account.role === "owner" ? (() => { const mine = badgeList(S.account.badge); if (!mine.includes("crown")) mine.unshift("crown"); return `<div class="badge-set"><div><strong id="badge-h">Your badges</strong><small>Shown next to your name, here and on the website. The Founder crown is the owner's alone and always shows; add any of the others too (up to three show by your name).</small></div><div class="badge-pick" role="group" aria-labelledby="badge-h">${BADGES.map((k) => `<button type="button" role="checkbox" aria-checked="${mine.includes(k)}"${k === "crown" ? ' aria-disabled="true" title="Always yours"' : ""} data-badge="${k}"><span class="vbadge vb-${k}" aria-hidden="true">${badgeSVG(k)}</span>${BADGE_NAMES[k]}</button>`).join("")}</div></div>`; })() : ""}
        <p class="muted" style="margin:14px 0 0;font-size:.9rem">${esc(syncText)}${sy.error ? " " + esc(sy.error) : ""}</p>
        <div class="acct-actions"><button type="button" class="btn ghost" data-act="syncNow">Check now</button><button type="button" class="btn ghost" data-act="open" data-arg="account">Manage account on the website</button><button type="button" class="link danger" data-act="signOut">Sign out</button></div></article>`);
    put($("#pf-plates"), S.account.premium ? platesCardHTML() : "");
    put($("#pf-cursor"), cursorCardHTML());
    if (window.HMPlates) window.HMPlates.watch(v);
  }

  // Settings: a short list of sections beside the page, one section at a time. Searching looks across all of them.
  const SET_SECS = [
    { id: "tracking", name: "Tracking", icon: "i-s-track", desc: "What Hourmark notices and counts on this computer." },
    { id: "goals", name: "Goals", icon: "i-s-goal", desc: "Targets for your day and your week. Saved to your account." },
    { id: "notifications", name: "Notifications", icon: "i-s-bell", desc: "Quiet reminders. Turn on only the ones you want." },
    { id: "appearance", name: "Appearance", icon: "i-s-palette", desc: "How Hourmark looks." },
    { id: "system", name: "System", icon: "i-s-system", desc: "How Hourmark runs on this computer." },
    { id: "about", name: "About & help", icon: "i-s-info", desc: "Version, updates and support." }
  ];
  const setSec = () => (SET_SECS.some((x) => x.id === ui.setSec) ? ui.setSec : "tracking");
  const searching = () => !!fold(ui.setQ).trim();
  function openSetSec(id) {
    ui.setSec = id; safeSet("hm-setsec", id);
    const q = $("#set-q"); if (q && q.value) q.value = ""; ui.setQ = "";
    const fresh = $("#set-body"); if (fresh) fresh._fresh = true; // a new section is drawn from scratch, so no menu keeps another one's choice
    renderSettingsBody(); filterSettings();
    const b = $("#set-body"); if (b) { b.classList.remove("set-in"); void b.offsetWidth; b.classList.add("set-in"); }
    const m = $("#main"); if (m) m.scrollTop = 0;
  }
  function renderSettings() {
    const v = $("#v-settings");
    if (!v.querySelector("#set-body")) {
      v.innerHTML = `<header class="page-head"><div><p class="eyebrow" id="set-os"></p><h1>Settings</h1></div></header>
        <div class="set-layout"><aside class="set-side">
          <div class="set-search" role="search"><svg aria-hidden="true"><use href="#i-search"/></svg><label class="sr" for="set-q">Search settings</label><input class="input" id="set-q" type="search" placeholder="Search settings" autocomplete="off" spellcheck="false" value="${esc(ui.setQ || "")}"><kbd aria-hidden="true">Ctrl F</kbd></div>
          <nav class="set-nav" id="set-nav" aria-label="Settings sections"></nav></aside>
        <div class="set-main"><p class="set-none" id="set-none" role="status" hidden></p><div id="set-body"></div></div></div>`;
    }
    $("#set-os").textContent = `Hourmark for ${osName()}`;
    renderSettingsBody();
    filterSettings();
    if (window.HMPlates) window.HMPlates.watch(v);
  }
  function renderSetNav(counts) {
    const nav = $("#set-nav"); if (!nav) return;
    const cur = searching() ? null : setSec();
    put(nav, SET_SECS.map((x) => `<button type="button" class="set-nav-i${counts && !counts[x.id] ? " set-nav-dim" : ""}" data-set-sec="${x.id}"${x.id === cur ? ' aria-current="page"' : ""}><svg aria-hidden="true"><use href="#${x.icon}"/></svg><span>${esc(x.name)}</span>${counts && counts[x.id] ? `<b class="set-nav-n" aria-label="${counts[x.id]} matching">${counts[x.id]}</b>` : ""}</button>`).join(""));
  }
  // ---------- Settings search ----------
  // Narrows Settings to the rows that match, as you type. Words people use for a setting count too ("dark mode",
  // "startup", "afk"), and a few things that live elsewhere (badges, plates, the cursor, games) are offered as links.
  const SET_WORDS = {
    "Track games automatically": "detect detection pause stop tracking game",
    "Don't count time away": "afk idle away inactive controller gamepad xbox lock",
    "Start with Windows": "startup boot login autostart launch open sign in",
    "Start when I sign in": "startup boot login autostart launch open",
    "Keyboard shortcuts": "hotkey hotkeys keys key shortcut ctrl alt",
    "Games on this PC": "library steam epic gog xbox add game exe program which manage",
    "YouTube": "video videos browser", "Series and shows": "netflix disney prime tv shows series", "Studies": "study anki quizlet duolingo school",
    "Focus": "work code vs code word excel figma notion",
    "Daily goal": "target study focus goal day", "Weekly goals": "target hours week goal limit",
    "Daily gaming reminder": "limit play time notification hours day", "Break reminder": "rest pause stretch health eyes notification",
    "Late-night note": "night sleep bedtime late notification", "Weekly summary": "notification report monday week insights",
    "Theme": "dark light mode colour color system", "Match my screen's refresh rate": "fps frame rate hz smooth refresh monitor",
    "Frame rate limit": "fps frames limit smooth", "Mouse cursor": "pointer cursor mouse arrow",
    "Seasonal looks": "christmas new year snow decorations winter halloween easter animation theme",
    "Hourmark for Windows": "version about update", "Hourmark for Linux": "version about update", "Website": "web site online browser account",
    "Clear cache": "reset pictures images icons fix", "Help & support": "support help email contact problem bug"
  };
  const SET_ELSEWHERE = [
    { k: "badge badges verified crown", label: "Your badges", to: "profile" },
    { k: "plate plates rank ranks nameplate", label: "Rank plates", to: "profile" },
    { k: "cursor pointer mouse arrow", label: "Mouse cursor styles", to: "profile:cursor" },
    { k: "account sign out log out logout email name photo picture profile sync", label: "Your account and signing out", to: "profile" },
    { k: "game games steam epic gog exe program add rename ignore", label: "Games found on this PC", to: "games:pc" },
    { k: "insights streak streaks heatmap year stats statistics", label: "Insights", to: "insights" },
    { k: "history calendar month day past", label: "History", to: "history" }
  ];
  const fold = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "");
  function filterSettings() {
    const q = fold(ui.setQ).trim(), words = q.split(/\s+/).filter(Boolean), body = $("#set-body"); if (!body) return;
    const match = (text) => words.every((w) => text.includes(w));
    let shown = 0;
    const counts = {};
    for (const card of body.querySelectorAll(".settings .card")) {
      const title = fold(((card.querySelector("h3") || {}).textContent || "") + " " + (card.dataset.title || ""));
      const rows = [...card.querySelectorAll(".setrow")];
      const rowHit = (row) => match(fold(row.textContent + " " + (SET_WORDS[((row.querySelector("strong") || {}).textContent || "").trim()] || "")));
      // the card's title only counts when none of its rows match on their own ("reminders" shows the whole card)
      const cardHit = words.length && match(title) && !rows.some(rowHit);
      let any = false;
      for (const row of rows) {
        const hit = !words.length || cardHit || rowHit(row);
        row.classList.toggle("set-hidden", !hit); row.classList.toggle("set-hit", !!words.length && hit);
        if (hit) { any = true; shown++; if (words.length) { const sec = card.closest("[data-sec]"); if (sec) counts[sec.dataset.sec] = (counts[sec.dataset.sec] || 0) + 1; } }
      }
      // the parts of a card that aren't rows (its intro text, the lists under a switch) follow its rows
      card.classList.toggle("set-hidden", !!words.length && !any);
      card.classList.toggle("set-searching", !!words.length);
    }
    for (const sec of body.querySelectorAll(".set-sec")) sec.classList.toggle("set-hidden", !!words.length && !counts[sec.dataset.sec]);
    renderSetNav(words.length ? counts : null);
    const elsewhere = words.length ? SET_ELSEWHERE.filter((e) => words.every((w) => fold(e.k + " " + e.label).split(/\s+/).some((x) => x.startsWith(w)))) : [];
    const none = $("#set-none");
    if (!words.length) { none.hidden = true; none.innerHTML = ""; return; }
    const links = elsewhere.map((e) => `<button type="button" class="link" data-set-go="${e.to}">${esc(e.label)}</button>`).join(" · ");
    none.hidden = !(shown === 0 || links);
    none.innerHTML = (shown ? "" : `No settings match “${esc(ui.setQ.trim())}”. `) + (links ? `${shown ? "Also: " : "Try "}${links}` : `<button type="button" class="link" data-set-clear>Clear the search</button>`);
  }
  function renderSettingsBody() {
    const v = $("#v-settings"), p = S.prefs, sy = S.sync, n = S.account.name || "Your account";
    if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.autoSiteInput && $("#set-body")._html) return; // don't redraw while typing a site
    const opts = (vals, cur) => vals.map((m) => `<option value="${m}"${m === cur ? " selected" : ""}>${fmtShort(m)}</option>`).join("");
    const syncText = !sy.online ? `You're offline. ${sy.waiting ? `${sy.waiting} change${sy.waiting > 1 ? "s are" : " is"} kept on this computer and saved when you're back online.` : "Everything is kept on this computer until you're back online."}`
      : sy.syncing ? "Saving to your account…" : sy.waiting ? `${sy.waiting} change${sy.waiting > 1 ? "s" : ""} waiting to be saved.` : `Everything is saved to your account${sy.lastSync ? ", last checked " + fmtTime(sy.lastSync) : ""}.`;
    const card = (title, rows) => `<article class="card set-list" data-title="${esc(title)}">${rows}</article>`;
    const html = {
      tracking: () => card("Tracking", `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-gaming"/></svg></span><div><strong>Track games automatically</strong><small>Notices when a game is open and saves the session when you close it.</small></div><input type="checkbox" class="switch" role="switch" data-toggle="setPaused" aria-label="Track games automatically"${S.detect.paused ? "" : " checked"}${S.detect.supported ? "" : " disabled"}></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-list"/></svg></span><div><strong>Games on this PC</strong><small>Choose which games count, or add one Hourmark doesn't find.</small></div><button type="button" class="btn ghost" data-goto="games:pc">Manage</button></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-away"/></svg></span><div><strong>Don't count time away</strong><small>A game stops counting when you haven't touched the keyboard${isLinux() ? " or mouse" : ", mouse or an Xbox-style controller"} for a while, or when the screen locks, and picks up again when you're back.</small></div><div style="display:flex;gap:12px;align-items:center"><select class="input" data-pref="awayMinutes" aria-label="Away after"${p.away && p.away.on ? "" : " disabled"}>${[5, 10, 15, 30].map((m) => `<option value="${m}"${p.away && p.away.minutes === m ? " selected" : ""}>after ${m}m</option>`).join("")}</select><input type="checkbox" class="switch" role="switch" data-toggle="awayOn" aria-label="Don't count time away from a game"${p.away && p.away.on ? " checked" : ""}></div></div>`) + autoCardHTML(),
      goals: () => card("Goals", `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-day"/></svg></span><div><strong>Daily goal</strong><small>Studies and focus together. Shown on Today.</small></div><select class="input" data-pref="goal" aria-label="Daily goal">${opts([30, 60, 90, 120, 180, 240, 300, 360], p.goal)}</select></div><div class="setrow setrow-stack" id="set-goals"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-week"/></svg></span><div><strong>Weekly goals</strong><small>Hours a week for each kind of time. Leave one empty for no goal. Saved to your account, so the website shows them too.</small></div><div class="wg-edit">${goalRowsHTML(p.goals || {})}</div></div>`),
      notifications: () => card("Notifications reminders", `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-coffee"/></svg></span><div><strong>Break reminder</strong><small>A gentle nudge after a long stretch of one game. Time away from the game starts a fresh stretch.</small></div><div style="display:flex;gap:12px;align-items:center"><select class="input" data-pref="breaksMinutes" aria-label="Remind after"${p.breaks && p.breaks.on ? "" : " disabled"}>${[60, 90, 120, 180].map((m) => `<option value="${m}"${p.breaks && p.breaks.minutes === m ? " selected" : ""}>every ${fmtShort(m)}</option>`).join("")}</select><input type="checkbox" class="switch" role="switch" data-toggle="breaksOn" aria-label="Break reminder"${p.breaks && p.breaks.on ? " checked" : ""}></div></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-gaming"/></svg></span><div><strong>Daily gaming reminder</strong><small>A gentle notification once you've played this long in a day.</small></div><div style="display:flex;gap:12px;align-items:center"><select class="input" data-pref="reminderMinutes" aria-label="Remind after"${p.reminder.on ? "" : " disabled"}>${opts([60, 90, 120, 180, 240, 300, 360], p.reminder.minutes)}</select><input type="checkbox" class="switch" role="switch" data-toggle="reminderOn" aria-label="Gaming reminder"${p.reminder.on ? " checked" : ""}></div></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-moon"/></svg></span><div><strong>Late-night note</strong><small>One quiet note a night if you're still playing late. Nothing is stopped.</small></div><div style="display:flex;gap:12px;align-items:center"><select class="input" data-pref="nightHour" aria-label="Late after"${p.night && p.night.on ? "" : " disabled"}>${[22, 23, 0, 1].map((h) => `<option value="${h}"${p.night && p.night.hour === h ? " selected" : ""}>after ${String(h).padStart(2, "0")}:00</option>`).join("")}</select><input type="checkbox" class="switch" role="switch" data-toggle="nightOn" aria-label="Late-night note"${p.night && p.night.on ? " checked" : ""}></div></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-mail"/></svg></span><div><strong>Weekly summary</strong><small>One quiet notification on Monday morning with last week's time. More in Insights.</small></div><input type="checkbox" class="switch" role="switch" data-toggle="weekly" aria-label="Weekly summary"${p.weekly !== false ? " checked" : ""}></div>`),
      appearance: () => card("Appearance", `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-theme"/></svg></span><div><strong>Theme</strong><small>System follows your ${isLinux() ? "desktop's" : "Windows"} setting.</small></div><div class="seg" role="radiogroup" aria-label="Theme">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([k, l]) => `<button type="button" role="radio" aria-checked="${p.theme === k}" data-theme="${k}">${l}</button>`).join("")}</div></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-snow"/></svg></span><div><strong>Seasonal looks</strong><small>A winter night for Christmas and fireworks for New Year. They come and go with the dates, set by Hourmark.</small></div><input type="checkbox" class="switch" role="switch" data-toggle="seasonal" aria-label="Seasonal looks"${p.seasonal !== false ? " checked" : ""}></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-cursor"/></svg></span><div><strong>Mouse cursor</strong><small>Now: ${esc((CURSOR_SETS.find((c) => c.id === cursorStyleOf(S)) || CURSOR_SETS[0]).name)}. Pick another, or your normal pointer, in Profile.</small></div><button type="button" class="btn ghost" data-go-cursor>Choose</button></div>${fpsRowsHTML(p)}`),
      system: () => card("System", `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-power"/></svg></span><div><strong>${isLinux() ? "Start when I sign in" : "Start with Windows"}</strong><small>${isLinux() ? "Opens quietly in the background, so no game goes untracked." : "Opens quietly next to the clock, so no game goes untracked."}</small></div><input type="checkbox" class="switch" role="switch" data-toggle="setLogin" aria-label="${isLinux() ? "Start when I sign in" : "Start with Windows"}"${p.openAtLogin ? " checked" : ""}></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-key"/></svg></span><div><strong>Keyboard shortcuts</strong><small>${S.shortcuts ? `${esc(S.shortcuts.show.replace(/\+/g, " + "))} shows or hides Hourmark. ${esc(S.shortcuts.timer.replace(/\+/g, " + "))} starts your last timer, or stops the one running. They work from any app, even in a game.${p.keys && S.shortcuts.taken && S.shortcuts.taken.length ? ` <b class="warn">${esc(S.shortcuts.taken.join(" and ").replace(/\+/g, " + "))} ${S.shortcuts.taken.length > 1 ? "are" : "is"} already used by another app here.</b>` : ""}` : ""}</small></div><input type="checkbox" class="switch" role="switch" data-toggle="keys" aria-label="Keyboard shortcuts"${p.keys ? " checked" : ""}></div>`),
      about: () => card("About help", `<div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-update"/></svg></span><div><strong>Hourmark for ${osName()}</strong><small>Version ${esc(S.version)} · ${isLinux() ? "tells you when there's an update" : "updates itself"}</small></div><button type="button" class="btn ghost" data-checkupd>Check for updates</button></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-globe"/></svg></span><div><strong>Website</strong><small>Your tracker and account settings</small></div><button type="button" class="btn ghost" data-act="open" data-arg="website">Open</button></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-broom"/></svg></span><div><strong>Clear cache</strong><small>Fixes game pictures or screens that look out of date. Your tracked time isn't touched.</small></div><button type="button" class="btn ghost" data-clearcache>Clear</button></div><div class="setrow"><span class="set-ic" aria-hidden="true"><svg><use href="#i-s-help"/></svg></span><div><strong>Help &amp; support</strong><small>hourmarksupport@gmail.com</small></div><button type="button" class="btn ghost" data-act="open" data-arg="support">Email support</button></div>`)
    };
    const mode = searching() ? "*" : setSec(), body = $("#set-body");
    if (body && body._mode !== mode) { body._fresh = true; body._mode = mode; }
    const secHTML = (x, all) => `<section class="set-sec" data-sec="${x.id}">${all ? `<h2 class="set-sec-h"><svg aria-hidden="true"><use href="#${x.icon}"/></svg>${esc(x.name)}</h2>` : `<header class="set-sec-head"><h2>${esc(x.name)}</h2><p>${esc(x.desc)}</p></header>`}${html[x.id]()}</section>`;
    put($("#set-body"), `<div class="settings">${searching() ? SET_SECS.map((x) => secHTML(x, true)).join("") : secHTML(SET_SECS.find((x) => x.id === setSec()), false)}</div>`);
    renderSetNav(null);
  }

  // ---------- Add time dialog ----------
  const dlg = $("#add-dlg"), form = $("#add-form");
  function openAdd(c) {
    ui.addCat = c || (ui.view === "games" ? "gaming" : ui.filter || "gaming");
    form.reset(); $("#add-err").textContent = "";
    form.day.value = isoDay(ui.view === "history" ? ui.day : Date.now()); form.day.max = isoDay(Date.now()); form.day.min = isoDay(addDays(startOfDay(Date.now()), -365));
    drawAddCats(); dlg.showModal(); setTimeout(() => form.what.focus(), 30);
  }
  function drawAddCats() {
    $("#add-cats").innerHTML = `<legend class="lbl">What was it?</legend>` + CATS.map((c) => `<button type="button" role="radio" aria-checked="${ui.addCat === c.id}" data-addcat="${c.id}" style="--cat:${catVar(c.id)}"><svg><use href="#${c.icon}"/></svg>${c.name}</button>`).join("");
    const c = cat(ui.addCat);
    $("#add-what-lbl").textContent = c.id === "gaming" ? "Which game?" : c.ask + " (optional)";
    form.what.maxLength = c.id === "gaming" ? 60 : 80;
    form.what.setAttribute("list", c.id === "gaming" ? "game-names" : "");
  }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const minutes = (Number(form.h.value) || 0) * 60 + (Number(form.m.value) || 0);
    if (Number(form.m.value) > 59 || Number(form.h.value) < 0 || Number(form.m.value) < 0) { $("#add-err").textContent = "Minutes go from 0 to 59."; return; }
    const r = await act("logTime", ui.addCat, form.what.value, minutes, form.day.value);
    if (!r.ok) { $("#add-err").textContent = r.error || "That didn't save. Try again."; return; }
    HMMotion.closeDialog(dlg);
    toast(`Added ${fmtHM(minutes)} of ${form.what.value.trim() || cat(ui.addCat).name}.`);
  });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); HMMotion.closeDialog(dlg); }); // Esc closes softly too
  addEventListener("resize", () => { HMMotion.glide($(".nav"), '[aria-current="page"]', "nav-pill"); HMMotion.segs(document); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close]")) HMMotion.closeDialog(dlg); const b = e.target.closest("[data-addcat]"); if (b) { ui.addCat = b.dataset.addcat; drawAddCats(); } });

  // ---------- events ----------
  async function startTimer(c) {
    const title = $("#s-title") ? $("#s-title").value : "";
    const r = await act("start", c, c === ui.pick ? title : "", c === ui.pick ? ui.len : 0);
    if (r.ok) say(`${cat(c).name} started.`);
  }
  document.addEventListener("click", async (e) => {
    const t = e.target;
    const nv = t.closest("[data-view]"); if (nv) { go(nv.dataset.view); return; }
    const gt = t.closest("[data-goto]"); if (gt) {
      if (gt.dataset.goto === "games:pc") ui.gamesTab = "pc";
      if (gt.dataset.goto === "settings:goals") { ui.setSec = "goals"; ui.setQ = ""; const q = $("#set-q"); if (q) q.value = ""; }
      go(gt.dataset.goto.split(":")[0]);
      if (gt.dataset.goto === "settings:goals") requestAnimationFrame(() => { const g = $("#set-goals"); if (g) { g.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); const i = g.querySelector("[data-wg-h]"); if (i) i.focus({ preventScroll: true }); } });
      return;
    }
    const rf = t.closest("[data-refresh]");
    if (rf) {
      if (refreshing) return;
      refreshing = true; rf.classList.remove("ok"); rf.classList.add("busy");
      const r = await act("refreshAll");
      refreshing = false;
      renderSide();
      const b = $("#refresh-btn");
      if (b && r && r.ok) { b.classList.add("ok"); clearTimeout(okT); okT = setTimeout(() => { const x = $("#refresh-btn"); if (x) x.classList.remove("ok"); }, 1200); }
      return;
    }
    const cc = t.closest("[data-clearcache]");
    if (cc) { cc.disabled = true; cc.textContent = "Clearing…"; safeSet("hm-cleared", "1"); await act("clearCache"); return; }
    const as = t.closest("[data-auto-site]");
    if (as) {
      const id = as.dataset.autoSite, input = document.getElementById("auto-site-" + id), value = input ? input.value.trim() : "";
      if (!value) { if (input) input.focus(); return; }
      if (input) { input.value = ""; input.blur(); }
      const r = await act("addAutoSite", id, value);
      toast(r.ok ? `${value} now counts as ${AUTO_TEXT[id][0].toLowerCase()}.` : r.error || "That didn't work. Try again.");
      return;
    }
    const aa = t.closest("[data-auto-app]"); if (aa) { const r = await act("addAutoApp", aa.dataset.autoApp); if (r.ok) toast(`Added. It counts as ${AUTO_TEXT[aa.dataset.autoApp][0].toLowerCase()} from now on.`); return; }
    const ar = t.closest("[data-auto-remove]"); if (ar) { await act("removeAutoCustom", ar.dataset.autoRemove); return; }
    const sum = t.closest(".auto-list > summary"); if (sum) { const d = sum.parentElement; ui.autoOpen = d.open ? null : d.dataset.openKey; }
    const cu = t.closest("[data-checkupd]");
    if (cu) {
      if (cu.disabled) return;
      cu.disabled = true; cu.textContent = "Checking…";
      const r = await act("checkUpdate");
      cu.disabled = false; cu.textContent = "Check for updates";
      if (!r.found) toast(r.failed ? "Couldn't check right now. Check your internet connection and try again." : `You're up to date. Version ${S.version} is the newest.`);
      return;
    }
    const a = t.closest("[data-act]"); if (a) {
      const name = a.dataset.act, arg = a.dataset.arg;
      if (name === "signOut") { if (!confirm("Sign out of Hourmark on this computer? Your hours stay in your account.")) return; }
      if (name === "rescan") a.textContent = "Looking…";
      const r = await act(name, ...(arg !== undefined ? [name === "setPaused" ? false : arg] : []));
      if (name === "syncNow") toast("Checking your account…");
      if (name === "addProgram" && r.ok) toast("Game added. It's tracked from the next time it starts.");
      return;
    }
    const pk = t.closest("[data-pick]"); if (pk) { ui.pick = pk.dataset.pick; safeSet("hm-pick", ui.pick); renderNow(); const i = $("#s-title"); if (i) i.focus(); return; }
    const ln = t.closest("[data-len]"); if (ln) { ui.len = Number(ln.dataset.len); safeSet("hm-len", String(ui.len)); renderNow(); return; }
    if (t.closest("#s-start")) { startTimer(ui.pick); return; }
    if (t.closest("#t-stop")) { const r = running(); await act("stop"); if (r) toast(`${cat(r.c).name} stopped · ${fmtHM((Date.now() - r.s) / MIN)} saved.`); return; }
    const sw = t.closest("[data-switch]"); if (sw) { await act("start", sw.dataset.switch, "", 0); say(`Switched to ${cat(sw.dataset.switch).name}.`); return; }
    const rm = t.closest("[data-rm]"); if (rm) {
      const r = await act("remove", rm.dataset.rm);
      if (r.ok) toast(`Removed ${r.removed.title || cat(r.removed.c).name}.`, r.removed);
      return;
    }
    const ad = t.closest("[data-add]"); if (ad) { openAdd(ad.dataset.add); return; }
    const gsf = t.closest("[data-gstatusf]"); if (gsf) { ui.gstatus = gsf.dataset.gstatusf; render(true); return; }
    const gst = t.closest("[data-gstatus]"); if (gst) { const cur = libOf(gst.dataset.gstatus).s, next = cur === gst.dataset.gs ? "" : gst.dataset.gs; await act("setGame", gst.dataset.gstatus, { s: next }); if (next) say(`Marked as ${gstatusName(next).toLowerCase()}.`); return; }
    const gtab = t.closest("[data-gtab]"); if (gtab) { ui.gamesTab = gtab.dataset.gtab; render(true); return; }
    const gm = t.closest("[data-game]"); if (gm) { ui.game = gm.dataset.game && ui.game !== gm.dataset.game ? gm.dataset.game : null; render(true); return; }
    const rp = t.closest("[data-rmprog]"); if (rp) { await act("removeProgram", rp.dataset.rmprog); return; }
    const mo = t.closest("[data-month]"); if (mo) { const d = new Date(ui.month); ui.month = startOfDay(new Date(d.getFullYear(), d.getMonth() + Number(mo.dataset.month), 1)); const last = startOfDay(new Date(new Date(ui.month).getFullYear(), new Date(ui.month).getMonth() + 1, 0)); ui.day = Math.min(last, startOfDay(Date.now())); render(true); return; }
    const dy = t.closest("[data-day]"); if (dy) { ui.day = Number(dy.dataset.day); render(true); return; }
    const ss = t.closest("[data-set-sec]"); if (ss) { openSetSec(ss.dataset.setSec); return; }
    if (t.closest("[data-set-clear]")) { const q = $("#set-q"); if (q) { q.value = ""; q.focus(); } ui.setQ = ""; renderSettingsBody(); filterSettings(); return; }
    const sg = t.closest("[data-set-go]"); if (sg) {
      const to = sg.dataset.setGo;
      if (to === "games:pc") { ui.gamesTab = "pc"; go("games"); }
      else if (to === "profile:cursor") { go("profile"); requestAnimationFrame(() => { const c = $("#cursor-card"); if (c) c.scrollIntoView({ block: "center" }); }); }
      else go(to);
      return;
    }
    const ifl = t.closest("[data-ifilter]"); if (ifl) { ui.ifilter = ifl.dataset.ifilter || null; render(true); return; }
    const hd = t.closest("[data-hday]"); if (hd) { const d = Number(hd.dataset.hday); ui.day = d; ui.month = startOfDay(new Date(new Date(d).getFullYear(), new Date(d).getMonth(), 1)); ui.filter = ui.ifilter; go("history"); return; }
    const ig = t.closest("[data-igame]"); if (ig) { ui.game = ig.dataset.igame; ui.gamesTab = "played"; go("games"); return; }
    const fl = t.closest("[data-filter]"); if (fl) { ui.filter = fl.dataset.filter || null; render(true); return; }
    const tfl = t.closest("[data-tfilter]"); if (tfl) { ui.todayFilter = tfl.dataset.tfilter || null; render(true); return; }
    const th = t.closest("button[data-theme]"); /* the page itself carries data-theme too */ if (th) { await act("setPref", "theme", th.dataset.theme); return; }
    if (t.closest("[data-plates-retry]")) { plates.err = ""; render(true); return; }
    const co = t.closest("[data-cursor-opt]"); if (co) {
      const id = co.dataset.cursorOpt; applyCursor({ ...S, prefs: { ...S.prefs, cursorStyle: id } }); // change it at once
      $$("[data-cursor-opt]").forEach((b) => b.setAttribute("aria-checked", String(b === co)));
      const r = await act("setPref", "cursorStyle", id); if (r && r.ok === false) applyCursor(S);
      return;
    }
    if (t.closest("[data-go-cursor]")) { go("profile"); requestAnimationFrame(() => { const c = $("#cursor-card"); if (c) { c.scrollIntoView({ block: "center" }); const b = c.querySelector('[aria-checked="true"]'); if (b) b.focus({ preventScroll: true }); } }); return; }
    const po = t.closest("[data-plate-opt]"); if (po) { const r = await act("setPlate", po.dataset.plateOpt, po.dataset.plateTitle, po.dataset.plateDiv); if (!r.queued && !r.ok && r.error) toast(r.error); return; }
    const bd = t.closest("[data-badge]"); if (bd) {
      const k = bd.dataset.badge; if (k === "crown") return; // the crown always stays
      const cur = badgeList(S.account.badge), next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
      const r = await act("setBadge", next);
      if (r.queued) return; // a save is already running; it reports once, with the final choice
      toast(r.ok ? `Saved. You now show ${badgeNames(r.badge) || "the Founder crown"}.` : (r.error || "Couldn't save your badges. Try again."));
      return;
    }
  });
  document.addEventListener("input", (e) => { if (e.target.id === "set-q") { const was = searching(); ui.setQ = e.target.value; if (was !== searching()) renderSettingsBody(); filterSettings(); } });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.key === "f" || e.key === "F") && ui.view === "settings") { e.preventDefault(); const q = $("#set-q"); if (q) { q.focus(); q.select(); } }
    else if (e.key === "Escape" && e.target.id === "set-q" && e.target.value) { e.preventDefault(); e.target.value = ""; ui.setQ = ""; renderSettingsBody(); filterSettings(); }
  });
  document.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.dataset.toggle === "setPaused") await act("setPaused", !t.checked);
    else if (t.dataset.toggle === "setLogin") {
      const want = t.checked, r = await act("setLogin", want);
      if (r && typeof r.on === "boolean" && r.on !== want) { t.checked = r.on; toast(isLinux() ? "Couldn't change that setting. Try again." : want ? "Windows didn't allow Hourmark to start with it. Check Start-up apps in Windows Settings." : "Hourmark is still set to start with Windows. Check Start-up apps in Windows Settings."); }
    }
    else if (t.dataset.toggle === "seasonal") await act("setPref", "seasonal", t.checked);
    else if (t.dataset.toggle === "cursor") { await act("setPref", "cursor", t.checked); applyCursor({ ...S, prefs: { ...S.prefs, cursor: t.checked } }); }
    else if (t.dataset.toggle === "fpsAuto") { if (!t.checked) await act("setPref", "fpsLimit", (S.display && S.display.hz) || 60); await act("setPref", "fpsAuto", t.checked); }
    else if (t.dataset.fps !== undefined) await act("setPref", "fpsLimit", Number(t.value));
    else if (t.dataset.wgH !== undefined || t.dataset.wgK !== undefined) {
      const h = $(`[data-wg-h="${t.dataset.wgH || t.dataset.wgK}"]`);
      if (h && h.value.trim() && !(Number(h.value) >= 0.5 && Number(h.value) <= 100)) { h.setCustomValidity("Use 0.5 to 100 hours, or leave it empty."); h.reportValidity(); return; }
      if (h) h.setCustomValidity("");
      await act("setPref", "goals", readGoals()); toast("Weekly goals saved.");
    }
    else if (t.dataset.toggle === "reminderOn") await act("setPref", "reminderOn", t.checked);
    else if (t.dataset.ghours !== undefined) { const v = t.value.trim(), h = Math.round(Number(v)); if (v && !(h >= 1 && h <= 5000)) { t.value = libOf(t.dataset.ghours).h || ""; return; } await act("setGame", t.dataset.ghours, { h: v ? h : 0 }); }
    else if (t.dataset.toggle === "awayOn") await act("setPref", "awayOn", t.checked);
    else if (t.dataset.toggle === "weekly") await act("setPref", "weekly", t.checked);
    else if (t.dataset.toggle === "keys") { const r = await act("setPref", "keys", t.checked); if (t.checked && r.taken && r.taken.length) toast(`${r.taken.join(" and ").replace(/\+/g, " + ")} ${r.taken.length > 1 ? "are" : "is"} already used by another app.`); }
    else if (t.dataset.toggle === "breaksOn") await act("setPref", "breaksOn", t.checked);
    else if (t.dataset.toggle === "nightOn") await act("setPref", "nightOn", t.checked);
    else if (t.dataset.pref) await act("setPref", t.dataset.pref, Number(t.value));
    else if (t.dataset.track) await act("setIgnored", t.dataset.track, !t.checked);
    else if (t.dataset.auto) { if (t.checked) ui.autoOpen = t.dataset.auto; await act("setAuto", t.dataset.auto, t.checked); if (t.checked) toast(`${AUTO_TEXT[t.dataset.auto][0]} is now noticed automatically.`); }
    else if (t.dataset.autorule) await act("setAutoRule", t.dataset.autorule, t.checked);
    else if (t.dataset.rename) { const exe = t.dataset.rename; t.blur(); await act("renameProgram", exe, t.value); render(true); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "s-title") { e.preventDefault(); startTimer(ui.pick); }
    if (e.key === "Enter" && e.target.dataset && e.target.dataset.autoSiteInput) { e.preventDefault(); const b = document.querySelector(`[data-auto-site="${e.target.dataset.autoSiteInput}"]`); if (b) b.click(); }
    if (e.key === "Enter" && e.target.dataset && e.target.dataset.rename) e.target.blur();
  });

  // Timeline tooltips.
  const tip = document.createElement("div"); tip.className = "tip"; document.body.appendChild(tip);
  const showTip = (el) => { tip.innerHTML = el.dataset.tip; const b = el.getBoundingClientRect(); tip.classList.add("on"); const w = tip.offsetWidth; tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, b.left + b.width / 2 - w / 2)) + "px"; tip.style.top = (b.top - tip.offsetHeight - 8) + "px"; };
  // No tooltips pop up while the page is scrolling under the mouse; they work again a moment after it stops.
  let scrolledAt = 0;
  $("#main").addEventListener("scroll", () => { scrolledAt = performance.now(); if (tip.classList.contains("on")) tip.classList.remove("on"); }, { passive: true });
  document.addEventListener("pointerover", (e) => { if (performance.now() - scrolledAt < 150) return; const el = e.target.closest("[data-tip]"); if (el) showTip(el); });
  document.addEventListener("pointerout", (e) => { if (e.target.closest("[data-tip]")) tip.classList.remove("on"); });
  document.addEventListener("focusin", (e) => { const el = e.target.closest && e.target.closest("[data-tip]"); if (el) showTip(el); });
  document.addEventListener("focusout", () => tip.classList.remove("on"));

  // ---------- live clocks ----------
  // Live numbers: only what actually changed is touched (usually just the seconds), so the rest of the
  // screen isn't recalculated every second and scrolling stays smooth.
  const setText = (node, text) => { if (node && node.nodeValue !== text) node.nodeValue = text; };
  function tickLive() {
    const now = Date.now();
    $$("[data-clock]").forEach((el) => {
      const c = fmtClock(now - Number(el.dataset.clock));
      const s = el.querySelector(".s");
      if (s && s.firstChild && el.firstChild && el.firstChild.nodeType === 3) { setText(el.firstChild, c.slice(0, 5)); setText(s.firstChild, c.slice(5)); }
      else el.innerHTML = clockParts(now - Number(el.dataset.clock));
    });
    $$("[data-clockplain]").forEach((el) => { const t = fmtClock(now - Number(el.dataset.clockplain)).slice(0, 5); if (el.textContent !== t) el.textContent = t; });
    $$("[data-dur]").forEach((el) => { const t = fmtHM((now - Number(el.dataset.dur)) / MIN); if (el.textContent !== t) el.textContent = t; });
    $$("[data-progress]").forEach((el) => { const [s, p] = el.dataset.progress.split("|").map(Number); const w = Math.min(100, ((now - s) / (p * MIN)) * 100).toFixed(1) + "%"; if (el.style.width !== w) el.style.width = w; });
  }
  // Ticks land right before a frame is drawn, never in the middle of one.
  setInterval(() => { if (!document.hidden) requestAnimationFrame(tickLive); }, 1000);
  let lastMinute = 0;
  setInterval(() => { const m = Math.floor(Date.now() / 30000); if (m !== lastMinute && !document.hidden) { lastMinute = m; render(); } }, 5000);
  // A new day starts at midnight: move Today along.
  let dayNow = startOfDay(Date.now());
  setInterval(() => { const d = startOfDay(Date.now()); if (d !== dayNow) { if (ui.day === dayNow) ui.day = d; dayNow = d; $("#v-today")._built = false; render(true); } }, 30000);

  // ---------- App update ----------
  const updDlg = $("#upd-dlg");
  // The update screen: the new version and what's in it, then the download and install, calmly, in one place.
  const UPD_IC = {
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    size: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    time: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    kept: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6Z"/><path d="m9 12 2 2 4-4"/></svg>',
    page: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  };
  function renderUpdate() {
    const u = S && S.update;
    if (!u || u.status === "idle" || u.status === "later") { if (updDlg.open) HMMotion.closeDialog(updDlg); return; }
    const linux = isLinux(), st = u.status;
    const eyebrow = { available: "Update ready", downloading: "Downloading", installing: "Installing", error: "Update paused" }[st] || "Update";
    const hero = `<div class="upd-hero${st === "available" ? " ready" : ""}"><div class="upd-logo" aria-hidden="true"><svg><use href="#i-mark"/></svg><i class="upd-shine"></i></div>
      <div class="upd-head"><p class="eyebrow">${eyebrow}</p><h2 id="upd-title">Hourmark ${esc(u.version)}</h2>
        <p class="upd-ver" aria-label="From version ${esc(S.version)} to ${esc(u.version)}"><span>${esc(S.version)}</span>${UPD_IC.arrow}<span class="new">${esc(u.version)}</span></p></div></div>`;
    const notes = (u.notes || []).filter((n) => !/tracked time is kept/i.test(n)); // the facts below say that already
    const list = notes.length ? `<p class="upd-sec">What's new</p><ol class="upd-notes">${notes.map((n, i) => `<li><span class="upd-n" aria-hidden="true">${i + 1}</span><span>${esc(n)}</span></li>`).join("")}</ol>` : "";
    // the size and kind come from the updater, which measures exactly what will download
    const size = u.sizeText || "", small = u.kind === "small";
    let body;
    if (st === "available") {
      const facts = linux
        ? [[UPD_IC.page, "Opens the download page"], [UPD_IC.kept, "Your tracked time is kept"]]
        : [...(size ? [[UPD_IC.size, `${small ? "Small update" : "Full update"} · <b>${esc(size)}</b> download`]] : []),
          [UPD_IC.time, small ? "Only Hourmark's own files change" : "Includes the engine Hourmark runs on"], [UPD_IC.kept, "Your tracked time is kept"]];
      body = `${list}<ul class="upd-facts">${facts.map(([ic, t]) => `<li>${ic}<span>${t}</span></li>`).join("")}</ul>
        <p class="upd-fine">${linux ? "Get the new version for Linux from the download page." : "Hourmark closes, updates and opens again by itself."}</p>
        <div class="dlg-foot"><button type="button" class="btn ghost" data-upd="later">Later</button><button type="button" class="btn" data-upd="now" autofocus>${linux ? "Get the update" : "Update now"}</button></div>`;
    } else if (st === "downloading") {
      const pct = Math.round((u.progress || 0) * 100);
      body = `<div class="upd-prog"><div class="upd-pct"><b>${pct}</b><span>%</span></div><div class="upd-bar" role="progressbar" aria-label="Download" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="transform:scaleX(${(u.progress || 0).toFixed(3)})"></i><s></s></div>
        <p class="upd-of">${u.sizeText ? `${esc(u.gotText || "0 KB")} of ${esc(u.sizeText)}` : "Downloading…"}</p></div>
        <p class="upd-fine">Keep using Hourmark while it downloads. The file is checked before anything is installed.</p>`;
    } else if (st === "installing") {
      body = `<div class="upd-prog"><div class="upd-bar busy"><i></i></div><p class="upd-of">Almost done</p></div>
        <p class="upd-fine">Hourmark closes and opens again by itself in a moment. Your tracked time is kept.</p>`;
    } else {
      body = `<p class="upd-lede">${esc(u.error || "Something went wrong.")} Nothing was changed, and your tracked time is kept.</p>
        <div class="dlg-foot"><button type="button" class="btn ghost" data-upd="later">Close</button><button type="button" class="btn ghost" data-act="open" data-arg="download">Download page</button><button type="button" class="btn" data-upd="now">Try again</button></div>`;
    }
    put(updDlg, `<div class="upd upd-${st}">${hero}${body}</div>`);
    if (!updDlg.open) updDlg.showModal();
  }
  updDlg.addEventListener("cancel", (e) => { const s = S && S.update && S.update.status; if (s === "downloading" || s === "installing") e.preventDefault(); else act("updateLater"); });
  updDlg.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-upd]"); if (!b) return;
    if (b.dataset.upd === "later") act("updateLater");
    else { b.disabled = true; await act("updateNow"); }
  });

  window.hm.onState((s) => {
    if (window.HMBoot) HMBoot.step("state");
    applyTheme(s); applyFps(s); applyCursor(s);
    loadIcons(s.iconsV);
    const first = !S, wasIn = S && S.account.signedIn;
    S = s;
    if (first || (!wasIn && s.account.signedIn)) { if (s.account.signedIn) go(ui.view); else render(); }
    else render();
    renderUpdate();
    // Game names for the add-time form.
    let dl = document.getElementById("game-names");
    if (!dl) { dl = document.createElement("datalist"); dl.id = "game-names"; document.body.appendChild(dl); }
    const names = [...new Set(sessions().filter((r) => r.c === "gaming" && r.title).map((r) => r.title.trim()))].sort();
    put(dl, names.map((n) => `<option value="${esc(n)}">`).join(""));
  });
  window.hm.get().then((s) => { if (s && window.HMBoot) HMBoot.step("state"); if (s && !S) { S = s; applyTheme(s); applyFps(s); applyCursor(s); go(ui.view); loadIcons(s.iconsV); renderUpdate(); } });
  // After "Clear cache" the window reloads: say it worked.
  if (safeGet("hm-cleared") === "1") { safeSet("hm-cleared", ""); setTimeout(() => toast("Cache cleared. Game pictures are being found again."), 900); }
})();
