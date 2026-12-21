// Talks to Hourmark's server (/api/...). Sends the signed-in member's token with every request; the
// server checks it with Wix and decides what the person may do. Nothing here grants any access.
import { accessToken } from "/js/wix/client.js";

export async function api(method, path, body) {
  let token = "";
  try { token = await accessToken(); } catch (e) { /* signed out or offline: the server answers as for a visitor */ }
  let url = path;
  const init = { method, headers: { Authorization: token || "" } };
  if (method === "GET" && body) url += "?" + new URLSearchParams(body).toString();
  else if (body !== undefined && method !== "GET") { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
  // A read that hits a brief hiccup (the connection blinks, or the server answers with a 5xx) is tried once
  // more before anything says it failed. Changes are never repeated automatically.
  let res;
  for (let attempt = 0; ; attempt++) {
    try { res = await fetch(url, init); }
    catch (e) {
      if (method === "GET" && attempt === 0) { await new Promise((r) => setTimeout(r, 400)); continue; }
      throw Object.assign(new Error("Couldn't reach Hourmark. Check your connection and try again."), { status: 0 });
    }
    if (method === "GET" && attempt === 0 && res.status >= 500) { await new Promise((r) => setTimeout(r, 400)); continue; }
    break;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Try again."), { status: res.status });
  return data;
}

let infoPromise = null;
/** { role, badge } for the signed-in person (role null when signed out). Asked once per page. */
export function myInfo(refresh) {
  if (!infoPromise || refresh) infoPromise = api("GET", "/api/role").then((r) => ({ role: r.role || null, badge: r.badges || r.badge || null, plate: r.plate || null, plateText: r.plateText || null, premium: !!r.premium })).catch(() => ({ role: null, badge: null, failed: true }));
  return infoPromise;
}
/** "owner", "admin", "member" or null (signed out). Asked once per page. */
export function myRole(refresh) { return myInfo(refresh).then((i) => i.role); }
