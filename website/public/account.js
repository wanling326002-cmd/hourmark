// Settings: profile (username, photo), account & security, appearance, and the member's data.
import { subscribeMember, getMemberState, logout, refreshMember } from "/js/wix/member-store.js";
import { wixRequest, WixApiError, clearTokens } from "/js/wix/client.js";
import { queryItems, removeItem } from "/js/wix/items.js";
import { checkStaleSession } from "/stale-session.js";
import { avatarHTML } from "/session.js";
import { cachedProfile, loadProfile, saveProfile, forgetProfile, applyTheme, currentTheme } from "/profile-store.js";
import { api, myInfo } from "/admin-api.js";
import { BADGES, BADGE_NAMES, badgeHTML, badgeSVG, badgeList, badgeNames, cachedBadge, rememberBadge } from "/badge.js";
import "/plate.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const USERNAME = /^[A-Za-z0-9._]{3,20}$/;
const SECTIONS = ["profile", "account", "badges", "plates", "appearance", "data"];
const gate = $("#set-gate"), shell = $("#set-shell"), panel = $("#set-panel");
const fmtDate = (d) => { if (!d) return "Today"; const t = new Date(d + "T00:00:00"); return isNaN(t) ? d : t.toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" }); };
let member = null, profile = null, section = null, role = null, badge = null;
let badgeWanted = null, badgeSaving = false; // the owner's badge choice while it saves

// ---------- page state ----------
function render(s) {
  if (s.loading) return;
  if (!s.loggedIn) {
    shell.hidden = true; gate.hidden = false;
    gate.innerHTML = `<div class="acct-card" style="max-width:560px"><h1 style="font-size:2rem">Sign in to see your settings</h1><p class="lede" style="margin-top:10px;font-size:1rem">Your settings page is where you change your username, photo, password and theme.</p><div class="acct-actions"><a class="btn btn-primary" href="/login.html?returnTo=/account.html">Sign in</a><a class="btn btn-ghost" href="/login.html?mode=signup">Create an account</a></div></div>`;
    document.title = "Sign in · Hourmark";
    return;
  }
  if (!s.member) {
    // Usually a sign-in whose account no longer exists: checkStaleSession signs it out.
    const wait = checkStaleSession(s);
    Promise.resolve(wait).then(() => {
      const now = getMemberState();
      if (now.loggedIn && !now.member) gate.innerHTML = `<div class="acct-card" style="max-width:560px"><h1 style="font-size:2rem">We couldn't load your settings</h1><p class="lede" style="margin-top:10px;font-size:1rem">Check your connection and try again. If it keeps happening, sign out and sign back in.</p><div class="acct-actions"><button class="btn btn-primary" type="button" data-retry>Try again</button><button class="btn btn-ghost" type="button" data-logout>Sign out</button></div></div>`;
    });
    return;
  }
  const first = !member || member.id !== s.member.id;
  member = s.member;
  gate.hidden = true; shell.hidden = false;
  document.title = "Settings · Hourmark";
  if (first) {
    role = null;
    const cb = cachedBadge(member.id);
    badge = cb ? cb.badge : null;
    // the plate shows straight away from the last visit, then follows what the server says
    const cp = cachedPlate(member.id);
    plateChoice = cp || (cb && cb.role === "owner" ? "hq" : "none");
    platesOn = !!cb && plateChoice !== "none";
    if (platesOn && plateChoice !== "hq") whenPlateReady().then(() => { drawWho(); const pc = $(".photo-col"); if (pc && !pc.querySelector(".set-plate")) pc.insertAdjacentHTML("beforeend", plateHTML(21, "photo")); });
    const forId = member.id;
    myInfo(true).then((i) => {
      if (!member || member.id !== forId) return;
      role = i.role || "member";
      if (!i.failed) { badge = i.badge; rememberBadge(forId, role, badge); }
      premium = !!i.premium; platesOn = premium;
      if (premium && i.plate && !plateSaving) { plateChoice = i.plate; plateText = i.plateText || null; rememberPlate(forId, plateChoice); }
      whenPlateReady().then(() => {
        drawWho(); drawAdminLink(); if (section === "account" || section === "badges" || section === "plates") draw(section, true);
        const pc = $(".photo-col"); if (pc) keepPlates(pc, () => { const old = pc.querySelector(".set-plate"); if (old) old.remove(); pc.insertAdjacentHTML("beforeend", plateHTML(21, "photo")); });
      });
    });
    profile = cachedProfile(member.id);
    loadProfile(member.id).then((p) => { if (p) { profile = p; drawWho(); if (section === "profile" || section === "appearance") draw(section, true); } });
  }
  drawWho();
  draw(sectionFromHash(), first);
}
const sectionFromHash = () => { const h = location.hash.replace("#", ""); return SECTIONS.includes(h) ? h : "profile"; };
const nameOf = () => member.nickname || member.displayName || "Member";
const photoOf = () => (profile && profile.photo) || "";
// Owner and admins get a link to the admin page (the server checks the role again there).
// The owner's badges have their own tab, right under Account & security (only the owner sees it).
function badgesHTML() {
  if (role === "owner") return `<header class="set-head"><h1>Badges</h1><p>The verified badges next to your name, on the website and in the app.</p></header>${badgeCardHTML()}`;
  return `<header class="set-head"><h1>Badges</h1><p>${role ? "Only Hourmark's owner chooses badges." : "Loading…"}</p></header>`;
}
function drawBadgesLink() {
  const acc = $('.set-nav [data-sec="account"]');
  let link = $('.set-nav [data-sec="badges"]');
  if (role === "owner") { if (!link && acc) { acc.insertAdjacentHTML("afterend", `<a href="#badges" data-sec="badges"><svg aria-hidden="true"><use href="#i-crown"/></svg><span>Badges</span></a>`); if (section === "badges") $('.set-nav [data-sec="badges"]').setAttribute("aria-current", "page"); } }
  else if (link) link.remove();
  // Premium rank plates: a future subscriber feature. For now only the owner has premium features.
  const bl = $('.set-nav [data-sec="badges"]');
  let pl = $('.set-nav [data-sec="plates"]');
  const after = bl || $('.set-nav [data-sec="account"]');
  if (premium) { if (!pl && after) { after.insertAdjacentHTML("afterend", `<a href="#plates" data-sec="plates"><svg aria-hidden="true"><use href="#i-plate"/></svg><span>Rank plates</span></a>`); if (section === "plates") $('.set-nav [data-sec="plates"]').setAttribute("aria-current", "page"); } }
  else if (pl) pl.remove();
}
// ---------- premium rank plates (owner only for now) ----------
// The plates script loads only here, for the owner; the ranks are worked out on the server from measured hours.
let ranks = null, ranksErr = "", platesLoading = null;
function loadPlates() {
  if (!premium || ranks || platesLoading) return;
  platesLoading = Promise.all([import("/plates-premium.js"), api("GET", "/api/me/ranks")])
    .then(([, r]) => { ranks = r; ranksErr = ""; if (r.plate && !plateSaving) { plateChoice = r.plate.id; plateText = { title: r.plate.title, division: r.plate.division }; rememberPlate(member.id, plateChoice); drawWho(); } })
    .catch((e) => { ranksErr = (e && e.message) || "Couldn't load your ranks."; })
    .finally(() => { platesLoading = null; if (section === "plates") draw("plates", true); });
}
// hours shown: whole hours from 10 up (rounded down for time done, up for time to go), one decimal below
const hrs = (h, up) => { const r = (x) => (up ? Math.ceil(x - 1e-9) : Math.floor(x + 1e-9)); return (h >= 10 ? r(h).toLocaleString() : (r(h * 10) / 10).toLocaleString()) + " h"; };
const hAt = (n) => n.toLocaleString() + " h";
function rankBoxHTML(r, key) {
  const P = window.HMPlates;
  const plate = r.ranked ? P.html({ style: r.plate, title: r.title, division: r.division, height: 24, key }) : "";
  const next = r.top ? "The highest rank." : `${hrs(Math.max(0, r.next.at - r.hours), true)} to ${esc(r.next.title)} ${esc(r.next.division)}`;
  return `<div class="rk"><p class="rk-label">${esc(r.label)}</p><div class="rk-plate">${plate || '<span class="rk-none">Not ranked yet</span>'}</div>
    <p class="rk-hours"><strong>${hrs(r.hours)}</strong> · ${next}</p><div class="rk-bar" role="progressbar" aria-label="${esc(r.label)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.progress * 100)}"><i style="transform:scaleX(${r.progress.toFixed(3)})"></i></div></div>`;
}
function ladderHTML(L, key) {
  const P = window.HMPlates;
  return `<ul class="rk-list">${L.tiers.map((t, i) => { const name = (P.styles.find((x) => x.id === t.plate) || {}).name || t.title;
    return `<li><div class="rk-plate">${P.html({ style: t.plate, title: t.title, height: 20, key: key + i })}</div><div><strong>${esc(name)}</strong><span>Tier ${i + 1} · III ${hAt(t.at[0])} · II ${hAt(t.at[1])} · I ${hAt(t.at[2])}</span></div></li>`; }).join("")}</ul>`;
}
function platesHTML() {
  const head = `<header class="set-head"><h1>Rank plates</h1><p>Earn plates from the hours Hourmark measures, and pick one to show under your photo.</p></header>`;
  if (!premium) return `<header class="set-head"><h1>Settings</h1><p>Loading…</p></header>`;
  if (!ranks || !window.HMPlates) return head + `<div class="set-card"><p class="help" role="status">${ranksErr ? esc(ranksErr) + ' <button type="button" class="textbtn" data-plates-retry>Try again</button>' : "Loading your ranks…"}</p></div>`;
  return head + choiceHTML() + `<div class="set-card"><h2>Your ranks</h2><p class="help">Counted from games Hourmark detected and from timers. Time typed in by hand doesn't count; one session counts for up to 12 hours and one day for up to 16.</p>
    <div class="rk-grid">${rankBoxHTML(ranks.games, "rkg")}${rankBoxHTML(ranks.study, "rks")}</div></div>
    <div class="set-card"><h2>Game plates</h2><p class="help">From hours in Games. Each tier has three steps: III, then II, then I.</p>${ladderHTML(ranks.ladders.games, "lg")}</div>
    <div class="set-card"><h2>Study plates</h2><p class="help">From hours in Studies.</p>${ladderHTML(ranks.ladders.study, "ls")}</div>`;
}
// The plate under the photo, chosen like a game's "Preferences": the plate in use on top, then every plate the
// member has earned with a tick box (the owner may pick any, and has their own two).
const PLATE_ORDER = ["hq", "nova", "bloom", "frost", "ember", "crescent", "sigil", "lantern", "tome", "hourglass", "astrolabe", "laurel"];
function choiceHTML() {
  const P = window.HMPlates, list = (ranks.choices || []).slice().sort((a, b) => PLATE_ORDER.indexOf(a.id) - PLATE_ORDER.indexOf(b.id));
  const nameOfPlate = (id) => id === "none" ? "No plate" : id === "hq" ? "HQ. No.1 butterfly" : ((P.styles.find((x) => x.id === id) || {}).name || id);
  const cur = list.find((c) => c.id === plateChoice) || { id: "none", none: true };
  const prev = (c, h, key) => c.none ? `<span class="pc-none">No plate</span>` : onePlate(c.id, h, key, c.owner ? null : c);
  return `<div class="set-card pc-card"><h2 id="pc-h">Your plate</h2>
    <div class="pc-use"><div class="pc-big">${prev(cur, 24, "pcuse")}</div><span class="pc-inuse">In use</span><strong>${esc(nameOfPlate(cur.id))}</strong></div>
    <div class="pc-grid" role="radiogroup" aria-labelledby="pc-h">${list.map((c) => `<button type="button" role="radio" class="pc-opt" data-plate-opt="${c.id}" aria-checked="${plateChoice === c.id}" aria-label="${esc(nameOfPlate(c.id))}"><span class="pc-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></span><span class="pc-prev">${prev(c, 16, "pc" + c.id)}</span></button>`).join("")}</div>
    <p class="help pc-note">${role === "owner" ? "As the owner you can pick any plate; members pick from the plates they've earned." : list.length > 1 ? "You can pick any plate you've earned." : "Your first plate comes at 10 hours of games or 5 hours of studying, counted from the time Hourmark measures."} A rank plate shows your step in it, and moves up with you.</p>
    <p class="set-msg" id="plate-msg" role="status"></p></div>`;
}
let plateWanted = null;
async function pickPlate(id) {
  if (id === plateChoice && !plateWanted) return;
  const c = ((ranks && ranks.choices) || []).find((x) => x.id === id);
  plateWanted = id; plateChoice = id; plateText = c ? { title: c.title, division: c.division } : null; rememberPlate(member.id, id);
  const card = panel.querySelector(".pc-card"); if (card) card.outerHTML = choiceHTML();
  drawWho();
  const msg = $("#plate-msg"); if (msg) { msg.textContent = "Saving…"; msg.classList.remove("bad", "ok"); }
  if (plateSaving) return; // the save running now picks up the latest choice when it's done
  plateSaving = true;
  try {
    let saved = null;
    for (let round = 0; plateWanted && plateWanted !== saved && round < 4; round++) { const want = plateWanted; const r = await api("POST", "/api/me/plate", { plate: want }); saved = r.plate; if (plateWanted === want) { plateWanted = null; plateText = { title: r.title, division: r.division }; rememberPlate(member.id, saved); } }
    const m = $("#plate-msg"); if (m) { m.textContent = "Saved. It shows here and in the app."; m.classList.add("ok"); }
  } catch (err) {
    const m = $("#plate-msg"); if (m) { m.textContent = (err && err.message) || "Couldn't save your plate. Try again."; m.classList.add("bad"); }
  } finally { plateSaving = false; plateWanted = null; }
}
function drawAdminLink() {
  drawBadgesLink();
  const nav = $(".set-nav");
  let link = $("#set-admin-link");
  if (role === "owner" || role === "admin") {
    if (!link && nav) nav.insertAdjacentHTML("beforeend", `<p class="set-nav-label" id="set-admin-label">Hourmark</p><a href="/admin.html" id="set-admin-link"><svg aria-hidden="true"><use href="#i-shield"/></svg><span>Admin</span></a>`);
  } else if (link) { link.remove(); const l = $("#set-admin-label"); if (l) l.remove(); }
}
function adminCardHTML() {
  if (role === null) return "";
  if (role === "owner" || role === "admin") return `<div class="set-card set-split"><div><h2>${role === "owner" ? "You're the owner of Hourmark" : "You're a Hourmark admin"}</h2><p class="help">${role === "owner" ? "You can see how Hourmark is doing, help members, post announcements and choose admins." : "You can see how Hourmark is doing, help members and post announcements."}</p></div><a class="btn btn-ghost" href="/admin.html">Open admin</a></div>`;
  return `<form class="set-card" id="f-admin-code" novalidate><h2>Admin code</h2><p class="help">Got a code from the Hourmark owner? Enter it here to become an admin.</p>
    <div class="field"><label for="admin-code">Code</label><input class="input" id="admin-code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="HM-XXXX-XXXX-XXXX"></div>
    <p class="set-msg" id="code-msg" role="status"></p><button class="btn btn-ghost" type="submit">Use code</button></form>`;
}
// The owner's badges: the Founder crown always, plus any of the others they like (the same ones they give).
const myBadges = () => { const l = badgeList(badgeWanted || badge); return l.includes("crown") ? l : ["crown", ...l]; };
function badgeCardHTML() {
  if (role !== "owner") return "";
  const cur = myBadges();
  const opt = (k) => `<button type="button" class="badge-opt" role="checkbox" aria-checked="${cur.includes(k)}"${k === "crown" ? ' aria-disabled="true" title="Always yours"' : ""} data-badge-opt="${k}"><span class="vbadge vb-${k}" aria-hidden="true">${badgeSVG(k)}</span><span>${BADGE_NAMES[k]}</span></button>`;
  return `<div class="set-card"><h2 id="badge-h">Your badges</h2><p class="help">The verified badges next to your name, here and in the app. The Founder crown is the owner's alone and always shows; add any of the others too. Up to three show next to your name, highest first.</p>
    <div class="badge-grid" role="group" aria-labelledby="badge-h">${BADGES.map(opt).join("")}</div>
    <p class="set-msg" id="badge-msg" role="status"></p></div>`;
}
// The owner's rank plate, under their profile photo (only the owner has one for now).
let platesOn = false, premium = false; // premium: the server says this member has rank plates
// sized to the photo like a game rank plate: about a fifth of the photo tall (a little more under the small photo, so it stays readable)
// The owner picks which plate shows: their own "HQ. No.1" plate, or any of the premium rank plates (shown with
// that plate's title). Premium features are the owner's alone for now.
let plateChoice = "hq", plateText = null, plateSaving = false; // plateText: the words on a rank plate, e.g. { title: "Ember", division: "II" }
const PLATE_KEY = (id) => "hm-plate-" + id;
function cachedPlate(id) { try { const v = JSON.parse(localStorage.getItem(PLATE_KEY(id)) || "null"); if (v && v.id) { plateText = v.text || null; return v.id; } } catch (e) { /* old or private */ } return null; }
function rememberPlate(id, v) { try { localStorage.setItem(PLATE_KEY(id), JSON.stringify({ id: v, text: plateText })); } catch (e) { /* private mode */ } }
// a premium plate needs its script first (loaded only for the owner)
function whenPlateReady() { return platesOn && plateChoice !== "hq" && plateChoice !== "none" && !window.HMPlates ? import("/plates-premium.js").catch(() => {}) : Promise.resolve(); }
// One plate: the owner's own "HQ. No.1" plate (the butterfly, or Diamond Nova), or a rank plate worded with the rank.
function onePlate(choice, h, key, text) {
  if (choice === "none") return "";
  if (choice !== "hq") {
    if (!window.HMPlates) return ""; // its script is on the way; no plate for a moment rather than the wrong one
    const st = window.HMPlates.styles.find((x) => x.id === choice);
    if (st && st.ladder === "owner") return window.HMPlates.html({ style: choice, height: h, key, label: "Rank plate, " + st.name + ": HQ, number 1" });
    if (st) { const t = text || { title: st.title, division: "" }; return window.HMPlates.html({ style: choice, title: t.title || st.title, division: t.division || "", height: h, key, label: "Rank plate: " + (t.title || st.title) + (t.division ? " " + t.division : "") }); }
  }
  return window.HMPlate ? window.HMPlate.html({ tier: "HQ.", rank: "No.1", label: "Rank plate: HQ, number 1", height: h, key }) : "";
}
const plateHTML = (h = 17, key = "who") => {
  if (!platesOn || plateChoice === "none") return "";
  const inner = onePlate(plateChoice, h, key, plateText);
  const words = plateText ? plateText.title + " " + plateText.division : "";
  return inner ? `<div class="set-plate" data-sig="${esc(plateChoice + "|" + words + "|" + h + "|" + key)}">${inner}</div>` : "";
};
// Redrawing a part of the page keeps any plate that hasn't changed, so its animation carries on instead of restarting.
function keepPlates(scope, redraw) {
  const old = new Map([...scope.querySelectorAll(".set-plate[data-sig]")].map((n) => [n.dataset.sig, n]));
  redraw();
  for (const n of scope.querySelectorAll(".set-plate[data-sig]")) { const o = old.get(n.dataset.sig); if (o && o !== n) { n.replaceWith(o); old.delete(n.dataset.sig); } }
}
function drawWho() {
  const who = $("#set-who"), plate = plateHTML();
  // with a rank plate the header becomes a small centred card: photo, plate just under it, then name and badges
  who.classList.toggle("has-plate", !!plate);
  keepPlates(who, () => { who.innerHTML = `${avatarHTML(nameOf(), photoOf(), "avatar set-who-av")}${plate}<div><strong>${esc(nameOf())}${badgeHTML(badgeWanted || badge, role, { focusable: true })}</strong><span>Your personal account</span></div>`; });
}
window.addEventListener("hashchange", () => { if (member) { draw(sectionFromHash()); panel.focus({ preventScroll: true }); } });

// ---------- sections ----------
function draw(sec, force) {
  if (sec === "plates" && role && !premium) sec = "profile"; // rank plates are for signed-in members
  if (sec === section && !force) return;
  section = sec;
  document.querySelectorAll(".set-nav [data-sec]").forEach((a) => { if (a.dataset.sec === sec) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  keepPlates(panel, () => { panel.innerHTML = { profile: profileHTML, account: accountHTML, badges: badgesHTML, plates: platesHTML, appearance: appearanceHTML, data: dataHTML }[sec](); });
  if (sec === "plates") { loadPlates(); if (window.HMPlates) window.HMPlates.watch(panel); }
  panel.classList.remove("in"); void panel.offsetWidth; panel.classList.add("in");
}
function profileHTML() {
  return `<header class="set-head"><h1>Profile</h1><p>How you appear on Hourmark.</p></header>
  <div class="set-card"><div class="photo-row">
    <div class="photo-col"><div class="photo-wrap" id="photo-preview">${avatarHTML(nameOf(), photoOf(), "avatar set-photo")}</div>${plateHTML(21, "photo")}</div>
    <div class="photo-copy"><h2>Profile photo</h2><p class="help">JPG, PNG or WebP. It's shown as a circle next to your name.</p>
      <div class="set-row"><label class="btn btn-ghost btn-sm" for="photo-in"><svg aria-hidden="true"><use href="#i-camera"/></svg>${photoOf() ? "Change photo" : "Upload a photo"}</label><input type="file" id="photo-in" class="sr" accept="image/png,image/jpeg,image/webp,image/gif">${photoOf() ? '<button type="button" class="textbtn" data-remove-photo>Remove</button>' : ""}</div>
      <p class="set-msg" id="photo-msg" role="status"></p></div></div></div>
  <form class="set-card" id="f-name" novalidate>
    <h2><label for="name-in">Username</label></h2><p class="help" id="name-help">The name Hourmark shows. 3 to 20 letters, numbers, dots or underscores.</p>
    <div class="set-inline"><input class="input" id="name-in" name="name" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(nameOf())}" aria-describedby="name-help name-err"><button class="btn btn-primary" type="submit">Save</button></div>
    <p class="err" id="name-err"></p><p class="set-msg" id="name-msg" role="status"></p>
  </form>
  <div class="set-card"><dl class="rows set-rows"><div><dt>Member since</dt><dd>${esc(fmtDate(member.memberSince))}</dd></div></dl></div>`;
}
function accountHTML() {
  return `<header class="set-head"><h1>Account &amp; security</h1><p>How you sign in, and keeping your account safe.</p></header>
  <div class="set-card"><dl class="rows set-rows"><div><dt>Sign-in email</dt><dd>${esc(member.loginEmail || "Not set")}</dd></div></dl>
    <p class="help" style="margin-top:12px">You sign in with this email. To change it, email <a href="mailto:hourmarksupport@gmail.com">hourmarksupport@gmail.com</a>.</p></div>
  <form class="set-card" id="f-pass" novalidate>
    <h2>Change password</h2><p class="help">At least 8 characters. You stay signed in on this device.</p>
    <div class="field"><label for="pw-new">New password</label><div class="pw"><input class="input" id="pw-new" type="password" autocomplete="new-password" aria-describedby="pw-err"><button type="button" data-toggle-pw="pw-new" aria-pressed="false" aria-label="Show password">Show</button></div></div>
    <div class="field"><label for="pw-again">Type it again</label><div class="pw"><input class="input" id="pw-again" type="password" autocomplete="new-password"><button type="button" data-toggle-pw="pw-again" aria-pressed="false" aria-label="Show password">Show</button></div></div>
    <p class="err" id="pw-err"></p><p class="set-msg" id="pw-msg" role="status"></p>
    <button class="btn btn-primary" type="submit">Change password</button>
  </form>
  ${adminCardHTML()}
  <div class="set-card set-split"><div><h2>Sign out</h2><p class="help">Sign out of Hourmark in this browser.</p></div><button class="btn btn-ghost" type="button" data-logout>Sign out</button></div>
  <div class="set-card set-danger set-split"><div><h2>Delete account</h2><p class="help">Deletes your account, your profile and all your tracked hours. This can't be undone.</p></div><button class="btn btn-danger-ghost" type="button" data-delete-account>Delete account</button></div>`;
}
function appearanceHTML() {
  const cur = (profile && profile.theme) || currentTheme();
  const opt = (k, label, sub) => `<button type="button" class="theme-opt" role="radio" aria-checked="${cur === k}" data-theme-opt="${k}">
    <span class="theme-prev theme-prev-${k}" aria-hidden="true"><i></i><b></b><b></b><b></b></span><span class="theme-lbl"><strong>${label}</strong><small>${sub}</small></span><span class="theme-tick" aria-hidden="true"><svg><use href="#i-check"/></svg></span></button>`;
  return `<header class="set-head"><h1>Appearance</h1><p>Choose how Hourmark looks. It's saved to your account, so it follows you to your other devices.</p></header>
  <div class="set-card"><h2 id="theme-h">Theme</h2>
    <div class="theme-grid" role="radiogroup" aria-labelledby="theme-h">${opt("system", "System", "Matches your device")}${opt("light", "Light", "Paper and ink")}${opt("dark", "Dark", "Black, easy on the eyes")}</div>
    <p class="set-msg" id="theme-msg" role="status"></p></div>
  ${seasonCardHTML()}`;
}
// Seasonal looks: a different accent colour and a small icon by the logo for seasons and holidays.
function seasonCardHTML() {
  const S = window.hourmarkSeasons;
  if (!S) return "";
  const on = S.visitorOn(), k = S.current() || S.resolve(S.setting(), new Date());
  const now = k ? `Right now it's <strong>${esc(S.THEMES[k].name)}</strong>.` : "There's no seasonal look right now.";
  return `<div class="set-card set-split"><div><h2>Seasonal looks</h2><p class="help">For the seasons and holidays, like winter, Halloween or Christmas, Hourmark changes its accent colour, adds a small icon by the logo and, on the public pages, a garland with a little slow snow, leaves or petals. ${now}</p><p class="set-msg" id="season-msg" role="status"></p></div><button class="btn btn-ghost" type="button" data-season-toggle>${on ? "Turn off on this device" : "Turn on"}</button></div>`;
}
function dataHTML() {
  return `<header class="set-head"><h1>Your data</h1><p>Your tracked hours belong to you.</p></header>
  <div class="set-card set-split"><div><h2>Download my data</h2><p class="help">A spreadsheet (CSV) of every session you've tracked: the date, times, minutes, category and title.</p><p class="set-msg" id="dl-msg" role="status"></p></div><button class="btn btn-primary" type="button" data-export><svg aria-hidden="true"><use href="#i-download"/></svg>Download CSV</button></div>
  <div class="set-card set-split"><div><h2>Clear cache</h2><p class="help">If a page looks out of date or something isn't loading right, this clears the copy of Hourmark saved in this browser and loads everything fresh. You stay signed in and nothing in your account changes.</p></div><button class="btn btn-ghost" type="button" data-clear-cache>Clear cache</button></div>
  <div class="set-card set-danger set-split"><div><h2>Delete all tracked time</h2><p class="help">Removes every session from your account, on the website and in the Windows app. Your account stays. This can't be undone.</p><p class="set-msg" id="wipe-msg" role="status"></p></div><button class="btn btn-danger-ghost" type="button" data-wipe>Delete all tracked time</button></div>`;
}

