// Back-to-top button and copy-to-clipboard for the support email, on every page.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "to-top";
  btn.setAttribute("aria-label", "Back to top");
  btn.setAttribute("aria-hidden", "true");
  btn.tabIndex = -1;
  btn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  document.body.appendChild(btn);
  let shown = false;
  const update = () => {
    const show = scrollY > Math.max(500, innerHeight * 0.8);
    if (show === shown) return;
    shown = show;
    btn.classList.toggle("show", show);
    btn.tabIndex = show ? 0 : -1;
    btn.setAttribute("aria-hidden", show ? "false" : "true");
  };
  addEventListener("scroll", update, { passive: true });
  update();

  // Smooth scrolling: while the page moves, the decorations (season skies, sparkles, rank plates, the crown's
  // twinkles) hold still, then carry on from the same spot a moment after scrolling stops. Otherwise the browser
  // has to update every one of them on every scrolled frame, which makes scrolling heavy on phones. The class goes
  // on the decorations themselves (not the page), so only they are restyled when it's switched.
  const HOLD = ".season-sky,.xn-sky,.xn-end,.season-garland,.hmp,.hmq,.vbx";

  // Rest: when this browser window isn't the one being used (another window in front), every moving decoration
  // holds still after a few seconds, so the page takes no processor or graphics time in the background. It
  // carries on from the same spot the moment the window is used again. (Hidden tabs already stop on their own.)
  const rest = document.createElement("style");
  rest.textContent = "html.hm-rest *,html.hm-rest *::before,html.hm-rest *::after{animation-play-state:paused!important}";
  document.head.appendChild(rest);
  let restTimer = null;
  const setRest = (on) => document.documentElement.classList.toggle("hm-rest", on);
  addEventListener("blur", () => { clearTimeout(restTimer); restTimer = setTimeout(() => setRest(true), 3000); });
  addEventListener("focus", () => { clearTimeout(restTimer); setRest(false); });
  const st = document.createElement("style");
  // only the kinds of element that move (not the hundreds of shapes inside their drawings), to keep the switch cheap
  st.textContent = ".hm-hold i,.hm-hold b,.hm-hold span,.hm-hold div,.hm-hold svg{animation-play-state:paused!important}";
  document.head.appendChild(st);
  let lastScroll = 0, held = null;
  const release = () => {
    if (performance.now() - lastScroll < 150) { setTimeout(release, 60); return; }
    for (const el of held) el.classList.remove("hm-hold");
    held = null; window.hmHeld = null;
  };
  addEventListener("scroll", () => {
    lastScroll = performance.now();
    if (held) return;
    // plates already resting (out of view, or shown still) are left alone, so the switch stays small
    held = [...document.querySelectorAll(HOLD)].filter((el) => !el.classList.contains("hmq-rest") && !el.closest('.pc-opt:not([aria-checked="true"])'));
    for (const el of held) el.classList.add("hm-hold");
    window.hmHeld = held; // a plate that scrolls into view meanwhile joins in (see plates-premium.js)
    setTimeout(release, 160);
  }, { passive: true });
  btn.addEventListener("click", () => {
    scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    const logo = document.querySelector(".logo");
    if (logo) logo.focus({ preventScroll: true });
  });

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    const text = b.dataset.copy;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (err) {
      const target = b.parentElement.querySelector(".support-mail");
      if (target) { const r = document.createRange(); r.selectNodeContents(target); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    }
    b.textContent = ok ? "Copied" : "Selected, press Ctrl+C";
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.textContent = "Copy"; }, 2200);
  });

  // ---------- "Hourmark was updated" notice ----------
  // /version.json changes with every release. A page that was opened before a release
  // notices the change (every 5 minutes, and when the tab comes back into view) and offers a refresh.
  let loadedVersion = null;
  const currentVersion = async () => {
    try {
      const r = await fetch("/version.json", { cache: "no-store" });
      if (!r.ok) return null;
      return (await r.json()).version || null;
    } catch (e) { return null; }
  };
  const showUpdate = () => {
    if (document.getElementById("update-bar")) return;
    const bar = document.createElement("div");
    bar.id = "update-bar";
    bar.className = "update-bar";
    bar.setAttribute("role", "status");
    const safe = location.pathname === "/tracker.html" ? " Your timers are saved, so nothing is lost." : "";
    bar.innerHTML = '<p><strong>Hourmark was updated.</strong> Refresh to get the latest version.' + safe + '</p><div class="update-actions"><button type="button" class="btn btn-primary" data-update-reload>Refresh</button><button type="button" class="textbtn" data-update-later>Later</button></div>';
    document.body.appendChild(bar);
    requestAnimationFrame(() => bar.classList.add("show"));
  };
  let seenVersion = null;
  const checkForUpdate = async () => {
    if (!loadedVersion || document.getElementById("update-bar")) return;
    const v = await currentVersion();
    if (v && v !== loadedVersion) { seenVersion = v; showUpdate(); }
  };
  currentVersion().then((v) => { loadedVersion = v; window.hourmarkVersion = v || ""; }); // error reports say which release they came from
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  setInterval(() => { if (!document.hidden) checkForUpdate(); }, 5 * 60 * 1000);
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-update-reload]")) { clearCache(); return; }
    if (e.target.closest("[data-update-later]")) {
      const bar = document.getElementById("update-bar");
      if (bar) { bar.classList.remove("show"); setTimeout(() => bar.remove(), 300); }
      // Snooze this version but keep watching: a later release still shows the notice.
      if (seenVersion) loadedVersion = seenVersion;
    }
  });
})();

