// Sign in and create-account page on the Wix members layer. The username is saved as the member's profile nickname.
import { subscribeMember, getMemberState } from "/js/wix/member-store.js";
import { authenticate, checkboxToken, verifyCode, warmUp } from "/auth-captcha.js";
import { checkStaleSession } from "/stale-session.js";
import { wixRequest, mintTokens, setTokens } from "/js/wix/client.js";
import { WIX_CLIENT_ID } from "/js/wix/config.js";
const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const rt = params.get("returnTo") || "/tracker.html";
const safeReturn = rt.charAt(0) === "/" && rt.charAt(1) !== "/" ? rt : "/tracker.html";
const panels = { signin: $("#p-signin"), signup: $("#p-signup"), forgot: $("#p-forgot"), verify: $("#p-verify"), approval: $("#p-approval"), google: $("#p-google") };
const tabs = $("#tabs");
const USERNAME = /^[A-Za-z0-9._]{3,20}$/;
let pendingEmail = "";

function showOnly(name, focus) {
  Object.entries(panels).forEach(([k, el]) => { el.hidden = k !== name; });
  const isTab = name === "signin" || name === "signup";
  tabs.hidden = !isTab;
  if (isTab) {
    tabs.dataset.active = name;
    tabs.querySelectorAll("[role=tab]").forEach((t) => {
      const on = t.dataset.mode === name;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    const u = new URL(location.href);
    if (name === "signup") u.searchParams.set("mode", "signup"); else u.searchParams.delete("mode");
    history.replaceState(null, "", u);
    document.title = (name === "signup" ? "Create your account" : "Sign in") + " · Hourmark";
  }
  if (focus) { const first = panels[name].querySelector("input"); if (first) first.focus(); }
}
tabs.addEventListener("click", (e) => { const t = e.target.closest("[data-mode]"); if (t) showOnly(t.dataset.mode, true); });
tabs.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const next = tabs.dataset.active === "signin" ? "signup" : "signin";
  showOnly(next, false); tabs.querySelector(`[data-mode="${next}"]`).focus();
});
document.addEventListener("click", (e) => {
  const sw = e.target.closest("[data-switch]"); if (sw) { e.preventDefault(); showOnly(sw.dataset.switch, true); }
  const tg = e.target.closest("[data-toggle-pw]");
  if (tg) {
    const input = document.getElementById(tg.dataset.togglePw);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    tg.textContent = show ? "Hide" : "Show";
    tg.setAttribute("aria-pressed", show ? "true" : "false");
  }
});

