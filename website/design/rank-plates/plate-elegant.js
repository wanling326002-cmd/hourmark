/* Hourmark rank plate: a small, refined name plate that sits under a profile photo.
   Our own artwork: a delicate violet butterfly with a softly lit cyan body, and a deep-purple plate with a
   thin metallic cyan border. Shared by the website and the desktop app; only the owner shows one for now
   ("HQ. No.1"). The options let other plates follow later.
   It is built in layers, each doing one job, so it looks finished even when nothing moves:
     1. the plate's face: deep purple, lit softly from inside, with a faint grain;
     2. the border: a thin cyan metal ring, brighter where the light catches it;
     3. the butterfly: layered violet wings, fine veins, a cyan glow round the body;
     4. light: a slow reflection travelling round the border, an occasional soft shimmer across the face,
        a few small glints, a handful of drifting motes, and the butterfly's glow breathing.
   Every moving part is its own element and animates only transform and opacity, so it runs on the GPU
   and never makes the page redraw. With reduced motion it simply holds still. */
(function (root) {
  "use strict";
  const FONT = root.HMPlateFont || (root.location && root.location.protocol === "file:" ? "fonts/hm-plate-q.woff2" : "/fonts/hm-plate-q.woff2");

  // ---------- the butterfly (120 x 96 grid, body on x = 60; the left wings are drawn, the right ones mirrored) ----------
  const UP = "M58 44C55 33 49.5 20.5 40 12.5 31.5 5.5 18.5 3 10 7.5 3.5 11 2.6 20 5.6 28.5 9 38 18.5 45 30.5 48 41.5 50.5 51 49.5 58 47.5Z";
  const LO = "M58 51.5C50 52.5 39.5 55 30.5 60 21.5 65 16.5 73.5 18 82.5 19.6 90.5 27.5 94 35 90 43 85.5 51 75.5 55.5 65 57.2 60.5 58 56 58 51.5Z";
  const DEFS = `<defs>
<radialGradient id="hmpgu" cx="54" cy="46" r="58" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3A1A88"/><stop offset=".35" stop-color="#6A45D2"/><stop offset=".72" stop-color="#9F84F3"/><stop offset="1" stop-color="#D9CCFF"/></radialGradient>
<radialGradient id="hmpgl" cx="54" cy="54" r="44" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2F1478"/><stop offset=".45" stop-color="#5B36C2"/><stop offset=".85" stop-color="#8E6CEB"/><stop offset="1" stop-color="#BFA8FA"/></radialGradient>
<linearGradient id="hmpgb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9FDFF"/><stop offset=".5" stop-color="#8BE3F7"/><stop offset="1" stop-color="#3FA9D6"/></linearGradient>
<clipPath id="hmpcu"><path d="${UP}"/></clipPath><clipPath id="hmpcl"><path d="${LO}"/></clipPath></defs>`;
  // one side: soft layered colour, a lighter rim just inside the edge, fine veins, small pale spots on the margin
  const SIDE = `<path d="${UP}" fill="url(#hmpgu)"/>
<g clip-path="url(#hmpcu)"><path d="${UP}" fill="none" stroke="#F1EBFF" stroke-width="2.4" opacity=".45"/>
<path d="M56 45C47 37 34 25 18 13M56 46.5C44 42 29 35 9 27M55 47.5C45 48 32 46.5 17 41M55.5 44.5C51 34 45 23 35 13" fill="none" stroke="#EDE6FF" stroke-width=".55" stroke-linecap="round" opacity=".38"/>
<path d="M30 9.5C21 9 13.5 11.5 10.5 17" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".5"/></g>
<path d="${UP}" fill="none" stroke="#3E1F8E" stroke-width=".8" stroke-linejoin="round" opacity=".8"/>
<path d="${LO}" fill="url(#hmpgl)"/>
<g clip-path="url(#hmpcl)"><path d="${LO}" fill="none" stroke="#E9E1FF" stroke-width="2.2" opacity=".38"/>
<path d="M56 53C48 61 40 70 30 86M56 52.5C45 56 33 62 21 72M56 54C52 64 47 75 40 86" fill="none" stroke="#E6DDFF" stroke-width=".5" stroke-linecap="round" opacity=".33"/></g>
<path d="${LO}" fill="none" stroke="#3E1F8E" stroke-width=".8" stroke-linejoin="round" opacity=".8"/>
<g fill="#F4EFFF"><circle cx="8.6" cy="15" r=".95" opacity=".8"/><circle cx="6.6" cy="22.5" r=".8" opacity=".65"/><circle cx="8.8" cy="30.5" r=".75" opacity=".55"/><circle cx="21" cy="78" r=".8" opacity=".6"/><circle cx="24.5" cy="87" r=".9" opacity=".7"/></g>
<circle cx="33" cy="76" r="3.1" fill="none" stroke="#9DE8FA" stroke-width=".7" opacity=".55"/><circle cx="33" cy="76" r="1.3" fill="#D8F7FF" opacity=".6"/>`;
  const BODY = `<path d="M60 37.5C61.6 37.5 62.2 41 62.2 47 62.2 56 61.4 64.5 60 68 58.6 64.5 57.8 56 57.8 47 57.8 41 58.4 37.5 60 37.5Z" fill="url(#hmpgb)"/>
<circle cx="60" cy="36.2" r="1.9" fill="#E9FDFF"/>
<path d="M59.2 35C57.6 29.5 55 26 51.5 24.5M60.8 35C62.4 29.5 65 26 68.5 24.5" fill="none" stroke="#CFF4FF" stroke-width=".6" stroke-linecap="round" opacity=".85"/>
<circle cx="51.3" cy="24.4" r=".9" fill="#E9FDFF"/><circle cx="68.7" cy="24.4" r=".9" fill="#E9FDFF"/>`;
  const svg = (inner) => `<svg viewBox="0 0 120 96" aria-hidden="true">${DEFS}${inner}</svg>`;
  const FLY = `<span class="hmp-aura"></span><span class="hmp-wl">${svg(SIDE)}</span><span class="hmp-wr">${svg(`<g transform="translate(120 0) scale(-1 1)">${SIDE}</g>`)}</span><span class="hmp-body">${svg(BODY)}</span><span class="hmp-bodyglow"></span>`;

  // a small, thin four-point glint (our own shape)
  const GLINT = '<svg viewBox="-10 -10 20 20" aria-hidden="true"><circle r="2.6" fill="#fff" opacity=".28"/><path d="M0-10Q.9 0 0 10Q-.9 0 0-10ZM-10 0Q0 .9 10 0Q0-.9-10 0Z" fill="#fff"/><circle r="1.1" fill="#fff"/></svg>';
  // fine filigree at the plate's right end: two thin curls and a bead of light
  const CURL = '<svg viewBox="0 0 30 24" aria-hidden="true" fill="none" stroke-linecap="round"><path d="M2 20.5C9 20.8 15 19.6 19 16.4 22.6 13.4 22.4 8.8 19.2 8.2 16.6 7.8 15.6 10.8 17.6 11.6" stroke="#8EE2F6" stroke-width=".9" opacity=".75"/><path d="M26.5 4.5C24 4.3 22.6 6.4 23.6 8.2" stroke="#B9F0FF" stroke-width=".7" opacity=".6"/><circle cx="19.4" cy="12" r="1" fill="#E6FBFF" stroke="none"/></svg>';

  const CSS = `
@font-face{font-family:"HM Plate Q";src:url("${FONT}") format("woff2");font-weight:300 700;font-style:normal;font-display:block}
.hmp.hmp{--h:22px;--r:calc(var(--h) * .3);--bw:max(1px,calc(var(--h) * .055));position:relative;display:inline-block;height:calc(var(--h) * 1.62);vertical-align:middle;isolation:isolate;user-select:none;-webkit-user-select:none;line-height:1;color:#fff;text-align:left;white-space:nowrap}
.hmp.hmp,.hmp.hmp *{box-sizing:border-box;margin:0;padding:0;border:0;text-transform:none;font-style:normal;text-decoration:none;letter-spacing:normal}
.hmp.hmp span,.hmp.hmp i{display:block}
.hmp.hmp .hmp-plate{position:relative;height:var(--h);margin:calc(var(--h) * .31) 0 0 calc(var(--h) * 1.05);border-radius:var(--r);filter:drop-shadow(0 calc(var(--h) * .06) calc(var(--h) * .1) rgba(18,6,56,.45))}
.hmp.hmp .hmp-face{position:absolute;inset:0;border-radius:var(--r);overflow:hidden;
  background:radial-gradient(70% 140% at 30% 40%,rgba(132,104,232,.55),rgba(132,104,232,0) 70%),radial-gradient(40% 120% at 96% 50%,rgba(98,200,240,.22),rgba(98,200,240,0) 70%),linear-gradient(180deg,#5134AE 0%,#3B2391 46%,#2A1772 100%)}
.hmp.hmp .hmp-grain{position:absolute;inset:0;opacity:.07;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='64' height='64' filter='url(%23n)'/%3E%3C/svg%3E");background-size:48px 48px}
.hmp.hmp .hmp-gloss{position:absolute;left:0;right:0;top:0;height:48%;background:linear-gradient(rgba(255,255,255,.13),rgba(255,255,255,.02))}
.hmp.hmp .hmp-inner{position:absolute;left:18%;top:12%;width:48%;height:76%;border-radius:50%;background:radial-gradient(closest-side,rgba(176,150,255,.45),rgba(176,150,255,0));animation:hmp-breathe 5.5s ease-in-out infinite alternate;will-change:opacity}
@keyframes hmp-breathe{from{opacity:.45}to{opacity:1}}
.hmp.hmp .hmp-shimmer{position:absolute;top:-20%;bottom:-20%;left:0;width:34%;background:linear-gradient(100deg,rgba(255,255,255,0),rgba(236,228,255,.16) 42%,rgba(255,255,255,.24) 50%,rgba(236,228,255,.16) 58%,rgba(255,255,255,0));transform:translateX(-120%);animation:hmp-shimmer 8s cubic-bezier(.45,0,.25,1) 1.5s infinite;will-change:transform}
@keyframes hmp-shimmer{0%{transform:translateX(-120%)}26%,100%{transform:translateX(330%)}}
.hmp.hmp .hmp-rim{position:absolute;inset:0;border-radius:var(--r);padding:var(--bw);overflow:hidden;
  background:linear-gradient(180deg,#E8FCFF 0%,#9FE6F7 30%,#4FAFD3 62%,#86D5EE 84%,#C9F4FF 100%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.hmp.hmp .hmp-rim i{position:absolute;top:-30%;bottom:-30%;left:0;width:26%;background:radial-gradient(closest-side,rgba(255,255,255,.95),rgba(255,255,255,0));transform:translateX(-100%);animation:hmp-rimlight 6.5s ease-in-out infinite;will-change:transform}
@keyframes hmp-rimlight{0%{transform:translateX(-100%)}60%,100%{transform:translateX(480%)}}
.hmp.hmp .hmp-hair{position:absolute;inset:calc(var(--bw) + 1px);border-radius:calc(var(--r) - var(--bw));box-shadow:inset 0 1px 0 rgba(235,228,255,.28)}
.hmp.hmp .hmp-curl{position:absolute;right:calc(var(--h) * .14);bottom:calc(var(--h) * .1);width:calc(var(--h) * .9);height:calc(var(--h) * .72)}
.hmp.hmp .hmp-curl svg{display:block;width:100%;height:100%}
.hmp.hmp .hmp-tx{position:relative;z-index:2;display:flex;align-items:center;height:100%;padding:0 calc(var(--h) * 1.05) 0 calc(var(--h) * .82);
  font-family:"HM Plate Q","Quicksand","Nunito",ui-rounded,system-ui,sans-serif;font-weight:700;font-size:calc(var(--h) * .6);letter-spacing:.045em;color:#fff;
  text-shadow:0 0 1px rgba(255,255,255,.7),0 0 calc(var(--h) * .25) rgba(176,150,255,.55),0 1px 1px rgba(20,8,60,.7)}
.hmp.hmp .hmp-tx b{display:inline-block;width:.3em}
.hmp.hmp .hmp-mote{position:absolute;z-index:1;width:max(1.5px,calc(var(--h) * .07));height:max(1.5px,calc(var(--h) * .07));border-radius:50%;background:#fff;box-shadow:0 0 3px 1px rgba(200,185,255,.8);opacity:0;animation:hmp-mote var(--d) ease-in-out var(--dl) infinite;will-change:transform,opacity}
@keyframes hmp-mote{0%{opacity:0;transform:translate(0,30%)}30%{opacity:var(--o)}75%{opacity:calc(var(--o) * .6)}100%{opacity:0;transform:translate(calc(var(--h) * .35),calc(var(--h) * -.6))}}
.hmp.hmp .hmp-glint{position:absolute;z-index:3;width:calc(var(--h) * .42);height:calc(var(--h) * .42);margin:calc(var(--h) * -.21) 0 0 calc(var(--h) * -.21);opacity:0;animation:hmp-glint var(--d) ease-in-out var(--dl) infinite;will-change:transform,opacity;pointer-events:none}
.hmp.hmp .hmp-glint svg{display:block;width:100%;height:100%}
@keyframes hmp-glint{0%,82%,100%{opacity:0;transform:scale(.2) rotate(0deg)}88%{opacity:1;transform:scale(1) rotate(20deg)}94%{opacity:.6;transform:scale(.6) rotate(35deg)}}
.hmp.hmp .hmp-fly{position:absolute;z-index:4;left:calc(var(--h) * -.2);top:calc(var(--h) * -.04);width:calc(var(--h) * 2.08);height:calc(var(--h) * 1.66);filter:drop-shadow(0 0 calc(var(--h) * .07) rgba(160,120,255,.55)) drop-shadow(0 calc(var(--h) * .04) calc(var(--h) * .06) rgba(18,6,56,.35))}
.hmp.hmp .hmp-fly svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hmp.hmp .hmp-wl,.hmp.hmp .hmp-wr,.hmp.hmp .hmp-body{position:absolute;inset:0}
.hmp.hmp .hmp-wl,.hmp.hmp .hmp-wr{transform-origin:50% 50%;animation:hmp-wing 3.2s ease-in-out infinite alternate;will-change:transform}
@keyframes hmp-wing{from{transform:scaleX(1)}to{transform:scaleX(.93)}}
.hmp.hmp .hmp-aura{position:absolute;left:30%;top:14%;width:40%;height:70%;border-radius:50%;background:radial-gradient(closest-side,rgba(170,140,255,.5),rgba(170,140,255,0));animation:hmp-breathe 3.2s ease-in-out infinite alternate;will-change:opacity}
.hmp.hmp .hmp-bodyglow{position:absolute;left:37%;top:26%;width:26%;height:56%;border-radius:50%;background:radial-gradient(closest-side,rgba(210,252,255,.95),rgba(110,220,250,.5) 42%,rgba(110,220,250,0));animation:hmp-bodyglow 3.2s ease-in-out infinite alternate;will-change:transform,opacity}
@keyframes hmp-bodyglow{from{opacity:.55;transform:scale(.85)}to{opacity:1;transform:scale(1.12)}}
@media (prefers-reduced-motion:reduce){.hmp.hmp *{animation:none!important}.hmp.hmp .hmp-shimmer,.hmp.hmp .hmp-mote,.hmp.hmp .hmp-glint,.hmp.hmp .hmp-rim i{display:none}.hmp.hmp .hmp-inner,.hmp.hmp .hmp-aura,.hmp.hmp .hmp-bodyglow{opacity:.8}}
`;

  let injected = false;
  function inject() {
    if (injected || typeof document === "undefined") return;
    injected = true;
    if (document.getElementById("hmp-css")) return;
    const s = document.createElement("style"); s.id = "hmp-css"; s.textContent = CSS; document.head.appendChild(s);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** The plate's HTML. o: { tier ("HQ."), rank ("No.1"), label (spoken), height (plate height in px) } */
  function html(o) {
    o = o || {}; inject();
    const tier = esc(o.tier == null ? "HQ." : o.tier), rank = esc(o.rank == null ? "No.1" : o.rank);
    // [left %, top %, duration s, delay s, peak opacity]
    const motes = [[22, 70, 6.5, 0, .75], [41, 60, 7.8, 2.4, .55], [63, 72, 7, 4.6, .7], [80, 55, 8.4, 1.2, .5], [52, 40, 9, 5.8, .45]]
      .map(([x, y, d, dl, op]) => `<i class="hmp-mote" style="left:${x}%;top:${y}%;--d:${d}s;--dl:-${dl}s;--o:${op}"></i>`).join("");
    // glints sit on the border and at the edge of the lettering: [left, top, duration, delay]
    const glints = [["calc(100% - var(--h) * .38)", "calc(var(--h) * .04)", 5.2, .6], ["calc(var(--h) * 1.95)", "calc(var(--h) * .12)", 6.4, 3.1], ["calc(100% - var(--h) * 1.25)", "calc(100% - var(--h) * .02)", 7.3, 5]]
      .map(([l, t, d, dl]) => `<i class="hmp-glint" style="left:${l};top:${t};--d:${d}s;--dl:-${dl}s">${GLINT}</i>`).join("");
    const h = o.height ? `--h:${o.height}px;` : "";
    return `<span class="hmp" role="img" aria-label="${esc(o.label || "Rank plate: HQ, number 1")}" style="${h}"><span class="hmp-plate"><span class="hmp-face"><span class="hmp-inner"></span><span class="hmp-grain"></span><span class="hmp-gloss"></span><span class="hmp-shimmer"></span>${motes}</span><span class="hmp-hair"></span><span class="hmp-curl">${CURL}</span><span class="hmp-rim"><i></i></span><span class="hmp-tx">${tier}<b></b>${rank}</span>${glints}</span><span class="hmp-fly">${FLY}</span></span>`;
  }
  root.HMPlate = { html, css: CSS };
})(typeof window !== "undefined" ? window : globalThis);
