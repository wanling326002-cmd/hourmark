/* Hourmark rank plate: a glowing name plate that sits under a profile photo.
   Our own drawing (a faceted fairy butterfly, a gem-cut bar with a curled end, sparkles), shared by the
   website and the desktop app. For now only the owner shows one ("HQ. No.1"); the options let other
   plates follow later. Every moving part is its own element and animates only transform and opacity, so
   it runs on the GPU and never makes the page redraw. */
(function (root) {
  "use strict";
  const FONT = root.HMPlateFont || (root.location && root.location.protocol === "file:" ? "fonts/hm-plate.woff2" : "/fonts/hm-plate.woff2");
  const f2 = (n) => Math.round(n * 100) / 100;

  // ---------- the butterfly: one fairy wing per side, cut into facets like a gem ----------
  // Drawn on a 120 x 90 grid with the body line at x = 60; the left wing is drawn and the right one mirrored.
  const WING = "M59.6 41C57.5 33 53.5 26 47 20.5 37 15.5 21 10.5 .8 1.2 3.8 4.8 6.5 8.5 7.8 12.6 9.3 13.2 10.4 14.8 10.6 16.6 11.4 19.6 12.6 22.2 13.6 24.6 13 27.5 11.5 30.5 9.2 33 8 34.6 6.6 36.2 5 37.6 9.5 38.4 13.5 40.6 15.6 44 17.2 46.6 17.8 49 17.2 51.6 15.4 56 15.2 61 16.6 65.5 17.3 67.8 18 69.6 18.7 71.2 21.4 71.8 24.4 72.4 26.8 73.4 28 77.6 29.8 82.4 32.6 86.8 35 82.5 38.4 78.5 41.6 76 46.6 71.5 52.6 64 59.6 56Z";
  const ROOT = [58, 50];
  // where the veins meet the edge, from beside the body over the top, round the tip and down to the tails
  const ENDS = [[54, 28], [44, 18], [30, 10], [14, 4.5], [.8, 1.2], [7.8, 12.6], [13.6, 24.6], [9.2, 33], [5, 37.6], [15.6, 44], [17, 52], [16.6, 65.5], [18.7, 71.2], [26.8, 73.4], [32.6, 86.8], [41.6, 76], [52, 63]];
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, "0")).join("");
  const PAL = { deep: "#1E0457", dark: "#3E0DA6", mid: "#6A22D8", light: "#9150FF", pale: "#C29BFF" };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const poly = (ps) => "M" + ps.map((p) => f2(p[0]) + " " + f2(p[1])).join("L") + "Z";
  const mid = (i) => lerp(ROOT, ENDS[i], 0.5 + (i % 2) * 0.08);
  function wingArt(id) {
    let facets = "";
    const far = (p) => lerp(ROOT, p, 1.12); // a little past the edge; the wing outline trims it
    // facets between each pair of veins: an inner one by the body, an outer one out to the edge
    for (let i = 0; i < ENDS.length - 1; i++) {
      const a = ENDS[i], b = ENDS[i + 1], ma = mid(i), mb = mid(i + 1);
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      const lit = Math.max(0, Math.min(1, 1 - (cy / 90) * 0.9 + (cx < 20 ? 0.12 : 0))); // brighter at the top, lit from the top left
      const outer = i % 2 ? mix(PAL.dark, PAL.light, lit * 0.85) : mix(PAL.mid, PAL.pale, lit * 0.6);
      const inner = i % 2 ? mix(PAL.deep, PAL.dark, lit) : mix(PAL.deep, PAL.mid, lit * 0.7);
      facets += `<path d="${poly([ROOT, ma, mb])}" fill="${inner}"/><path d="${poly([ma, far(a), far(b), mb])}" fill="${outer}"/>`;
      // a bright cut along one side of each outer facet, like light on a gem's edge
      facets += `<path d="${poly([ma, lerp(ma, far(a), 0.75), lerp(mb, far(b), 0.55)])}" fill="#fff" opacity="${f2(0.06 + lit * 0.14)}"/>`;
    }
    const veins = ENDS.map((e, i) => { const m = lerp(ROOT, e, 0.5); const bow = i % 2 ? 2.2 : -1.8; return `M${ROOT[0]} ${ROOT[1]}Q${f2(m[0] + bow)} ${f2(m[1] - bow)} ${e[0]} ${e[1]}`; }).join("");
    const cross = ENDS.slice(0, -1).map((a, i) => { const ma = mid(i), mb = mid(i + 1); return `M${f2(ma[0])} ${f2(ma[1])}L${f2(mb[0])} ${f2(mb[1])}`; }).join("");
    const specks = [[20, 9, .9], [34, 15, .6], [12, 14, .7], [24, 26, .8], [16, 34, .5], [38, 26, .55], [26, 58, .8], [22, 66, .6], [33, 74, .7], [44, 64, .5], [40, 42, .45], [9, 24, .6], [28, 44, .7]]
      .map(([x, y, o]) => `<circle cx="${x}" cy="${y}" r="${o > .7 ? .9 : .6}" fill="#fff" opacity="${o}"/>`).join("");
    return `<defs><clipPath id="${id}c"><path d="${WING}"/></clipPath><radialGradient id="${id}v" cx=".95" cy=".55" r=".75"><stop offset="0" stop-color="#14033A" stop-opacity=".7"/><stop offset=".55" stop-color="#14033A" stop-opacity="0"/></radialGradient></defs>
<g clip-path="url(#${id}c)">${facets}<path d="${WING}" fill="url(#${id}v)"/><path d="${veins}${cross}" fill="none" stroke="#22045A" stroke-width=".8" stroke-linecap="round" opacity=".9"/>${specks}</g>
<path d="${WING}" fill="none" stroke="#B88EFF" stroke-width="1.1" stroke-linejoin="round"/><path d="${WING}" fill="none" stroke="#2A0A66" stroke-width=".5" stroke-linejoin="round" opacity=".6"/>`;
  }
  const wingSvg = (right) => `<svg viewBox="0 0 120 90" aria-hidden="true">${right ? `<g transform="translate(120 0) scale(-1 1)">${wingArt("hmpwr")}</g>` : wingArt("hmpwl")}</svg>`;
  // the light sweep is cut to the wing's outline, so it only ever crosses the wing itself
  const maskUrl = (right) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><path d="${WING}"${right ? ' transform="translate(120 0) scale(-1 1)"' : ""}/></svg>`)}")`;

  const CSS = `
@font-face{font-family:"HM Plate";src:url("${FONT}") format("woff2");font-weight:900;font-style:normal;font-display:block}
.hmp.hmp{--h:22px;position:relative;display:inline-block;height:calc(var(--h) * 1.7);vertical-align:middle;isolation:isolate;user-select:none;-webkit-user-select:none;line-height:1;font-size:calc(var(--h) * .6);color:#fff;text-align:left;white-space:nowrap}
.hmp.hmp,.hmp.hmp *{box-sizing:border-box;margin:0;padding:0;border:0;text-transform:none;font-style:normal;text-decoration:none;letter-spacing:normal}
.hmp.hmp span,.hmp.hmp i{display:block}
.hmp.hmp .hmp-bar{position:relative;display:flex;align-items:stretch;height:var(--h);margin-top:calc(var(--h) * .35);margin-left:calc(var(--h) * 1.3)}
.hmp.hmp .hmp-mid{position:relative;padding:0 calc(var(--h) * .14) 0 calc(var(--h) * .72)}
.hmp.hmp .hmp-midbg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}
.hmp.hmp .hmp-fx{position:absolute;z-index:1;left:0;right:0;top:calc(var(--h) * .07);bottom:calc(var(--h) * .09);overflow:hidden;clip-path:polygon(0 0,calc(100% - var(--h) * .05) 0,calc(100% - var(--h) * .26) 100%,0 100%)}
.hmp.hmp .hmp-tx{position:relative;z-index:2;display:flex;align-items:center;height:100%;font-family:"HM Plate","Nunito","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif;font-weight:900;font-size:calc(var(--h) * .6);letter-spacing:.03em;color:#fff;
  text-shadow:0 0 1px #fff,0 0 3px rgba(236,226,255,.95),0 0 7px rgba(190,160,255,.85),0 1px 1px rgba(28,10,78,.9);padding-top:calc(var(--h) * .03)}
.hmp.hmp .hmp-tx b{display:inline-block;width:.32em}
.hmp.hmp .hmp-cap{position:relative;flex:none;width:calc(var(--h) * 1.2);height:calc(var(--h) * 1.2);margin-top:calc(var(--h) * -.1);margin-left:-1px}
.hmp.hmp .hmp-cap svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hmp.hmp .hmp-capglow{position:absolute;right:8%;top:18%;width:85%;height:70%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,250,255,.85),rgba(210,190,255,.5) 45%,rgba(210,190,255,0));opacity:0;animation:hmp-capglow 3.4s ease-in-out 1s infinite;will-change:opacity}
@keyframes hmp-capglow{0%,30%{opacity:0}55%{opacity:.75}100%{opacity:0}}
.hmp.hmp .hmp-wisp{position:absolute;right:-40%;top:-4%;width:60%;height:60%;opacity:0;animation:hmp-wisp 1.9s ease-in-out .4s infinite;will-change:transform,opacity}
.hmp.hmp .hmp-wisp svg{position:static;width:100%;height:100%;filter:drop-shadow(0 0 1.5px rgba(225,210,255,.9))}
@keyframes hmp-wisp{0%{opacity:0;transform:translate(-14%,8%) scale(.8)}35%{opacity:.95}70%{opacity:.5}100%{opacity:0;transform:translate(18%,-10%) scale(1.05)}}
.hmp.hmp .hmp-glint{position:absolute;top:-10%;bottom:-10%;left:0;width:30%;transform:translateX(-120%) skewX(-20deg);animation:hmp-glint 3.4s cubic-bezier(.45,.05,.35,1) infinite;will-change:transform;
  background:linear-gradient(90deg,rgba(255,255,255,0),rgba(180,240,255,.28) 34%,rgba(255,255,255,.85) 48%,rgba(255,255,255,.9) 52%,rgba(255,190,240,.3) 66%,rgba(255,255,255,0))}
@keyframes hmp-glint{0%{transform:translateX(-120%) skewX(-20deg)}55%,100%{transform:translateX(420%) skewX(-20deg)}}
.hmp.hmp .hmp-line{position:absolute;left:0;height:1px;width:46%;background:linear-gradient(90deg,rgba(220,205,255,0),rgba(230,220,255,.55),rgba(220,205,255,0));opacity:0;animation:hmp-line var(--d) linear var(--dl) infinite;will-change:transform,opacity}
@keyframes hmp-line{0%{opacity:0;transform:translateX(160%)}20%{opacity:.9}80%{opacity:.6}100%{opacity:0;transform:translateX(-40%)}}
.hmp.hmp .hmp-speck{position:absolute;z-index:3;width:max(2px,calc(var(--h) * .09));height:max(2px,calc(var(--h) * .09));border-radius:50%;background:#fff;box-shadow:0 0 2px 1px rgba(235,225,255,.95),0 0 5px 1px rgba(180,150,255,.7);opacity:0;animation:hmp-speck var(--d) ease-in-out var(--dl) infinite;will-change:transform,opacity}
@keyframes hmp-speck{0%{opacity:0;transform:translateX(0) scale(.5)}25%{opacity:1;transform:translateX(calc(var(--h) * .12)) scale(1)}75%{opacity:.85}100%{opacity:0;transform:translateX(calc(var(--h) * .5)) scale(.6)}}
.hmp.hmp .hmp-fly{position:absolute;z-index:4;left:calc(var(--h) * -.25);top:calc(var(--h) * -.02);width:calc(var(--h) * 2.35);height:calc(var(--h) * 1.76);filter:drop-shadow(0 0 calc(var(--h) * .1) rgba(150,80,255,.9))}
.hmp.hmp .hmp-fly svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hmp.hmp .hmp-wl,.hmp.hmp .hmp-wr{position:absolute;inset:0;transform-origin:50% 54%;animation:hmp-flap 1.6s ease-in-out infinite alternate;will-change:transform}
@keyframes hmp-flap{from{transform:scaleX(1)}to{transform:scaleX(.86)}}
.hmp.hmp .hmp-wsw{position:absolute;inset:0;overflow:hidden;-webkit-mask:var(--m) center/100% 100% no-repeat;mask:var(--m) center/100% 100% no-repeat}
.hmp.hmp .hmp-wsw i{position:absolute;top:-10%;bottom:-10%;left:0;width:34%;transform:translateX(-130%) skewX(-18deg);animation:hmp-wsw 3.4s cubic-bezier(.45,.05,.35,1) infinite;will-change:transform;
  background:linear-gradient(90deg,rgba(255,255,255,0),rgba(190,235,255,.35) 36%,rgba(255,255,255,.95) 50%,rgba(255,200,245,.35) 64%,rgba(255,255,255,0))}
@keyframes hmp-wsw{0%,40%{transform:translateX(-130%) skewX(-18deg)}70%,100%{transform:translateX(330%) skewX(-18deg)}}
.hmp.hmp .hmp-heart{position:absolute;left:38%;top:30%;width:24%;height:44%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,240,255,.95),rgba(200,150,255,.55) 45%,rgba(200,150,255,0));animation:hmp-heart 1.6s ease-in-out infinite alternate;will-change:transform,opacity}
@keyframes hmp-heart{from{opacity:.35;transform:scale(.8)}to{opacity:.95;transform:scale(1.1)}}
.hmp.hmp .hmp-gem{position:absolute;z-index:5;width:calc(var(--h) * .22);height:calc(var(--h) * .3);opacity:0;animation:hmp-gem var(--d) ease-out var(--dl) infinite;will-change:transform,opacity;pointer-events:none}
.hmp.hmp .hmp-gem svg{display:block;width:100%;height:100%}
@keyframes hmp-gem{0%{opacity:0;transform:translateY(30%) rotate(-12deg) scale(.6)}30%{opacity:1}100%{opacity:0;transform:translateY(-160%) rotate(16deg) scale(1)}}
.hmp.hmp .hmp-sp{position:absolute;z-index:6;opacity:0;animation:hmp-tw var(--d) ease-in-out var(--dl) infinite;will-change:transform,opacity;pointer-events:none}
.hmp.hmp .hmp-sp svg{display:block;width:100%;height:100%;overflow:visible}
@keyframes hmp-tw{0%,100%{opacity:0;transform:scale(.15) rotate(-20deg)}30%{opacity:1;transform:scale(1) rotate(0deg)}50%{opacity:.9;transform:scale(.7) rotate(12deg)}70%{opacity:0;transform:scale(.2) rotate(25deg)}}
.hmp.hmp .hmp-sp.big{animation-name:hmp-twbig}
@keyframes hmp-twbig{0%,100%{opacity:0;transform:scale(.2) rotate(-25deg)}22%{opacity:1;transform:scale(1.1) rotate(0deg)}40%{opacity:1;transform:scale(.85) rotate(10deg)}58%{opacity:.9;transform:scale(1) rotate(18deg)}78%{opacity:0;transform:scale(.3) rotate(30deg)}}
.hmp.hmp .hmp-sp.flare{animation-name:hmp-flare}
@keyframes hmp-flare{0%,55%,100%{opacity:0;transform:scale(.2)}68%{opacity:1;transform:scale(1.1)}84%{opacity:.6;transform:scale(.8)}}
@media (prefers-reduced-motion:reduce){.hmp.hmp *{animation:none!important}.hmp.hmp .hmp-glint,.hmp.hmp .hmp-line,.hmp.hmp .hmp-speck,.hmp.hmp .hmp-wisp,.hmp.hmp .hmp-capglow,.hmp.hmp .hmp-wsw,.hmp.hmp .hmp-gem{display:none}.hmp.hmp .hmp-sp.big{opacity:.9;transform:scale(.8)}.hmp.hmp .hmp-heart{opacity:.7}}
`;
  // Sparkles like thin cut-glass glints: needle-thin rays with a bright core.
  const needle = (a, len, w) => `<path transform="rotate(${a})" d="M0 ${-len}Q${w} 0 0 ${len}Q${-w} 0 0 ${-len}Z" fill="#fff"/>`;
  const core = (r) => `<circle r="${r * 2.4}" fill="#E9DEFF" opacity=".35"/><circle r="${r}" fill="#fff"/>`;
  // small X twinkle
  const STAR_X = `<svg viewBox="-12 -12 24 24" aria-hidden="true">${core(1.4)}${needle(45, 11, 1.3)}${needle(-45, 11, 1.3)}</svg>`;
  // the big one: an X whose rays differ in length, the longest reaching down and to the left
  const STAR_BIG = `<svg viewBox="-12 -12 24 24" aria-hidden="true">${core(1.6)}<path transform="rotate(38)" d="M0 -8.5Q1.4 0 0 12.5Q-1.4 0 0 -8.5Z" fill="#fff"/>${needle(-52, 10.5, 1.25)}</svg>`;
  // a lens-flare burst: a long thin level ray and a shorter upright one
  const STAR_FLARE = `<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="5" fill="#F2E8FF" opacity=".3"/>${core(1.8)}${needle(90, 12, 1.1)}${needle(0, 7, 1.2)}</svg>`;
  // a tiny cut crystal that floats up (like the diamond badges' crystals)
  const GEM = `<svg viewBox="0 0 10 14" aria-hidden="true"><path d="M5 0 10 5 5 14 0 5Z" fill="#CDB6FF"/><path d="M5 0 10 5H0Z" fill="#F4EEFF"/><path d="M5 0 7 5H3Z" fill="#fff"/><path d="M0 5H10L5 14Z" fill="#8F62F0" opacity=".8"/><path d="M5 5V14" stroke="#fff" stroke-width=".5" opacity=".6"/></svg>`;

  // ---------- the bar: a gem-cut violet plate with a curled right end ----------
  // slanted cuts across the bar, alternately catching and losing the light
  const BAR_FACETS = (() => { let s = ""; const cuts = [0, 9, 17, 28, 36, 47, 55, 66, 74, 85, 93, 103]; for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1]; s += `<path d="M${a} 4.8L${b} 4.8L${a - 3} 30.6Z" fill="#fff" opacity="${i % 2 ? ".09" : ".05"}"/><path d="M${b} 4.8L${b - 3} 30.6L${a - 3} 30.6Z" fill="#12043A" opacity="${i % 2 ? ".07" : ".11"}"/>`; } return s; })();
  const MIDBG = `<svg class="hmp-midbg" viewBox="0 3 100 30" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hmpmf" x1="0" y1="3" x2="0" y2="33" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6650CC"/><stop offset=".28" stop-color="#4E3AAE"/><stop offset=".6" stop-color="#40299C"/><stop offset="1" stop-color="#2F1C80"/></linearGradient>
<radialGradient id="hmpmh" cx=".3" cy=".45" r=".55"><stop offset="0" stop-color="#C6B0FF" stop-opacity=".42"/><stop offset="1" stop-color="#C6B0FF" stop-opacity="0"/></radialGradient></defs>
<rect x="0" y="3" width="100" height="30" fill="url(#hmpmf)"/>${BAR_FACETS}<rect x="0" y="3" width="100" height="30" fill="url(#hmpmh)"/><rect x="0" y="4.6" width="100" height="9" fill="#fff" opacity=".08"/>
<path d="M0 3H100M0 33H100" stroke="#1E0C52" stroke-width="1.1"/><path d="M0 4.3H100" stroke="#B6F2FF" stroke-width="1.1" opacity=".9"/><path d="M0 31.4H100" stroke="#5CC6EA" stroke-width="1.8"/></svg>`;
  const CAP = `<svg viewBox="0 0 36 36" aria-hidden="true"><defs><linearGradient id="hmpcf" x1="0" y1="3" x2="0" y2="33" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6650CC"/><stop offset=".28" stop-color="#4E3AAE"/><stop offset=".6" stop-color="#40299C"/><stop offset="1" stop-color="#2F1C80"/></linearGradient></defs>
<path d="M-2 3H33.4C34.7 3 35.3 4 34.9 5.2L28.6 31.2C28.2 32.4 27.2 33 25.8 33H-2Z" fill="url(#hmpcf)"/>
<path d="M4 4.8H13L1 30.6Z" fill="#fff" opacity=".09"/><path d="M13 4.8 10 30.6H1Z" fill="#12043A" opacity=".07"/><path d="M13 4.8H24L10 30.6Z" fill="#fff" opacity=".05"/><path d="M24 4.8 21 30.6H10Z" fill="#12043A" opacity=".11"/><path d="M-2 4.6H34V13.6H-2Z" fill="#fff" opacity=".08"/>
<path d="M-2 3H33.4C34.7 3 35.3 4 34.9 5.2L28.6 31.2C28.2 32.4 27.2 33 25.8 33H-2" fill="none" stroke="#1E0C52" stroke-width="1.1" stroke-linejoin="round"/>
<path d="M-2 4.3H32.6C33.4 4.3 33.7 4.9 33.5 5.5L27.6 29.8" fill="none" stroke="#B6F2FF" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>
<path d="M-2 31.4H21.5C25 31.4 27 29.4 26.8 26.6 26.6 23.6 23.6 22.4 21.7 23.9 20.1 25.2 21 27.7 23 27.3" fill="none" stroke="#5CC6EA" stroke-width="1.8" stroke-linecap="round"/>
<path d="M31.6 10.6C28.6 10.4 26.6 12.9 27.7 15.2 28.6 17 30.9 16.7 31 14.9" fill="none" stroke="#7FDDF5" stroke-width="1.3" stroke-linecap="round"/>
<path d="M13 28.5C17 28 19.3 26.4 20.3 24" fill="none" stroke="#7FDDF5" stroke-width="1" stroke-linecap="round" opacity=".65"/>
<circle cx="22.4" cy="25.4" r="1.2" fill="#E8FDFF"/></svg>`;
  const WISP = `<svg viewBox="0 0 24 16" aria-hidden="true"><defs><linearGradient id="hmpw" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#F4ECFF" stop-opacity=".8"/><stop offset="1" stop-color="#E9DDFF" stop-opacity="0"/></linearGradient></defs><path d="M0 14C5 10 9 5.5 16 3 13 5.5 11.5 8.5 11 12 9.5 10 6 11 0 14Z" fill="url(#hmpw)"/><path d="M4 13C9 8 14 4.5 23 2.5" fill="none" stroke="#FFFFFF" stroke-width="1" stroke-linecap="round" opacity=".9"/></svg>`;

  let injected = false;
  function inject() {
    if (injected || typeof document === "undefined") return;
    injected = true;
    if (document.getElementById("hmp-css")) return;
    const s = document.createElement("style"); s.id = "hmp-css"; s.textContent = CSS; document.head.appendChild(s);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const FLY = `<span class="hmp-heart"></span>`
    + `<span class="hmp-wl">${wingSvg(false)}<span class="hmp-wsw" style="--m:${attr(maskUrl(false))}"><i></i></span></span>`
    + `<span class="hmp-wr">${wingSvg(true)}<span class="hmp-wsw" style="--m:${attr(maskUrl(true))}"><i></i></span></span>`;
  /** The plate's HTML. o: { tier ("HQ."), rank ("No.1"), label (spoken), height (bar height in px) } */
  function html(o) {
    o = o || {}; inject();
    const tier = esc(o.tier == null ? "HQ." : o.tier), rank = esc(o.rank == null ? "No.1" : o.rank);
    const specks = [[12, 74, 2.2, 0], [30, 16, 2.6, .9], [47, 80, 2.4, 1.6], [63, 14, 2.1, .4], [80, 70, 2.7, 1.2], [90, 26, 2.3, 2]]
      .map(([x, y, d, dl]) => `<i class="hmp-speck" style="left:${x}%;top:${y}%;--d:${d}s;--dl:-${dl}s"></i>`).join("");
    const lines = `<i class="hmp-line" style="top:28%;--d:3.4s;--dl:-.6s"></i><i class="hmp-line" style="top:74%;--d:4.2s;--dl:-2.1s"></i>`;
    // sparkles: [kind, left, top, size (bar heights), duration, delay]
    const SP = [
      ["big", "calc(var(--h) * 2.25)", "calc(var(--h) * -.1)", 1.05, .95, 0],
      ["x", "calc(100% - var(--h) * .62)", "calc(var(--h) * .02)", .55, .75, .3],
      ["x", "calc(var(--h) * 3.5)", "calc(var(--h) * 1.2)", .36, 1.2, .7],
      ["x", "calc(100% - var(--h) * 1.05)", "calc(var(--h) * 1.25)", .34, 1.4, 1.1],
      ["flare", "calc(var(--h) * 1.05)", "calc(var(--h) * 1.05)", 1.1, 1.3, .2]];
    const sp = SP.map(([k, l, t, s, d, dl]) => `<i class="hmp-sp${k === "x" ? "" : " " + k}" style="left:${l};top:${t};width:calc(var(--h) * ${s});height:calc(var(--h) * ${s});--d:${d}s;--dl:-${dl}s">${k === "big" ? STAR_BIG : k === "flare" ? STAR_FLARE : STAR_X}</i>`).join("");
    const gems = [["calc(var(--h) * .5)", "calc(var(--h) * .9)", 2.6, 0], ["calc(var(--h) * 1.55)", "calc(var(--h) * .7)", 3.1, 1.4], ["calc(100% - var(--h) * .9)", "calc(var(--h) * .6)", 2.9, 2.2]]
      .map(([l, t, d, dl]) => `<i class="hmp-gem" style="left:${l};top:${t};--d:${d}s;--dl:-${dl}s">${GEM}</i>`).join("");
    const h = o.height ? `--h:${o.height}px;` : "";
    return `<span class="hmp" role="img" aria-label="${esc(o.label || "Rank plate: HQ, number 1")}" style="${h}"><span class="hmp-bar"><span class="hmp-mid">${MIDBG}<span class="hmp-tx">${tier}<b></b>${rank}</span></span><span class="hmp-cap">${CAP}<span class="hmp-capglow"></span><span class="hmp-wisp">${WISP}</span></span><span class="hmp-fx">${lines}<span class="hmp-glint"></span>${specks}</span></span><span class="hmp-fly">${FLY}</span>${gems}${sp}</span>`;
  }
  root.HMPlate = { html, css: CSS };
})(typeof window !== "undefined" ? window : globalThis);
