// Talks to the Hourmark account on Wix, from the app's main process (the same REST calls the website makes).
// Sign-in itself happens on the website's own sign-in page; the app keeps the member's tokens afterwards.
const CLIENT_ID = "34a7ee7c-ad96-4e19-9b2a-73b8de8a292e";
const BASE = "https://www.wixapis.com";
const COLLECTION = "TrackedSessions";
const PROFILES = "MemberProfiles";

class Offline extends Error {}
class SignedOut extends Error {}
class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

const restValue = (v) => (v instanceof Date ? { $date: v.toISOString() } : v);
const toMs = (v) => { if (!v) return null; const t = new Date(typeof v === "object" && v.$date ? v.$date : v).getTime(); return isNaN(t) ? null : t; };

class Wix {
  // tokens: { load(): {accessToken, refreshToken, expiresAt} | null, save(t | null) }
  constructor(tokens, fetchImpl = globalThis.fetch) { this.tokens = tokens; this.fetch = fetchImpl; this.pending = null; }

  signedIn() { const t = this.tokens.load(); return !!(t && t.refreshToken); }

  async call(url, init) {
    try { return await this.fetch(url, init); }
    catch (e) { throw new Offline("No connection."); }
  }

  async accessToken() {
    const t = this.tokens.load();
    if (!t || !t.refreshToken) throw new SignedOut("Not signed in.");
    if (t.accessToken && t.expiresAt - 60000 > Date.now()) return t.accessToken;
    this.pending = this.pending || (async () => {
      const res = await this.call(BASE + "/oauth2/token", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: CLIENT_ID, grantType: "refresh_token", refreshToken: t.refreshToken })
      });
      if (res.status >= 400 && res.status < 500) { this.tokens.save(null); throw new SignedOut("Your sign-in expired."); }
      if (!res.ok) throw new ApiError("Wix is not answering right now.", res.status);
      const d = await res.json();
      const fresh = { accessToken: d.access_token, refreshToken: d.refresh_token || t.refreshToken, expiresAt: Date.now() + d.expires_in * 1000 };
      this.tokens.save(fresh);
      return fresh.accessToken;
    })().finally(() => { this.pending = null; });
    return this.pending;
  }

  async request(path, { method = "POST", body, query } = {}) {
    const url = new URL(path, BASE);
    for (const [k, v] of Object.entries(query || {})) for (const x of [].concat(v)) url.searchParams.append(k, String(x));
    const send = async () => this.call(url, {
      method, headers: { Authorization: await this.accessToken(), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let res = await send();
    if (res.status === 401) { const t = this.tokens.load(); if (t) this.tokens.save({ ...t, expiresAt: 0 }); res = await send(); }
    if (res.status === 401) { this.tokens.save(null); throw new SignedOut("Your sign-in expired."); }
    if (!res.ok) {
      let msg = ""; try { const j = await res.json(); msg = j.message || j.error || ""; } catch (e) {}
      throw new ApiError(msg || `${method} ${url.pathname} failed (${res.status}).`, res.status);
    }
    return res.status === 204 ? null : res.json();
  }

  async me() {
    const r = await this.request("/members/v1/members/my", { method: "GET", query: { fieldsets: "FULL" } });
    const m = (r && r.member) || {};
    const email = m.loginEmail || "";
    return { name: (m.profile && m.profile.nickname) || [m.contact && m.contact.firstName, m.contact && m.contact.lastName].filter(Boolean).join(" ") || email.split("@")[0] || "Member", email };
  }

  // Everything the app shows: all sessions since `since`, every game session ever, and anything still running.
  async sessionsFor(since) {
    const filter = { $or: [{ startedAt: { $gte: restValue(new Date(since)) } }, { category: { $eq: "gaming" } }, { running: { $eq: true } }] };
    const items = [];
    for (let page = 0; page < 40; page++) {
      const r = await this.request("/wix-data/v2/items/query", {
        body: { dataCollectionId: COLLECTION, query: { filter, sort: [{ fieldName: "startedAt", order: "DESC" }], paging: { limit: 100, offset: page * 100 } } }
      });
      const got = (r && r.dataItems || []).map((d) => d.data || {});
      items.push(...got);
      const pm = r && r.pagingMetadata;
      const more = pm && typeof pm.hasNext === "boolean" ? pm.hasNext : got.length >= 100;
      if (!more) break;
    }
    return items.map(fromRemote).filter((x) => x.s);
  }

  // Older time for the yearly view: sessions from `from` up to `to`, games left out (the app keeps every
  // game session already). Only read about once a day, and summed into minutes per day on this PC.
  async sessionsBetween(from, to) {
    const filter = { $and: [{ startedAt: { $gte: restValue(new Date(from)) } }, { startedAt: { $lt: restValue(new Date(to)) } }, { category: { $ne: "gaming" } }] };
    const items = [];
    for (let page = 0; page < 40; page++) {
      const r = await this.request("/wix-data/v2/items/query", {
        body: { dataCollectionId: COLLECTION, query: { filter, sort: [{ fieldName: "startedAt", order: "ASC" }], paging: { limit: 100, offset: page * 100 } } }
      });
      const got = (r && r.dataItems || []).map((d) => d.data || {});
      items.push(...got);
      const pm = r && r.pagingMetadata;
      const more = pm && typeof pm.hasNext === "boolean" ? pm.hasNext : got.length >= 100;
      if (!more) break;
    }
    return items.map(fromRemote).filter((x) => x.s && !x.running);
  }

  async insert(rec) {
    const r = await this.request("/wix-data/v2/items", { body: { dataCollectionId: COLLECTION, dataItem: { data: toRemote(rec) } } });
    return r && r.dataItem && r.dataItem.data ? r.dataItem.data._id : null;
  }
  async patch(id, rec) {
    const fields = toRemote(rec);
    const fieldModifications = Object.entries(fields).map(([fieldPath, value]) => ({ fieldPath, action: "SET_FIELD", setFieldOptions: { value } }));
    await this.request(`/wix-data/v2/items/${encodeURIComponent(id)}`, { method: "PATCH", body: { dataCollectionId: COLLECTION, patch: { dataItemId: id, fieldModifications } } });
  }
  // Hourmark's own server (the website) knows the person's role and verified badge.
  async role(site) { return this.request(site + "/api/role", { method: "GET" }); }
  async setMyBadge(site, badges) { return this.request(site + "/api/me/badge", { body: { badges } }); }
  // premium rank plates: the server works the ranks out from measured hours (owner only for now)
  async setMyPlate(site, plate) { return this.request(site + "/api/me/plate", { body: { plate } }); }
  async ranks(site) { return this.request(site + "/api/me/ranks", { method: "GET" }); }
  // The member's own profile, shared with the website: daily goal, weekly goals, photo and theme.
  async profile() {
    const r = await this.request("/wix-data/v2/items/query", { body: { dataCollectionId: PROFILES, query: { filter: {}, paging: { limit: 1, offset: 0 } } } });
    const d = (r && r.dataItems && r.dataItems[0] && r.dataItems[0].data) || null;
    return d ? { id: d._id, goal: Number(d.goal) || 0, goals: d.goals || "", library: d.library || "", photo: d.photo || "", theme: d.theme || "" } : { id: null, goal: 0, goals: "", library: "", photo: "", theme: "" };
  }
  async saveProfile(fields) {
    const cur = await this.profile();
    if (cur.id) {
      const fieldModifications = Object.entries(fields).map(([fieldPath, value]) => ({ fieldPath, action: "SET_FIELD", setFieldOptions: { value } }));
      await this.request(`/wix-data/v2/items/${encodeURIComponent(cur.id)}`, { method: "PATCH", body: { dataCollectionId: PROFILES, patch: { dataItemId: cur.id, fieldModifications } } });
    } else {
      await this.request("/wix-data/v2/items", { body: { dataCollectionId: PROFILES, dataItem: { data: fields } } });
    }
  }
  async remove(id) {
    try { await this.request(`/wix-data/v2/items/${encodeURIComponent(id)}`, { method: "DELETE", query: { dataCollectionId: COLLECTION } }); }
    catch (e) { if (!(e instanceof ApiError && e.status === 404)) throw e; }
  }
}

function fromRemote(it) {
  return { id: it._id, c: it.category || "focus", title: it.title || "", s: toMs(it.startedAt), e: toMs(it.endedAt), m: Number(it.minutes) || 0, running: !!it.running, source: it.source || "", planned: Number(it.planned) || 0 };
}
function toRemote(r) {
  const out = { category: r.c, title: r.title || "", startedAt: restValue(new Date(r.s)), minutes: Math.round(r.m || 0), running: !!r.running, source: r.source || "" };
  if (r.e) out.endedAt = restValue(new Date(r.e));
  if (r.planned > 0) out.planned = Math.round(r.planned); // a timed block, so the website can show and end it too
  return out;
}

module.exports = { Wix, Offline, SignedOut, ApiError, CLIENT_ID, fromRemote, toRemote };
