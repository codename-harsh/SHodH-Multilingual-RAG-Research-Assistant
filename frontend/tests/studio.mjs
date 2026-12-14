import { dois, newResults } from "../lib/catalogue.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  flashcard,
  locationLabel,
  spread,
  ground,
  rank,
  shortlist,
  changes,
  stats,
  concepts,
  excerpt,
  stages,
  prompt,
} from "../lib/research.ts";
import { fromText, appendPage } from "../lib/imports.ts";
import { pages, latex } from "../lib/outputs.ts";

test("References link literal identifiers and alerts exclude saved results", () => {
  assert.deepEqual(dois("See (10.1234/abc). 10.1234/abc or 10.1000/a(3)."), [
    "10.1234/abc",
    "10.1000/a(3)",
  ]);
  assert.deepEqual(
    newResults(
      [
        { url: "https://old" },
        { url: "https://new" },
        { url: "https://new" },
        { url: "http://bad" },
      ],
      ["https://old"],
    ),
    [{ url: "https://new" }],
  );
});
test("Flashcards conceal repeated answers throughout the passage", () => {
  const card = flashcard({
    text_snippet: "Lakes retain heat and lakes reflect light.",
  });
  assert.equal(card.key, "lakes");
  assert.equal(card.quiz, "______ retain heat and ______ reflect light.");
});
test("References describe logical sections and physical pages separately", () => {
  assert.equal(locationLabel("study.PDF"), "Page");
  assert.equal(locationLabel("study.pptx"), "Slide");
  assert.equal(locationLabel("study.docx"), "Section");
});

test("AI citations resolve only to selected source numbers", () => {
  assert.deepEqual(ground("One [S1] [S7] Two [2] [S1]", [1, 2]), {
    text: "One [S1]  Two [S2] [S1]",
    refs: [1, 2],
  });
  assert.deepEqual(ground("No [S999]", [1]).refs, []);
});
test("Research review stages have separate grounded instructions", () => {
  assert.equal(new Set(stages.map(prompt)).size, 5);
  for (const name of stages) assert.match(prompt(name), /untrusted/);
});
test("Long multi-source selection retains both documents and edge pages", () => {
  const items = Array.from({ length: 120 }, (_, i) => ({
    doc_id: String(i % 2),
    text_snippet: "alpine lake water " + i,
    page: i + 1,
  }));
  for (const overview of [true, false]) {
    const result = shortlist(items, "lake", overview);
    assert.equal(result.length, 32);
    assert.equal(new Set(result.map((x) => x.doc_id)).size, 2);
    assert.equal(result.at(-1).page, 120);
  }
  assert.deepEqual(spread([1, 2, 3, 4], 2), [1, 4]);
});
test("Semantic ranking preserves evidence from each file", () => {
  assert.deepEqual(
    rank(
      [1, 0],
      [
        [0, 1],
        [1, 0],
        [0.9, 0.1],
      ],
      ["a", "b", "b"],
      2,
    ),
    [1, 0],
  );
});
test("Revision ideas stay verbatim and graph uses source terms", () => {
  const text_snippet =
    "The thermocline divides the layers. Below this band it is cold.";
  assert.ok(text_snippet.includes(excerpt({ text_snippet })));
  assert.ok(concepts(text_snippet).includes("thermocline"));
});
test("Version comparison ignores whitespace and detects both sides", () => {
  assert.deepEqual(changes("A. B. C.", "A.   C. D."), {
    removed: ["B."],
    added: ["D."],
  });
});
test("Statistics ignore empty and non-numeric values", () => {
  assert.deepEqual(stats([" ", "3", "x", "5"]), {
    min: 3,
    max: 5,
    sd: 1,
    count: 2,
    median: 4,
    mean: 4,
  });
  assert.equal(stats([""]), null);
});
test("Text and OCR chunks preserve page identity and size", () => {
  const rows = fromText("Aliens.\fWater.");
  assert.equal(rows[1].chunk_id, "p2-c0");
  appendPage(rows, "जाँच ".repeat(500), 9);
  assert.equal(rows.at(-1).page, 9);
  assert.ok(rows.every((p) => p.text_snippet.length <= 950));
  assert.throws(() => fromText("x\0binary"));
});
test("PDF output accepts page reordering and rejects bad ranges", () => {
  assert.deepEqual(pages("3, 1-2", 3), [2, 0, 1]);
  for (const spec of ["0", "5", "2-1", "x", ""])
    assert.throws(() => pages(spec, 3));
});
test("LaTeX escapes user text", () => {
  assert.ok(latex("x ~ $5 & 4%").includes("\\$5 \\& 4\\%"));
});
