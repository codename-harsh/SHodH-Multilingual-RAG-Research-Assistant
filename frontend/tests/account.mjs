import { test } from "node:test";
import assert from "node:assert/strict";
import { authConfig, hasSession } from "../lib/session.ts";
import { authReturn, googleFailure } from "../lib/auth-return.ts";
const config = {
  ANVYRITH_ORIGIN: "https://anvyrith.vercel.app",
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SECRET_KEY: "private-test",
  SUPABASE_PUBLISHABLE_KEY: "public-test",
  STUDIO_ENCRYPTION_KEY: "f".repeat(64),
};
test("Vercel integration and manually provisioned Supabase both enable accounts", () => {
  assert.ok(authConfig(config).configured);
  assert.ok(
    authConfig({
      ...config,
      SUPABASE_SECRET_KEY: undefined,
      SUPABASE_SERVICE_ROLE_KEY: "private-test",
    }).configured,
  );
  for (const k of Object.keys(config))
    assert.equal(authConfig({ ...config, [k]: undefined }).configured, false);
});
test("Only canonical HTTPS callbacks and separate server credentials enable login", () => {
  for (const url of [
    "http://example.org",
    "https://",
    "https://example.org/return",
    "https://example.org?next=x",
    "https://example.org/",
  ])
    assert.equal(
      authConfig({ ...config, ANVYRITH_ORIGIN: url }).configured,
      false,
    );
  assert.equal(
    authConfig({
      ...config,
      SUPABASE_SECRET_KEY: config.SUPABASE_PUBLISHABLE_KEY,
    }).configured,
    false,
  );
});
test("Refresh account sessions including chunked cookies, never PKCE-only sign-ins", () => {
  for (const name of ["av-auth", "av-auth.0", "av-auth.13"])
    assert.equal(hasSession([{ name }]), true);
  for (const name of ["av-auth-code-verifier", "av-link", "av-auth.0.suffix"])
    assert.equal(hasSession([{ name }]), false);
});

test("Expired Google requests on the home page offer one clean retry", () => {
  const result = authReturn(
    config.ANVYRITH_ORIGIN +
      "/?error=invalid_request&error_code=bad_oauth_state&error_description=OAuth+state+has+expired",
  );
  assert.match(result.message, /Google sign-in request expired/);
  assert.equal(result.href, config.ANVYRITH_ORIGIN + "/");
  assert.equal(authReturn(result.href), null);
});

test("Provider errors use local copy and preserve unrelated navigation", () => {
  const page = config.ANVYRITH_ORIGIN + "/chat?doc=100";
  const result = authReturn(
    page + "#error=access_denied&error_description=untrusted",
  );
  assert.match(result.message, /cancelled/);
  assert.doesNotMatch(result.message, /untrusted/);
  assert.equal(result.href, page);
  assert.equal(
    googleFailure(new URLSearchParams("error_code=bad_oauth_state")),
    "expired",
  );
  assert.equal(authReturn(page + "&account=constructor"), null);
  assert.equal(authReturn(page + "#tools"), null);
});

test("OpenRouter retries stay distinct from Google sign-in", () => {
  const page = config.ANVYRITH_ORIGIN + "/chat";
  for (const reason of ["link-expired", "link-failed", "tier"]) {
    const notice = authReturn(page + "?account=" + reason);
    assert.match(notice.message, /OpenRouter/);
    assert.equal(notice.href, page);
  }
});
