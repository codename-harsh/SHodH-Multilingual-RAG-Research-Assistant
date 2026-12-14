import { createStore, get, set, del, values, update } from "idb-keyval";

export type Passage = {
  filename?: string;
  doc_id?: string;
  page: number;
  chunk_id: string;
  text_snippet: string;
};
export type Paper = {
  id: string;
  filename: string;
  project?: string;
  status: string;
  n_chunks: number;
  uploaded_at: string;
};
export type LocalPaper = Paper & {
  passages: Passage[];
  file: Blob;
  scans?: number;
  pages?: number;
};
export type Entry = {
  conversation?: string;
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
  (
    await Promise.all(
      (await values<LocalPaper>(papers())).map(
        async ({ id, filename, status, n_chunks, uploaded_at }) => ({
          project: (await get<{ project: string }>("anvyrith:" + id))?.project,
          id,
          filename,
          status,
          n_chunks,
          uploaded_at,
        }),
      ),
    )
  ).sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
export const localLogs = async () =>
  (await get<Entry[]>("shodh-history")) ?? [];
export const logEntry = (entry: Entry) =>
  update<Entry[]>("shodh-history", (old) =>
    [entry, ...(old ?? [])].slice(0, 60),
  );
export async function removePaper(id: string) {
  await del(id, papers());
  await del("anvyrith:" + id);
  await update<Entry[]>("shodh-history", (old) =>
    (old ?? []).filter(
      (entry) =>
        entry.doc_id !== id && !entry.citations?.some((c) => c.doc_id === id),
    ),
  );
}

export async function indexPDF(file: File, progress: (s: string) => void) {
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw Error("Choose a non-empty file up to 25 MB.");
  const bytes = await file.arrayBuffer();
  const id = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  if (await readPaper(id)) return id;
  const { parsePDF, fromText, office } = await import("./imports");
  const ext = file.name.split(".").pop()?.toLowerCase();
  let data: { passages: Passage[]; scans?: number; pages?: number };
  if (ext === "pdf" && (await file.slice(0, 5).text()) === "%PDF-")
    data = await parsePDF(bytes, progress);
  else if (ext === "docx" || ext === "pptx")
    data = { passages: await office(bytes, ext === "pptx") };
  else if (ext === "txt" || ext === "csv")
    data = { passages: fromText(await file.text()) };
  else throw Error("Choose a PDF, DOCX, PPTX, TXT or CSV document.");
  if (!data.passages.length)
    throw Error("No readable text found. Try a clearer scan.");
  await set(
    id,
    {
      ...data,
      id,
      filename: file.name,
      file,
      n_chunks: data.passages.length,
      uploaded_at: new Date().toISOString(),
      status: "complete",
    },
    papers(),
  );
  return id;
}
