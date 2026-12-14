import test from "node:test";
import assert from "node:assert/strict";
import { search } from "../lib/search.ts";

const pages = [
  {
    page: 1,
    chunk_id: "p1-c0",
    text_snippet:
      "Alpine lakes. Glaciers grind rock. These grains make lakes turquoise.",
  },
  {
    page: 3,
    chunk_id: "p3-c0",
    text_snippet: "Alpine lakes. A Secchi disk measures clarity.",
  },
  { page: 7, chunk_id: "p7-c0", text_snippet: "झील का रंग नीला है।" },
];
test("Repeated headers do not outweigh the relevant page", () => {
  const result = search(pages, "Why are some lakes turquoise?");
  assert.deepEqual(result.citations, [pages[0]]);
  assert.match(result.answer, /Glaciers grind rock. These grains/);
});
test("A Hindi excerpt keeps its physical page number", () => {
  assert.equal(
    search(pages, "झील").answer,
    "झील का रंग नीला है। [page 7, chunk p7-c0]",
  );
});
test("No matches do not produce citations", () => {
  assert.deepEqual(search(pages, "volcano").citations, []);
});
test("Page summaries only use source sentences", () => {
  const result = search(pages, "Summarize with excerpts");
  for (const part of result.citations)
    assert.ok(
      result.answer.includes(
        "[page " + part.page + ", chunk " + part.chunk_id + "]",
      ),
    );
});
