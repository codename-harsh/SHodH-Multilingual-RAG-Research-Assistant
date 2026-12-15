import test from "node:test";
import assert from "node:assert/strict";
import {
  access,
  eligible,
  shortlistModels,
  upstreamBusy,
  cooldown,
} from "../lib/routing.ts";
const m = {
  id: "org/research:free",
  pricing: { prompt: "0", completion: "0" },
  architecture: { input_modalities: ["text"], output_modalities: ["text"] },
  context_length: 32768,
};
test("no account or stale session can use guest quota via a personal request", () => {
  assert.equal(access("A", "guest", true, true), "blocked");
  assert.equal(access("A", "A", false, true), "blocked");
  assert.equal(access(null, "A", false, true), "blocked");
  assert.equal(access("B", "A", true, true), "blocked");
  assert.equal(access("A", "A", true, true), "personal");
  assert.equal(access(null, "guest", false, false), "blocked");
  assert.equal(access(null, "guest", false, true), "guest");
});
test("reject missing, ambiguous and paid prices including auxiliary charges", () => {
  for (const pricing of [
    {},
    { prompt: "0" },
    { ...m.pricing, image: "0.1" },
    { prompt: null, completion: "0" },
    { ...m.pricing, request: "" },
  ])
    assert.ok(!eligible({ ...m, pricing }, false, 100));
  assert.deepEqual(
    shortlistModels(
      [m, { ...m, id: "org/research" }],
      false,
      10,
      "chat",
      "abc",
      "org/research",
    ),
    [],
  );
});
test("vision and context eligibility", () => {
  assert.ok(eligible(m, false, 8192));
  assert.ok(!eligible(m, true, 8192));
  assert.ok(!eligible(m, false, 65536));
});
test("avoid tool-only models and distinguish upstream capacity from a shared limit", () => {
  assert.equal(
    eligible({ ...m, id: "scaledown/toolcall:free" }, false, 8192),
    false,
  );
  const upstream = {
    message: "This model is temporarily rate-limited upstream.",
  };
  assert.ok(upstreamBusy(upstream, new Headers()));
  for (const headers of [
    { "retry-after": "5" },
    { "x-ratelimit-remaining": "0" },
  ])
    assert.equal(upstreamBusy(upstream, new Headers(headers)), false);
  for (const message of [
    "Requests per day exceeded",
    "Rate limit exceeded",
    "Daily quota exceeded",
    "",
  ])
    assert.equal(upstreamBusy({ message }, new Headers()), false);
  assert.equal(cooldown("180", 4000), 184000);
  assert.equal(cooldown(new Date(184000).toUTCString(), 4000), 184000);
  assert.equal(cooldown(null, 4000), 64000);
});

import { intent, selectChapter, quizRows } from "../lib/intent.ts";
import { flashcard } from "../lib/research.ts";
test("natural instructions select the requested tools", () => {
  for (const [q, target] of [
    ["Give me a one-page revision sheet", "sheet"],
    ["Create flashcards from chapter three.", "cards"],
    ["Create a mind map of this PDF", "map"],
    ["Generate a presentation", "slides"],
    ["Explain this diagram in Hindi", "visual"],
    ["Compare these research papers.", "compare"],
    ["Create a quiz", "quiz"],
  ])
    assert.equal(intent(q), target);
});
test("chapter and quiz cards keep original evidence", () => {
  const rows = [
    "Chapter 1 Introduction",
    "Chapter 3 Glaciers in the mountains.",
    "Glacial flour makes lakes turquoise.",
    "Chapter 4 Afterword",
  ].map((text_snippet) => ({ text_snippet }));
  assert.deepEqual(selectChapter("chapter three", rows), rows.slice(1, 3));
  assert.deepEqual(selectChapter("chapter 6", rows), []);
  for (const row of quizRows(rows, flashcard))
    assert.equal(row.options.filter((o) => o === row.key).length, 1);
});

import { lines } from "../lib/stream.ts";
test("stream decoding preserves Hindi across split bytes, CRLF and final partial lines", async () => {
  const input = new TextEncoder().encode("data: झील\r\n\nlast");
  const body = new ReadableStream({
    start(c) {
      for (const b of input) c.enqueue(Uint8Array.of(b));
      c.close();
    },
  });
  const out = [];
  for await (const line of lines(body)) out.push(line);
  assert.deepEqual(out, ["data: झील", "last"]);
});