// ---------- Clear cache ----------
// Forgets the copy of Hourmark this browser saved (pages, styles and the offline copy), then loads
// everything fresh. Sign-in, theme and tracked time are kept. Any [data-clear-cache] button runs it.
async function clearCache() {
  try { if ("serviceWorker" in navigator) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } } catch (e) {}
  try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); } } catch (e) {}
  try { localStorage.removeItem("hourmark-profile"); sessionStorage.clear(); } catch (e) {}
  const u = new URL(location.href);
  u.searchParams.set("fresh", Date.now().toString(36));
  location.replace(u.toString());
}
window.hourmarkClearCache = clearCache;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-clear-cache]");
  if (!b) return;
  e.preventDefault();
  if (b.disabled) return;
  b.disabled = true;
  b.textContent = "Clearing…";
  clearCache();
});
// After a clear, tidy the address and say it worked.
(function () {
  const u = new URL(location.href);
  if (!u.searchParams.has("fresh")) return;
  u.searchParams.delete("fresh");
  history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
  const note = document.createElement("div");
  note.className = "update-bar";
  note.setAttribute("role", "status");
  note.innerHTML = '<p><strong>All fresh.</strong> Saved files were cleared and you\'re seeing the newest version.</p><div class="update-actions"><button type="button" class="textbtn" data-fresh-ok>OK</button></div>';
  const show = () => { document.body.appendChild(note); requestAnimationFrame(() => note.classList.add("show")); setTimeout(hide, 6000); };
  const hide = () => { note.classList.remove("show"); setTimeout(() => note.remove(), 300); };
  note.addEventListener("click", (e) => { if (e.target.closest("[data-fresh-ok]")) hide(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show); else show();
})();

// Lets Hourmark be added to a phone's home screen and open without a connection.
// It's called hm-sw.js because Wix's hosting serves its own /sw.js (one that removes itself), so a worker
// at that address never stays installed.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/hm-sw.js").catch(() => {}); });
}

// ---------- Announcement from the Hourmark team ----------
// A short message the owner or an admin posts (Admin > Announcement). Closing it hides that message
// on this device; a new message shows again.
(function () {
  if (location.pathname === "/admin.html") return;
  const KEY = "hourmark-announce-closed";
  const showIt = (a) => {
    if (!a || !a.text) return;
    try { if (localStorage.getItem(KEY) === a.id) return; } catch (e) {}
    const bar = document.createElement("div");
    // A floating card at the bottom: it never pushes the page down when it appears.
    bar.className = "announce float" + (a.level === "warning" ? " warning" : "");
    bar.setAttribute("role", "status");
    const p = document.createElement("p");
    p.textContent = a.text;
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Close this message");
    close.textContent = "\u00d7";
    close.addEventListener("click", () => { try { localStorage.setItem(KEY, a.id); } catch (e) {} bar.classList.remove("in"); setTimeout(() => bar.remove(), 250); });
    bar.append(p, close);
    document.body.appendChild(bar);
    requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add("in")));
  };
  const go = () => fetch("/api/announcement", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => d && showIt(d.announcement)).catch(() => {});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
