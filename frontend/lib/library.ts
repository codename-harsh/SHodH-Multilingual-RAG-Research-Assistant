import {
  get as localGet,
  set as localSet,
  del as localDel,
  values,
} from "idb-keyval";
import { get, set, del, update, identity, request } from "./store";
import { papers, guestHistoryKey, historyKey } from "./workspace-keys";

export type Passage = {
  web?: { url: string; date?: string };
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
  textVersion?: number;
  passages: Passage[];
  file: Blob;
  scans?: number;
  pages?: number;
};
export type Entry = {
  study?: "lesson" | "topics";
  chapter?: string;
  webQuery?: string;
  artifact?: string;
  draft?: string;
  conversation?: string;
  id: string;
  question: string;
  answer: string;
  doc_id: string;
  citations?: Passage[];
  created_at: string;
  model?: string;
};
const size = 2800000;
type Metadata = Paper & {
  parts: number;
  scans?: number;
  pages?: number;
  textVersion?: number;
};
const guest = () => identity() === "guest";
async function saveCloud(p: LocalPaper) {
  const { file, passages, ...meta } = p;
  const bytes = new Blob([JSON.stringify(passages)]);
  const archive = new Blob([new Uint32Array([bytes.size]), bytes, file]);
  if (archive.size > 42000000) throw Error("Document too large to sync.");
  let parts = 0;
  for (let i = 0; i < archive.size; i += size)
    await request(
      "file:" + p.id + "-" + parts++,
      "PUT",
      archive.slice(i, i + size),
    );
  await set("doc:" + p.id, { ...meta, parts });
}
async function storedPaper(id: string): Promise<LocalPaper | undefined> {
  if (guest()) return localGet(id, await papers());
  const meta = await get<Metadata>("doc:" + id);
  if (!meta) return;
  if (!Number.isInteger(meta.parts) || meta.parts > 15)
    throw Error("Invalid cloud file");
  const chunks: Blob[] = [];
  for (let i = 0; i < meta.parts; i++)
    chunks.push(await (await request("file:" + id + "-" + i)).blob());
  const archive = new Blob(chunks),
    n = new Uint32Array(await archive.slice(0, 4).arrayBuffer())[0];
  return {
    ...meta,
    passages: JSON.parse(await archive.slice(4, 4 + n).text()),
    file: archive.slice(4 + n),
  };
}
export async function readPaper(id: string): Promise<LocalPaper | undefined> {
  const paper = await storedPaper(id);
  if (
    !paper ||
    paper.textVersion ||
    !paper.filename.toLowerCase().endsWith(".pdf")
  )
    return paper;
  try {
    const { restoreCodeSpacing } = await import("./imports");
    const rows = await restoreCodeSpacing(paper.file, paper.passages);
    return { ...paper, passages: rows };
  } catch {
    // Keep older indexed text readable if the original PDF cannot be opened.
    return paper;
  }
}
export async function migrateGuest() {
  if (guest()) throw Error("Sign in first");
  for (const p of await values<LocalPaper>(await papers())) {
    if (!(await get("doc:" + p.id))) await saveCloud(p);
    for (const k of ["anvyrith:" + p.id, "editor:" + p.id]) {
      const v = await localGet(k);
      if (v && !(await get(k))) await set(k, v);
    }
  }
  for (const k of ["anvyrith-reading", "anvyrith-alerts"]) {
    const v = await localGet(k);
    if (v && !(await get(k))) await set(k, v);
  }
  const logs = await localGet<Entry[]>(await guestHistoryKey());
  if (logs)
    await update<Entry[]>(historyKey, (old) =>
      [
        ...(old || []),
        ...logs.filter((x) => !old?.some((y) => x.id === y.id)),
      ].slice(0, 60),
    );
}
export const localDocs = async () =>
  (
    await Promise.all(
      (guest()
        ? await values<LocalPaper>(await papers())
        : ((await (await request("list")).json()) as Metadata[])
      ).map(async ({ id, filename, status, n_chunks, uploaded_at }) => ({
        project: (await get<{ project: string }>("anvyrith:" + id))?.project,
        id,
        filename,
        status,
        n_chunks,
        uploaded_at,
      })),
    )
  ).sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
const logsKey = () => (guest() ? guestHistoryKey() : historyKey);
export const localLogs = async () =>
  (await get<Entry[]>(await logsKey())) ?? [];
export const updateLogs = async (
  change: (old: Entry[] | undefined) => Entry[],
) => update<Entry[]>(await logsKey(), change);
export const logEntry = (entry: Entry) =>
  updateLogs((old) => [entry, ...(old ?? [])].slice(0, 60));
export async function removePaper(id: string) {
  if (guest()) await localDel(id, await papers());
  else {
    const meta = await get<Metadata>("doc:" + id);
    for (let i = 0; i < Math.min(meta?.parts || 0, 15); i++)
      await request("file:" + id + "-" + i, "DELETE");
    await del("doc:" + id);
  }
  await del("editor:" + id);
  await del("anvyrith:" + id);
  await updateLogs((old) =>
    (old ?? []).filter(
      (entry) =>
        entry.doc_id !== id && !entry.citations?.some((c) => c.doc_id === id),
    ),
  );
}

export async function indexPDF(
  file: File,
  progress: (s: string) => void,
  annotations: string[] = [],
) {
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw Error("Choose a non-empty file up to 25 MB.");
  const bytes = await file.arrayBuffer();
  const id = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  if (await storedPaper(id)) return id;
  const { parsePDF, fromText, office } = await import("./imports");
  const ext = file.name.split(".").pop()?.toLowerCase();
  let data: { passages: Passage[]; scans?: number; pages?: number };
  if (ext === "pdf" && (await file.slice(0, 5).text()) === "%PDF-")
    data = await parsePDF(bytes, progress, annotations);
  else if (ext === "docx" || ext === "pptx")
    data = { passages: await office(bytes, ext === "pptx") };
  else if (ext === "txt" || ext === "csv")
    data = { passages: fromText(await file.text()) };
  else throw Error("Choose a PDF, DOCX, PPTX, TXT or CSV document.");
  if (!data.passages.length)
    throw Error("No readable text found. Try a clearer scan.");
  const record = {
    ...data,
    textVersion: 2,
    id,
    filename: file.name,
    file,
    n_chunks: data.passages.length,
    uploaded_at: new Date().toISOString(),
    status: "complete",
  };
  if (guest()) await localSet(id, record, await papers());
  else await saveCloud(record);
  return id;
}
