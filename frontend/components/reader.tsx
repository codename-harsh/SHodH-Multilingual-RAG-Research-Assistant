"use client";
import { useEffect, useState, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Highlighter,
  ScanEye,
  Scissors,
  BookOpen,
  FileText,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { LocalPaper, Passage } from "@/lib/library";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
const Editor = dynamic(() => import("./editor"), {
  ssr: false,
  loading: () => <div className="editor-av">Loading editor…</div>,
});
import { Dialog } from "./ui/dialog";
import { loadPDF, paint } from "@/lib/imports";
import { editPDF } from "@/lib/outputs";
import { dois } from "@/lib/catalogue";
import { toast } from "sonner";
export type Clip = {
  page: number;
  quote: string;
  comment: string;
  id: string;
  chunk: string;
  start: number;
};
export function Reader({
  paper,
  page,
  go,
  focus,
  quote,
  clips,
  add,
  discuss,
  generative,
  analyze,
  busy,
  cloud,
}: {
  paper: LocalPaper;
  page: number;
  go: (p: number) => void;
  focus: string;
  quote: string;
  clips: Clip[];
  add: (c: Clip) => void;
  discuss: (c: Clip) => void;
  generative: boolean;
  analyze: (image: string, p: Passage) => void;
  busy: boolean;
  cloud: boolean;
}) {
  const [view, setView] = useState<"text" | "pdf">("text");
  const [zoom, setZoom] = useState(100);
  const [ready, setReady] = useState(0);
  const [error, setError] = useState("");
  const [editor, openEditor] = useState(false);
  const [edit, setEdit] = useState(false);
  const [merge, setMerge] = useState<File>();
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const isPDF = /\.pdf$/i.test(paper.filename);
  const count = paper.pages || paper.passages.at(-1)?.page || 1;
  const [spec, setSpec] = useState("1-" + count);
  const [selection, setSelection] = useState<Clip>();
  const label = isPDF
    ? "Page"
    : /\.pptx$/i.test(paper.filename)
      ? "Slide"
      : "Section";
  const rows = paper.passages.filter((p) => p.page === page);
  useEffect(() => {
    setSelection(undefined);
    const box = document.getElementById("page-reader");
    if (box) box.scrollTop = 0;
    if (focus && view === "text")
      (
        box?.querySelector(".quote-match") ||
        document.getElementById("passage-" + focus)
      )?.scrollIntoView({ block: "nearest" });
  }, [page, focus, view, quote]);
  useEffect(() => {
    if (focus) setView(focus.startsWith("image-") ? "pdf" : "text");
  }, [focus]);
  useEffect(() => {
    if (!isPDF || view !== "pdf") return;
    let closed = false;
    setReady(0);
    setError("");
    async function render() {
      const pdf = await loadPDF(await paper.file.arrayBuffer());
      try {
        if (closed) return;
        const p = await pdf.getPage(page);
        const temp = document.createElement("canvas");
        await paint(p, temp, 1200);
        if (closed || !canvas.current) return;
        canvas.current.width = temp.width;
        canvas.current.height = temp.height;
        canvas.current.getContext("2d")?.drawImage(temp, 0, 0);
        setReady(page);
      } finally {
        await pdf.destroy();
      }
    }
    void render().catch(() => {
      if (!closed) setError("Could not render this page. Try Text view.");
    });
    return () => {
      closed = true;
    };
  }, [paper, page, isPDF, view]);
  function select() {
    const s = window.getSelection();
    if (!s?.rangeCount || !s.toString().trim()) return;
    const r = s.getRangeAt(0);
    const node = r.startContainer;
    const el = (node instanceof Element ? node : node.parentElement)?.closest(
      "[data-chunk]",
    );
    if (!el || !el.contains(r.endContainer)) return;
    const before = r.cloneRange();
    before.selectNodeContents(el);
    before.setEnd(r.startContainer, r.startOffset);
    setSelection({
      quote: r.toString(),
      start: before.toString().length,
      page,
      chunk: el.getAttribute("data-chunk")!,
      comment: "",
      id: crypto.randomUUID(),
    });
  }
  async function exportPDF() {
    setSaving(true);
    try {
      await editPDF(paper.file, spec, rotation, merge);
      setEdit(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="reader column">
      <div className="bar">
        <div className="switch">
          <button
            aria-pressed={view === "text"}
            onClick={() => setView("text")}
          >
            <BookOpen />
            Text
          </button>
          {isPDF && (
            <button
              aria-pressed={view === "pdf"}
              onClick={() => setView("pdf")}
            >
              <FileText />
              PDF
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <label className="page-no">
            {label}{" "}
            <select
              aria-label={label}
              value={page}
              onChange={(e) => go(+e.target.value)}
            >
              {Array.from({ length: count }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>{" "}
            / {count}
          </label>
          <button
            aria-label="Next page"
            disabled={page >= count}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        {isPDF && (
          <>
            <button
              title="Page tools"
              aria-label="Page tools"
              onClick={() => setEdit(true)}
            >
              <Scissors />
            </button>
            <button
              title="Edit PDF"
              aria-label="Edit PDF"
              onClick={() => openEditor(true)}
            >
              Edit
            </button>
            {editor &&
              createPortal(
                <Editor
                  paper={paper}
                  initial={page}
                  close={() => openEditor(false)}
                />,
                document.body,
              )}
          </>
        )}
      </div>
      <div
        className="reading-progress"
        role="progressbar"
        aria-label="Reading position"
        aria-valuenow={page}
        aria-valuemin={1}
        aria-valuemax={count}
      >
        <i style={{ width: (100 * page) / count + "%" }} />
      </div>
      <div className="scroll pagewrap" id="page-reader">
        {view === "text" ? (
          <article
            className="paper"
            onMouseUp={select}
            onTouchEnd={select}
            onKeyUp={select}
          >
            <div className="folio">
              {label} {page}{" "}
              <span>
                {paper.scans
                  ? "Includes OCR · check original"
                  : "Extracted text"}
              </span>
            </div>
            {rows.map((p) => {
              const marks = clips
                .filter((c) => c.chunk === p.chunk_id)
                .sort((a, b) => a.start - b.start);
              const start =
                p.chunk_id === focus && quote
                  ? p.text_snippet.indexOf(quote)
                  : -1;
              // Paint the transient citation independently of saved annotations.
              function excerpt(text: string, offset: number) {
                if (start < 0) return text;
                const left = Math.max(0, start - offset),
                  right = Math.min(text.length, start + quote.length - offset);
                if (left >= right) return text;
                return (
                  <>
                    {text.slice(0, left)}
                    <span className="quote-match">
                      {text.slice(left, right)}
                    </span>
                    {text.slice(right)}
                  </>
                );
              }
              let pos = 0;
              return (
                <p
                  data-chunk={p.chunk_id}
                  key={p.chunk_id}
                  id={"passage-" + p.chunk_id}
                  className={p.chunk_id === focus && start < 0 ? "lit" : ""}
                  dir="auto"
                >
                  {marks.map((c) => {
                    if (c.start < pos) return null;
                    const prefix = excerpt(
                      p.text_snippet.slice(pos, c.start),
                      pos,
                    );
                    pos = c.start + c.quote.length;
                    return (
                      <span key={c.id}>
                        {prefix}
                        <mark title={c.comment}>
                          {excerpt(c.quote, c.start)}
                        </mark>
                      </span>
                    );
                  })}
                  {excerpt(p.text_snippet.slice(pos), pos)}
                </p>
              );
            })}
            {dois(rows.map((row) => row.text_snippet).join(" ")).map((doi) => (
              <a
                key={doi}
                className="block my-3 text-sm underline break-all"
                target="_blank"
                rel="noreferrer"
                href={"https://doi.org/" + doi}
              >
                Open cited DOI · {doi} ↗
              </a>
            ))}
            {!rows.length && <small>No readable text on this page.</small>}
          </article>
        ) : (
          <>
            {error ? (
              <p role="alert">{error}</p>
            ) : (
              ready !== page && <p role="status">Rendering page…</p>
            )}
            <canvas
              ref={canvas}
              aria-label={"PDF page " + page}
              style={{
                width: zoom + "%",
                maxWidth: "none",
                display: ready === page ? "block" : "none",
              }}
            />
          </>
        )}
      </div>
      <div className="bar bottom">
        {view === "text" ? (
          <>
            <small>
              {selection
                ? selection.quote.slice(0, 36) + "…"
                : "Select text to ask about it or highlight it"}
            </small>
            {selection && (
              <button
                className="ask-selection"
                disabled={busy}
                onClick={() => {
                  discuss(selection);
                  setSelection(undefined);
                  window.getSelection()?.removeAllRanges();
                }}
              >
                <ScanEye />
                {generative ? "Ask AI" : "Find related"}
              </button>
            )}
            <button
              disabled={!selection}
              onClick={() => {
                if (selection) {
                  add(selection);
                  setSelection(undefined);
                  window.getSelection()?.removeAllRanges();
                }
              }}
            >
              <Highlighter />
              Highlight
            </button>
          </>
        ) : (
          <>
            <button
              disabled={zoom <= 75}
              aria-label="Zoom out"
              onClick={() => setZoom(zoom - 25)}
            >
              <ZoomOut />
            </button>
            {zoom}%
            <button
              disabled={zoom >= 225}
              aria-label="Zoom in"
              onClick={() => setZoom(zoom + 25)}
            >
              <ZoomIn />
            </button>
            {cloud && (
              <button
                disabled={ready !== page || busy}
                onClick={() =>
                  analyze(
                    canvas.current!.toDataURL("image/jpeg", 0.76).split(",")[1],
                    {
                      page,
                      chunk_id: "image-" + page,
                      text_snippet: "Page image " + page,
                    },
                  )
                }
              >
                <ScanEye />
                Analyze page
              </button>
            )}
          </>
        )}
      </div>
      <Dialog open={edit} title="Edit a copy" onClose={() => setEdit(false)}>
        <p className="muted text-sm">
          Extract, reorder or delete pages by listing the ones to keep. The
          original stays unchanged.
        </p>
        <label className="block my-4">
          Page order
          <input
            value={spec}
            onChange={(e) => setSpec(e.target.value)}
            placeholder="3, 1-2"
          />
        </label>
        <label>
          Rotate selected pages{" "}
          <select
            value={rotation}
            onChange={(e) => setRotation(+e.target.value)}
          >
            {[0, 90, 180, 270].map((x) => (
              <option key={x} value={x}>
                {x}°
              </option>
            ))}
          </select>
        </label>
        <label className="block my-4">
          Append another PDF{" "}
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => setMerge(e.target.files?.[0])}
          />
        </label>
        <button className="primary" disabled={saving} onClick={exportPDF}>
          {saving ? "Preparing…" : "Download edited PDF"}
        </button>
      </Dialog>
    </div>
  );
}
