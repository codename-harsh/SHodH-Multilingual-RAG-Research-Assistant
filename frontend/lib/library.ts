import { createStore, get, set, del, values, update } from "idb-keyval";

export type Passage = { page: number; chunk_id: string; text_snippet: string };
export type Paper = {
  id: string;
  filename: string;
  status: string;
  n_chunks: number;
  uploaded_at: string;
};
export type LocalPaper = Paper & { passages: Passage[]; file: Blob };
export type Entry = {
  id: string;
  question: string;
  answer: string;
  doc_id: string;
  citations?: Passage[];
  created_at: string;
  model?: string;
};
const papers = () => createStore("shodh-papers", "pdf");
export const readPaper = (id: string) => get<LocalPaper>(id, papers());
export const localDocs = async () =>
  (await values<LocalPaper>(papers()))
    .map(({ id, filename, status, n_chunks, uploaded_at }) => ({
      id,
      filename,
      status,
      n_chunks,
      uploaded_at,
    }))
    .sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
export const localLogs = async () =>
  (await get<Entry[]>("shodh-history")) ?? [];
export const logEntry = (entry: Entry) =>
  update<Entry[]>("shodh-history", (old) =>
    [entry, ...(old ?? [])].slice(0, 60),
  );
export async function removePaper(id: string) {
  await del(id, papers());
  await update<Entry[]>("shodh-history", (old) =>
    (old ?? []).filter((entry) => entry.doc_id !== id),
  );
}

export async function indexPDF(
  file: File,
  progress: (message: string) => void,
) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const bytes = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const id = Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  if (await readPaper(id)) return id;
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  const passages: Passage[] = [];
  try {
    const pdf = await task.promise;
    for (let page = 1; page <= pdf.numPages; page++) {
      progress("Reading page " + page + " of " + pdf.numPages);
      const p = await pdf.getPage(page);
      const content = await p.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      let start = 0;
      let index = 0;
      while (start < text.length) {
        let end = Math.min(text.length, start + 950);
        if (end < text.length) {
          const stop = text.lastIndexOf(". ", end - 1);
          if (stop > start + 480) end = stop + 1;
        }
        passages.push({
          page,
          chunk_id: "p" + page + "-c" + index++,
          text_snippet: text.slice(start, end).trim(),
        });
        if (end === text.length) break;
        start = end - 90;
      }
      p.cleanup();
    }
  } finally {
    await task.destroy();
  }
  if (!passages.length)
    throw new Error(
      "No selectable text found. Run OCR on scanned pages first.",
    );
  await set(
    id,
    {
      id,
      filename: file.name,
      file,
      passages,
      n_chunks: passages.length,
      status: "complete",
      uploaded_at: new Date().toISOString(),
    },
    papers(),
  );
  return id;
}
