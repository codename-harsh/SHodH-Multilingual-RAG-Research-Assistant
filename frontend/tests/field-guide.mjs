import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// Match Next's extensionless local TypeScript import in Node's test runner.
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier === "./search" && context.parentURL?.endsWith("/field-guide.ts")
        ? "./search.ts"
        : specifier,
      context,
    );
  },
});
const { guide, findEvidence } = await import("../lib/field-guide.ts");
hook.deregister();
test("All quiz answers and excerpts refer to the matching physical PDF page", async () => {
  const data = new Uint8Array(
    await readFile(new URL("../public/alpine-lakes.pdf", import.meta.url)),
  );
  const pdf = await getDocument({ data, useSystemFonts: true }).promise;
  try {
    assert.equal(pdf.numPages, guide.length);
    for (const [i, row] of guide.entries()) {
      const page = await pdf.getPage(i + 1);
      const body = (await page.getTextContent()).items
        .map((x) => x.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .replace(" FIELD NOTE ", " ");
      assert.ok(body.includes(row.text));
      const [hit] = findEvidence(row.question);
      assert.equal(hit.page, i);
      assert.ok(body.includes(hit.quote));
      assert.ok(
        hit.quote
          .toLowerCase()
          .includes(row.options[row.correct].toLowerCase()),
      );
    }
  } finally {
    await pdf.destroy();
  }
});
test("Hindi clarity prompt returns the disk measurement and its citation", () => {
  const hits = findEvidence("झील की पारदर्शिता कैसे मापते हैं?");
  assert.equal(hits.length, 1);
  assert.equal(hits[0].page, 2);
  assert.match(hits[0].quote, /Secchi disk.+disappears/);
});
test("Custom searches preserve source text and don't fabricate matches", () => {
  for (const query of [
    "oxygen",
    "snowmelt",
    "summary",
    "blue",
    "glaciers",
    "light",
  ]) {
    const hits = findEvidence(query);
    assert.ok(hits.length);
    for (const hit of hits) assert.ok(guide[hit.page].text.includes(hit.quote));
  }
  assert.deepEqual(findEvidence("volcano"), []);
  assert.deepEqual(findEvidence("  "), []);
});