// ---------- search ----------
// Settings shows one section at a time, so the search looks across all of them: as you type, the panel lists
// the settings that match (everyday words count too: "dark mode", "export", "logout"), and picking one opens its
// section with that setting highlighted. A few things that live on the tracker are listed as well.
const SEC_NAMES = { profile: "Profile", account: "Account & security", badges: "Badges", plates: "Rank plates", appearance: "Appearance", data: "Your data" };
function searchIndex() {
  const admin = role === "owner" || role === "admin";
  return [
    { sec: "profile", find: "Profile photo", title: "Profile photo", sub: "Upload or change the photo next to your name", k: "picture avatar image camera upload" },
    { sec: "profile", find: "Username", title: "Username", sub: "The name Hourmark shows", k: "name nickname display handle rename" },
    { sec: "profile", find: "Member since", title: "Member since", sub: "When you joined", k: "joined date started" },
    { sec: "account", find: "Sign-in email", title: "Sign-in email", sub: "The email you sign in with", k: "email login address mail change" },
    { sec: "account", find: "Change password", title: "Change password", sub: "Set a new password", k: "password security reset forgot" },
    role === null ? null : admin ? { sec: "account", find: role === "owner" ? "You're the owner of Hourmark" : "You're a Hourmark admin", title: "Admin", sub: "Your admin role and the admin panel", k: "admin owner staff panel manage" }
      : { sec: "account", find: "Admin code", title: "Admin code", sub: "Use a code from the owner to become an admin", k: "admin code staff" },
    { sec: "account", find: "Sign out", title: "Sign out", sub: "Sign out of Hourmark in this browser", k: "logout log out leave" },
    { sec: "account", find: "Delete account", title: "Delete account", sub: "Delete your account and all your hours", k: "remove close account erase" },
    role === "owner" ? { sec: "badges", find: "Your badges", title: "Your badges", sub: "The badges next to your name", k: "badge badges verified crown" } : null,
    premium ? { sec: "plates", find: "Your plate", title: "Rank plates", sub: "Your plate, and the game and study plates", k: "plate plates rank ranks nameplate" } : null,
    { sec: "appearance", find: "Theme", title: "Theme", sub: "System, light or dark", k: "dark light mode colour color night" },
    { sec: "appearance", find: "Seasonal looks", title: "Seasonal looks", sub: "Colours and icons for the seasons and holidays", k: "christmas new year winter halloween easter decorations snow" },
    { sec: "data", find: "Download my data", title: "Download my data", sub: "A spreadsheet (CSV) of every session", k: "export csv download spreadsheet backup excel" },
    { sec: "data", find: "Clear cache", title: "Clear cache", sub: "Load everything fresh in this browser", k: "reset refresh broken fix" },
    { sec: "data", find: "Delete all tracked time", title: "Delete all tracked time", sub: "Remove every session from your account", k: "erase reset hours remove sessions" },
    { href: "/tracker.html", title: "Daily goal", sub: "On your tracker", k: "goal target day studies focus" },
    { href: "/tracker.html", title: "Weekly goals", sub: "On your tracker", k: "goal goals target week hours limit" },
    { href: "/tracker.html", view: "insights", title: "Insights", sub: "Streaks, your year and your week, on your tracker", k: "insights streak streaks stats statistics year heatmap" },
    { href: "/tracker.html", view: "insights", title: "Your games", sub: "Mark games finished or on hold, on your tracker", k: "games game library finished status time to finish" },
    { href: "/download.html", title: "Get the app", sub: "Hourmark for Windows and Linux", k: "app download windows linux install desktop" }
  ].filter(Boolean);
}
const fold = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "");
let searchQ = "", beforeSearch = null;
function runSearch() {
  const q = fold(searchQ).trim(), words = q.split(/\s+/).filter(Boolean);
  if (!words.length) { if (beforeSearch) { const b = beforeSearch; beforeSearch = null; section = null; draw(b, true); } return; }
  if (!beforeSearch) beforeSearch = section || "profile";
  section = null;
  document.querySelectorAll(".set-nav [data-sec]").forEach((a) => a.removeAttribute("aria-current"));
  const hits = searchIndex().filter((it) => { const text = fold(`${it.title} ${it.sub} ${it.k} ${it.sec ? SEC_NAMES[it.sec] : ""}`); return words.every((w) => text.includes(w)); });
  panel.innerHTML = `<header class="set-head"><h1>Search</h1><p>${hits.length ? `${hits.length} ${hits.length === 1 ? "setting matches" : "settings match"}` : "Nothing matches"} “${esc(searchQ.trim())}”.</p></header>
    <div class="set-card">${hits.length ? `<ul class="sr-list">${hits.map((it, i) => `<li><button type="button" data-hit="${i}"><span><strong>${esc(it.title)}</strong><small>${esc(it.sub)}</small></span><span class="sr-where">${esc(it.sec ? SEC_NAMES[it.sec] : it.href === "/download.html" ? "Download" : "Tracker")}</span></button></li>`).join("")}</ul>`
      : `<p class="help">Try another word, like “password”, “dark” or “export”.</p><button type="button" class="btn btn-ghost btn-sm" data-search-clear style="margin-top:14px">Clear the search</button>`}</div>`;
  panel._hits = hits;
}
function openHit(it) {
  if (it.href) { if (it.view) { try { localStorage.setItem("hourmark-tracker-view", it.view); } catch (e) {} } location.href = it.href; return; }
  const q = $("#set-q"); if (q) q.value = ""; searchQ = ""; beforeSearch = null;
  section = null; history.replaceState(null, "", "#" + it.sec); draw(it.sec, true);
  const el = [...panel.querySelectorAll("h2, dt, label")].find((x) => x.textContent.trim() === it.find);
  const card = el && el.closest(".set-card");
  if (card) {
    card.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    card.classList.remove("sr-flash"); void card.offsetWidth; card.classList.add("sr-flash");
    const f = card.querySelector("input:not([type=file]):not([type=hidden]), button, a, label[for]"); if (f) setTimeout(() => f.focus({ preventScroll: true }), 350);
  }
}
document.addEventListener("input", (e) => { if (e.target.id === "set-q" && member) { searchQ = e.target.value; runSearch(); } });
document.addEventListener("keydown", (e) => {
  const typing = e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
  if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && $("#set-q") && !shell.hidden) { e.preventDefault(); $("#set-q").focus(); }
  else if (e.key === "Escape" && e.target.id === "set-q" && e.target.value) { e.preventDefault(); e.target.value = ""; searchQ = ""; runSearch(); }
  else if (e.key === "Enter" && e.target.id === "set-q" && panel._hits && panel._hits.length && searchQ.trim()) { e.preventDefault(); openHit(panel._hits[0]); }
});
document.addEventListener("click", (e) => {
  const h = e.target.closest("[data-hit]"); if (h && panel._hits) { openHit(panel._hits[Number(h.dataset.hit)]); return; }
  if (e.target.closest("[data-search-clear]")) { const q = $("#set-q"); if (q) { q.value = ""; q.focus(); } searchQ = ""; runSearch(); return; }
  const nav = e.target.closest(".set-nav [data-sec]");
  if (nav) { const q = $("#set-q"); if (q && q.value) { q.value = ""; searchQ = ""; beforeSearch = null; section = null; draw(nav.dataset.sec, true); } }
});

