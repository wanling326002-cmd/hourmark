// The shared /api door (src/lib/api-route.js) used by both the Wix and the Cloudflare builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler, keyedWixFetch, json } from "../src/lib/api-route.js";

const req = (method, path, body, headers = {}) => ({ request: new Request("https://x.test" + path, { method, headers, body }), url: new URL("https://x.test" + path) });

test("a Wix API key goes on every call to Wix, with the site id", async () => {
  const seen = [];
  const f = keyedWixFetch("KEY", "SITE", async (u, init) => { seen.push([u, Object.fromEntries(new Headers(init.headers))]); return new Response("{}"); });
  await f("https://www.wixapis.com/wix-data/v2/items/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(seen[0][1].authorization, "KEY");
  assert.equal(seen[0][1]["wix-site-id"], "SITE");
  assert.equal(seen[0][1]["content-type"], "application/json", "keeps the request's own headers");
});

test("no key or no site id: no Wix access at all", () => {
  assert.equal(keyedWixFetch("", "SITE"), null);
  assert.equal(keyedWixFetch("KEY", ""), null);
  assert.equal(keyedWixFetch(undefined, undefined), null);
});

test("without Wix access the server says it isn't set up (503), and never calls Wix", async () => {
  const h = makeHandler(() => null);
  const r = await h(req("GET", "/api/role"));
  assert.equal(r.status, 503);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("bad and oversized bodies are refused before anything else", async () => {
  const h = makeHandler(() => { throw new Error("should not be reached"); });
  assert.equal((await h(req("POST", "/api/x", "{nope"))).status, 400);
  assert.equal((await h(req("POST", "/api/x", "x".repeat(10_001)))).status, 413);
});

test("signed-out role check works through the handler", async () => {
  const calls = [];
  const h = makeHandler(() => async (u) => { calls.push(u); return new Response(JSON.stringify({}), { status: 200 }); });
  const r = await h(req("GET", "/api/role"));
  assert.ok([200, 401].includes(r.status), "answers: " + r.status);
  assert.equal(r.headers.get("content-type"), "application/json; charset=utf-8");
});

test("json() marks caching as asked", () => {
  assert.equal(json(200, {}, false).headers.get("cache-control"), "public, max-age=60");
  assert.equal(json(200, {}, true).headers.get("cache-control"), "no-store");
});

import { clientCredentialsWixFetch } from "../src/lib/api-route.js";

test("client credentials: one token, reused, renewed before it runs out", async () => {
  let t = 1_000_000, tokens = 0;
  const calls = [];
  const base = async (u, init) => {
    if (u === "https://www.wixapis.com/oauth2/token") {
      const b = JSON.parse(init.body);
      assert.deepEqual(b, { grant_type: "client_credentials", client_id: "CID", client_secret: "SECRET" });
      tokens++;
      return new Response(JSON.stringify({ access_token: "TOKEN" + tokens, token_type: "Bearer", expires_in: 14400 }), { status: 200 });
    }
    calls.push([u, new Headers(init.headers).get("authorization"), new Headers(init.headers).get("content-type")]);
    return new Response("{}");
  };
  const f = clientCredentialsWixFetch("CID", "SECRET", base, () => t);
  await Promise.all([f("https://www.wixapis.com/a", { headers: { "Content-Type": "application/json" } }), f("https://www.wixapis.com/b")]);
  assert.equal(tokens, 1, "parallel calls share one token request");
  assert.deepEqual(calls[0], ["https://www.wixapis.com/a", "TOKEN1", "application/json"]);
  t += 3.8 * 3600e3; await f("https://www.wixapis.com/c"); assert.equal(tokens, 1, "still valid after 3.8 hours");
  t += 0.15 * 3600e3; await f("https://www.wixapis.com/d"); assert.equal(tokens, 2, "renewed in the last minutes before 4 hours");
  assert.equal(calls.at(-1)[1], "TOKEN2");
});

test("client credentials: a refused token is an error, and the next call tries again", async () => {
  let fail = true;
  const base = async (u) => u.endsWith("/oauth2/token")
    ? (fail ? new Response("{}", { status: 401 }) : new Response(JSON.stringify({ access_token: "OK", expires_in: 14400 })))
    : new Response("{}");
  const f = clientCredentialsWixFetch("CID2", "SECRET2", base);
  await assert.rejects(f("https://www.wixapis.com/x"), /access token \(401\)/);
  fail = false;
  const r = await f("https://www.wixapis.com/x");
  assert.equal(r.status, 200);
});

test("client credentials: nothing set, nothing used", () => {
  assert.equal(clientCredentialsWixFetch("", "S"), null);
  assert.equal(clientCredentialsWixFetch("C", ""), null);
});
