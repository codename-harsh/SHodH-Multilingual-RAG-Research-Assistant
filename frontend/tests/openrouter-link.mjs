import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { startLink, completeLink } from "../lib/openrouter-link.ts";
import { authReturn } from "../lib/auth-return.ts";

const origin = "https://anvyrith.vercel.app";
function fixture() {
  const { url, cookie } = startLink(origin, "owner-a");
  const state = url.searchParams.get("state");
  const callback = new URL(url.searchParams.get("callback_url"));
  const params = new URLSearchParams({ code: "test-code", state });
  const saved = [],
    calls = [];
  let consumed = 0;
  const actions = {
    owner: async () => "owner-a",
    consume: () => consumed++,
    save: async (...row) => saved.push(row),
    send: async (path, options) => {
      calls.push([path, options]);
      return Response.json(
        path.endsWith("/keys")
          ? { key: "test-value" }
          : { data: { is_free_tier: true } },
      );
    },
  };
  return {
    url,
    cookie,
    callback,
    params,
    actions,
    saved,
    calls,
    consumed: () => consumed,
  };
}

test("OpenRouter uses a query-free callback and exchanges the original PKCE verifier once", async () => {
  const f = fixture();
  assert.equal(f.callback.href, origin + "/api/account/openrouter");
  assert.notEqual(f.cookie, fixture().cookie);
  assert.equal(await completeLink(f.params, f.cookie, f.actions), "connected");
  const [[exchange, post], [check, get]] = f.calls;
  assert.equal(exchange, "https://openrouter.ai/api/v1/auth/keys");
  assert.equal(check, "https://openrouter.ai/api/v1/key");
  assert.equal(post.method, "POST");
  const body = JSON.parse(post.body);
  assert.equal(body.code, "test-code");
  assert.equal(body.code_challenge_method, "S256");
  assert.equal(
    createHash("sha256").update(body.code_verifier).digest("base64url"),
    f.url.searchParams.get("code_challenge"),
  );
  assert.ok(!f.url.href.includes(body.code_verifier));
  assert.equal(get.headers.Authorization, "Bearer test-value");
  assert.equal(f.consumed(), 1);
  assert.deepEqual(f.saved, [["owner-a", "test-value"]]);
});

test("Cancelled, stale and cross-account callbacks never exchange a code or consume the active request", async () => {
  const f = fixture();
  for (const [query, cookie, reason] of [
    ["error=access_denied", f.cookie, "link-denied"],
    ["code=x", undefined, "link-expired"],
    ["code=x", f.cookie, "link-state"],
    [f.params + "&state=duplicate", f.cookie, "link-state"],
    [f.params + "&code=duplicate", f.cookie, "link-failed"],
    [f.params, fixture().cookie, "link-state"],
  ]) {
    assert.equal(
      await completeLink(new URLSearchParams(query), cookie, f.actions),
      reason,
    );
    assert.ok(authReturn(origin + "/chat?account=" + reason));
  }
  f.actions.owner = async () => "owner-b";
  assert.equal(
    await completeLink(f.params, f.cookie, f.actions),
    "link-session",
  );
  assert.equal(f.consumed(), 0);
  assert.equal(f.calls.length, 0);
  assert.equal(f.saved.length, 0);
});

test("Only the eligibility read retries after a transient provider error", async () => {
  const f = fixture();
  const send = f.actions.send;
  let checks = 0;
  f.actions.send = async (url, opts) =>
    url.endsWith("/key") && checks++ === 0
      ? new Response(null, { status: 503 })
      : send(url, opts);
  assert.equal(await completeLink(f.params, f.cookie, f.actions), "connected");
  assert.equal(checks, 2);
  assert.equal(f.calls.filter(([url]) => url.endsWith("/keys")).length, 1);
});

test("Failed exchanges, throttling, unknown tier and storage failure have separate safe outcomes", async () => {
  for (const [stage, result] of [
    ["exchange", "link-exchange"],
    ["quota", "link-quota"],
    ["missing", "link-check"],
    ["paid", "tier"],
    ["storage", "link-storage"],
  ]) {
    const f = fixture();
    const send = f.actions.send;
    f.actions.send = async (url, opts) => {
      if (stage === "exchange") return new Response(null, { status: 403 });
      if (url.endsWith("/key")) {
        if (stage === "quota") return new Response(null, { status: 429 });
        if (stage === "missing") return Response.json({ data: {} });
        if (stage === "paid")
          return Response.json({ data: { is_free_tier: false } });
      }
      return send(url, opts);
    };
    if (stage === "storage")
      f.actions.save = async () => {
        throw Error("private database message");
      };
    assert.equal(await completeLink(f.params, f.cookie, f.actions), result);
    assert.equal(f.saved.length, 0);
    assert.ok(authReturn(origin + "/chat?account=" + result));
  }
});