// ---------- helpers ----------
function say(id, text, ok = true) { const el = $("#" + id); if (!el) return; el.textContent = text; el.classList.toggle("ok", ok); el.classList.toggle("bad", !ok); }
function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.textContent = label; } else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; } }
const apiMessage = (e, fallback) => (e instanceof WixApiError && e.message && !/failed \(\d+\)/.test(e.message) ? e.message : fallback);

async function allSessions(onPage) {
  const out = [];
  for (let page = 0; page < 200; page++) {
    const r = await queryItems("TrackedSessions", { sort: [{ field: "startedAt", direction: "asc" }], limit: 100, skip: page * 100 });
    out.push(...r.items);
    if (onPage) onPage(out.length);
    if (!r.hasNext) break;
  }
  return out;
}
async function removeAll(col, items, onProgress) {
  let done = 0, i = 0;
  const worker = async () => { while (i < items.length) { const it = items[i++]; await removeItem(col, it._id); done++; if (onProgress) onProgress(done); } };
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));
}

// A square, small version of the chosen picture (keeps the profile light).
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type)) { reject(new Error("Choose an image file.")); return; }
    if (file.size > 15 * 1024 * 1024) { reject(new Error("That image is over 15 MB. Choose a smaller one.")); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight), S = 256;
      const c = document.createElement("canvas"); c.width = S; c.height = S;
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
      g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, S, S);
      URL.revokeObjectURL(url);
      let data = c.toDataURL("image/webp", 0.86);
      if (!data.startsWith("data:image/webp")) data = c.toDataURL("image/jpeg", 0.86);
      if (data.length > 200000) data = c.toDataURL("image/jpeg", 0.7);
      resolve(data);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file couldn't be read as an image.")); };
    img.src = url;
  });
}
async function setPhoto(data) {
  profile = await saveProfile(member.id, { photo: data });
  window.dispatchEvent(new CustomEvent("hourmark:profile", { detail: { photo: data } }));
  drawWho(); draw("profile", true);
}

