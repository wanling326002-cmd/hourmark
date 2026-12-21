// The app's own copy of the member's sessions. Every change is saved here first and sent to the
// account in the background, so tracking keeps working without a connection.
const crypto = require("crypto");
const { Offline, SignedOut, ApiError } = require("./wix");

const MIN = 60000, DAY = 86400000;
const newLid = () => crypto.randomUUID();
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
// History covers this month and the two before it; game sessions are kept for all time.
const windowStart = (now = Date.now()) => { const d = new Date(now); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 2); return d.getTime(); };

class Data {
  constructor(store, api, onChange) {
    this.store = store; this.api = api; this.onChange = onChange || (() => {});
    this.sessions = store.get("sessions") || [];
    this.outbox = store.get("outbox") || [];
    this.lastSync = store.get("lastSync") || 0;
    this.online = true; this.syncing = null; this.inflight = null; this.lastError = "";
    this.resolved = new Map(); // local id → account id, for deletes that race an upload
  }

  save() { this.store.set("sessions", this.sessions); this.store.set("outbox", this.outbox); this.onChange(); }
  find(lid) { return this.sessions.find((r) => r.lid === lid); }
  running() { return this.sessions.find((r) => r.running); }

  enqueuePut(lid) {
    this.outbox = this.outbox.filter((o) => !(o.op === "put" && o.lid === lid && o !== this.inflight));
    this.outbox.push({ op: "put", lid });
  }
  add(rec) {
    const r = { lid: newLid(), id: null, title: "", e: null, m: 0, running: false, source: "", ...rec };
    this.sessions.push(r); this.enqueuePut(r.lid); this.save(); this.kick();
    return r;
  }
  update(lid, fields) {
    const r = this.find(lid); if (!r) return null;
    Object.assign(r, fields); this.enqueuePut(lid); this.save(); this.kick();
    return r;
  }
  remove(lid) {
    const r = this.find(lid); if (!r) return null;
    this.sessions = this.sessions.filter((x) => x.lid !== lid);
    this.outbox = this.outbox.filter((o) => !(o.op === "put" && o.lid === lid && o !== this.inflight));
    if (r.id || (this.inflight && this.inflight.lid === lid)) this.outbox.push({ op: "del", lid, id: r.id || null });
    this.save(); this.kick();
    return r;
  }

  // ---- Timers ----
  start(c, title, planned) {
    const r = this.running(); if (r) this.stop(r.lid);
    return this.add({ c, title: (title || "").slice(0, 80), s: Date.now(), running: true, source: "timer", planned: planned || 0 });
  }
  stop(lid, at = Date.now()) {
    const r = this.find(lid); if (!r || !r.running) return null;
    const minutes = Math.round((at - r.s) / MIN);
    if (minutes < 1) { this.remove(lid); return null; }
    return this.update(lid, { running: false, e: at, m: minutes, planned: 0 });
  }
  logTime(c, title, minutes, endAt, source = "manual") {
    return this.add({ c, title: (title || "").slice(0, 80), s: endAt - minutes * MIN, e: endAt, m: minutes, source });
  }

  // ---- Sync ----
  kick() { if (this.api.signedIn()) this.sync().catch(() => {}); }
  sync() {
    if (this.syncing) { this.again = true; return this.syncing; }
    this.syncing = (async () => {
      try {
        do { this.again = false; await this.push(); await this.pull(); } while (this.again);
        this.online = true; this.lastError = "";
      } catch (e) {
        if (e instanceof Offline) this.online = false;
        else if (e instanceof SignedOut) this.online = true; // the account's tokens were cleared; the app shows the sign-in screen
        else this.lastError = e.message || "Sync failed.";
      }
    })().finally(() => { this.syncing = null; this.onChange(); });
    return this.syncing;
  }
  async push() {
    while (this.outbox.length) {
      const op = this.outbox[0];
      this.inflight = op;
      try {
        if (op.op === "put") await this.sendPut(op.lid);
        else { const id = op.id || this.resolved.get(op.lid); if (id) await this.api.remove(id); }
      } catch (e) {
        this.inflight = null;
        // A request the account refuses outright would fail forever: drop it and move on.
        // 401/403 mean the sign-in itself is the problem (it's kept for the next account), and 408/429 are temporary.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && ![401, 403, 408, 429].includes(e.status)) { this.outbox.shift(); this.save(); continue; }
        throw e;
      }
      this.inflight = null;
      this.outbox.shift();
      this.save();
    }
  }
  async sendPut(lid) {
    const r = this.find(lid);
    if (!r) { // removed while this upload waited; the queued delete handles an existing copy
      return;
    }
    if (r.id) {
      try { await this.api.patch(r.id, r); }
      catch (e) { if (e instanceof ApiError && e.status === 404) { this.sessions = this.sessions.filter((x) => x.lid !== lid); return; } throw e; }
    } else {
      const id = await this.api.insert(r);
      this.resolved.set(lid, id);
      const still = this.find(lid);
      if (still) still.id = id;
    }
  }
  async pull() {
    const remote = await this.api.sessionsFor(windowStart());
    const pending = new Set(this.outbox.filter((o) => o.op === "put").map((o) => o.lid));
    const deleting = new Set(this.outbox.filter((o) => o.op === "del").map((o) => o.id || this.resolved.get(o.lid)).filter(Boolean));
    const byId = new Map(this.sessions.filter((r) => r.id).map((r) => [r.id, r]));
    const next = [], seen = new Set();
    for (const it of remote) {
      if (deleting.has(it.id) || seen.has(it.id)) continue;
      seen.add(it.id);
      const local = byId.get(it.id);
      if (local && pending.has(local.lid)) next.push(local);
      else next.push({ ...it, lid: local ? local.lid : newLid(), planned: it.running ? (it.planned || (local && local.planned) || 0) : 0 });
    }
    for (const r of this.sessions) {
      if (!r.id || (pending.has(r.lid) && !seen.has(r.id))) next.push(r);
    }
    // One timer at a time: if two devices both left one running, keep the newest.
    const runningNow = next.filter((r) => r.running).sort((a, b) => b.s - a.s);
    this.sessions = next;
    for (const r of runningNow.slice(1)) this.stop(r.lid);
    this.lastSync = Date.now();
    this.store.set("lastSync", this.lastSync);
    this.save();
  }

  // Signing out keeps only game sessions that were never uploaded, so they reach the next account.
  signOut() {
    this.sessions = this.sessions.filter((r) => !r.id && r.source === "desktop");
    this.outbox = this.sessions.map((r) => ({ op: "put", lid: r.lid }));
    this.lastSync = 0; this.store.set("lastSync", 0);
    this.save();
  }

  // What the screens get: the session list as plain data.
  view() {
    return this.sessions.map(({ lid, c, title, s, e, m, running, source, planned, id }) => ({ lid, c, title, s, e, m, running, source, planned: planned || 0, synced: !!id && !this.outbox.some((o) => o.lid === lid) }));
  }
}

module.exports = { Data, windowStart, startOfDay, MIN, DAY };
