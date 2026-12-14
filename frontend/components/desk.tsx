"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  FileText,
  LoaderCircle,
  Paperclip,
  Plus,
  Sparkles,
  X,
  Languages,
  ScanText,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "./auth-gate";
import { Dialog } from "./ui/dialog";
import { api } from "@/lib/api";
import {
  indexPDF,
  localLogs,
  logEntry,
  readPaper,
  type Entry,
} from "@/lib/library";
import { search } from "@/lib/search";

const sample = "Alpine Lakes.pdf";
const prompts = [
  "Why are some lakes turquoise?",
  "What is a thermocline?",
  "How do you measure clarity?",
];

function Answer({ entry, ai }: { entry: Entry; ai: boolean }) {
  const [copied, setCopied] = useState(false);
  const citations = entry.citations ?? [];
  return (
    <article className="answer">
      <h2 dir="auto">{entry.question}</h2>
      <div className="flex items-center gap-2 text-xs text-blue-200 mb-4">
        {ai ? <Sparkles size={16} /> : <ScanText size={16} />}
        {entry.model || (ai ? "AI answer" : "Browser search")}
        <button
          className="ml-auto icon"
          aria-label="Copy answer"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(entry.answer);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            } catch {
              toast.error("Select the answer to copy it manually.");
            }
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <p dir="auto" className="whitespace-pre-wrap leading-7">
        {entry.answer
          .split(/(\[\s*page\s+\d+\s*,\s*chunk\s+[^\]]+\]|\*\*[^*]+\*\*)/gi)
          .map((part, i) => {
            if (part.startsWith("**"))
              return <strong key={i}>{part.slice(2, -2)}</strong>;
            const m = part.match(
              /^\[\s*page\s+(\d+)\s*,\s*chunk\s+([^\]]+)\]/i,
            );
            if (!m) return part;
            const j = citations.findIndex(
              (c) => c.page === Number(m[1]) && c.chunk_id === m[2].trim(),
            );
            return j < 0 ? (
              part
            ) : (
              <button
                key={i}
                className="cite"
                onClick={() => {
                  const el = document.getElementById(
                    entry.id + "-" + j,
                  ) as HTMLDetailsElement;
                  el.open = true;
                  el.scrollIntoView({ block: "nearest" });
                  el.querySelector("summary")?.focus();
                }}
              >
                p. {m[1]}
              </button>
            );
          })}
      </p>
      {citations.length > 0 && (
        <h3 className="mt-6 mb-2 text-xs font-semibold">
          Sources · {citations.length}
        </h3>
      )}
      {citations.map((c, i) => (
        <details id={entry.id + "-" + i} key={i}>
          <summary>
            <FileText size={15} />
            Page {c.page}
            <span>{c.chunk_id}</span>
            <ChevronDown size={15} className="ml-auto" />
          </summary>
          <p dir="auto" className="px-4 pb-4 text-sm leading-6 text-blue-100">
            {c.text_snippet}
          </p>
        </details>
      ))}
    </article>
  );
}

