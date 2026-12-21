// Sign-in and sign-up with Wix reCAPTCHA. Same calls as /js/wix/auth.js, plus the captcha token
// Wix asks for; the member-token exchange is the shipped one (memberTokensForSession).
// docs: https://dev.wix.com/docs/go-headless/authentication/members/custom-login-page/re-captcha/add-re-captcha-to-a-custom-login-page-rest.md
import { WixApiError, setTokens, wixRequest } from "/js/wix/client.js";
import { memberTokensForSession } from "/js/wix/auth.js";
import { NO_SESSION_ERROR, authOutcome, failure, loginErrorCode, registerErrorCode, toLoginResult } from "/js/wix/auth-core.js";

const INVISIBLE_KEY = "6LdoPaUfAAAAAJphvHoUoOob7mx0KDlXyXlgrx5v";
const VISIBLE_KEY = "6Ld0J8IcAAAAANyrnxzrRlX1xrrdXsOmsepUYosy";
let pendingStateToken = null;
let scriptReady = null;
let invisible = null;

function loadRecaptcha() {
  if (window.grecaptcha && window.grecaptcha.enterprise && window.grecaptcha.enterprise.render) return Promise.resolve();
  if (scriptReady) return scriptReady;
  scriptReady = new Promise((resolve, reject) => {
    window.__hourmarkRecaptchaReady = () => resolve();
    const s = document.createElement("script");
    s.src = "https://www.google.com/recaptcha/enterprise.js?render=explicit&onload=__hourmarkRecaptchaReady";
    s.async = true;
    s.onerror = () => { scriptReady = null; reject(new Error("The security check didn't load.")); };
    document.head.appendChild(s);
  });
  return scriptReady;
}

/** A token from the invisible check (most people never see a challenge). Null when it can't run. */
async function invisibleToken() {
  try {
    await loadRecaptcha();
    const g = window.grecaptcha.enterprise;
    return await new Promise((resolve) => {
      const done = (t) => { clearTimeout(timer); resolve(t || null); };
      const timer = setTimeout(() => done(null), 20000);
      if (!invisible) {
        const holder = document.createElement("div");
        document.body.appendChild(holder);
        invisible = { resolve: done };
        invisible.id = g.render(holder, {
          sitekey: INVISIBLE_KEY, size: "invisible", badge: "bottomleft",
          callback: (t) => invisible.resolve(t),
          "error-callback": () => invisible.resolve(null),
          "expired-callback": () => invisible.resolve(null)
        });
      } else {
        invisible.resolve = done;
        g.reset(invisible.id);
      }
      g.execute(invisible.id);
    });
  } catch (e) {
    return null;
  }
}

/** Shows the "I'm not a robot" checkbox in `slot` and resolves with its token once it's ticked. */
export async function checkboxToken(slot) {
  await loadRecaptcha();
  const g = window.grecaptcha.enterprise;
  slot.innerHTML = "";
  const box = document.createElement("div");
  slot.appendChild(box);
  return new Promise((resolve) => {
    g.render(box, { sitekey: VISIBLE_KEY, callback: (t) => resolve(t), "expired-callback": () => {} });
  });
}

const message = (e) => (e instanceof Error ? e.message : String(e));
const isCaptchaFailure = (r) => r && r.state === "FAILURE" &&
  (r.errorCode === "missingCaptchaToken" || r.errorCode === "invalidCaptchaToken" || /captcha/i.test(r.error || ""));

async function finish(raw) {
  const outcome = authOutcome(raw);
  if (outcome.state === "SUCCESS") {
    pendingStateToken = null;
    if (!outcome.sessionToken) return failure(NO_SESSION_ERROR);
    setTokens(await memberTokensForSession(outcome.sessionToken));
    return { state: "SUCCESS" };
  }
  if (outcome.stateToken) pendingStateToken = outcome.stateToken;
  return toLoginResult(outcome);
}

async function attempt(kind, args, captcha) {
  const path = kind === "register" ? "/_api/iam/authentication/v2/register" : "/_api/iam/authentication/v2/login";
  const body = { loginId: { email: args.email }, password: args.password };
  if (kind === "register" && args.profile) body.profile = args.profile;
  if (captcha) body.captcha_tokens = [captcha];
  let raw;
  try {
    raw = await wixRequest(path, { body });
  } catch (e) {
    const code = e instanceof WixApiError ? (kind === "register" ? registerErrorCode(e.code, e.details) : loginErrorCode(e.code)) : undefined;
    return failure(message(e), code);
  }
  return finish(raw);
}

/**
 * kind: "login" or "register". args: { email, password, profile? }.
 * askCheckbox(): called only if Wix still wants a visible check; must resolve with checkboxToken(slot).
 */
export async function authenticate(kind, args, askCheckbox) {
  // Signing in normally needs no security check, so try straight away and only run reCAPTCHA if
  // Wix asks for it. Creating an account always needs it, so that starts with the invisible check.
  let result = null;
  if (kind === "login") {
    result = await attempt(kind, args, null);
    if (!isCaptchaFailure(result)) return result;
  }
  const quiet = await invisibleToken();
  result = await attempt(kind, args, quiet ? { InvisibleRecaptcha: quiet } : null);
  if (isCaptchaFailure(result) && askCheckbox) {
    let token;
    try { token = await askCheckbox(); }
    catch (e) { return failure("The security check couldn't load.", "captchaBlocked"); }
    result = await attempt(kind, args, { Recaptcha: token });
  }
  return result;
}

/** Loads reCAPTCHA ahead of time (the sign-up form), so creating an account doesn't wait for it. */
export function warmUp() { loadRecaptcha().catch(() => {}); }

export async function verifyCode(code) {
  if (!pendingStateToken) return failure("No sign-in is waiting for a verification code. Start again.");
  let raw;
  try {
    raw = await wixRequest("/_api/iam/verification/v1/auth/verify", { body: { code, stateToken: pendingStateToken } });
  } catch (e) {
    return failure(message(e));
  }
  return finish(raw);
}