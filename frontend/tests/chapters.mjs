import test from "node:test";
import assert from "node:assert/strict";
import {
  chapters,
  selectChapter,
  requestedChapter,
  intent,
} from "../lib/intent.ts";
import { studyPassages, flashcard } from "../lib/research.ts";
import { quizRows } from "../lib/intent.ts";

const book = [
  "Contents Chapter 7 Iteration Chapter 8 Strings Chapter 9 Applications",
  "Chapter 8 Strings . . . . . . 93",
  "Thanks to the reviewers who reported errors in Chapter 8.",
  "Chapter 7 Iteration",
  "Chapter 8 Strings. A string is a sequence of characters.",
  "Recall Chapter 7 for the loop. See Chapter 9 for examples.",
  "72 Chapter 8. Strings",
  "Chapter 8. A string can contain spaces.",
  "Chapter 9 Applications",
  "Appendix A Debugging",
].map((text_snippet, index) => ({
  page: index + 1,
  chunk_id: "p" + (index + 1) + "-c0",
  text_snippet,
}));
test("skip contents, prefatory references and running headers, stop at appendices", () => {
  assert.deepEqual(
    chapters(book).map((s) => s.num),
    [7, 8, 9],
  );
  for (const q of [
    "Chapter eight",
    "Ch. 08",
    "अध्याय ८",
    "chapter 8 ke flashcards",
  ]) {
    assert.deepEqual(selectChapter(q, book), book.slice(4, 8));
  }
  assert.deepEqual(selectChapter("chapter 9", book), book.slice(8, 9));
  assert.deepEqual(selectChapter("chapter 10", book), []);
  const extended = [
    book[4],
    { ...book[4], text_snippet: "Chapter 9 is discussed later." },
    book[5],
  ];
  assert.deepEqual(selectChapter("chapter 8", extended), extended);
});
test("chapter-wise teaching advances only on request, retaining scope across tools", () => {
  const sections = chapters(book);
  assert.equal(intent("chapter wise"), "lesson");
  assert.equal(requestedChapter("chapter wise", undefined, sections), 7);
  assert.equal(requestedChapter("next chapter", 7, sections), 8);
  for (const q of [
    "aur detail me",
    "flashcards",
    "quiz",
    "revision chart",
    "imp topics do",
  ])
    assert.equal(requestedChapter(q, 8, sections), 8);
  assert.equal(requestedChapter("agla chapter", 8, sections), 9);
  assert.throws(() => requestedChapter("next chapter", 9, sections), /last/);
  assert.equal(
    requestedChapter("poori PDF ke flashcards", 8, sections),
    undefined,
  );
});
test("definitions produce grounded cards, exclude page furniture, sample to the end", () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    page: i + 1,
    chunk_id: "p" + (i + 1) + "-c0",
    text_snippet: "A string is a sequence of characters in example " + i + ".",
  }));
  const material = studyPassages([...rows, book[6], rows[0]], 48);
  assert.equal(material.length, 48);
  assert.equal(flashcard(material[0]).key, "sequence");
  const quiz = quizRows(material, flashcard);
  assert.equal(quiz.length, 12);
  assert.equal(quiz.at(-1).row.page, 60);
  for (const q of quiz) {
    assert.equal(q.quiz.includes(q.key), false);
    assert.equal(q.options.filter((x) => x === q.key).length, 1);
    assert.ok(q.row.text_snippet.includes(q.key));
  }
  assert.deepEqual(studyPassages([book[6]], 40), []);
});