export function Desk() {
  const { docs, ai, settings, refresh, busy, setBusy, loading } =
    useWorkspace();
  const path = usePathname();
  const [doc, setDoc] = useState("");
  const [question, setQ] = useState("");
  const [turns, setTurns] = useState<Entry[]>([]);
  const [progress, setProgress] = useState("");
  const [problem, setProblem] = useState("");
  const [picker, setPicker] = useState(false);
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const last = useRef<HTMLDivElement>(null);
  const available = docs.filter(
    (x) => x.status === "complete" && x.n_chunks > 0,
  );
  const selected = available.find((x) => x.id === doc);
  const uploading = path === "/upload";
  useEffect(() => {
    if (loading) return;
    const params = new URLSearchParams(location.search);
    const id = params.get("doc");
    const log = params.get("entry");
    if (id && docs.some((d) => d.id === id && d.status === "complete")) setDoc(id);
    let cancelled = false;
    if (log && !turns.length)
      (ai ? api<Entry[]>("/query_logs?limit=100") : localLogs())
        .then((rows) => {
          if (cancelled) return;
          const entry = rows.find((x) => x.id === log);
          if (entry) {
            setDoc(entry.doc_id);
            setTurns([entry]);
          } else setProblem("That answer is no longer in recent history.");
        })
        .catch((e) => {
          if (!cancelled) setProblem(e.message);
        });
    return () => {
      cancelled = true;
    };
  }, [loading, ai, docs, turns.length]);
  useEffect(() => {
    if (ai || !doc) return;
    let url = "",
      cancelled = false;
    readPaper(doc)
      .then((p) => {
        if (p && !cancelled) {
          url = URL.createObjectURL(p.file);
          setPreview(url);
        }
      })
      .catch(() => setPreview(""));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      setPreview("");
    };
  }, [ai, doc]);
  useEffect(() => {
    if (turns.length) last.current?.scrollIntoView({ block: "start" });
  }, [turns.length]);
  function select(id: string) {
    setDoc(id);
    setPicker(false);
    setProblem("");
    setTurns([]);
    window.history.replaceState(
      null,
      "",
      path + (id ? "?doc=" + encodeURIComponent(id) : ""),
    );
    field.current?.focus();
  }
  async function upload(file?: File) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    setPicker(false);
    try {
      if (!file) {
        setProgress("Opening sample…");
        const r = await fetch("/alpine-lakes.pdf");
        if (!r.ok)
          throw new Error(
            "Sample could not load. Retry or select your own PDF.",
          );
        file = new File([await r.blob()], sample, { type: "application/pdf" });
      }
      if (file.size > 25 * 1024 * 1024)
        throw new Error("Choose a PDF up to 25 MB.");
      if ((await file.slice(0, 5).text()) !== "%PDF-")
        throw new Error("Please choose a valid PDF.");
      setProgress("Opening " + file.name + "…");
      let id = "";
      if (ai) {
        const form = new FormData();
        form.append("file", file);
        const job = await api<{ job_id: string; doc_id: string }>("/ingest", {
          method: "POST",
          body: form,
        });
        id = job.doc_id;
        const until = Date.now() + 300000;
        while (true) {
          const result = await api<{ status: string; error?: string }>(
            "/ingest/" + job.job_id,
          );
          if (result.status === "complete") break;
          if (result.status === "failed")
            throw new Error(
              result.error || "Indexing failed. Check your PDF and try again.",
            );
          if (Date.now() > until)
            throw new Error(
              "Indexing is taking longer than expected. Check Library for progress.",
            );
          setProgress(
            result.status === "queued"
              ? "Waiting for indexing…"
              : "Indexing pages…",
          );
          await new Promise((resolve) => setTimeout(resolve, 1400));
        }
      } else id = await indexPDF(file, setProgress);
      await refresh();
      select(id);
    } catch (e) {
      setProblem((e as Error).message);
      await refresh();
    } finally {
      setProgress("");
      setBusy(false);
    }
  }
  async function ask(text = question) {
    if (busy) return;
    if (!selected) {
      setPicker(true);
      return;
    }
    if (!text.trim()) {
      field.current?.focus();
      return;
    }
    const q = text.trim();
    setBusy(true);
    setProblem("");
    setProgress(
      ai ? "Finding evidence and writing an answer…" : "Searching pages…",
    );
    try {
      let result: Pick<Entry, "answer" | "citations" | "model">;
      if (ai)
        result = await api("/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doc_id: doc, question: q }),
        });
      else {
        const paper = await readPaper(doc);
        if (!paper)
          throw new Error("This document was removed. Choose another PDF.");
        result = search(paper.passages, q);
      }
      const entry = {
        id: crypto.randomUUID(),
        doc_id: doc,
        question: q,
        created_at: new Date().toISOString(),
        answer: result.answer,
        citations: result.citations,
        model: result.model,
      };
      setTurns((old) => [...old, entry]);
      setQ("");
      if (!ai)
        await logEntry(entry).catch(() =>
          toast.error("This answer could not be saved to history."),
        );
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setProgress("");
      setBusy(false);
    }
  }

  const active = turns.length > 0;
  return (
    <section
      className={active ? "desk reading" : "desk"}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (e.dataTransfer.files[0]) void upload(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        aria-label="Choose PDF"
        accept=".pdf,application/pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      {drag && <div className="drop">Drop a PDF to start</div>}
      {active ? (
        <div className="thread glass">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-sm">
              {selected?.filename || "Saved answer"}
            </span>
            <button
              disabled={busy}
              className="chip shrink-0"
              onClick={() => {
                setQ("");
                select("");
              }}
            >
              <Plus size={15} />
              New search
            </button>
          </div>
          {turns.map((entry, i) => (
            <div ref={i === turns.length - 1 ? last : undefined} key={entry.id}>
              <Answer entry={entry} ai={ai} />
            </div>
          ))}
        </div>
      ) : (
        <div className="intro">
          <div className="eyebrow">
            <span /> DOCUMENT RESEARCH <span />
          </div>
          <h1>
            {uploading && !doc ? (
              <>
                Add a <em>document.</em>
              </>
            ) : (
              <>
                Ask your <em>documents.</em>
              </>
            )}
          </h1>
          <p>
            {ai
              ? "Ask in your language and trace every answer back to the page."
              : "Find exact passages in your PDFs, with page citations."}
          </p>
        </div>
      )}
      <form
        className={"composer glass" + (active ? " sticky-box" : "")}
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <textarea
          ref={field}
          aria-label="Question"
          disabled={busy}
          value={question}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void ask();
            }
          }}
          rows={2}
          placeholder={
            ai
              ? "What would you like to know?"
              : "Ask a question or search for a phrase…"
          }
          maxLength={4000}
        />
        <div className="flex items-center gap-2">
          {selected ? (
            <button
              type="button"
              className="chip min-w-0"
              disabled={busy}
              onClick={() => setPicker(true)}
            >
              <FileText size={16} />
              <span className="truncate">{selected.filename}</span>
              <ChevronDown size={15} />
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              className="chip attach"
              onClick={() => input.current?.click()}
            >
              <Paperclip size={16} /> Upload PDF
            </button>
          )}
          {selected ? (
            <button
              type="button"
              className="icon"
              disabled={busy}
              aria-label="Detach document"
              onClick={() => select("")}
            >
              <X size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="library-btn"
              disabled={busy}
              onClick={() => setPicker(true)}
            >
              <BookOpen size={16} /> Library
            </button>
          )}
          <button
            type="submit"
            aria-label={selected ? "Send question" : "Select a PDF to ask"}
            className="send ml-auto"
            disabled={busy}
          >
            {busy ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}
          </button>
        </div>
      </form>
      {progress && (
        <div role="status" className="hint glass">
          <LoaderCircle className="animate-spin" size={15} />
          {progress}
        </div>
      )}
      {problem && (
        <div className="warning glass" role="alert">
          {problem} <button onClick={() => setProblem("")}>Dismiss</button>
        </div>
      )}
      {!active && !doc && !busy && (
        <div className="suggest">
          <button onClick={() => void upload()}>
            <FileText />
            Try sample PDF
            <ArrowUpRight />
          </button>
          <button onClick={settings}>
            {ai ? <Languages /> : <Sparkles />}
            {ai ? "Research mode" : "AI answers"}
            <ArrowUpRight />
          </button>
        </div>
      )}
      {selected && !active && !busy && (
        <div className="suggest">
          {(selected.filename === sample
            ? prompts
            : ai
              ? ["Summarize this document", "What are the key findings?"]
              : ["Summarize with excerpts"]
          ).map((q) => (
            <button
              key={q}
              onClick={() => {
                setQ(q);
                void ask(q);
              }}
            >
              {q}
              <ArrowUpRight />
            </button>
          ))}
        </div>
      )}
      {preview && (
        <a className="openpdf" target="_blank" rel="noopener" href={preview}>
          Open original PDF <ArrowUpRight size={13} />
        </a>
      )}
      <Dialog
        open={picker}
        onClose={() => setPicker(false)}
        title="Choose a document"
      >
        <button
          className="chip"
          onClick={() => {
            setPicker(false);
            input.current?.click();
          }}
        >
          <Paperclip size={16} />
          Upload PDF
        </button>
        <button className="chip ml-2" onClick={() => void upload()}>
          Try sample
        </button>
        <div className="mt-4">
          {available.map((d) => (
            <button className="row" key={d.id} onClick={() => select(d.id)}>
              <FileText size={17} />
              <span className="truncate">{d.filename}</span>
              {doc === d.id ? <Check size={16} /> : <Search size={16} />}
            </button>
          ))}
        </div>
        {!available.length && (
          <p className="muted mt-4 text-sm">
            Choose a text PDF up to 25 MB or explore the Alpine Lakes field
            guide.
          </p>
        )}
      </Dialog>
    </section>
  );
}
