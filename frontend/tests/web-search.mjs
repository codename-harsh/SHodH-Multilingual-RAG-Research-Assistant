import test from "node:test";
import assert from "node:assert/strict";
import {
  webIntent,
  suggestSearch,
  parseSearch,
  searchWeb,
  publicLink,
  community,
} from "../lib/web-search.ts";
import { ground, prompt } from "../lib/research.ts";
const block = (url, text) =>
  "Title: Program FAQ\nURL: " +
  url +
  "\nPublished: 2026-01-07T00:00:00Z\nAuthor: N/A\nHighlights:\n" +
  text;
const payload = (blocks) =>
  JSON.stringify({
    result: { content: [{ type: "text", text: blocks.join("\n\n---\n\n") }] },
  });
test("Web follow-ups keep the previous compensation question and named document", () => {
  for (const q of [
    "iski research net se krlo reddit wagera",
    "check online please",
    "इंटरनेट पर ढूँढो",
    "search the web",
  ]) {
    assert.equal(webIntent(q), true);
    const search = suggestSearch(
      "Alpine_Fellowship.pdf",
      "",
      q,
      "Is this paid or unpaid?",
    );
    assert.match(search, /Alpine Fellowship/);
    assert.match(search, /paid or unpaid/);
  }
  for (const q of [
    "paid hai kya?",
    "Google Summer of Code stipend?",
    "don't search the web",
    "net se mat dekhna",
    "pdf only, no web",
  ])
    assert.equal(webIntent(q), false);
  assert.doesNotMatch(
    suggestSearch(
      "scan.pdf",
      "Public title\nPrivate second line",
      "search online a@b.co 123456789",
    ),
    /Private|@|123456789/,
  );
});
test("Exa JSON and event streams retain real source identities, dates and relevant passages", () => {
  const url = "https://example.org/program";
  const text =
    "Introduction. ".repeat(100) +
    "Participants receive a stipend when eligible.";
  const raw = payload([
    block(url, text),
    block(url + "#more", text),
    block("https://www.reddit.com/r/sample/", text),
    block("javascript:alert(1)", text),
  ]);
  const sources = parseSearch(
    "event: message\ndata: " + raw + "\n\n",
    "stipend",
  );
  assert.deepEqual(sources, parseSearch(raw, "stipend"));
  assert.equal(sources.length, 2);
  assert.equal(sources[0].date, "2026-01-07");
  assert.match(sources[0].snippet, /receive a stipend/);
  assert.equal(community(publicLink(sources[1].url).hostname), true);
  assert.equal(community("reddit.com.example.org"), false);
  for (const v of [
    "file:///tmp/test",
    "http://localhost/test",
    "https://admin@example.org",
    "https://192.168.0.1",
  ])
    assert.equal(publicLink(v), undefined);
});
test("Search sends only the reviewed query and uses a fixed keyless provider", async () => {
  const rows = await searchWeb("Public question", async (url, opts) => {
    assert.equal(url, "https://mcp.exa.ai/mcp");
    assert.equal(opts.redirect, "error");
    const call = JSON.parse(opts.body).params;
    assert.equal(call.name, "web_search_exa");
    assert.equal(call.arguments.query, "Public question");
    assert.deepEqual(Object.keys(call.arguments).sort(), [
      "numResults",
      "objective",
      "query",
    ]);
    return new Response(payload([]));
  });
  assert.deepEqual(rows, []);
  await assert.rejects(
    () => searchWeb("Test", async () => new Response("", { status: 429 })),
    /quota/,
  );
  assert.throws(
    () => parseSearch('{"result":{"isError":true}}', "test"),
    /unavailable/,
  );
});
test("Web mode instructs the model to separate anecdote from evidence and drops unknown references", () => {
  assert.match(prompt("chat", true), /Never treat forum posts as official/);
  assert.doesNotMatch(prompt("chat"), /web follow-up/);
  assert.deepEqual(ground("Claim [S2] [S88]", [1, 2]).refs, [2]);
});