// Confirmation that needs "DELETE" typed in.
const dlg = $("#confirm-dlg");
function confirmDelete(title, text, go, action) {
  $("#confirm-title").textContent = title; $("#confirm-text").textContent = text;
  $("#confirm-go").textContent = go; $("#confirm-input").value = ""; $("#confirm-err").textContent = "";
  dlg.showModal(); setTimeout(() => $("#confirm-input").focus(), 30);
  dlg._action = action;
}
$("#confirm-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("#confirm-input").value.trim().toUpperCase() !== "DELETE") { $("#confirm-err").textContent = "Type DELETE to confirm."; return; }
  const btn = $("#confirm-go"); busy(btn, true, "Deleting…");
  try { await dlg._action(); dlg.close(); }
  catch (err) { $("#confirm-err").textContent = err.message || "That didn't work. Check your connection and try again."; }
  finally { busy(btn, false); }
});
dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-cancel]")) dlg.close(); });

// ---------- events ----------
// The owner's badge choice shows at once. Saving happens behind it; if they tap again while it saves,
// the latest tap is the one that's kept (nothing is dropped).
// The new badge shows by the name (here and in the header) straight away, before the save finishes.
const showBadge = (l) => { drawWho(); window.dispatchEvent(new CustomEvent("hourmark:badge", { detail: { role, badge: l } })); };
const markBadge = (l) => panel.querySelectorAll("[data-badge-opt]").forEach((b) => b.setAttribute("aria-checked", String(l.includes(b.dataset.badgeOpt))));
const sameBadges = (a, b) => badgeList(a).join() === badgeList(b).join();
function pickBadge(k) {
  if (k === "crown") return; // the crown always stays
  const cur = myBadges(), next = badgeList(cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]);
  badgeWanted = next; markBadge(next); showBadge(next);
  const msg = $("#badge-msg"); if (msg) { msg.textContent = "Saving…"; msg.classList.remove("bad", "ok"); }
  if (!badgeSaving) saveBadges();
}
async function saveBadges() {
  badgeSaving = true;
  try {
    // At most a few rounds: if the server ever keeps answering with something else, stop rather than re-send forever.
    for (let round = 0; badgeWanted && !sameBadges(badgeWanted, myBadgesSaved()); round++) {
      const want = badgeWanted;
      try {
        if (round >= 4) throw new Error("Couldn't save your badges. Try again.");
        const r = await api("POST", "/api/me/badge", { badges: want.filter((k) => k !== "crown") });
        badge = r.badges || r.badge; rememberBadge(member.id, role, badge);
      } catch (err) {
        badgeWanted = null; markBadge(myBadges()); showBadge(myBadges());
        const msg = $("#badge-msg"); if (msg) { msg.textContent = err.message || "Couldn't save your badges. Try again."; msg.classList.add("bad"); }
        return;
      }
    }
    badgeWanted = null;
    const msg = $("#badge-msg"); if (msg) { msg.textContent = `Saved. You now show ${badgeNames(myBadges())}.`; msg.classList.add("ok"); }
  } finally { badgeSaving = false; }
}
function myBadgesSaved() { const l = badgeList(badge); return l.includes("crown") ? l : ["crown", ...l]; }
document.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.closest("[data-retry]")) { refreshMember(); return; }
  if (t.closest("[data-plates-retry]")) { ranksErr = ""; draw("plates", true); return; }
  const po = t.closest("[data-plate-opt]"); if (po && premium) { pickPlate(po.dataset.plateOpt); return; }
  const lo = t.closest("[data-logout]");
  if (lo) {
    busy(lo, true, "Signing out…"); forgetProfile();
    logout("/").catch(() => { clearTokens(); location.assign("/"); });
    return;
  }
  const tg = t.closest("[data-toggle-pw]");
  if (tg) { const i = document.getElementById(tg.dataset.togglePw), show = i.type === "password"; i.type = show ? "text" : "password"; tg.textContent = show ? "Hide" : "Show"; tg.setAttribute("aria-pressed", String(show)); return; }
  if (t.closest("[data-remove-photo]")) {
    try { await setPhoto(""); say("photo-msg", "Photo removed."); } catch (err) { say("photo-msg", "That didn't save. Try again.", false); }
    return;
  }
  const bo = t.closest("[data-badge-opt]");
  if (bo && role === "owner") { pickBadge(bo.dataset.badgeOpt); return; }
  const th = t.closest("[data-theme-opt]");
  if (th) {
    const v = applyTheme(th.dataset.themeOpt);
    panel.querySelectorAll("[data-theme-opt]").forEach((b) => b.setAttribute("aria-checked", String(b === th)));
    try { profile = await saveProfile(member.id, { theme: v }); say("theme-msg", "Saved to your account."); }
    catch (err) { say("theme-msg", "Saved on this device. It couldn't be saved to your account right now.", false); }
    return;
  }
  const ex = t.closest("[data-export]");
  if (ex) {
    busy(ex, true, "Preparing…");
    try {
      const items = await allSessions((n) => say("dl-msg", `Collecting… ${n} sessions`));
      const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const d = (v) => { const x = v ? new Date(v) : null; return x && !isNaN(x) ? x : null; };
      const rows = [["Date", "Start", "End", "Minutes", "Category", "Title", "How it was tracked"]].concat(items.map((it) => {
        const s = d(it.startedAt), en = d(it.endedAt);
        const pad = (n) => String(n).padStart(2, "0"), day = (x) => x ? `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` : "", tm = (x) => x ? `${pad(x.getHours())}:${pad(x.getMinutes())}` : "";
        const how = { timer: "Timer", quick: "Quick log", manual: "Typed in", desktop: "Windows app" }[it.source] || it.source || "";
        const cat = { gaming: "Gaming", study: "Studies", focus: "Focus", series: "Series", youtube: "YouTube" }[it.category] || it.category || "";
        return [day(s), tm(s), it.running ? "running" : tm(en), it.minutes ?? "", cat, it.title, how];
      }));
      const csv = String.fromCharCode(0xFEFF) + rows.map((r) => r.map(q).join(",")).join("\r\n");
      const a = document.createElement("a"), now = new Date();
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      a.download = `hourmark-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      say("dl-msg", items.length ? `Downloaded ${items.length} session${items.length === 1 ? "" : "s"}.` : "You haven't tracked anything yet, so the file is empty.");
    } catch (err) { say("dl-msg", "That didn't work. Check your connection and try again.", false); }
    finally { busy(ex, false); }
    return;
  }
  if (t.closest("[data-wipe]")) {
    confirmDelete("Delete all tracked time?", "Every session in your account will be removed, on the website and in the Windows app. Your account stays.", "Delete all tracked time", async () => {
      const items = await allSessions();
      await removeAll("TrackedSessions", items, (n) => { $("#confirm-go").textContent = `Deleting… ${n} of ${items.length}`; });
      say("wipe-msg", items.length ? `Deleted ${items.length} session${items.length === 1 ? "" : "s"}.` : "There was nothing to delete.");
    });
    return;
  }
  if (t.closest("[data-delete-account]")) {
    confirmDelete("Delete your account?", "Your account, profile and all your tracked hours will be deleted. You'll be signed out. This can't be undone.", "Delete my account", async () => {
      const items = await allSessions();
      await removeAll("TrackedSessions", items, (n) => { $("#confirm-go").textContent = `Deleting hours… ${n} of ${items.length}`; });
      const profs = await queryItems("MemberProfiles", { limit: 10 }).then((r) => r.items).catch(() => []);
      await removeAll("MemberProfiles", profs);
      await wixRequest("/members/v1/members/my", { method: "DELETE" });
      forgetProfile(); clearTokens();
      location.assign("/");
    });
  }
});
// seasons.js loads after this file; show its card once it's there.
window.addEventListener("DOMContentLoaded", () => { if (section === "appearance" && !document.querySelector("[data-season-toggle]")) draw("appearance", true); });
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-season-toggle]") || !window.hourmarkSeasons) return;
  const S = window.hourmarkSeasons, on = !S.visitorOn();
  S.setVisitorOn(on);
  draw("appearance", true);
  say("season-msg", on ? "Seasonal looks are on." : "Seasonal looks are off on this device.");
});
document.addEventListener("change", async (e) => {
  if (e.target.id !== "photo-in") return;
  const file = e.target.files && e.target.files[0]; if (!file) return;
  say("photo-msg", "Saving…");
  try {
    const data = await shrinkPhoto(file);
    $("#photo-preview").innerHTML = avatarHTML(nameOf(), data, "avatar set-photo");
    await setPhoto(data);
    say("photo-msg", "Photo saved.");
  } catch (err) { say("photo-msg", err.message && !/fetch|network/i.test(err.message) ? err.message : "That didn't save. Try again.", false); }
});
document.addEventListener("submit", async (e) => {
  if (e.target.id === "f-admin-code") {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]"), code = $("#admin-code").value.trim();
    if (!code) { say("code-msg", "Enter the code first.", false); return; }
    busy(btn, true, "Checking…");
    try {
      await api("POST", "/api/admin/redeem", { code });
      const i = await myInfo(true);
      role = i.role || "admin";
      if (!i.failed) { badge = i.badge; rememberBadge(member.id, role, badge); window.dispatchEvent(new CustomEvent("hourmark:badge", { detail: { role, badge } })); }
      drawWho(); drawAdminLink(); draw("account", true);
    } catch (err) { busy(btn, false); say("code-msg", err.message, false); }
    return;
  }
  if (e.target.id === "f-name") {
    e.preventDefault();
    const input = $("#name-in"), v = input.value.trim(), btn = e.target.querySelector("button[type=submit]");
    say("name-msg", ""); $("#name-err").textContent = "";
    if (!USERNAME.test(v)) { $("#name-err").textContent = "Use 3 to 20 letters, numbers, dots or underscores."; input.setAttribute("aria-invalid", "true"); input.focus(); return; }
    input.removeAttribute("aria-invalid");
    if (v === nameOf()) { say("name-msg", "That's already your username."); return; }
    busy(btn, true, "Saving…");
    try {
      await wixRequest(`/members/v1/members/${encodeURIComponent(member.id)}`, { method: "PATCH", body: { member: { profile: { nickname: v } } } });
      await refreshMember();
      say("name-msg", "Username saved.");
    } catch (err) { $("#name-err").textContent = apiMessage(err, "That didn't save. Check your connection and try again."); }
    finally { busy(btn, false); }
    return;
  }
  if (e.target.id === "f-pass") {
    e.preventDefault();
    const a = $("#pw-new").value, b = $("#pw-again").value, btn = e.target.querySelector("button[type=submit]");
    $("#pw-err").textContent = ""; say("pw-msg", "");
    if (a.length < 8) { $("#pw-err").textContent = "Use at least 8 characters."; $("#pw-new").focus(); return; }
    if (a !== b) { $("#pw-err").textContent = "The two passwords don't match."; $("#pw-again").focus(); return; }
    busy(btn, true, "Changing…");
    try {
      await wixRequest("/_api/iam/authentication/v2/change-password", { body: { newPassword: a } });
      e.target.reset(); say("pw-msg", "Password changed. Use the new one next time you sign in.");
    } catch (err) { $("#pw-err").textContent = apiMessage(err, "That didn't work. Check your connection and try again."); }
    finally { busy(btn, false); }
  }
});

subscribeMember(render);
render(getMemberState());
