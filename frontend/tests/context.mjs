import test from "node:test";
import assert from "node:assert/strict";
import { shortlist, refersBack, contextRows, prompt } from "../lib/research.ts";
import { intent, rephraseFollowUp } from "../lib/intent.ts";
test("Rephrasing in Hinglish stays on the last cited subject instead of starting a lesson", () => {
  for (const q of [
    "Isko simple Hinglish mein samjhao",
    "Pichla answer simple Hinglish mein samjhao, sirf usi topic par. Technical terms English mein rakho.",
    "Explain that in simpler terms, one idea at a time.",
    "इसे आसान भाषा में समझाओ",
  ]) {
    assert.equal(rephraseFollowUp(q), true, q);
    assert.equal(intent(q), "chat", q);
  }
  assert.equal(rephraseFollowUp("Explain this chapter"), false);
  const rows = [row(1, "Glacial flour"), row(2, "Thermocline")];
  assert.deepEqual(contextRows(rows, [rows[0]], 6, false), [rows[0]]);
});
function row(page, text_snippet, doc_id = "a") {
  return {
    page,
    text_snippet,
    doc_id,
    filename: doc_id + ".pdf",
    chunk_id: "p" + page,
  };
}
test("Specific terms and contiguous phrases beat repetitive generic text", () => {
  const rows = Array.from({ length: 60 }, (_, i) =>
    row(
      i + 1,
      "Study guide. Model example and exercise. Explain this model in the document.",
    ),
  );
  const match = row(61, "An induction motor uses electromagnetic induction.");
  const other = row(
    62,
    "Induction applies here. A separate example concerns a motor.",
  );
  const chosen = shortlist(
    [...rows, other, match],
    "Explain the induction motor in the document.",
  );
  assert.equal(chosen[0], match);
  assert.equal(chosen.length, 32);
});
test("Each selected document gets space and retrieval remains bounded", () => {
  const rows = ["a", "b", "c", "d"].flatMap((doc) =>
    Array.from({ length: 50 }, (_, i) =>
      row(i + 1, i === 36 ? "rare compound" : "appendix", doc),
    ),
  );
  const chosen = shortlist(rows, "rare compound");
  assert.equal(chosen.length, 32);
  for (const id of ["a", "b", "c", "d"])
    assert.equal(chosen.find((x) => x.doc_id === id).page, 37);
});
test("Resolve follow-up intent in English, Hindi and Hinglish", () => {
  for (const q of [
    "Explain that in simpler terms",
    "Isko simple Hinglish mein samjhao",
    "इसे आसान भाषा में समझाओ",
    "Give one worked example",
    "Show the context",
    "Why?",
  ])
    assert.equal(refersBack(q), true, q);
  for (const q of [
    "What is recursion?",
    "Describe the light spectrum",
    "Define sedimentation",
    "Teach me this document",
    "Explain chapter 3 in simpler terms",
    "Give one worked example of linear regression",
  ])
    assert.equal(refersBack(q), false, q);
  assert.match(prompt("chat"), /Never reuse a previous citation number/);
});
test("Only current evidence from the same document and scope can be reused", () => {
  const rows = [row(3, "A"), row(4, "B"), row(5, "C"), row(4, "Other", "b")];
  const stale = row(4, "out of date");
  assert.deepEqual(contextRows(rows, [stale, stale]), [
    rows[1],
    rows[2],
    rows[0],
  ]);
  assert.deepEqual(
    contextRows(rows, [
      row(2, "not in chapter"),
      row(4, "removed", "c"),
      { ...stale, web: { url: "https://example.org" } },
    ]),
    [],
  );
  assert.deepEqual(contextRows(rows, [rows[2]], 1), [rows[2]]);
});
