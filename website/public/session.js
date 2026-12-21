// Header session control on every page: visitor links by default, the member's username (and photo) once signed in.
import { subscribeMember, getMemberState, logout } from "/js/wix/member-store.js";
import { loggedInHint } from "/js/wix/auth.js";
import { checkStaleSession } from "/stale-session.js";
import { cachedProfile, loadProfile, saveProfile, forgetProfile, applyTheme, currentTheme } from "/profile-store.js";
import { clearTokens } from "/js/wix/client.js";
import { myInfo } from "/admin-api.js";
import { badgeHTML, badgeSpoken, cachedBadge, rememberBadge, forgetBadge } from "/badge.js";
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ARROW = '<svg aria-hidden="true"><use href="#i-arrow"/></svg>';
const slots = document.querySelectorAll("[data-session]");
const mobile = document.querySelector("[data-session-mobile]");
const ctas = document.querySelectorAll("[data-auth-cta]");
const visitorHtml = slots.length ? slots[0].innerHTML : "";
export function memberName(m) { return (m && (m.nickname || m.displayName)) || "Your account"; }
/** The round avatar: the member's photo when there is one, else the first letter of the name. */
export function avatarHTML(name, photo, cls = "avatar", known = true) {
  if (photo) return `<span class="${cls}" aria-hidden="true"><img src="${esc(photo)}" alt=""></span>`;
  // `known` false means we haven't learned yet whether this person has a photo: show a calm blank
  // circle rather than their initial, so a photo never has to flash in over a letter.
  if (!known) return `<span class="${cls} avatar-wait" aria-hidden="true"></span>`;
  return `<span class="${cls}" aria-hidden="true">${esc(String(name || "?").trim().charAt(0).toUpperCase())}</span>`;
}
// Account dropdown menu (the signed-in header control). Icons are inlined so the menu works on every
// page regardless of that page's own icon sprite.
const _svg = (p) => `<svg class="acct-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  caret: `<svg class="chip-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`,
  settings: _svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  tracker: _svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  shield: _svg('<path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>'),
  signout: _svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>'),
};
// Last signed-in identity, cached locally, so the menu can render as a working button the instant the
// page knows you're logged in — before the member record finishes loading over the network.
const ACCT_KEY = "hm-acct";
function lastAcct() { try { return JSON.parse(localStorage.getItem(ACCT_KEY)) || null; } catch (e) { return null; } }
function rememberAcct(name, photo, vb) { try { localStorage.setItem(ACCT_KEY, JSON.stringify({ n: name || "", p: photo || "", b: (vb && vb.badge) || null, r: (vb && vb.role) || null })); } catch (e) {} }
function clearAcct() { try { localStorage.removeItem(ACCT_KEY); Object.keys(localStorage).filter((k) => k.startsWith("hm-adm:") || k === "hm-trk-cache").forEach((k) => localStorage.removeItem(k)); } catch (e) {} }
function acctChip(name, photo, loading, known, vb) {
  const n = esc(name);
  const b = vb && vb.badge, r = vb && vb.role;
  const said = b ? `, ${badgeSpoken(r, b)}` : "";
  return `<div class="acct" data-acct>
    <button class="session-chip chip-menu" type="button" data-acct-trigger aria-haspopup="menu" aria-expanded="false"${loading ? ' aria-busy="true"' : ''} aria-label="Account menu, signed in as ${n}${said}">${avatarHTML(name, photo, "avatar", known)}<span class="session-name-wrap"><span class="session-name">${n}</span>${badgeHTML(b, r)}</span>${IC.caret}</button>
    <div class="acct-menu" role="menu" aria-label="Account" data-acct-panel hidden>
      <div class="acct-menu-head">${avatarHTML(name, photo, "avatar avatar-md", known)}<span class="acct-menu-id"><span class="acct-menu-namerow"><span class="acct-menu-name">${n}</span>${badgeHTML(b, r, { focusable: true })}</span><span class="acct-menu-sub">Signed in</span></span></div>
      <div class="acct-menu-sep"></div>
      <a class="acct-mi" role="menuitem" href="/account.html">${IC.settings}<span>Settings</span></a>
      <a class="acct-mi" role="menuitem" href="/tracker.html">${IC.tracker}<span>Your tracker</span></a>
      <a class="acct-mi" role="menuitem" href="/admin.html" data-acct-admin hidden>${IC.shield}<span>Admin</span></a>
      <div class="acct-menu-sep"></div>
      <button class="acct-mi acct-mi-danger" role="menuitem" type="button" data-acct-signout>${IC.signout}<span>Sign out</span></button>
    </div>
  </div>`;
}
let checked = false, profileFor = null, photo = "", profileKnown = false;
// The owner's and admins' own visits aren't counted in Traffic: once this browser has been signed in as
// one of them, the page-view counter skips it, even after signing out.
function dontCountMe() { try { localStorage.setItem("hm-nocount", "1"); } catch (e) {} }
let vb = null;        // { role, badge } for the signed-in person: cached first, then from the server
let menuRole;         // cached role once fetched, so Admin shows for owner/admin
function render(s) {
  const wait = checkStaleSession(s);
  if (wait && !checked) wait.then(() => { checked = true; render(getMemberState()); });
  // Signed in but no profile yet: hold the header until the account check finishes.
  const pending = s.loggedIn && !s.member && !checked;
  const hinted = (s.loading && loggedInHint()) || pending;
  if (s.loggedIn && s.member && profileFor !== s.member.id) {
    profileFor = s.member.id;
    const c = cachedProfile(s.member.id);
    photo = (c && c.photo) || "";
    profileKnown = !!c; // a cached profile tells us definitively whether there's a photo
    // Bring in the photo and theme saved on the account (they may have been changed on another device).
    loadProfile(s.member.id).then((p) => {
      const wasKnown = profileKnown; profileKnown = true;
      const np = (p && p.photo) || "";
      if (p && p.theme && p.theme !== currentTheme()) applyTheme(p.theme);
      if (np !== photo || !wasKnown) { photo = np; render(getMemberState()); }
    });
    // Their verified badge (and role): the copy from last time straight away, then the server's answer.
    const memberId = s.member.id;
    const cb = cachedBadge(memberId);
    vb = cb ? { role: cb.role, badge: cb.badge } : null;
    if (cb) menuRole = cb.role;
    if (cb && (cb.role === "owner" || cb.role === "admin")) dontCountMe();
    myInfo().then((i) => {
      if (i.failed || profileFor !== memberId) return;
      menuRole = i.role || "member";
      if (i.role === "owner" || i.role === "admin") dontCountMe();
      rememberBadge(memberId, i.role, i.badge);
      const next = { role: i.role, badge: i.badge };
      if (!vb || JSON.stringify(vb.badge) !== JSON.stringify(next.badge) || vb.role !== next.role) { vb = next; render(getMemberState()); }
    });
  }
  slots.forEach((el) => {
    if (hinted) {
      // We know (from local tokens) the visitor is signed in, but the member record is still loading.
      // Show a real, openable menu straight away from the cached identity instead of a dead skeleton.
      // `known` is false here: if we have no cached photo we show a blank circle, never a letter that a
      // photo would then flash over.
      const la = lastAcct();
      const html = acctChip(la ? la.n : "Account", la ? la.p : "", true, false, la ? { badge: la.b, role: la.r } : null);
      if (el._acct !== html) { el._acct = html; el.innerHTML = html; }
      return;
    }
    if (s.loading) return;
    if (!s.loggedIn) { el._acct = null; el.innerHTML = visitorHtml; clearAcct(); return; }
    const name = memberName(s.member);
    if (profileKnown) rememberAcct(name, photo, vb); // only cache a definitive state, never a transient blank
    const html = acctChip(name, photo, false, profileKnown, vb);
    if (el._acct === html) return; // already showing exactly this — don't churn (keeps an open menu open)
    const wasOpen = acctOpen && el.contains(acctOpen);
    el._acct = html; el.innerHTML = html;
    if (acctOpen && !document.body.contains(acctOpen)) acctOpen = null;
    if (wasOpen) { const t = el.querySelector("[data-acct-trigger]"); if (t) openAcct(t); }
  });
  if (s.loading || pending) return;
  document.querySelectorAll("[data-visitor-only]").forEach((el) => { el.hidden = !!s.loggedIn; });
  if (mobile) {
    mobile.href = s.loggedIn ? "/account.html" : "/login.html";
    mobile.innerHTML = (s.loggedIn ? "Settings" : "Sign in") + ARROW;
  }
  ctas.forEach((el) => {
    if (!el.dataset.visitorHtml) el.dataset.visitorHtml = el.innerHTML;
    if (!el.dataset.visitorHref) el.dataset.visitorHref = el.getAttribute("href");
    if (s.loggedIn) {
      el.href = el.dataset.memberHref || "/account.html";
      el.innerHTML = esc(el.dataset.memberLabel || "Open your account") + (el.querySelector("svg") ? " " + ARROW : "");
    } else {
      el.href = el.dataset.visitorHref;
      el.innerHTML = el.dataset.visitorHtml;
    }
  });
}
// The Settings page announces a new badge (the owner switched theirs) so the header follows.
window.addEventListener("hourmark:badge", (e) => { const d = e.detail || {}; vb = { role: d.role, badge: d.badge || null }; render(getMemberState()); });
// The Settings page announces a new photo so the header updates without a reload.
window.addEventListener("hourmark:profile", (e) => { photo = (e.detail && e.detail.photo) || ""; render(getMemberState()); });
// The footer theme button: save the choice to the account too, so it isn't undone on the next page.
window.addEventListener("hourmark:theme", (e) => { const s = getMemberState(); if (s.loggedIn && s.member) saveProfile(s.member.id, { theme: (e.detail && e.detail.theme) || "system" }).catch(() => {}); });
// ---------- account dropdown: open / close / keyboard / sign out ----------
let acctOpen = null;      // the open [data-acct] wrapper, or null
function closeAcct(focusTrigger) {
  if (!acctOpen) return;
  const wrap = acctOpen, panel = wrap.querySelector("[data-acct-panel]"), trig = wrap.querySelector("[data-acct-trigger]");
  acctOpen = null;
  if (panel) panel.hidden = true;
  if (trig) { trig.setAttribute("aria-expanded", "false"); if (focusTrigger) trig.focus(); }
}
function openAcct(trig) {
  const wrap = trig.closest("[data-acct]"); if (!wrap) return;
  const panel = wrap.querySelector("[data-acct-panel]"); if (!panel) return;
  closeAcct();
  panel.hidden = false; trig.setAttribute("aria-expanded", "true"); acctOpen = wrap;
  const admin = wrap.querySelector("[data-acct-admin]");
  if (admin) {
    if (menuRole !== undefined) admin.hidden = !(menuRole === "owner" || menuRole === "admin");
    else myInfo().then((i) => { menuRole = i.role || "member"; if (admin.isConnected) admin.hidden = !(menuRole === "owner" || menuRole === "admin"); }).catch(() => {});
  }
}
function menuItems() { return acctOpen ? [...acctOpen.querySelectorAll('[role="menuitem"]:not([hidden])')] : []; }
document.addEventListener("click", (e) => {
  const trig = e.target.closest("[data-acct-trigger]");
  if (trig) { e.preventDefault(); if (acctOpen === trig.closest("[data-acct]")) closeAcct(); else openAcct(trig); return; }
  const so = e.target.closest("[data-acct-signout]");
  if (so) { e.preventDefault(); so.innerHTML = IC.signout + "<span>Signing out…</span>"; forgetProfile(); clearAcct(); forgetBadge(); logout("/").catch(() => { clearTokens(); location.assign("/"); }); return; }
  if (acctOpen && !e.target.closest("[data-acct]")) closeAcct();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if (acctOpen) { e.preventDefault(); closeAcct(true); } return; }
  const onTrigger = document.activeElement && document.activeElement.matches && document.activeElement.matches("[data-acct-trigger]");
  if (!acctOpen) {
    if (e.key === "ArrowDown" && onTrigger) { e.preventDefault(); openAcct(document.activeElement); const f = menuItems()[0]; if (f) f.focus(); }
    return;
  }
  const items = menuItems(); if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown") { e.preventDefault(); items[i < 0 ? 0 : (i + 1) % items.length].focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); items[i <= 0 ? items.length - 1 : i - 1].focus(); }
  else if (e.key === "Home") { e.preventDefault(); items[0].focus(); }
  else if (e.key === "End") { e.preventDefault(); items[items.length - 1].focus(); }
});

subscribeMember(render);
render(getMemberState());