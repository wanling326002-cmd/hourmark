// The tray pop-up: what's running, one-click timers, and a way into the full window.
(function () {
  const { MIN, DAY, CATS, cat, esc, startOfDay, fmtHM, fmtClock, fmtTime, minutesIn } = HM;
  const $ = (s) => document.querySelector(s);
  const TIMED = CATS.filter((c) => c.id !== "gaming");
  document.getElementById("icons").innerHTML = HM.ICONS;
  let S = null, lastHTML = "", ICONS = {}, iconsV = -1;
  const pic = (name) => ICONS[String(name || "").trim().toLowerCase()];
  function loadIcons(v) {
    if (v === iconsV) return;
    iconsV = v;
    act("icons").then((r) => { if (r.ok && r.icons) { ICONS = r.icons; lastHTML = ""; render(); } });
  }

  const act = async (name, ...args) => (await window.hm.do(name, ...args)) || { ok: false };
  const clock = (start) => { const c = fmtClock(Date.now() - start); return `${c.slice(0, 5)}<span class="s">${c.slice(5)}</span>`; };
  function all(now) {
    const list = S.sessions.slice();
    for (const g of S.detect.playing) list.push({ c: "gaming", title: g.name, s: g.since, running: true });
    for (const a of S.detect.auto || []) list.push({ c: a.cat, title: a.name, s: a.since, running: true });
    return list;
  }


  // seasonal look: a night strip behind the header (Christmas pines, New Year skyline)
  let seasonNow = null;
  // The night sky: faint star dust plus four-pointed sparkles with thin rays and a soft glow, a few of them large.
  // Drawn as one SVG (sharp at any size); a sparkle is defined once and reused.
  let popStarsN = 0;
  const popIn = (avoid, x, y) => !!avoid && avoid.some((a) => x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1);
  function popStars(r, n, topPart, gold, scale = 1, avoid = null) {
    const id = ++popStarsN, p = (v) => v.toFixed(2);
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
      for (let k = 0; k < 8 && popIn(avoid, x, y); k++) { x = r() * 100; y = r() * topPart; }
      if (popIn(avoid, x, y)) continue;
      const w = size * 2.2, d = 0.5 + r() * 1.2; // the flicker: 0.5 to 1.7 seconds a round, each star its own
      sp += `<svg class="xn-sp${r() < 0.5 ? " f2" : ""}" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true" style="left:${p(x)}%;top:${p(y)}%;width:${p(w)}px;height:${p(w)}px;margin:-${p(w / 2)}px 0 0 -${p(w / 2)}px;--d:${p(d)}s;--dl:-${p(r() * d)}s"><use href="#xs${key}${id}" opacity="${p(0.6 + r() * 0.4)}"/></svg>`;
    }
    return [out, sp];
  }
  // Snow like a still winter night: six-armed crystals and rounded flakes in pale ice-white (a few large and near,
  // more small and far) among fine round specks. Crystals turn slowly as they fall; some tumble and show their edge.
  function popSnow(n, fall, mult = 1) {
    const r = Math.random, f1 = (v) => v.toFixed(1), fl = typeof fall === "number" ? fall + "px" : fall; let s = "";
    for (let i = 0; i < n; i++) {
      const crystal = r() < 0.42, big = crystal && r() < 0.18;
      const size = (crystal ? (big ? 15 + r() * 9 : 7 + r() * 6) : 1.4 + r() * 2.6) * mult;
      const d = (crystal ? (big ? 8 : 11) : 13) + r() * 9; // nearer flakes fall a little faster
      const st = `left:${f1(r() * 100)}%;width:${f1(size)}px;height:${f1(size)}px;opacity:${(crystal ? 0.72 + r() * 0.28 : 0.45 + r() * 0.5).toFixed(2)};--d:${f1(d)}s;--dl:-${f1(r() * d)}s;--dx:${(r() * 80 - 40).toFixed(0)}px;--fall:${fl}`;
      if (!crystal) { s += `<i class="sd" style="${st}"></i>`; continue; }
      const tumble = r() < 0.3;
      s += `<i class="sf${r() < 0.3 ? " pl" : ""}${tumble ? " tb" : ""}" style="${st};--r0:${(r() * 60).toFixed(0)}deg;--rt:${r() < 0.5 ? "-" : ""}360deg;--sp:${f1(tumble ? 2.4 + r() * 2.6 : 8 + r() * 10)}s"><b></b></i>`;
    }
    return s;
  }
  // every look other than Christmas and New Year: the same scene as the app and the website (scenes.js), small
  const popDarkMQ = matchMedia("(prefers-color-scheme: dark)");
  const popDark = () => { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : popDarkMQ.matches; };
  let popStyle = null, popStops = [];
  function clearPopScene() {
    const root = document.documentElement;
    root.classList.remove("xn-on", "xn-day", "xn-night", "xn-christmas", "xn-newyear");
    if (window.HMScenes) Object.keys(HMScenes.LOOKS).forEach((k) => root.classList.remove("xn-" + k));
    ["--xn-sky1", "--xn-sky2", "--xn-sky3", "--xn-accent"].forEach((v) => root.style.removeProperty(v));
    if (popStyle) { popStyle.remove(); popStyle = null; }
    popStops.forEach((fn) => fn()); popStops = [];
    const old = document.querySelector(".pop-sky"); if (old) old.remove();
  }
  function popScene(look) {
    const dark = popDark(), key = "scene:" + look + ":" + dark, head = document.querySelector(".pop-head");
    if (seasonNow === key || !head) return;
    seasonNow = key; clearPopScene();
    const SC = window.HMScenes, root = document.documentElement, reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const VW = root.clientWidth || innerWidth, VH = innerHeight || root.clientHeight;
    const avoid = VW && VH ? [...head.children].map((el) => el.getBoundingClientRect()).filter((b) => b.width).map((b) => ({ x0: (b.left - 8) / VW * 100, x1: (b.right + 8) / VW * 100, y0: (b.top - 8) / VH * 100, y1: (b.bottom + 8) / VH * 100 })) : null;
    const s = SC.sky(look, dark, { width: VW, height: VH, calm: 0.5, reduce: reduce.matches, partScale: 0.7, cloudScale: 0.5, noRays: true, noMoon: true, avoid, starScale: 0.45, scale: 0.75, fall: "calc(100vh + 40px)" });
    root.classList.add("xn-on", "xn-" + SC.toneOf(look, dark), "xn-" + look);
    root.style.setProperty("--xn-sky1", s.sky[0]); root.style.setProperty("--xn-sky2", s.sky[1]); root.style.setProperty("--xn-sky3", s.sky[2]); root.style.setProperty("--xn-accent", SC.accent(look));
    popStyle = document.createElement("style");
    popStyle.textContent = SC.CSS + s.css + SC.cardCss(look, dark, { iso: ".idle,.live,.signed-out", band: [[".idle,.live,.signed-out", "::after"]], top: [[".idle,.live,.signed-out", "::before"]] }) + "html.xn-on #p-body{padding-top:14px}";
    document.head.appendChild(popStyle);
    const sky = document.createElement("div"); sky.className = "pop-sky sc-sky"; sky.setAttribute("aria-hidden", "true");
    sky.style.background = s.bg; sky.innerHTML = s.html;
    document.body.prepend(sky);
    if (s.fireworks) popStops.push(SC.fireworks(sky, { from: 0.95, top: 0.1, span: 0.3, size: 40, every: [3600, 7000] }, s.fireworks, reduce));
  }
  popDarkMQ.addEventListener && popDarkMQ.addEventListener("change", () => S && popSeason(S.season));
  function popSeason(look) {
    if (look && window.HMScenes && HMScenes.has(look)) return popScene(look);
    look = look === "christmas" || look === "newyear" ? look : null;
    if (look === seasonNow) return;
    seasonNow = look;
    const root = document.documentElement, head = document.querySelector(".pop-head");
    clearPopScene();
    if (!look || !head) return;
    root.classList.add("xn-on", "xn-night", "xn-" + look);
    let seed = look === "newyear" ? 11 : 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = (v) => Math.round(v * 10) / 10;
    const W = 420, h = 30; let g = "";
    if (look === "newyear") {
      for (let x = -4; x < W;) { const w = 14 + r() * 26, bh = h * (0.35 + r() * 0.6); g += `<rect x="${n(x)}" y="${n(h - bh)}" width="${n(w)}" height="${n(bh)}" fill="#07060E"/>`;
        for (let wy = h - bh + 4; wy < h - 3; wy += 6) for (let wx = x + 3; wx < x + w - 4; wx += 5) if (r() < 0.2) g += `<rect x="${n(wx)}" y="${n(wy)}" width="2" height="3" fill="#F2C46A" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
        x += w + r() * 2; }
    } else {
      for (let x = -6; x < W + 10; x += 9 + r() * 7) { const th = h * (0.45 + r() * 0.55), w = th * 0.34, b = h - 3;
        g += `<path d="M${n(x)} ${n(b - th)}L${n(x - w * 0.6)} ${n(b - th * 0.45)}L${n(x + w * 0.6)} ${n(b - th * 0.45)}ZM${n(x)} ${n(b - th * 0.7)}L${n(x - w)} ${n(b)}L${n(x + w)} ${n(b)}Z" fill="${r() < 0.5 ? "#0A1322" : "#13213A"}"/>`; }
      g += `<rect x="0" y="${h - 4}" width="${W}" height="4" fill="var(--xn-ground)"/>`;
    }
    // sparkles keep clear of the name and the total (in % of the header)
    // the sky fills the whole pop-up now; sparkles keep clear of the name and the total (in % of the window)
    const VW = document.documentElement.clientWidth || innerWidth, VH = innerHeight || document.documentElement.clientHeight;
    const avoid = VW && VH ? [...head.children].map((el) => el.getBoundingClientRect()).filter((b) => b.width).map((b) => ({ x0: (b.left - 8) / VW * 100, x1: (b.right + 8) / VW * 100, y0: (b.top - 8) / VH * 100, y1: (b.bottom + 8) / VH * 100 })) : null;
    const [stars, sp] = popStars(r, 56, 100, look === "newyear", 0.75, avoid);
    const sky = document.createElement("div"); sky.className = "pop-sky"; sky.setAttribute("aria-hidden", "true");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    sky.innerHTML = `<svg class="pop-stars">${stars}</svg>${sp}` + (look === "christmas" && !reduce ? `<div class="xn-snow">${popSnow(14, "calc(100vh + 40px)", 0.8)}</div>` : "");
    document.body.prepend(sky);
  }

  function render() {
    if (!S) return;
    const now = Date.now(), day = startOfDay(now), list = all(now);
    const sum = (id) => list.reduce((a, r) => (!id || r.c === id ? a + minutesIn(r, day, day + DAY, now) : a), 0);
    $("#p-total").textContent = fmtHM(sum());
    const pause = $("#p-pause");
    pause.hidden = !S.detect.supported;
    pause.setAttribute("aria-pressed", S.detect.paused ? "true" : "false");
    pause.querySelector("span").textContent = S.detect.paused ? "Games paused" : "Pause games";
    let html = "";
    if (!S.account.signedIn) {
      html = `<div class="signed-out"><b>Sign in to start tracking</b><p>${S.detect.playing.length ? `${esc(S.detect.playing.map((g) => g.name).join(", "))} is being tracked and is saved once you sign in.` : "Games are still noticed and kept until you sign in."}</p><button type="button" class="btn" data-open="today" style="width:100%">Sign in</button></div>`;
    } else {
      const r = S.sessions.find((x) => x.running);
      for (const a of S.detect.auto || []) html += `<div class="live" style="--cat:var(--c-${a.cat})"><div class="live-top"><span class="dot-live"><i></i></span><span class="eyebrow">${esc(cat(a.cat).name)} · noticed · since ${fmtTime(a.since)}</span></div><div class="live-row"><b>${esc(a.name)}</b><span class="clock" data-clock="${a.since}">${clock(a.since)}</span></div></div>`;
      for (const g of S.detect.playing) html += `<div class="live" style="--cat:var(--c-gaming)"><div class="live-top"><span class="dot-live"><i></i></span><span class="eyebrow">Playing · since ${fmtTime(g.since)}</span></div><div class="live-row"><b>${pic(g.name) ? `<img class="gpic" src="${pic(g.name)}" alt="">` : ""}${esc(g.name)}</b><span class="clock" data-clock="${g.since}">${clock(g.since)}</span></div></div>`;
      if (r) {
        const c = cat(r.c);
        html += `<div class="live" style="--cat:var(--c-${r.c})"><div class="live-top"><span class="dot-live"><i></i></span><span class="eyebrow">${c.name}${r.planned ? " · " + fmtHM(r.planned) + " block" : ""}</span></div><div class="live-row"><b>${esc(r.title || c.name)}</b><span class="clock" data-clock="${r.s}">${clock(r.s)}</span></div><button type="button" class="btn stop" id="p-stop" style="--cat:var(--c-${r.c})"><svg><use href="#i-stop"/></svg>Stop ${c.name}</button></div>`;
      } else if (!S.detect.playing.length) {
        html += `<div class="idle"><b>Nothing running</b><small>${S.detect.paused ? "Game detection is paused." : "Games are tracked on their own. Start a timer for anything else."}</small></div>`;
      }
      html += `<p class="lbl">${r ? "Switch to" : "Start a timer"}</p><div class="quick">${TIMED.map((c) => `<button type="button" data-start="${c.id}" aria-pressed="${!!(r && r.c === c.id)}" style="--cat:var(--c-${c.id})"><span class="ic"><svg><use href="#${c.icon}"/></svg></span><span><b>${c.name}</b><small>${fmtHM(sum(c.id))}</small></span></button>`).join("")}</div>`;
      const mix = CATS.map((c) => ({ c, m: sum(c.id) })).filter((x) => x.m >= 1), tot = mix.reduce((a, x) => a + x.m, 0);
      if (tot) html += `<div class="bars" title="${esc(mix.map((x) => `${x.c.name} ${fmtHM(x.m)}`).join(", "))}">${mix.map((x) => `<i style="--cat:var(--c-${x.c.id});width:${(x.m / tot * 100).toFixed(1)}%"></i>`).join("")}</div>`;
    }
    if (html !== lastHTML) { lastHTML = html; $("#p-body").innerHTML = html; fit(); }
  }
  // Size the pop-up to its content.
  function fit() { requestAnimationFrame(() => { act("popupHeight", Math.ceil($("#pop").getBoundingClientRect().height)); }); }

  document.addEventListener("click", async (e) => {
    const t = e.target;
    const st = t.closest("[data-start]");
    if (st) {
      const r = S.sessions.find((x) => x.running);
      if (r && r.c === st.dataset.start) { await act("stop"); $("#sr").textContent = `${cat(r.c).name} stopped.`; }
      else { await act("start", st.dataset.start, "", 0); $("#sr").textContent = `${cat(st.dataset.start).name} started.`; }
      return;
    }
    if (t.closest("#p-stop")) { await act("stop"); return; }
    if (t.closest("#p-open") || t.closest("[data-open]")) { await act("openMain", "today"); return; }
    if (t.closest("#p-pause")) { await act("setPaused", !S.detect.paused); return; }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") act("hidePopup"); });
  setInterval(() => {
    if (document.hidden) return;
    document.querySelectorAll("[data-clock]").forEach((el) => { el.innerHTML = clock(Number(el.dataset.clock)); });
  }, 1000);
  setInterval(render, 30000);
  window.hm.onShown(() => {
    // a soft entrance each time it opens from the clock area
    const pop = document.getElementById("pop");
    if (pop && !matchMedia("(prefers-reduced-motion: reduce)").matches) { pop.classList.remove("enter"); void pop.offsetWidth; pop.classList.add("enter"); }
    lastHTML = ""; render(); const b = document.querySelector("[data-start],#p-open"); if (b) b.focus({ preventVisible: true }); });
  window.hm.onState((s) => { S = s; applyTheme(s); applyFps(s); applyCursor(s); popSeason(s.season); loadIcons(s.iconsV); render(); });
  window.hm.get().then((s) => { if (s && !S) { S = s; applyTheme(s); applyFps(s); applyCursor(s); popSeason(s.season); loadIcons(s.iconsV); render(); } });
})();
