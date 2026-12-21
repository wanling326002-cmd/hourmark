// Seasonal looks for the website: a different accent colour, a soft tint and a small icon by the logo,
// picked from the visitor's own date. The owner can pick one by hand or turn them off (Admin), and each
// visitor can turn them off for themselves (Settings > Appearance).
(function (root) {
  const THEMES = {
    spring: { name: "Spring", kind: "season" },
    summer: { name: "Summer", kind: "season" },
    autumn: { name: "Autumn", kind: "season" },
    winter: { name: "Winter", kind: "season" },
    newyear: { name: "New Year", kind: "holiday", when: "Dec 31 – Jan 1" },
    valentines: { name: "Valentine's Day", kind: "holiday", when: "Feb 14" },
    stpatricks: { name: "St Patrick's Day", kind: "holiday", when: "Mar 17" },
    easter: { name: "Easter", kind: "holiday", when: "Good Friday – Easter Monday" },
    july4: { name: "4th of July", kind: "holiday", when: "Jul 4" },
    halloween: { name: "Halloween", kind: "holiday", when: "Oct 25 – 31" },
    thanksgiving: { name: "Thanksgiving", kind: "holiday", when: "4th Thursday of November – Sunday" },
    christmas: { name: "Christmas", kind: "holiday", when: "Dec 1 – 26" }
  };
  const SEASON_DATES = { north: { spring: "Mar 20 – Jun 20", summer: "Jun 21 – Sep 21", autumn: "Sep 22 – Dec 20", winter: "Dec 21 – Mar 19" }, south: { autumn: "Mar 20 – Jun 20", winter: "Jun 21 – Sep 21", spring: "Sep 22 – Dec 20", summer: "Dec 21 – Mar 19" } };
  const DAY = 86400000;
  const dayOnly = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const daysBetween = (a, b) => Math.round((dayOnly(a) - dayOnly(b)) / DAY);

  /** Easter Sunday (Western), by the Anonymous Gregorian algorithm. */
  function easterSunday(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  /** US Thanksgiving: the 4th Thursday of November. */
  function thanksgiving(y) { const first = new Date(y, 10, 1); return new Date(y, 10, 1 + ((4 - first.getDay() + 7) % 7) + 21); }

  /** Which look belongs to a date. Holidays come before seasons. */
  function forDate(date, hemisphere) {
    const d = dayOnly(date), y = d.getFullYear(), md = (d.getMonth() + 1) * 100 + d.getDate();
    const within = (a, b) => md >= a && md <= b;
    if (md >= 1231 || md <= 101) return "newyear";
    if (within(1201, 1226)) return "christmas";
    if (within(1025, 1031)) return "halloween";
    if (md === 704) return "july4";
    if (md === 214) return "valentines";
    if (md === 317) return "stpatricks";
    const e = daysBetween(d, easterSunday(y)); if (e >= -2 && e <= 1) return "easter";
    const t = daysBetween(d, thanksgiving(y)); if (t >= 0 && t <= 3) return "thanksgiving";
    let s = within(320, 620) ? "spring" : within(621, 921) ? "summer" : within(922, 1220) ? "autumn" : "winter";
    if (hemisphere === "south") s = { spring: "autumn", summer: "winter", autumn: "spring", winter: "summer" }[s];
    return s;
  }

  /** What to show, given the owner's setting ({ mode, theme, until, hemisphere }) and the date. */
  function resolve(setting, date) {
    const st = setting || { mode: "auto" };
    if (st.mode === "off") return null;
    if (st.mode === "fixed" && THEMES[st.theme]) {
      const today = dayOnly(date);
      if (!st.until || today <= new Date(st.until + "T00:00:00")) return st.theme;
    }
    return forDate(date, st.hemisphere);
  }

  const api = { THEMES, SEASON_DATES, forDate, resolve, easterSunday, thanksgiving };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  // ---------- in the browser ----------
  const doc = root.document;
  const store = { get(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { root.localStorage.setItem(k, v); } catch (e) {} } };
  let setting = null;
  try { setting = JSON.parse(store.get("hourmark-season-setting") || "null"); } catch (e) {}
  let preview = null; // a look the owner is trying out in Admin (this tab only)
  try { const q = new URLSearchParams(root.location.search).get("season-preview"); if (q && (THEMES[q] || q === "none")) preview = q; } catch (e) {}
  // Garlands and gentle motion only on public pages; the tracker, Settings and Admin stay quiet, except
  // for Christmas, which gets a slim night band there too.
  const DECOR_PAGE = !/^\/(tracker|account|admin)(\.html)?\/?$/.test(root.location.pathname);
  let decorLoading = false;
  function decorate(k) {
    if (!DECOR_PAGE && k !== "christmas" && k !== "newyear" && !root.hourmarkDecor) return;
    if (root.hourmarkDecor) { root.hourmarkDecor.set(k); return; }
    if (!k || decorLoading) return;
    decorLoading = true;
    const go = () => { const sc = doc.createElement("script"); sc.src = "/decor.js"; sc.async = true; sc.onload = () => root.hourmarkDecor && root.hourmarkDecor.set(current()); doc.head.appendChild(sc); };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go, { once: true }); else go();
  }
  function current() {
    if (preview) return preview === "none" ? null : preview;
    if (store.get("hourmark-seasonal") === "off") return null;
    return resolve(setting, new Date());
  }
  function apply() {
    const k = current();
    if (k) doc.documentElement.setAttribute("data-season", k); else doc.documentElement.removeAttribute("data-season");
    if (!preview) store.set("hourmark-season", k || "");
    const logo = doc.querySelector(".logo");
    if (logo) logo.setAttribute("title", k ? THEMES[k].name + " on Hourmark" : "");
    decorate(k);
    return k;
  }
  async function refresh() {
    try {
      const r = await fetch("/api/site-theme", { cache: "no-store" });
      if (r.ok) { const j = await r.json(); if (j && j.theme) { setting = j.theme; store.set("hourmark-season-setting", JSON.stringify(setting)); } }
    } catch (e) { /* offline: keep the last known setting */ }
    return apply();
  }
  root.hourmarkSeasons = {
    ...api,
    current, apply, refresh,
    setting: () => setting,
    setSetting(s) { setting = s; store.set("hourmark-season-setting", JSON.stringify(s)); apply(); },
    preview(k) { preview = k || null; apply(); },
    setVisitorOn(on) { store.set("hourmark-seasonal", on ? "on" : "off"); apply(); },
    visitorOn: () => store.get("hourmark-seasonal") !== "off"
  };
  apply();
  refresh();
  // Pages left open past midnight pick up the new day's look.
  setInterval(apply, 30 * 60 * 1000);
})(typeof window !== "undefined" ? window : globalThis);
