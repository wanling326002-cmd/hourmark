// The member's own extras: profile photo and theme, kept in the private MemberProfiles collection
// (only the member who created an entry can read or change it). A copy is cached in this browser so
// the header shows the photo and the right theme straight away.
import { queryItems, insertItem, patchItemFields } from "/js/wix/items.js";

const COL = "MemberProfiles";
const KEY = "hourmark-profile";
const THEME_KEY = "hourmark-theme";
const safeGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const safeSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };

/** The cached profile for this member, or null. */
export function cachedProfile(memberId) {
  try { const p = JSON.parse(safeGet(KEY) || "null"); return p && p.memberId === memberId ? p : null; } catch (e) { return null; }
}
function cache(memberId, p) { safeSet(KEY, JSON.stringify({ memberId, id: p.id || null, photo: p.photo || "", theme: p.theme || "", goal: Number(p.goal) || 0, goals: p.goals || "", library: p.library || "" })); }
export function forgetProfile() { safeSet(KEY, null); }

const inflight = new Map();
/** The member's profile from the account (and refreshes the cache). Never throws: falls back to the cache. */
export function loadProfile(memberId) {
  if (!memberId) return Promise.resolve(null);
  if (inflight.has(memberId)) return inflight.get(memberId);
  const p = (async () => {
    try {
      const page = await queryItems(COL, { limit: 1 });
      const it = page.items[0];
      // goal (daily, minutes) and goals (weekly, per category) are shared with the Hourmark app
      const prof = { memberId, id: it ? it._id : null, photo: (it && it.photo) || "", theme: (it && it.theme) || "", goal: Number(it && it.goal) || 0, goals: (it && it.goals) || "", library: (it && it.library) || "" };
      cache(memberId, prof);
      return prof;
    } catch (e) {
      return cachedProfile(memberId);
    }
  })();
  inflight.set(memberId, p);
  p.finally(() => inflight.delete(memberId));
  return p;
}

/** Saves some fields ({ photo } and/or { theme }) to the member's profile. Throws on failure. */
export async function saveProfile(memberId, fields) {
  const cur = (await loadProfile(memberId)) || { memberId };
  let id = cur.id;
  if (id) await patchItemFields(COL, id, fields);
  else { const it = await insertItem(COL, fields); id = it._id; }
  const next = { ...cur, ...fields, id, memberId };
  cache(memberId, next);
  return next;
}

/** "system" | "light" | "dark", as this browser has it. */
export function currentTheme() { const t = safeGet(THEME_KEY); return t === "light" || t === "dark" ? t : "system"; }
/** Applies a theme to this page and remembers it in this browser. */
export function applyTheme(theme) {
  const t = theme === "light" || theme === "dark" ? theme : "system";
  safeSet(THEME_KEY, t === "system" ? null : t);
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
  const label = document.getElementById("theme-label");
  if (label) label.textContent = `Theme: ${t}`;
  return t;
}