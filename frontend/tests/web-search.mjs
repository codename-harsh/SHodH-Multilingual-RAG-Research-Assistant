import test from "node:test";
import assert from "node:assert/strict";
import {
  webIntent,
  lookup,
  suggestSearch,
  parseSearch,
  searchWeb,
  publicLink,
  community,
} from "../lib/web-search.ts";

test("Parallel requests both public and Reddit coverage and retains a late community result", async () => {
  const result = await lookup(
    "Alpine Lakes internship paid Reddit",
    async (url, opts) => {
      assert.equal(url, "https://mcp.parallel.ai/mcp");
      const params = JSON.parse(opts.body).params;
      assert.ok(
        params.arguments.search_queries.some((q) =>
          q.includes("site:reddit.com"),
        ),
      );
      const results = Array.from({ length: 8 }, (_, i) => ({
        title: "Source " + i,
        url:
          i === 7
            ? "https://www.reddit.com/r/example"
            : "https://example.org/" + i,
        excerpts: ["Sample research question about a paid placement."],
      }));
      return Response.json({
        result: {
          content: [{ type: "text", text: JSON.stringify({ results }) }],
        },
      });
    },
  );
  assert.equal(result.provider, "Parallel");
  assert.equal(result.results.length, 6);
  assert.match(result.results[5].url, /reddit/);
});
test("Free provider limit tries the independent index once and fails honestly when both are limited", async () => {
  let calls = 0;
  const response = await lookup("example", async (url) => {
    calls++;
    return url.includes("parallel.ai")
      ? new Response(null, { status: 429 })
      : new Response(
          payload([
            block(
              "https://example.org",
              "A source with sufficient text to show to a reader.",
            ),
          ]),
        );
  });
  assert.equal(response.provider, "Exa");
  assert.equal(calls, 2);
  await assert.rejects(
    () => lookup("example", async () => new Response(null, { status: 429 })),
    /quota/,
  );
});
import { ground, prompt } from "../lib/research.ts";

test("Grouped citations from real model output map to the correct web and PDF evidence", () => {
  assert.deepEqual(
    ground("Paid [S1, S2, S6]. Details [ S6; S99; S1 ] [S3].", [1, 2, 3, 6]),
    {
      text: "Paid [S1] [S2] [S6]. Details [S6] [S1] [S3].",
      refs: [1, 2, 6, 3],
    },
  );
  assert.deepEqual(ground("स्रोत [s2، 2، S4] [S99, S100]", [2, 4]), {
    text: "स्रोत [S2] [S4]",
    refs: [2, 4],
  });
});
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
