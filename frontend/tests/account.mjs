import { test } from "node:test";
import assert from "node:assert/strict";
import { authConfig, hasSession } from "../lib/session.ts";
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
