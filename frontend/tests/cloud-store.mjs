import assert from "node:assert/strict";
import test from "node:test";
import { del, get, scope, set, update } from "../lib/store.ts";

function setup(t, send) {
  scope("first");
  t.mock.method(globalThis, "fetch", send);
  t.after(() => scope(""));
}

test("rapid cloud edits preserve the last snapshot and reads wait for it", async (t) => {
  const first = Promise.withResolvers();
  const writes = [];
  const started = Promise.withResolvers();
  setup(t, async (_, { method, body }) => {
    if (method === "GET") return Response.json(writes.at(-1));
    writes.push(JSON.parse(body));
    if (writes.length === 1) {
      started.resolve();
      await first.promise;
    }
    return Response.json(true);
  });
  const k = "anvyrith:notes";
  const initial = set(k, "A");
  await started.promise;
  const edits = Array.from("lona check", (_, i) =>
    set(k, "Alona check".slice(0, i + 2)),
  );
  const read = get(k);
  first.resolve();
  await Promise.all([initial, ...edits]);
  assert.equal(await read, "Alona check");
  assert.deepEqual(writes, ["A", "Alona check"]);
});

test("deletion and read-modify-write stay ordered between snapshots", async (t) => {
  const operations = [];
  setup(t, async (_, { method, body }) => {
    operations.push(body || method);
    return Response.json(2);
  });
  const k = "editor:draft";
  await Promise.all([
    set(k, 1),
    del(k),
    set(k, 2),
    update(k, (n) => n + 1),
    set(k, 4),
  ]);
  assert.deepEqual(operations, ["1", "DELETE", "2", "GET", "3", "4"]);
});

test("failed saves reject all batched callers and a retry succeeds", async (t) => {
  let attempts = 0;
  setup(
    t,
    async () => new Response(null, { status: ++attempts === 1 ? 503 : 200 }),
  );
  const k = "anvyrith:notes";
  await Promise.all([
    assert.rejects(set(k, "abc")),
    assert.rejects(set(k, "abcd")),
  ]);
  await set(k, "abcd");
  assert.equal(attempts, 2);
});

test("pending writes cannot be sent to a different workspace", async (t) => {
  const writes = [];
  setup(t, async (_, { headers, body }) => {
    writes.push([headers["x-workspace"], JSON.parse(body)]);
    return Response.json(true);
  });
  const old = set("prefs", 1);
  scope("second");
  await assert.rejects(old, /Workspace changed/);
  await set("prefs", 2);
  assert.deepEqual(writes, [["second", 2]]);
});
