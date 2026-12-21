// Clears a sign-in that no longer has an account behind it (for example, the account was deleted in
// the Wix dashboard while this browser was still signed in). Without this, the page keeps acting
// signed in but can't load the profile or the tracker.
import { refreshMember } from "/js/wix/member-store.js";
import { wixRequest, WixApiError, clearTokens } from "/js/wix/client.js";

let checking = null;

/** Call with the member state. When it says "signed in" but has no profile, ask Wix directly. */
export function checkStaleSession(s) {
  if (checking || !s || s.loading || !s.loggedIn || s.member) return checking;
  checking = (async () => {
    try {
      await wixRequest("/members/v1/members/my", { method: "GET", query: { fieldsets: "FULL" } });
      await refreshMember(); // the account is fine; the first read just failed, so read it again
    } catch (e) {
      // Wix refused: the account is gone or the sign-in is no longer valid. Sign this browser out.
      if (e instanceof WixApiError && e.status >= 400 && e.status < 500) {
        clearTokens();
        await refreshMember();
      }
      // Anything else (offline, Wix briefly down) leaves the sign-in alone.
    }
  })();
  return checking;
}