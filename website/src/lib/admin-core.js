// Hourmark admin tools: the server side. Every request is checked here: who is asking (their
// sign-in token is verified with Wix) and what they're allowed to do (owner, admin or member).
// Nothing the browser says about its own role is trusted.
//
// createAdmin({ wixFetch, userFetch }) -> { handle(method, path, headers, body) }
//   wixFetch:  fetch with the site's elevated permissions (Wix's auth.elevate), for admin reads/writes.
//   userFetch: plain fetch, used only to check a member's own sign-in token.

// The owner: the hourmark.hq account. Fixed here, so owner status can't be given away or taken.
export const OWNER_ID = "fbe19cc9-9a1b-4910-907a-75c92ab59231";

import { LADDERS, rankOf } from "./ranks.js";

const API = "https://www.wixapis.com";
const COL = { admins: "HourmarkAdmins", codes: "HourmarkAdminCodes", news: "HourmarkAnnouncements", previews: "HourmarkPreviews", settings: "HourmarkSettings", sessions: "TrackedSessions", pageviews: "HourmarkPageviews", errors: "HourmarkErrors" };
// Seasonal looks the website can show (the dates live in the website's extras.js).
export const SEASON_THEMES = ["spring", "summer", "autumn", "winter", "newyear", "valentines", "stpatricks", "easter", "july4", "halloween", "thanksgiving", "christmas"];
const DEFAULT_SEASON = { mode: "auto", theme: null, until: null, hemisphere: "north" };
const DAY = 86400000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I, easy to read out loud
const CODE_DAYS = 7;
const CATS = ["gaming", "study", "focus", "series", "youtube"];
// Verified badges, highest rank first. The crown (shown as "Founder") is the owner's alone; the owner sets
// everyone else's. The owner and admins can carry several badges, members one.
// "red" is the Mythic badge (named so on screen; the key stays "red" so saved badges keep working).
export const BADGES = ["crown", "diamond", "red", "gold", "silver", "bronze", "blue"];
export const OWNER_BADGE = "crown";
const ADMIN_DEFAULT_BADGE = "blue";
const GIVABLE = BADGES.filter((b) => b !== OWNER_BADGE);
/** A saved badge (one, or a list) as a clean list of givable badges, highest rank first. */
const givableList = (saved) => {
  const list = Array.isArray(saved) ? saved : saved ? [saved] : [];
  return GIVABLE.filter((b) => list.includes(b));
};
/** The badges someone shows, highest first, from their role and what the owner saved (`saved` may be missing). */
export function badgesFor(role, saved) {
  const extra = givableList(saved);
  if (role === "owner") return [OWNER_BADGE, ...extra];
  if (role === "admin") return extra.length ? extra : [ADMIN_DEFAULT_BADGE];
  return extra.slice(0, 1);
}
/** Their highest badge (what older apps show), or null. */
export function badgeFor(role, saved) { return badgesFor(role, saved)[0] || null; }

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const toMs = (v) => { if (!v) return null; const x = typeof v === "string" ? v : (v.$date || v); const t = new Date(x).getTime(); return isNaN(t) ? null : t; };
const iso = (ms) => new Date(ms).toISOString();
const date = (ms) => ({ $date: iso(ms) });
// Only text and numbers are kept; anything else (lists, objects) becomes "" so odd requests can't crash the server.
const clean = (s, max) => (typeof s === "string" || typeof s === "number" ? String(s) : "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** A one-time admin code like HM-7K3Q-9XWD-M2TF (60 random bits). */
export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = [...bytes].map((b) => CODE_ALPHABET[b % 32]).join("");
  return `HM-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
/** What people type can have spaces, dashes or lower case; only the 12 code letters count. */
export function normalizeCode(input) {
  const s = String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^HM/, "");
  return s.length === 12 && [...s].every((c) => CODE_ALPHABET.includes(c)) ? s : null;
}

export function createAdmin({ wixFetch, userFetch, now = () => Date.now(), memo = new Map() }) {
  // A short memory for answers every page asks for (the season look, the announcement), so most page
  // views skip the data lookup. The server route passes one shared Map; changing a setting clears it here,
  // and other copies of the server catch up within MEMO_MS.
  const MEMO_MS = 30000;
  async function remembered(key, fn) {
    const hit = memo.get(key);
    if (hit && now() - hit.at < MEMO_MS) return hit.value;
    const value = await fn();
    memo.set(key, { at: now(), value });
    return value;
  }
  // ---------- Wix calls ----------
  async function call(method, path, body) {
    const res = await wixFetch(API + path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }
    if (!res.ok) fail(502, `Wix refused the request (${res.status}${data.message ? ": " + String(data.message).slice(0, 120) : ""}).`);
    return data;
  }
  const flat = (d) => ({ id: d.id || (d.data && d.data._id), ...(d.data || {}) });
  async function query(col, filter = {}, { sort, limit = 100, max = 1000 } = {}) {
    const out = [];
    for (let offset = 0; offset < max; offset += limit) {
      const q = { filter, paging: { limit, offset } };
      if (sort) q.sort = sort;
      const r = await call("POST", "/wix-data/v2/items/query", { dataCollectionId: col, query: q });
      const items = (r.dataItems || []).map(flat);
      out.push(...items);
      if (items.length < limit) break;
    }
    return out;
  }
  const insert = (col, data) => call("POST", "/wix-data/v2/items", { dataCollectionId: col, dataItem: { data } }).then((r) => flat(r.dataItem || {}));
  const patch = (col, id, fields) => call("PATCH", `/wix-data/v2/items/${encodeURIComponent(id)}`, {
    dataCollectionId: col,
    patch: { dataItemId: id, fieldModifications: Object.entries(fields).map(([fieldPath, value]) => ({ fieldPath, action: "SET_FIELD", setFieldOptions: { value } })) }
  });
  const remove = (col, id) => call("DELETE", `/wix-data/v2/items/${encodeURIComponent(id)}?dataCollectionId=${encodeURIComponent(col)}`);

  async function allMembers() {
    const out = [];
    for (let offset = 0; offset < 5000; offset += 100) {
      const r = await call("POST", "/members/v1/members/query", { query: { paging: { limit: 100, offset } }, fieldsets: ["FULL"] });
      const ms = r.members || [];
      out.push(...ms);
      if (ms.length < 100) break;
    }
    return out;
  }
  const memberView = (m) => ({
    id: m.id,
    name: (m.profile && m.profile.nickname) || "",
    email: m.loginEmail || "",
    photo: (m.profile && m.profile.photo && m.profile.photo.url) || "",
    status: m.status || "",
    joined: toMs(m.createdDate),
    lastLogin: toMs(m.lastLoginDate)
  });

  // ---------- who is asking ----------
  async function whoami(headers) {
    const token = headers.authorization || headers.Authorization || "";
    if (!token || token.length > 4000) return null;
    // The admin list (a handful of rows) is read at the same time as the member check, not after it.
    const adminsP = query(COL.admins, {}, { max: 500 }).catch(() => null);
    let res;
    try { res = await userFetch(API + "/members/v1/members/my?fieldsets=FULL", { headers: { Authorization: token } }); }
    catch (e) { return null; }
    if (!res.ok) return null;
    const m = (await res.json().catch(() => ({}))).member;
    if (!m || !m.id) return null;
    let role = "member";
    if (m.id === OWNER_ID) role = "owner";
    else {
      let admins = await adminsP;
      if (!admins) admins = await query(COL.admins, { memberId: m.id }, { limit: 5, max: 5 }); // first read failed: try once more
      if (admins.some((a) => a.memberId === m.id)) role = "admin";
    }
    return { id: m.id, name: (m.profile && m.profile.nickname) || "", role };
  }

  // ---------- verified badges (kept as one small map in HourmarkSettings) ----------
  async function badgeRow() { return (await query(COL.settings, { key: "badges" }, { limit: 5, max: 5 }))[0] || null; }
  async function badgeMap() {
    const row = await badgeRow();
    if (!row) return {};
    try { const m = JSON.parse(row.value); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; } catch (e) { return {}; }
  }
  // ---------- rank plates: which plate a member shows ----------
  // Who has rank plates: every signed-in member (opened to members by the owner on 20 December 2026). If plates
  // become a subscriber feature, this is the one place to narrow it.
  const isPremium = (who) => !!who;
  // The owner's own plates ("HQ. No.1": the faceted butterfly and Diamond Nova) and the ten rank plates.
  const OWNER_PLATES = ["hq", "nova"];
  const RANK_PLATES = Object.values(LADDERS).flatMap((L) => L.tiers.map((t) => t[1]));
  // Saved in the badges row: "plate:<member id>" -> { id, title, division }. (The owner's first choice was saved as "_plate".)
  function savedPlate(map, who) {
    const v = map && (map["plate:" + who.id] || (who.role === "owner" ? map._plate : null));
    const id = v && typeof v === "object" ? v.id : v;
    const isOwner = who.role === "owner";
    if (!id) return isOwner ? { id: "hq", title: "HQ.", division: "No.1" } : { id: "none", title: "", division: "" }; // members start with no plate
    if (id === "none") return { id: "none", title: "", division: "" };
    if (OWNER_PLATES.includes(id)) return isOwner ? { id, title: "HQ.", division: "No.1" } : { id: "none", title: "", division: "" };
    return RANK_PLATES.includes(id) ? { id, title: (v && v.title) || "", division: (v && v.division) || "" } : null;
  }
  // The plates a member may pick: the ones their hours have earned (the tier they're in shows their step, e.g.
  // "Ember II"; tiers they've passed show "I"). The owner may pick any plate, and their own two.
  function plateChoices(who, ranks) {
    const out = [{ id: "none", title: "", division: "", none: true }];
    if (who.role === "owner") OWNER_PLATES.forEach((id) => out.push({ id, title: "HQ.", division: "No.1", owner: true }));
    for (const [ladder, L] of Object.entries(LADDERS)) {
      const r = ranks[ladder];
      L.tiers.forEach(([title, id], i) => {
        const tier = i + 1, earned = r && r.ranked && r.tier >= tier;
        if (!earned && who.role !== "owner") return;
        out.push({ id, ladder, title, division: earned ? (r.tier === tier ? r.division : "I") : "", earned: !!earned });
      });
    }
    return out;
  }
  async function ranksFor(who) {
    const sessions = await query(COL.sessions, { _owner: who.id }, { sort: [{ fieldName: "startedAt", order: "ASC" }], limit: 1000, max: 50000 });
    const t = Date.now();
    return { games: rankOf(sessions, "games", t), study: rankOf(sessions, "study", t) };
  }
  async function savePlate(who, choice) {
    // the default (the owner's own plate, or no plate for members) is saved as nothing
    const isDefault = who.role === "owner" ? choice.id === "hq" : choice.id === "none";
    await saveBadge("plate:" + who.id, isDefault ? null : { id: choice.id, title: choice.title, division: choice.division });
    if (who.role === "owner") { const m = await badgeMap(); if (m._plate) await saveBadge("_plate", null); }
  }
  async function setMyPlate(who, body) {
    const id = String((body && body.plate) || "");
    const choices = plateChoices(who, await ranksFor(who));
    const c = choices.find((x) => x.id === id);
    if (!c) fail(400, "Pick one of your plates.");
    await savePlate(who, c);
    return { plate: c.id, title: c.title, division: c.division };
  }
  async function saveBadge(memberId, badge) {
    const row = await badgeRow();
    let map = {};
    if (row) { try { map = JSON.parse(row.value) || {}; } catch (e) { map = {}; } }
    if (badge) map[memberId] = badge; else delete map[memberId];
    const value = JSON.stringify(map);
    if (row) await patch(COL.settings, row.id, { value }); else await insert(COL.settings, { key: "badges", value });
    return map;
  }
  // What was asked for: `badges` (a list) from the website and new apps, or `badge` (one) from older apps.
  function askedBadges(body) {
    const raw = Array.isArray(body.badges) ? body.badges : body.badge == null || body.badge === "" || body.badge === "none" ? [] : [body.badge];
    const list = raw.map(String);
    if (list.some((b) => !BADGES.includes(b))) fail(400, "Pick one of the badges.");
    return list;
  }
  // Premium rank plates (game and study ranks from measured hours). Premium features are for subscribers in
  // future; for now only the owner has them, so only the owner is answered.
  async function myRanks(who) {
    const [ranks, map] = await Promise.all([ranksFor(who), badgeMap()]);
    const ladders = Object.fromEntries(Object.entries(LADDERS).map(([k, L]) => [k, { label: L.label, tiers: L.tiers.map(([title, plate, ...at]) => ({ title, plate, at })) }]));
    const choices = plateChoices(who, ranks);
    let plate = savedPlate(map, who) || { id: "none", title: "", division: "" };
    // a rank plate's words follow the member's rank: refresh them when they've moved up a step; a plate no longer
    // earned (hours removed) is put away
    const now = choices.find((x) => x.id === plate.id);
    if (now && !now.owner && !now.none && (now.title !== plate.title || now.division !== plate.division)) { plate = { id: now.id, title: now.title, division: now.division }; await savePlate(who, now).catch(() => {}); }
    if (!now && plate.id !== "none") { plate = { id: "none", title: "", division: "" }; await savePlate(who, plate).catch(() => {}); }
    return { premium: true, ...ranks, ladders, choices, plate };
  }

  async function setMyBadge(who, body) {
    // The crown always stays; the owner picks which other badges go with it.
    const asked = askedBadges(body), extra = givableList(asked);
    await saveBadge(who.id, extra.length ? extra : null);
    const badges = badgesFor("owner", extra);
    // Apps before 0.2.54 send one badge and keep re-sending until `badge` matches what they asked for
    // (they don't know the crown), so they get their own pick back.
    const old = !Array.isArray(body.badges) && asked.length === 1 && asked[0] !== OWNER_BADGE;
    return { badge: old ? asked[0] : badges[0], badges };
  }
  async function setMemberBadge(who, id, body) {
    if (id === OWNER_ID) return setMyBadge(who, body);
    const asked = askedBadges(body);
    if (asked.includes(OWNER_BADGE)) fail(400, "The crown is the owner's badge only.");
    let m;
    try { m = (await call("GET", `/members/v1/members/${encodeURIComponent(id)}?fieldsets=FULL`)).member; } catch (e) { m = null; }
    if (!m) fail(404, "No member with that ID.");
    const isAdmin = (await query(COL.admins, { memberId: id }, { limit: 5, max: 5 })).length > 0;
    const extra = givableList(asked);
    if (!isAdmin && extra.length > 1) fail(400, "Members show one badge. Make them an admin to give more.");
    await saveBadge(id, extra.length ? (isAdmin ? extra : extra[0]) : null);
    const role = isAdmin ? "admin" : "member", badges = badgesFor(role, extra);
    return { id, role, badge: badges[0] || null, badges };
  }
  const need = (who, ...roles) => {
    if (!who) fail(401, "Sign in first.");
    if (!roles.includes(who.role)) fail(403, roles.includes("admin") ? "This is for Hourmark admins only." : "Only the owner can do this.");
  };

  // ---------- features ----------
  async function overview() {
    const t = now();
    const [members, sessions, admins] = await Promise.all([
      allMembers(),
      query(COL.sessions, { startedAt: { $gte: date(t - 30 * DAY) } }, { limit: 1000, max: 20000 }),
      query(COL.admins, {}, { max: 500 })
    ]);
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const from = t - (i + 1) * 7 * DAY, to = t - i * 7 * DAY;
      weeks.push({ from, to, signups: members.filter((m) => { const j = toMs(m.createdDate); return j >= from && j < to; }).length });
    }
    const mins = (s) => Number(s.minutes) || (s.running ? Math.max(0, (t - toMs(s.startedAt)) / 60000) : 0);
    const in7 = sessions.filter((s) => toMs(s.startedAt) >= t - 7 * DAY);
    const byCat = Object.fromEntries(CATS.map((c) => [c, 0]));
    let desktop = 0, total30 = 0;
    for (const s of sessions) { const m = mins(s); total30 += m; if (byCat[s.category] !== undefined) byCat[s.category] += m; if (s.source === "desktop") desktop += m; }
    return {
      members: { total: members.length, blocked: members.filter((m) => m.status === "BLOCKED").length, weeks },
      active: { last7: new Set(in7.map((s) => s._owner)).size, last30: new Set(sessions.map((s) => s._owner)).size },
      minutes: { last7: Math.round(in7.reduce((a, s) => a + mins(s), 0)), last30: Math.round(total30), byCategory30: Object.fromEntries(Object.entries(byCat).map(([k, v]) => [k, Math.round(v)])), desktopShare30: total30 ? Math.round(desktop / total30 * 100) : 0 },
      sessions30: sessions.length,
      admins: admins.length + 1
    };
  }

  async function membersList(q) {
    const [members, admins, badges] = await Promise.all([allMembers(), query(COL.admins, {}, { max: 500 }), badgeMap()]);
    const adminIds = new Set(admins.map((a) => a.memberId));
    const needle = clean(q, 80).toLowerCase();
    const roleOf = (id) => id === OWNER_ID ? "owner" : adminIds.has(id) ? "admin" : "member";
    return members.map(memberView)
      .map((m) => ({ ...m, role: roleOf(m.id), badge: badgeFor(roleOf(m.id), badges[m.id]), badges: badgesFor(roleOf(m.id), badges[m.id]) }))
      .filter((m) => !needle || m.name.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle))
      .sort((a, b) => (b.joined || 0) - (a.joined || 0))
      .slice(0, 300);
  }

  async function memberDetail(id) {
    const t = now();
    let m;
    try { m = (await call("GET", `/members/v1/members/${encodeURIComponent(id)}?fieldsets=FULL`)).member; }
    catch (e) { fail(404, "No member with that ID."); }
    if (!m) fail(404, "No member with that ID.");
    const [sessions, admin, badges] = await Promise.all([
      query(COL.sessions, { $and: [{ _owner: id }, { startedAt: { $gte: date(t - 90 * DAY) } }] }, { sort: [{ fieldName: "startedAt", order: "DESC" }], limit: 1000, max: 10000 }),
      query(COL.admins, { memberId: id }, { limit: 5, max: 5 }),
      badgeMap()
    ]);
    const role = m.id === OWNER_ID ? "owner" : admin.length ? "admin" : "member";
    const mins = (s) => Number(s.minutes) || (s.running ? Math.max(0, (t - toMs(s.startedAt)) / 60000) : 0);
    const totals = {};
    for (const span of [7, 30, 90]) {
      const list = sessions.filter((s) => toMs(s.startedAt) >= t - span * DAY);
      totals[span] = Object.fromEntries(CATS.map((c) => [c, Math.round(list.filter((s) => s.category === c).reduce((a, s) => a + mins(s), 0))]));
    }
    const days = [];
    const today = new Date(t); today.setUTCHours(0, 0, 0, 0);
    for (let i = 13; i >= 0; i--) {
      const from = today.getTime() - i * DAY;
      days.push({ day: from, minutes: Math.round(sessions.filter((s) => { const x = toMs(s.startedAt); return x >= from && x < from + DAY; }).reduce((a, s) => a + mins(s), 0)) });
    }
    return {
      member: { ...memberView(m), role, badge: badgeFor(role, badges[m.id]), badges: badgesFor(role, badges[m.id]) },
      totals, days,
      recent: sessions.slice(0, 25).map((s) => ({ category: s.category, title: clean(s.title, 80), startedAt: toMs(s.startedAt), minutes: Math.round(mins(s)), source: s.source || "", running: !!s.running })),
      sessionCount90: sessions.length
    };
  }

  async function setBlocked(who, id, blocked) {
    if (id === OWNER_ID) fail(400, "The owner can't be blocked.");
    if (id === who.id) fail(400, "You can't block yourself.");
    if ((await query(COL.admins, { memberId: id }, { limit: 5, max: 5 })).length) fail(400, "Remove this person's admin role first (only the owner can).");
    const r = await call("POST", `/members/v1/members/${encodeURIComponent(id)}/${blocked ? "block" : "approve"}`, {});
    return { member: r.member ? memberView(r.member) : { id, status: blocked ? "BLOCKED" : "APPROVED" } };
  }

  const currentAnnouncement = () => remembered("announcement", readAnnouncement);
  async function readAnnouncement() {
    const list = await query(COL.news, { active: true }, { limit: 10, max: 10 });
    const a = list.sort((x, y) => (toMs(y._createdDate) || 0) - (toMs(x._createdDate) || 0))[0];
    return a ? { id: a.id, text: a.text, level: a.level === "warning" ? "warning" : "info", since: toMs(a._createdDate) } : null;
  }
  async function postAnnouncement(who, body) {
    const text = clean(body.text, 240);
    if (text.length < 3) fail(400, "Write a short message (3 to 240 characters).");
    const level = body.level === "warning" ? "warning" : "info";
    for (const old of await query(COL.news, { active: true }, { limit: 50, max: 50 })) await patch(COL.news, old.id, { active: false });
    await insert(COL.news, { text, level, active: true, createdBy: who.id });
    memo.delete("announcement");
    return { announcement: await currentAnnouncement() };
  }
  async function clearAnnouncement() {
    for (const old of await query(COL.news, { active: true }, { limit: 50, max: 50 })) await patch(COL.news, old.id, { active: false });
    memo.delete("announcement");
    return { announcement: null };
  }

  async function previews() { return (await query(COL.previews, {}, { max: 200 })).map((p) => ({ id: p.id, key: p.key, label: p.label, audience: p.audience })); }
  async function savePreview(body) {
    const key = clean(body.key, 40).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(key)) fail(400, "Use 2 to 40 lowercase letters, numbers or dashes for the key.");
    const audience = ["off", "admins", "everyone"].includes(body.audience) ? body.audience : "off";
    const label = clean(body.label, 80) || key;
    const found = (await query(COL.previews, { key }, { limit: 5, max: 5 }))[0];
    if (found) await patch(COL.previews, found.id, { label, audience });
    else await insert(COL.previews, { key, label, audience });
    return { previews: await previews() };
  }
  async function deletePreview(key) {
    for (const p of await query(COL.previews, { key: clean(key, 40) }, { limit: 5, max: 5 })) await remove(COL.previews, p.id);
    return { previews: await previews() };
  }

  async function adminsList() {
    const [admins, badges] = await Promise.all([query(COL.admins, {}, { max: 500 }), badgeMap()]);
    let owner = { id: OWNER_ID, name: "hourmark.hq", role: "owner", badge: badgeFor("owner", badges[OWNER_ID]), badges: badgesFor("owner", badges[OWNER_ID]) };
    return { admins: [owner, ...admins.map((a) => ({ id: a.memberId, name: a.name || "", role: "admin", badge: badgeFor("admin", badges[a.memberId]), badges: badgesFor("admin", badges[a.memberId]), addedAt: toMs(a.addedAt) }))] };
  }
  async function removeAdmin(id) {
    if (id === OWNER_ID) fail(400, "The owner can't be removed.");
    const found = await query(COL.admins, { memberId: id }, { limit: 10, max: 10 });
    if (!found.length) fail(404, "That person isn't an admin.");
    for (const a of found) await remove(COL.admins, a.id);
    // A badge the owner gave someone as an admin goes with the role.
    if ((await badgeMap())[id]) await saveBadge(id, null);
    return adminsList();
  }

  async function codesList() {
    const t = now();
    const codes = await query(COL.codes, {}, { max: 500 });
    return {
      codes: codes.map((c) => ({
        id: c.id, label: c.label || "", createdAt: toMs(c._createdDate), expiresAt: toMs(c.expiresAt), usedAt: toMs(c.usedAt), usedBy: c.usedBy || "",
        state: c.revoked ? "revoked" : c.usedBy ? "used" : toMs(c.expiresAt) <= t ? "expired" : "active"
      })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50)
    };
  }
  async function createCode(who, body) {
    const active = (await codesList()).codes.filter((c) => c.state === "active").length;
    if (active >= 20) fail(400, "You already have 20 unused codes. Revoke some first.");
    const code = newCode();
    const expiresAt = now() + CODE_DAYS * DAY;
    await insert(COL.codes, { codeHash: await sha256Hex(normalizeCode(code)), label: clean(body.label, 60), createdBy: who.id, expiresAt: date(expiresAt), revoked: false });
    return { code, expiresAt, ...(await codesList()) };
  }
  async function revokeCode(id) {
    // A code already gone (removed in another tab) just refreshes the list instead of failing.
    const known = (await query(COL.codes, { _id: id }, { limit: 1, max: 1 }))[0];
    if (known) await patch(COL.codes, id, { revoked: true });
    return codesList();
  }

  async function redeem(who, body) {
    if (who.role === "owner") fail(400, "You're the owner already.");
    if (who.role === "admin") fail(400, "You're an admin already.");
    const norm = normalizeCode(body.code);
    if (!norm) fail(400, "That code doesn't look right. It looks like HM-XXXX-XXXX-XXXX.");
    const hash = await sha256Hex(norm);
    const match = (await query(COL.codes, { codeHash: hash }, { limit: 5, max: 5 }))[0];
    if (!match || match.revoked || match.usedBy || toMs(match.expiresAt) <= now()) fail(400, "That code isn't valid. It may have expired or been used already.");
    await patch(COL.codes, match.id, { usedBy: who.id, usedAt: date(now()) });
    await insert(COL.admins, { memberId: who.id, name: who.name, addedBy: match.createdBy || OWNER_ID, addedAt: date(now()) });
    return { role: "admin" };
  }

  // ---------- seasonal theme (owner) ----------
  const siteTheme = () => remembered("seasonTheme", readSiteTheme);
  async function readSiteTheme() {
    const row = (await query(COL.settings, { key: "seasonTheme" }, { limit: 5, max: 5 }))[0];
    if (!row) return { ...DEFAULT_SEASON };
    try { return { ...DEFAULT_SEASON, ...JSON.parse(row.value) }; } catch (e) { return { ...DEFAULT_SEASON }; }
  }
  async function saveSiteTheme(body) {
    const mode = ["auto", "fixed", "off"].includes(body.mode) ? body.mode : fail(400, "Choose automatic, one theme, or off.");
    const theme = mode === "fixed" ? (SEASON_THEMES.includes(body.theme) ? body.theme : fail(400, "Pick a theme to show.")) : null;
    const until = mode === "fixed" && body.until ? (/^\d{4}-\d{2}-\d{2}$/.test(String(body.until)) ? String(body.until) : fail(400, "The end date should look like 2026-12-31.")) : null;
    const hemisphere = body.hemisphere === "south" ? "south" : "north";
    const value = JSON.stringify({ mode, theme, until, hemisphere });
    const row = (await query(COL.settings, { key: "seasonTheme" }, { limit: 5, max: 5 }))[0];
    if (row) await patch(COL.settings, row.id, { value }); else await insert(COL.settings, { key: "seasonTheme", value });
    memo.delete("seasonTheme");
    return { theme: await siteTheme() };
  }

  // ---------- traffic (first-party, cookieless page views) ----------
  // Records one page view. Public and anonymous: visitors' browsers call this, so it never throws
  // outward (a failure just means one uncounted view) and stores nothing that identifies a person —
  // only the path, the referring site's host and two yes/no marks the browser works out on its own:
  // "first page today" (v) and "first page this month" (m). Those come from the date of the last visit
  // kept in that browser, never an ID, so visitors can be counted without being recognised.
  // Robots, preview services and automated browsers are left out here too, in case the page's own
  // check missed them.
  const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|prerender|screenshot|facebookexternalhit|embedly|curl|wget|python|node-fetch|axios|go-http|java\/|okhttp|electron/i;
  async function recordPageview(body, headers = {}) {
    const ua = String(headers["user-agent"] || headers["User-Agent"] || "");
    if (!ua || BOT_UA.test(ua)) return { ok: true };
    let path = clean(body && body.path, 120);
    if (!path.startsWith("/")) return { ok: true };
    path = (path.split("?")[0].split("#")[0].replace(/\/+$/, "").replace(/\/index\.html$/, "") || "/").slice(0, 120);
    const ref = clean(body && body.ref, 80).toLowerCase().replace(/[^a-z0-9.-]/g, "");
    const day = iso(now()).slice(0, 10);
    const row = { day, path, ref, v: body && body.v ? 1 : 0, m: body && body.m ? 1 : 0 };
    try { await insert(COL.pageviews, row); } catch (e) { /* never fail a beacon */ }
    return { ok: true };
  }

  async function trafficOverview() {
    const t = now();
    const dayOf = (ms) => iso(ms).slice(0, 10);
    const since = dayOf(t - 30 * DAY);
    const rows = await query(COL.pageviews, { day: { $gte: since } }, { limit: 1000, max: 100000 });
    const todayStr = dayOf(t), monthStr = todayStr.slice(0, 7);
    // Rows saved before visitors were counted have no v/m marks; visitors are only shown from the first day that has them.
    const marked = rows.filter((r) => r.v === 0 || r.v === 1);
    const visitorsFrom = marked.length ? marked.reduce((a, r) => (r.day < a ? r.day : a), marked[0].day) : null;
    const vis = (list) => list.reduce((a, r) => a + (r.v === 1 ? 1 : 0), 0);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = dayOf(t - i * DAY), list = rows.filter((r) => r.day === d);
      days.push({ day: d, views: list.length, visitors: visitorsFrom && d >= visitorsFrom ? vis(list) : null });
    }
    const top = (key) => {
      const m = {};
      for (const r of rows) { const k = r[key]; if (k) m[k] = (m[k] || 0) + 1; }
      return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, views]) => ({ name, views }));
    };
    const today = rows.filter((r) => r.day === todayStr);
    const month = rows.filter((r) => r.day.startsWith(monthStr));
    return {
      total30: rows.length,
      today: today.length,
      direct: rows.filter((r) => !r.ref).length,
      visitorsToday: visitorsFrom ? vis(today) : null,
      visitorsMonth: visitorsFrom ? month.reduce((a, r) => a + (r.m === 1 ? 1 : 0), 0) : null,
      visitorsFrom,
      days,
      topPages: top("path"),
      topRefs: top("ref")
    };
  }

  // ---------- error reports (website and desktop app) ----------
  // Anonymous: what broke, where (page or app version, file and line) and which kind of browser or computer.
  // Never who: emails, sign-in tokens, long numbers and web-address details are removed before anything is
  // kept, and no ID or address is stored. The same error on the same day is one row with a count.
  const scrub = (t, n) => clean(t, n)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\b(?:eyJ|OauthNG|IST\.|Bearer\s)[\w.~+/=-]{8,}/g, "[token]")
    .replace(/(https?:\/\/[^\s?#)]*)[?#][^\s)]*/g, "$1")
    .replace(/\b\d{6,}\b/g, "[n]")
    .replace(/(?:[A-Za-z]:\\|\\\\)[^'"`\n)]*/g, (m) => "[path]\\" + m.trim().split("\\").pop()) // folder paths can hold a user name
    .replace(/\/(?:home|Users|root|private)\/[^'"`\n)]*/g, (m) => "[path]/" + m.trim().split("/").pop());
  const where = (w) => (w === "app" ? "app" : "site");
  function family(ua) {
    const b = /Electron\//.test(ua) ? "Hourmark app" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other";
    const o = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iPhone or iPad" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Other";
    return b + " · " + o;
  }
  const hash = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  async function recordError(body, headers = {}) {
    const ua = String(headers["user-agent"] || "");
    if (!ua || (BOT_UA.test(ua) && !/Electron\//.test(ua))) return { ok: true };
    // At most 60 reports a minute reach the table from one copy of the server, so a broken release can't flood it.
    const minute = Math.floor(now() / 60000), rate = memo.get("errRate");
    if (rate && rate.minute === minute && rate.n >= 60) return { ok: true };
    memo.set("errRate", { minute, n: rate && rate.minute === minute ? rate.n + 1 : 1 });
    const w = where(body && body.where);
    const message = scrub(body && body.message, 300);
    if (!message) return { ok: true };
    // the browser cancelling a page-change animation is harmless (nothing breaks), so it isn't logged
    if (/Transition was aborted|ViewTransition/i.test(message)) return { ok: true };
    const source = scrub(String((body && body.source) || "").replace(/^https?:\/\/[^/]+/, "").replace(/[?#][^:\s)]*/, ""), 160);
    const page = w === "app" ? scrub(body && body.page, 60) : (clean(body && body.page, 120).split("?")[0].split("#")[0] || "/");
    const version = clean(body && body.version, 40);
    const day = iso(now()).slice(0, 10);
    const key = hash([w, message, source, version, page].join("|"));
    try {
      const old = (await query(COL.errors, { key, day }, { limit: 1, max: 1 }))[0];
      if (old) await patch(COL.errors, old.id, { count: (Number(old.count) || 1) + 1, lastAt: now() });
      else await insert(COL.errors, { key, day, where: w, page, message, source, version, browser: family(ua), count: 1, lastAt: now() });
    } catch (e) { /* never fail a report */ }
    return { ok: true };
  }
  async function errorsOverview() {
    const t = now(), since = iso(t - 14 * DAY).slice(0, 10), week = iso(t - 7 * DAY).slice(0, 10);
    const rows = await query(COL.errors, { day: { $gte: since } }, { limit: 1000, max: 5000 });
    const groups = new Map();
    for (const r of rows) {
      const k = [r.where, r.message, r.source, r.version, r.page].join("|");
      const g = groups.get(k) || { where: r.where, message: r.message, source: r.source, version: r.version, page: r.page, browsers: new Set(), count: 0, week: 0, firstDay: r.day, lastAt: 0 };
      g.count += Number(r.count) || 1; if (r.day >= week) g.week += Number(r.count) || 1;
      if (r.browser) g.browsers.add(r.browser);
      if (r.day < g.firstDay) g.firstDay = r.day;
      g.lastAt = Math.max(g.lastAt, Number(r.lastAt) || 0);
      groups.set(k, g);
    }
    const list = [...groups.values()].map((g) => ({ ...g, browsers: [...g.browsers].slice(0, 4) })).sort((a, b) => b.lastAt - a.lastAt).slice(0, 100);
    return { week: list.reduce((a, g) => a + g.week, 0), distinct: list.length, site: list.filter((g) => g.where === "site").length, app: list.filter((g) => g.where === "app").length, errors: list };
  }
  async function clearErrors() {
    const rows = await query(COL.errors, {}, { limit: 1000, max: 20000 });
    const ids = rows.map((r) => r.id || r._id).filter(Boolean);
    for (let i = 0; i < ids.length; i += 1000) await call("POST", "/wix-data/v2/bulk/items/remove", { dataCollectionId: COL.errors, dataItemIds: ids.slice(i, i + 1000) });
    return { removed: ids.length };
  }

  // The owner can clear the numbers and start counting from today (for example after testing the site).
  async function resetTraffic() {
    const rows = await query(COL.pageviews, {}, { limit: 1000, max: 100000 });
    const ids = rows.map((r) => r.id || r._id).filter(Boolean);
    for (let i = 0; i < ids.length; i += 1000) {
      await call("POST", "/wix-data/v2/bulk/items/remove", { dataCollectionId: COL.pageviews, dataItemIds: ids.slice(i, i + 1000) });
    }
    return { removed: ids.length };
  }

  async function health() {
    const checks = {};
    const tryIt = async (name, fn) => { try { await fn(); checks[name] = "ok"; } catch (e) { checks[name] = e.message; } };
    await tryIt("read members", () => call("POST", "/members/v1/members/query", { query: { paging: { limit: 1, offset: 0 } } }));
    await tryIt("read tracked time", () => query(COL.sessions, {}, { limit: 1, max: 1 }));
    await tryIt("read admin tables", () => query(COL.admins, {}, { limit: 1, max: 1 }));
    return { checks };
  }

  // ---------- routing ----------
  // The read-only admin pages, started early (see route). The owner-only ones are listed so they're
  // still checked as owner-only before anything is returned.
  const OWNER_GETS = new Set(["admins", "codes", "health", "site-theme"]);
  function early(a, body) {
    const one = a.length === 1, k = a[0];
    if (one && k === "overview") return overview();
    if (one && k === "traffic") return trafficOverview();
    if (one && k === "errors") return errorsOverview();
    if (one && k === "members") return membersList(body.q || "").then((members) => ({ members }));
    if (a.length === 2 && k === "members") return memberDetail(a[1]);
    if (one && k === "announcement") return currentAnnouncement().then((announcement) => ({ announcement }));
    if (one && k === "previews") return previews().then((p) => ({ previews: p }));
    if (one && k === "admins") return adminsList();
    if (one && k === "codes") return codesList();
    if (one && k === "site-theme") return siteTheme().then((theme) => ({ theme }));
    return null;
  }
  async function route(method, path, headers, body) {
    const p = path.replace(/\/+$/, "");
    const seg = p.split("/").filter(Boolean); // ["api", ...]
    if (seg[0] !== "api") fail(404, "Not found.");
    const r = seg.slice(1);

    if (method === "GET" && r[0] === "announcement" && r.length === 1) return { announcement: await currentAnnouncement() };
    if (method === "GET" && r[0] === "site-theme" && r.length === 1) return { theme: await siteTheme() };
    if (method === "POST" && r[0] === "pageview" && r.length === 1) return recordPageview(body, headers);
    if (method === "POST" && r[0] === "error" && r.length === 1) return recordError(body, headers);
    const isRole = method === "GET" && r[0] === "role" && r.length === 1;
    // The badges are read alongside the sign-in check (not after it), so the header's badge comes back sooner.
    const badgesP = isRole ? badgeMap().catch(() => ({})) : null;
    // Read-only admin pages: start reading their data while the sign-in is checked, not after. Nothing is
    // returned unless the check passes (need() below throws first).
    const ahead = method === "GET" && r[0] === "admin" ? early(r.slice(1), body) : null;
    if (ahead) ahead.catch(() => {});
    const who = await whoami(headers);
    if (isRole) {
      if (!who) return { role: null };
      const map = await badgesP, saved = map[who.id];
      const out = { role: who.role, name: who.name, badge: badgeFor(who.role, saved), badges: badgesFor(who.role, saved) };
      if (isPremium(who)) { const pl = savedPlate(map, who) || { id: "none", title: "", division: "" }; out.premium = true; out.plate = pl.id; out.plateText = { title: pl.title, division: pl.division }; }
      return out;
    }
    if (method === "POST" && r[0] === "me" && r[1] === "badge" && r.length === 2) { need(who, "owner"); return setMyBadge(who, body); }
    if (method === "GET" && r[0] === "me" && r[1] === "ranks" && r.length === 2) { if (!who) fail(401, "Sign in first."); if (!isPremium(who)) fail(403, "Rank plates aren't available yet."); return myRanks(who); }
    if (method === "POST" && r[0] === "me" && r[1] === "plate" && r.length === 2) { if (!who) fail(401, "Sign in first."); if (!isPremium(who)) fail(403, "Rank plates aren't available yet."); return setMyPlate(who, body); }
    if (method === "GET" && r[0] === "previews" && r.length === 1) {
      const list = await previews();
      const staff = who && (who.role === "owner" || who.role === "admin");
      return { enabled: list.filter((x) => x.audience === "everyone" || (staff && x.audience === "admins")).map((x) => x.key) };
    }
    if (r[0] !== "admin") fail(404, "Not found.");
    const a = r.slice(1);
    const is = (m, ...parts) => method === m && a.length === parts.length && parts.every((x, i) => x === "*" || x === a[i]);

    if (is("POST", "redeem")) { if (!who) fail(401, "Sign in first."); return redeem(who, body); }

    need(who, "admin", "owner");
    if (ahead && !OWNER_GETS.has(a[0])) return ahead;
    if (is("GET", "overview")) return overview();
    if (is("GET", "traffic")) return trafficOverview();
    if (is("GET", "errors")) return errorsOverview();
    if (is("GET", "members")) return { members: await membersList(body.q || "") };
    if (is("GET", "members", "*")) return memberDetail(a[1]);
    if (is("POST", "members", "*", "block")) return setBlocked(who, a[1], true);
    if (is("POST", "members", "*", "unblock")) return setBlocked(who, a[1], false);
    if (is("GET", "announcement")) return { announcement: await currentAnnouncement() };
    if (is("POST", "announcement")) return postAnnouncement(who, body);
    if (is("DELETE", "announcement")) return clearAnnouncement();
    if (is("GET", "previews")) return { previews: await previews() };
    if (is("POST", "previews")) return savePreview(body);
    if (is("DELETE", "previews", "*")) return deletePreview(a[1]);

    need(who, "owner");
    if (ahead) return ahead;
    if (is("GET", "admins")) return adminsList();
    if (is("POST", "badges", "*")) return setMemberBadge(who, a[1], body);
    if (is("DELETE", "admins", "*")) return removeAdmin(a[1]);
    if (is("GET", "codes")) return codesList();
    if (is("POST", "codes")) return createCode(who, body);
    if (is("DELETE", "codes", "*")) return revokeCode(a[1]);
    if (is("GET", "health")) return health();
    if (is("GET", "site-theme")) return { theme: await siteTheme() };
    if (is("POST", "site-theme")) return saveSiteTheme(body);
    if (is("POST", "traffic", "reset")) return resetTraffic();
    if (is("POST", "errors", "clear")) return clearErrors();
    fail(404, "Not found.");
  }

  return {
    async handle(method, path, headers = {}, body = {}) {
      try { return { status: 200, body: await route(method, path, headers, body || {}) }; }
      catch (e) {
        if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
        return { status: 500, body: { error: "Something went wrong on the server. Try again." } };
      }
    }
  };
}
