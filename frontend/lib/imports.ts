import type { Passage } from "./library";

export function appendPage(rows: Passage[], raw: string, page: number) {
  const text = raw.replace(/\s+/g, " ").trim();
  let start = 0,
    index = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + 950);
    if (end < text.length) {
      const cut = Math.max(
        ...[". ", "। ", "? ", "! "].map((s) => text.lastIndexOf(s, end - 1)),
      );
      if (cut > start + 480) end = cut + 1;
      else {
        const space = text.lastIndexOf(" ", end);
        if (space > start + 480) end = space;
      }
    }
    rows.push({
      page,
      chunk_id: "p" + page + "-c" + index++,
      text_snippet: text.slice(start, end).trim(),
    });
    if (rows.length > 3200)
      throw Error("Document too long. Choose a smaller section.");
    start = end;
  }
}
export function fromText(text: string) {
  if (text.includes("\0") || text.length > 2800000)
    throw Error("Choose UTF-8 text below 2.8 million characters.");
  const rows: Passage[] = [];
  const units = text.split(/\f/);
  let page = 0;
  for (const unit of units) {
    let start = 0;
    while (start < unit.length) {
      let end = Math.min(unit.length, start + 2800);
      if (end < unit.length) {
        let idx = unit.lastIndexOf("\n", end);
        if (idx < start + 1000) idx = unit.lastIndexOf(" ", end);
        if (idx > start + 1000) end = idx + 1;
      }
      appendPage(rows, unit.slice(start, end), ++page);
      start = end;
    }
  }
  return rows;
}
export async function office(bytes: ArrayBuffer, slides: boolean) {
  const { unzipSync, strFromU8 } = await import("fflate");
  let total = 0,
    n = 0;
  const parts = unzipSync(new Uint8Array(bytes), {
    filter: (entry) => {
      if (++n > 5000) throw Error("Too many Office archive entries.");
      if (
        !(
          slides ? /^ppt\/slides\/slide\d+\.xml$/ : /^word\/document\.xml$/
        ).test(entry.name)
      )
        return false;
      if ((total += entry.originalSize) > 16000000)
        throw Error("Office file expands beyond 16 MB.");
      return true;
    },
  });
  const rows: Passage[] = [];
  for (const name of Object.keys(parts).sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  )) {
    const raw = strFromU8(parts[name]);
    if (raw.includes("<!DOCTYPE")) throw Error("Unsupported XML.");
    const doc = new DOMParser().parseFromString(raw, "application/xml");
    if (doc.querySelector("parsererror"))
      throw Error("Could not read Office XML.");
    const text = Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
      Array.from(p.getElementsByTagNameNS("*", "t"), (t) => t.textContent).join(
        "",
      ),
    ).join("\n");
    if (!slides) return fromText(text);
    appendPage(rows, text, Number(name.match(/\d+/)?.[0]));
  }
  return rows;
}
export async function loadPDF(bytes: ArrayBuffer) {
  const pdfjs = (await import(
    /* webpackIgnore: true */ "/ocr/pdf.min.mjs" as string
  )) as typeof import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  return pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    maxImageSize: 25000000,
  }).promise;
}
export async function paint(
  p: import("pdfjs-dist").PDFPageProxy,
  canvas: HTMLCanvasElement,
  width: number,
) {
  const base = p.getViewport({ scale: 1 });
  const viewport = p.getViewport({
    scale: Math.min(
      width / base.width,
      Math.sqrt(3000000 / (base.height * base.width)),
      4,
    ),
  });
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await p.render({ canvas, viewport }).promise;
}
type TextRun = { str: string; hasEOL: boolean } | { type: string };
// PDF.js already emits whitespace runs. Inserting spaces between font runs
// changes quoted literals and operators, even when adjacent glyphs touch.
export function pageText(items: TextRun[]) {
  return items
    .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
    .join("")
    .trim();
}