function setFieldError(input, msg) {
  const el = document.getElementById(input.id + "-err");
  if (el) el.textContent = msg || "";
  if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  return !msg;
}
function checkField(input) {
  const v = input.value.trim();
  if (input.name === "username") {
    if (!v) return setFieldError(input, "Choose a username.");
    if (!USERNAME.test(v)) return setFieldError(input, "Use 3 to 20 letters, numbers, dots or underscores.");
  }
  if (input.type === "email" || input.name === "email") {
    if (!v) return setFieldError(input, "Enter your email address.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setFieldError(input, "Enter an email like name@example.com.");
  }
  if (input.name === "password") {
    if (!input.value) return setFieldError(input, "Enter your password.");
    if (input.dataset.min && input.value.length < +input.dataset.min) return setFieldError(input, `Use at least ${input.dataset.min} characters.`);
  }
  if (input.name === "code" && !/^\d{4,8}$/.test(v)) return setFieldError(input, "Enter the code from the email.");
  return setFieldError(input, "");
}
document.addEventListener("focusout", (e) => { if (e.target.matches(".panel .input") && e.target.value) checkField(e.target); });
document.addEventListener("input", (e) => { if (e.target.getAttribute("aria-invalid") === "true") checkField(e.target); });

function formError(form, msg) { form.querySelector(".form-err").textContent = msg || ""; }
function handle(result, form) {
  if (result.state === "SUCCESS") { location.assign(safeReturn); return; }
  if (result.state === "EMAIL_VERIFICATION_REQUIRED") { $("#verify-email").textContent = pendingEmail; showOnly("verify", true); return; }
  if (result.state === "OWNER_APPROVAL_REQUIRED") { showOnly("approval", false); return; }
  const { text, action } = friendlyError(result, form.id === "f-signup");
  formError(form, text);
  if (action) form.querySelector(".form-err").insertAdjacentHTML("beforeend", " " + action);
}
// Wix's own error messages are technical ("Identity not found"); say what happened in plain words.
const RESET = '<button type="button" class="textbtn" data-switch="forgot">Reset your password</button>';
function friendlyError(result, signup) {
  const code = result.errorCode || "", raw = result.error || "";
  if (code === "emailAlreadyExists") return { text: "There's already an account with this email.", action: '<button type="button" class="textbtn" data-switch="signin">Sign in instead</button>' };
  if (code === "captchaBlocked") return { text: "The security check couldn't load. If you use an ad or tracker blocker, allow this site, then try again." };
  if (code === "missingCaptchaToken" || code === "invalidCaptchaToken") return { text: "The security check didn't go through. Please try again." };
  if (signup) return { text: code === "invalidEmail" ? "That email address can't be used. Check it and try again." : "We couldn't create your account. Check your details and try again." };
  if (code === "invalidPassword") return { text: "That password isn't right. Try again, or reset it.", action: RESET };
  if (code === "resetPassword") return { text: "For your security, please set a new password before signing in.", action: RESET };
  if (/identity not found|not found|no member|does not exist/i.test(raw)) return { text: "There's no account with that email. Check it for typos, or create an account.", action: '<button type="button" class="textbtn" data-switch="signup">Create an account</button>' };
  if (/block|suspend/i.test(raw)) return { text: "This account can't sign in right now. Email hourmarksupport@gmail.com for help." };
  return { text: "We couldn't sign you in. Check your email and password and try again.", action: RESET };
}
function bind(form, action) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    formError(form, "");
    const inputs = [...form.querySelectorAll(".input")];
    const bad = inputs.filter((i) => !checkField(i));
    if (bad.length) { bad[0].focus(); return; }
    const btn = form.querySelector("button[type=submit]");
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = btn.dataset.busy || "One moment…";
    try { handle(await action(form.elements), form); }
    catch (err) { formError(form, "We couldn't reach the sign-in service. Check your connection and try again."); }
    finally { btn.disabled = false; btn.textContent = label; }
  });
}
// When Wix asks for a visible check, show the checkbox above the button and continue once it's ticked.
function askCheckbox(form) {
  return () => {
    let slot = form.querySelector(".captcha-slot");
    if (!slot) {
      slot = document.createElement("div");
      slot.className = "captcha-slot";
      form.querySelector("button[type=submit]").before(slot);
    }
    formError(form, "");
    const note = document.createElement("p");
    note.className = "help";
    note.textContent = "One more step: tick the box to confirm you're a person.";
    const btn = form.querySelector("button[type=submit]");
    btn.textContent = "Waiting for the check…";
    slot.before(note);
    return checkboxToken(slot).then((t) => { btn.textContent = btn.dataset.busy || "One moment…"; return t; })
      .finally(() => { setTimeout(() => { slot.remove(); note.remove(); }, 0); });
  };
}
bind($("#f-signin"), (f) => {
  pendingEmail = f.email.value.trim();
  return authenticate("login", { email: pendingEmail, password: f.password.value }, askCheckbox($("#f-signin")));
});
bind($("#f-signup"), (f) => {
  pendingEmail = f.email.value.trim();
  return authenticate("register", { email: pendingEmail, password: f.password.value, profile: { nickname: f.username.value.trim() } }, askCheckbox($("#f-signup")));
});
bind($("#f-verify"), (f) => verifyCode(f.code.value.trim()));
// Forgot password: Wix emails a link to its own reset page, which then returns here. The answer is
// the same whether or not the email has an account, so the form can't be used to look people up.
$("#f-forgot").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target, input = form.email;
  formError(form, "");
  if (!checkField(input)) { input.focus(); return; }
  const btn = form.querySelector("button[type=submit]"), label = btn.textContent;
  btn.disabled = true; btn.textContent = btn.dataset.busy;
  try {
    await wixRequest("/_api/iam/recovery/v1/send-email", { body: { email: input.value.trim(), language: "en", redirect: { url: location.origin + "/login.html", clientId: WIX_CLIENT_ID } } });
  } catch (err) {
    if (!(err && err.status >= 400 && err.status < 500)) { formError(form, "We couldn't send the email. Check your connection and try again."); btn.disabled = false; btn.textContent = label; return; }
  }
  btn.disabled = false; btn.textContent = label;
  $("#fp-to").textContent = input.value.trim();
  form.hidden = true; $("#fp-sent").hidden = false;
});
document.addEventListener("click", (e) => { if (e.target.closest('[data-switch="forgot"]')) { $("#f-forgot").hidden = false; $("#fp-sent").hidden = true; const em = $("#si-email").value.trim(); if (em) $("#fp-email").value = em; } });

