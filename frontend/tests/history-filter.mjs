import test from "node:test";
import assert from "node:assert/strict";
import { filterHistory } from "../lib/history-filter.ts";

const docs = [{ id: "a", filename: "Alpine Lakes.pdf" }];
const rows = [
  {
    id: "3",
    doc_id: "a",
    conversation: "x",
    question: "Colour",
    answer: "glacial flour",
  },
  {
    id: "2",
    doc_id: "a",
    conversation: "x",
    question: "Layers",
    answer: "Thermocline",
  },
  { id: "1", doc_id: "b", conversation: "x", question: "जल", answer: "water" },
  { id: "0", doc_id: "b", question: "जल", answer: "water" },
];
const matches = (query) => filterHistory(rows, docs, query).map((r) => r.id);
test("history keeps standalone entries and separates conversations by document", () => {
  assert.deepEqual(matches(" "), ["3", "1", "0"]);
  assert.deepEqual(matches("जल"), ["1", "0"]);
});
test("history searches filenames, answers and older turns before grouping", () => {
  assert.deepEqual(matches("  LAKES "), ["3"]);
  assert.deepEqual(matches("thermo"), ["2"]);
  assert.deepEqual(matches("layers"), ["2"]);
  assert.deepEqual(matches("no such document"), []);
});