// For previously indexed books, correct whitespace only if the original
// glyphs still match. Preserve stored chunk boundaries, IDs and annotations.
export function alignPage(rows: Passage[], text: string) {
  const compact = (s: string) => s.replace(/\s/g, "");
  const clean = text.replace(/\s+/g, " ").trim();
  if (
    !rows.length ||
    compact(rows.map((r) => r.text_snippet).join("")) !== compact(clean)
  )
    return rows;
  let offset = 0;
  return rows.map((row) => {
    const start = offset;
    let count = compact(row.text_snippet).length;
    while (offset < clean.length && count > 0)
      if (clean[offset++] !== " ") count--;
    return { ...row, text_snippet: clean.slice(start, offset).trim() };
  });
}

export async function restoreCodeSpacing(file: Blob, rows: Passage[]) {
  const affected = new Set(
    rows
      .filter((p) => />>>|['"] [^'"]{1,45} ['"]/.test(p.text_snippet))
      .map((p) => p.page),
  );
  if (!affected.size || affected.size > 600) return rows;
  const pdf = await loadPDF(await file.arrayBuffer());
  const corrected = new Map<string, Passage>();
  try {
    for (const num of affected) {
      const page = await pdf.getPage(num);
      const text = pageText((await page.getTextContent()).items);
      const parts = alignPage(
        rows.filter((r) => r.page === num),
        text,
      );
      for (const p of parts) corrected.set(p.chunk_id, p);
      page.cleanup();
    }
    return rows.map((r) => corrected.get(r.chunk_id) ?? r);
  } finally {
    await pdf.destroy();
  }
}

export async function parsePDF(
  bytes: ArrayBuffer,
  progress: (s: string) => void,
  annotations: string[] = [],
) {
  const pdf = await loadPDF(bytes);
  const rows: Passage[] = [];
  let worker: import("tesseract.js").Worker | undefined;
  let scans = 0;
  try {
    if (pdf.numPages > 600)
      throw Error("Split PDFs over 600 pages before import.");
    for (let i = 1; i <= pdf.numPages; i++) {
      progress("Reading page " + i + " of " + pdf.numPages);
      const page = await pdf.getPage(i);
      const data = await page.getTextContent();
      let text = pageText(data.items);
      if (text.length < 8) {
        if (++scans > 25)
          throw Error("Split scans into groups of up to 25 pages for OCR.");
        progress(
          "Recognizing English and Hindi · page " + i + " of " + pdf.numPages,
        );
        const canvas = document.createElement("canvas");
        await paint(page, canvas, 1350);
        if (!worker) {
          const { createWorker } = await import("tesseract.js");
          const base = location.origin + "/ocr";
          worker = await createWorker(["eng", "hin"], 1, {
            workerPath: base + "/worker.min.js",
            langPath: base,
            corePath: base + "/tesseract-core-lstm.wasm.js",
          });
        }
        text = (await worker.recognize(canvas)).data.text.trim() || text;
      }
      appendPage(
        rows,
        annotations[i - 1]
          ? text + "\nUser annotation: " + annotations[i - 1]
          : text,
        i,
      );
      page.cleanup();
    }
    return { passages: rows, scans, pages: pdf.numPages };
  } finally {
    await worker?.terminate();
    await pdf.destroy();
  }
}
export async function fromURL(input: string) {
  const url = new URL(input);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Use a public HTTPS URL.");
  const r = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(16000),
  });
  if (!r.ok || !r.body)
    throw Error("Page unavailable. Download and import the file.");
  const reader = r.body.getReader(),
    chunks: BlobPart[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((size += value.length) > 25000000) {
      await reader.cancel();
      throw Error("URL content too large.");
    }
    chunks.push(new Uint8Array(value));
  }
  const blob = new Blob(chunks);
  if ((await blob.slice(0, 5).text()) === "%PDF-")
    return new File([blob], url.hostname + ".pdf", { type: "application/pdf" });
  let text = await blob.text();
  if (r.headers.get("content-type")?.includes("html")) {
    const { convert } = await import("html-to-text");
    text = convert(text, {
      wordwrap: false,
      selectors: [
        { selector: "img", format: "skip" },
        { selector: "a", options: { ignoreHref: true } },
      ],
    });
  }
  return new File([url.href + "\n" + text], url.hostname + ".txt", {
    type: "text/plain",
  });
}