// ---------- Continue with Google ----------
// Wix runs the Google sign-in: Hourmark asks Wix for a one-time sign-in link aimed straight at Google, the
// person signs in on Google's own page, and Wix sends them back here with a code that becomes their sign-in.
// New people get an account the same way. No Google key or password ever passes through Hourmark.
// In the Hourmark app, Google refuses sign-in inside the app's own window, so the app opens the person's
// browser for it instead (?google=1&app=<port>&n=<one-time code>) and the finished sign-in goes straight
// back to the app on this computer, not to this browser.
const GOOGLE = "0e6a50f5-b523-4e29-990d-f37fa2ffdd69"; // Wix's connection ID for Google
const BACK = location.origin + "/login.html";
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rand = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
function googleNote(title, text, retry) {
  showOnly("google", false);
  $("#g-title").textContent = title; $("#g-text").textContent = text; $("#g-actions").hidden = !retry;
  document.title = title + " · Hourmark";
}
async function startGoogle(app) {
  if (params.get("from") === "app" && !app) {
    // inside the app's sign-in window: the app takes it from here and opens the browser
    googleNote("Continue in your browser", "Your browser opens Google's sign-in. When you're done there, Hourmark signs you in by itself.", false);
    setTimeout(() => { location.href = "/login.html?app-google=1"; }, 50);
    return;
  }
  googleNote("Opening Google…", "One moment.", false);
  try {
    const verifier = rand(48), state = rand(16);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    sessionStorage.setItem("hm-google", JSON.stringify({ verifier, state, back: safeReturn, app: app || null }));
    const r = await wixRequest("/_api/redirects-api/v1/redirect-session", { body: { auth: { authRequest: {
      redirectUri: BACK, clientId: WIX_CLIENT_ID, codeChallenge: challenge, codeChallengeMethod: "S256",
      responseMode: "fragment", responseType: "code", scope: "offline_access", state, idp: GOOGLE } } } });
    const url = r && r.redirectSession && r.redirectSession.fullUrl;
    if (!url) throw new Error("no link");
    location.assign(url);
  } catch (e) {
    googleNote("Google sign-in didn't start", "Check your connection and try again, or sign in with your email.", true);
  }
}
// Back from Google: the code arrives in the part of the address after #, which never reaches any server.
async function finishGoogle() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has("code") && !h.has("error")) return false;
  history.replaceState(null, "", location.pathname + location.search); // the code is used once; don't leave it in the address bar
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem("hm-google") || "null"); } catch (e) {}
  sessionStorage.removeItem("hm-google");
  if (!saved || saved.state !== h.get("state")) { googleNote("That sign-in didn't finish", "Please try again. If it keeps happening, sign in with your email.", true); return true; }
  if (h.has("error")) { googleNote("Google sign-in was cancelled", "Nothing was changed. Try again, or sign in with your email.", true); return true; }
  googleNote("Signing you in with Google", "One moment…", false);
  try {
    const tokens = await mintTokens({ grantType: "authorization_code", redirectUri: BACK, code: h.get("code"), codeVerifier: saved.verifier }, "member");
    if (!tokens.refreshToken) throw new Error("no sign-in");
    if (saved.app) {
      googleNote("Signed in", "Hourmark is signing you in now. You can close this tab.", false);
      location.replace(`http://127.0.0.1:${saved.app.port}/hourmark-signin?n=${encodeURIComponent(saved.app.n)}#${encodeURIComponent(JSON.stringify(tokens))}`);
      return true;
    }
    setTokens(tokens);
    location.replace(saved.back || "/tracker.html");
  } catch (e) {
    googleNote("Google sign-in didn't finish", "Please try again, or sign in with your email.", true);
  }
  return true;
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-google]")) { e.preventDefault(); startGoogle(null); } });
window.addEventListener("hashchange", () => { if (/[#&](code|error)=/.test(location.hash)) finishGoogle(); }); // back on this very page without a reload
const appPort = Number(params.get("app")), appNonce = params.get("n") || "";
const fromApp = params.get("google") === "1" && appPort >= 1024 && appPort <= 65535 && /^[A-Za-z0-9_-]{16,80}$/.test(appNonce);
const googleBusy = /[#&](code|error)=/.test(location.hash) || fromApp;
if (googleBusy) { if (!/[#&](code|error)=/.test(location.hash)) startGoogle({ port: appPort, n: appNonce }); else finishGoogle(); }
else showOnly(params.get("mode") === "signup" ? "signup" : "signin", false);
// Creating an account needs Google's security check; load it as soon as the sign-up form is in view.
let warmed = false;
const warm = () => { if (!warmed) { warmed = true; warmUp(); } };
if (params.get("mode") === "signup") warm();
document.addEventListener("click", (e) => {
  if (!e.target.closest('[data-mode="signup"], [data-switch="signup"]')) return;
  warm();
  // Coming from "There's no account with that email": carry the email over.
  const em = $("#si-email").value.trim(); if (em && !$("#su-email").value) $("#su-email").value = em;
});
document.addEventListener("focusin", (e) => { if (e.target.closest && e.target.closest("#f-signup")) warm(); });
const goIfMember = (s) => { checkStaleSession(s); if (!googleBusy && !s.loading && s.loggedIn && s.member) location.replace(safeReturn); };
subscribeMember(goIfMember);
goIfMember(getMemberState());