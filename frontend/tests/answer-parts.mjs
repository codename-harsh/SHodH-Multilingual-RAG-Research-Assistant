import test from "node:test";
import assert from "node:assert/strict";
import { answerParts } from "../lib/answer-parts.ts";

test("multiline exercises keep a blank line between question and answer", () => {
  const parts = answerParts("> *Kyun?*\n>\n> **Answer:** Mixing [S2]");
  assert.equal(
    parts.map((p) => p.text).join(""),
    "Kyun?\n\nAnswer: Mixing [S2]",
  );
});

test("lesson headings and bold claims keep individual source markers", () => {
  const parts = answerParts("### **Thermocline** [S2]\n**Mixing [S2][S1]**");
  assert.deepEqual(
    parts.filter((p) => p.text.startsWith("[")).map((p) => p.text),
    ["[S2]", "[S2]", "[S1]"],
  );
  assert.deepEqual(parts[0], { text: "Thermocline", style: "strong" });
  assert.ok(!parts.some((p) => /[*#]/.test(p.text)));
});

test("quoted practice questions render as emphasis without leaked Markdown", () => {
  const parts = answerParts(
    "> *Autumn mein kya change aata hai?* > > **Answer:** Mixing [S2]",
  );
  assert.equal(parts[0].style, "em");
  assert.equal(
    parts.map((p) => p.text).join(""),
    "Autumn mein kya change aata hai?\nAnswer: Mixing [S2]",
  );
});

test("numeric comparisons, multiplication and page/chunk references survive formatting", () => {
  const parts = answerParts(
    "> 10 m\n- x*y*z = 2 * 3 * 4 [page 2, chunk p2-c0]",
  );
  assert.equal(parts.at(-1).text, "[page 2, chunk p2-c0]");
  assert.equal(
    parts.map((p) => p.text).join(""),
    "> 10 m\n• x*y*z = 2 * 3 * 4 [page 2, chunk p2-c0]",
  );
});
