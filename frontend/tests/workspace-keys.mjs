import test from "node:test";
import assert from "node:assert/strict";
import { readPreference } from "../lib/workspace-keys.ts";

test("existing browser preferences migrate once and stay scoped to the same endpoint", () => {
  const values = new Map([
    ["shodh-theme", "dark"],
    ["shodh:key:https://one.example", "test-only"],
  ]);
  const storage = {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
  assert.equal(readPreference(storage, "anvyrith-theme"), "dark");
  assert.equal(storage.getItem("shodh-theme"), null);
  assert.equal(
    readPreference(storage, "anvyrith:key:https://two.example"),
    null,
  );
  assert.equal(
    readPreference(storage, "anvyrith:key:https://one.example"),
    "test-only",
  );
  storage.removeItem("anvyrith:key:https://one.example");
  assert.equal(
    readPreference(storage, "anvyrith:key:https://one.example"),
    null,
  );
  storage.setItem("anvyrith-theme", "light");
  assert.equal(readPreference(storage, "anvyrith-theme"), "light");
});
