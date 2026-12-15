import test from "node:test";
import assert from "node:assert/strict";
import {
  intent,
  studyFollowUp,
  selectChapter,
  chapterHeading,
} from "../lib/intent.ts";
import { prompt, outputBudget, shortlist, ground } from "../lib/research.ts";
import { shortlistModels } from "../lib/routing.ts";

test("natural Hindi, Hinglish and English requests open a lesson", () => {
  for (const q of [
    "bhai ye PDF pdha do",
    "mujhe isse padha do",
    "samjhao please",
    "मुझे ये पढ़ा दो",
    "ye smjha do detail me",
    "Teach me this document",
    "Explain chapter 3 step by step",
  ])
    assert.equal(intent(q), "lesson", q);
  for (const q of [
    "imp topics do",
    "important topics samjhao",
    "exam ke liye imp. topics",
    "मुख्य विषय क्या हैं?",
    "What should I revise?",
  ]) {
    assert.equal(intent(q), "topics", q);
  }
  assert.equal(intent("Give a short summary"), "summary");
  assert.equal(intent("Explain this diagram"), "visual");
  assert.equal(intent("How many birds?"), "chat");
  assert.equal(intent("Generate important questions"), "sheet");
});

test("tutoring keeps chapter context and does not silently substitute another chapter", () => {
  const rows = [
    "Chapter one: Signals",
    "Chapter two: Sensors",
    "A thermistor",
    "Chapter 3: Circuits",
  ].map((text_snippet) => ({ text_snippet }));
  const chapter = chapterHeading("chapter 2 ke imp topics")?.[0];
  assert.deepEqual(selectChapter(chapter, rows), rows.slice(1, 3));
  assert.deepEqual(selectChapter("chapter 8", rows), []);
  for (const q of [
    "continue",
    "topic 2 explain karo",
    "aur detail me",
    "आगे बताओ",
  ])
    assert.equal(studyFollowUp(q), true);
  assert.equal(studyFollowUp("What is entropy?"), false);
});

test("a study guide samples the document from start to end and keeps verifiable markers", () => {
  const all = Array.from({ length: 100 }, (_, page) => ({
    doc_id: "doc",
    page: page + 1,
    text_snippet: "Sample",
  }));
  const chosen = shortlist(all, "topics", true);
  assert.equal(chosen.length, 32);
  assert.equal(chosen[0].page, 1);
  assert.equal(chosen.at(-1).page, 100);
  assert.deepEqual(
    ground(
      "Example [S32] [S99]",
      chosen.map((_, i) => i + 1),
    ).refs,
    [32],
  );
  for (const job of ["lesson", "topics"]) {
    assert.match(prompt(job), /Hinglish/);
    assert.match(prompt(job), /Cite each factual point/);
    assert.doesNotMatch(prompt(job), /Keep it concise/);
    assert.ok(outputBudget(job) > outputBudget("chat"));
  }
});

test("personal routing reserves space for the entire lesson while staying free-only", () => {
  const base = {
    id: "org/text:free",
    pricing: { prompt: "0", completion: "0" },
    context_length: 8192,
    architecture: { input_modalities: ["text"], output_modalities: ["text"] },
  };
  const large = { ...base, id: "org/large:free", context_length: 32000 };
  const paid = {
    ...large,
    id: "org/paid",
    pricing: { prompt: "1", completion: "1" },
  };
  assert.deepEqual(
    shortlistModels(
      [base, paid, large],
      false,
      4100,
      "lesson",
      "hi",
      "",
      outputBudget("lesson"),
    ),
    [large],
  );
  assert.deepEqual(
    shortlistModels(
      [base, paid, large],
      false,
      4100,
      "lesson",
      "hi",
      paid.id,
      outputBudget("lesson"),
    ),
    [],
  );
});
