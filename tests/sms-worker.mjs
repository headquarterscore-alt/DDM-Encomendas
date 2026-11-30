import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import test, { afterEach } from "node:test";
import worker, { handleRequest } from "../worker/sms.mjs";

// Workers exposes this method on SubtleCrypto. Use the equivalent Node primitive locally.
globalThis.crypto.subtle.timingSafeEqual ??= timingSafeEqual;
const env = {
  DDM_SMS_HOST: "shop.example",
  DDM_SMS_TOKEN: "test-only-android",
  SUPABASE_SERVICE_ROLE_KEY: "test-only-legacy",
  ASSETS: { fetch: req => new Response("asset:" + new URL(req.url).pathname) }
};
const endpoint = "https://shop.example/api/sms";
const headers = { Authorization: "Bearer " + env.DDM_SMS_TOKEN, "Content-Type": "application/json" };
const sms = { id: "sms-42", from: "+351900000000", text: "4 robalos\npara amanhã", received_at: "2026-07-01T10:53:03+01:00" };
function request(payload = sms, options = {}) {
  return new Request(endpoint, { method: "POST", headers, body: JSON.stringify(payload), ...options });
}
let unexpectedCalls = 0;
function noForward() {
  unexpectedCalls++;
  return Response.json({ received: true });
}
afterEach(() => {
  const count = unexpectedCalls;
  unexpectedCalls = 0;
  assert.equal(count, 0, "Unexpected RPC call");
});

test("the two retries use the exact same RPC arguments, exposing no restaurant details", async () => {
  const calls = [];
  const forward = async (url, options) => {
    assert.equal(url, "https://c--1d4e2f3e-c086-4293-8fd9-9ee55c295b01-prod.lovable.cloud/rest/v1/rpc/receive_shop_sms");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.apikey, env.SUPABASE_SERVICE_ROLE_KEY);
    assert.equal(options.headers.Authorization, "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY);
    calls.push(JSON.parse(options.body));
    return Response.json({ received: true, private: "ignored" });
  };
  for (let i = 0; i < 2; i++) {
    const res = await handleRequest(request(), env, forward);
    assert.equal(res.status, 204);
    assert.equal(await res.text(), "");
    assert.equal(res.headers.get("Cache-Control"), "no-store");
  }
  assert.deepEqual(calls[0], { p_message_id: sms.id, p_sender: sms.from, p_text: sms.text, p_received_at: "2026-07-01T09:53:03.000Z" });
  assert.deepEqual(calls[0], calls[1]);
});

test("the modern server key goes only in apikey", async () => {
  let apiHeaders;
  const res = await handleRequest(request(), { ...env, SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test" }, async (_, options) => {
    apiHeaders = options.headers;
    return Response.json({ received: true });
  });
  assert.equal(res.status, 204);
  assert.equal(apiHeaders.apikey, "sb_secret_test");
  assert.equal(apiHeaders.Authorization, undefined);
});

test("configuration check works without forwarding or reading any messages", async () => {
  for (const [host, config, status] of [
    [endpoint, env, 204],
    [endpoint, { ...env, DDM_SMS_TOKEN: "" }, 503],
    [endpoint, { ...env, SUPABASE_SERVICE_ROLE_KEY: "" }, 503],
    ["https://preview.shop.example/api/sms", env, 503]
  ]) {
    const response = await handleRequest(new Request(host, { method: "HEAD" }), config, noForward);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("X-DDM-SMS-Check"), "configuration");
    assert.equal(await response.text(), "");
  }
});

test("the endpoint fails closed when a secret or the configured production host is missing", async () => {
  for (const key of ["DDM_SMS_HOST", "DDM_SMS_TOKEN", "SUPABASE_SERVICE_ROLE_KEY"]) {
    assert.equal((await handleRequest(request(), { ...env, [key]: "" }, noForward)).status, 503);
  }
  const previewRequest = new Request("https://preview.shop.example/api/sms", request());
  assert.equal((await handleRequest(previewRequest, env, noForward)).status, 503);
  assert.equal((await handleRequest(new Request(endpoint), env, noForward)).headers.get("Allow"), "POST, HEAD");
  for (const method of ["GET", "PUT", "OPTIONS"]) {
    assert.equal((await handleRequest(new Request(endpoint, { method }), env, noForward)).status, 405);
  }
  const httpRequest = new Request(endpoint.replace("https:", "http:"), request());
  assert.equal((await handleRequest(httpRequest, env, noForward)).status, 400);
  assert.equal((await handleRequest(new Request(endpoint + "?token=foo", request()), env, noForward)).status, 400);
  for (const Authorization of ["", "Bearer test-only-wrong", "Basic test-only-android"]) {
    assert.equal((await handleRequest(request(sms, { headers: { ...headers, Authorization } }), env, noForward)).status, 401);
  }
});

test("assets, navigation and service worker still go to the same static binding", async () => {
  for (const path of ["/", "/service-worker.js", "/assets/icon.png", "/api/sms/other"]) {
    assert.equal(await (await worker.fetch(new Request("https://shop.example" + path), env)).text(), "asset:" + path);
  }
});

test("rejects invalid input before forwarding", async () => {
  assert.equal((await handleRequest(request(sms, { body: "{" }), env, noForward)).status, 400);
  assert.equal((await handleRequest(request(sms, { headers: { ...headers, "Content-Type": "text/plain" } }), env, noForward)).status, 415);
  const invalid = [
    null, [], {}, { ...sms, from: "912345678" }, { ...sms, from: "+0123456789" },
    { ...sms, id: "x".repeat(129) }, { ...sms, id: "👋" }, { ...sms, text: "  \n" },
    { ...sms, text: "\u0000" }, { ...sms, text: "\udbff" }, { ...sms, text: "🐟".repeat(4001) },
    { ...sms, received_at: "2026-01-01" }, { ...sms, received_at: "2026-02-30T12:00:00Z" }
  ];
  for (const value of invalid) {
    assert.equal((await handleRequest(request(value), env, noForward)).status, 400);
  }
  const res = await handleRequest(request({ ...sms, received_at: "2028-02-29T12:00:00Z", text: "🐟".repeat(4000) }), env, async () => Response.json({ received: true }));
  assert.equal(res.status, 204);
});

test("limits actual streamed bytes even when content-length is absent or understated", async () => {
  const oversized = " ".repeat(32 * 1024 + 1);
  for (const declared of [null, "32", String(oversized.length)]) {
    const reqHeaders = new Headers(headers);
    if (declared) reqHeaders.set("Content-Length", declared);
    assert.equal((await handleRequest(request(sms, { body: oversized, headers: reqHeaders }), env, noForward)).status, 413);
  }
  assert.equal((await handleRequest(request(sms, { body: Uint8Array.of(0xff) }), env, noForward)).status, 400);
});

test("retriable failures and unexpected redirects do not disclose upstream errors", async () => {
  for (const status of [301, 401, 429, 500]) {
    const res = await handleRequest(request(), env, async () => new Response("private upstream detail", { status }));
    assert.equal(res.status, 503);
    assert.equal(await res.text(), "");
  }
  const res = await handleRequest(request(), env, async () => { throw Error("test connection lost"); });
  assert.equal(res.status, 503);
  for (const response of [Response.json({ received: false }), new Response("RPC unavailable")]) {
    assert.equal((await handleRequest(request(), env, async () => response)).status, 503);
  }
});
