"use client";
import { locationLabel } from "@/lib/research";
import { answerParts } from "@/lib/answer-parts";
import { community, publicLink } from "@/lib/web-search";
import dynamic from "next/dynamic";
const Studio = dynamic(() => import("./studio"), {
  ssr: false,
  loading: () => <div className="empty">Opening studio…</div>,
});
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
  Globe2,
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
import { WorkspaceTitle } from "./workspace-title";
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

export function Answer({
  entry,
  ai,
  jump,
}: {
  entry: Entry;
  ai: boolean;
  jump?: (c: NonNullable<Entry["citations"]>[number]) => void;
}) {
  const [copied, setCopied] = useState(false);
  const citations = entry.citations ?? [];
  function revealSource(index: number) {
    const source = citations[index];
    if (!source) return;
    if (jump) return jump(source);
    const details = document.getElementById(entry.id + "-" + index);
    if (details instanceof HTMLDetailsElement) {
      details.open = true;
      details.querySelector("summary")?.focus();
    }
  }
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
              const links = citations.flatMap((c, i) =>
                c.web && publicLink(c.web.url)
                  ? ["[S" + (i + 1) + "] " + c.web.url]
                  : !c.web && c.filename
                    ? [
                        "[S" +
                          (i + 1) +
                          "] " +
                          c.filename +
                          " · " +
                          locationLabel(c.filename) +
                          " " +
                          c.page,
                      ]
                    : [],
              );
              await navigator.clipboard.writeText(
                [entry.answer, ...links].join("\n"),
              );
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
      {entry.webQuery && (
        <div className="search-trace">
          <Globe2 size={14} />
          <span>{entry.webQuery}</span>
        </div>
      )}
      <p dir="auto" className="whitespace-pre-wrap leading-7">
        {answerParts(entry.answer).map(({ text: part, style }, i) => {
          if (style === "block" || style === "code")
            return (
              <code
                key={i}
                dir="ltr"
                className={style === "block" ? "lesson-code" : "inline-code"}
              >
                {part}
              </code>
            );
          const marker = part.match(/^\[S(\d+)\]$/i);
          if (marker) {
            const c = citations[Number(marker[1]) - 1];
            if (c?.web) {
              const link = publicLink(c.web.url);
              return link ? (
                <a
                  className="cite web-cite"
                  key={i}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={c.filename}
                >
                  S{marker[1]} · {link.hostname.replace(/^www\./, "")} ↗
                </a>
              ) : null;
            }
            return c ? (
              <button
                className="cite"
                key={i}
                onClick={() => revealSource(Number(marker[1]) - 1)}
                title={c.filename}
              >
                S{marker[1]} · {locationLabel(c.filename, true)} {c.page}
              </button>
            ) : null;
          }
          const m = part.match(/^\[\s*page\s+(\d+)\s*,\s*chunk\s+([^\]]+)\]/i);
          if (!m) {
            if (style === "strong") return <strong key={i}>{part}</strong>;
            if (style === "em") return <em key={i}>{part}</em>;
            return part;
          }
          const j = citations.findIndex(
            (c) => c.page === Number(m[1]) && c.chunk_id === m[2].trim(),
          );
          return j < 0 ? (
            part
          ) : (
            <button key={i} className="cite" onClick={() => revealSource(j)}>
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
      {citations.map((c, i) => {
        if (c.web) {
          const link = publicLink(c.web.url);
          if (!link) return null;
          return (
            <details className="web-reference" id={entry.id + "-" + i} key={i}>
              <summary>
                <Globe2 size={15} />
                <span className="truncate">
                  S{i + 1} · {link.hostname.replace(/^www\./, "")}
                </span>
                {community(link.hostname) && <small>Community</small>}
                <ChevronDown size={15} className="ml-auto" />
              </summary>
              <div>
                <a href={link.href} target="_blank" rel="noopener noreferrer">
                  {c.filename} ↗
                </a>
                {c.web.date && <small>Published {c.web.date}</small>}
                <p dir="auto">{c.text_snippet}</p>
              </div>
            </details>
          );
        }
        return (
          <details id={entry.id + "-" + i} key={i}>
            <summary>
              <FileText size={15} />
              <span className="truncate">{c.filename}</span>{" "}
              {locationLabel(c.filename)} {c.page}
              <span>{c.chunk_id}</span>
              <ChevronDown size={15} className="ml-auto" />
            </summary>
            <p dir="auto" className="px-4 pb-4 text-sm leading-6 text-blue-100">
              {c.text_snippet}
              {jump && (
                <button className="chip mt-3" onClick={() => jump(c)}>
                  View passage
                </button>
              )}
            </p>
          </details>
        );
      })}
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
  const [address, setAddress] = useState("");
  const [urlOpen, setUrlOpen] = useState(false);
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
    if (
      id &&
      !ai &&
      params.get("sample") === "1" &&
      docs.some((d) => d.id === id && d.status === "complete")
    ) {
      try {
        const key = "sample-draft:" + id;
        const saved = sessionStorage.getItem(key);
        if (saved) setQ(saved.slice(0, 400));
        sessionStorage.removeItem(key);
      } catch {
        /* Storage is optional. */
      }
    }
    const log = params.get("entry");
    if (id && docs.some((d) => d.id === id && d.status === "complete"))
      setDoc(id);
    let cancelled = false;
    if (log && !turns.length)
      (ai ? api<Entry[]>("/query_logs?limit=100") : localLogs())
        .then((rows) => {
          if (cancelled) return;
          const entry = rows.find((x) => x.id === log);
          if (entry) {
            setDoc(entry.doc_id);
            setTurns(
              !ai && entry.conversation
                ? rows
                    .filter(
                      (e) =>
                        e.doc_id === entry.doc_id &&
                        e.conversation === entry.conversation,
                    )
                    .reverse()
                : [entry],
            );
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
        for (const timeout of [9000, 20000]) {
          try {
            const r = await fetch("/alpine-lakes.pdf?v=2", {
              signal: AbortSignal.timeout(timeout),
            });
            if (!r.ok) throw Error();
            const blob = await r.blob();
            if ((await blob.slice(0, 5).text()) !== "%PDF-") throw Error();
            file = new File([blob], sample, { type: "application/pdf" });
            break;
          } catch {
            setProgress("Retrying sample download…");
          }
        }
        if (!file)
          throw new Error(
            "Sample could not load. Retry or select your own file.",
          );
      }
      if (file.size > 25 * 1024 * 1024)
        throw new Error("Choose a file up to 25 MB.");
      if (ai && (await file.slice(0, 5).text()) !== "%PDF-")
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

  async function openURL() {
    setBusy(true);
    setProgress("Reading link…");
    setProblem("");
    try {
      const file = await (await import("@/lib/imports")).fromURL(address);
      setUrlOpen(false);
      setAddress("");
      await upload(file);
    } catch (e) {
      setProblem(
        e instanceof TypeError
          ? "This link blocks browser access or is invalid. Download and upload the file."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
      setProgress("");
    }
  }
  const active = turns.length > 0;
  if (!ai && selected)
    return (
      <Studio
        key={selected.id}
        paper={selected}
        initial={turns}
        start={question}
        exit={() => {
          setQ("");
          select("");
        }}
      />
    );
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
        aria-label="Choose document"
        accept={ai ? ".pdf,application/pdf" : ".pdf,.docx,.pptx,.txt,.csv"}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      {drag && <div className="drop">Drop a document to start</div>}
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
        <WorkspaceTitle section="Studio" upload={uploading && !doc}>
          {uploading && !doc ? (
            "Drop a file here or choose one from your device."
          ) : selected ? (
            selected.filename
          ) : (
            <>
              Ask in your language. Follow the answer <em>to its source.</em>
            </>
          )}
        </WorkspaceTitle>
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
              <Paperclip size={16} /> {ai ? "Upload PDF" : "Upload file"}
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
            aria-label={selected ? "Send question" : "Select a document to ask"}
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
      {!active && !doc && !busy && !ai && !uploading && !question && (
        <div className="starting-points" aria-label="Suggested questions">
          {[
            [
              "Key takeaways",
              "Summarize the key findings and show the source for each one.",
            ],
            [
              "Teach in Hinglish",
              "Mujhe ye document simple Hinglish mein padha do, examples ke saath.",
            ],
            [
              "Exam prep",
              "What should I revise first? Rank the important topics and suggest practice questions.",
            ],
          ].map(([label, prompt]) => (
            <button
              key={label}
              onClick={() => {
                setQ(prompt);
                field.current?.focus();
              }}
            >
              <Sparkles size={14} />
              {label}
            </button>
          ))}
        </div>
      )}
      {!active && !doc && !busy && (
        <div className="suggest">
          <button onClick={() => void upload()}>
            <FileText />
            Try sample PDF
            <ArrowUpRight />
          </button>
          {!ai ? (
            <button
              aria-expanded={urlOpen}
              onClick={() => setUrlOpen(!urlOpen)}
            >
              <Globe2 />
              Import URL
              <ArrowUpRight />
            </button>
          ) : (
            <button onClick={settings}>
              <Languages />
              Research mode
            </button>
          )}
        </div>
      )}
      {!ai && !busy && !active && (
        <>
          <small className="format-line">
            PDF · DOCX · PPTX · TXT · CSV &nbsp; / &nbsp; Up to 25 MB
          </small>
          {urlOpen && (
            <form
              className="linkbox glass"
              onSubmit={(e) => {
                e.preventDefault();
                void openURL();
              }}
            >
              <input
                type="url"
                required
                autoFocus
                aria-label="Public HTTPS link"
                placeholder="Public HTTPS link"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <button className="primary">Import</button>
            </form>
          )}
        </>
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
      {!active &&
        !loading &&
        !busy &&
        !doc &&
        !uploading &&
        !ai &&
        available.length > 0 && <ContinueReading docs={available} />}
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
          {ai ? "Upload PDF" : "Upload file"}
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
            Choose a file up to 25 MB or explore the Alpine Lakes field guide.
          </p>
        )}
      </Dialog>
    </section>
  );
}

function ContinueReading({
  docs,
}: {
  docs: { filename: string; id: string }[];
}) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [query, filter] = useState("");
  useEffect(() => {
    let live = true;
    localLogs()
      .then((entries) => {
        if (live) setRows(entries);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const text = query.trim().toLowerCase();
  const recents = docs
    .map((doc) => {
      const entry = rows.find(
        (row) =>
          row.doc_id === doc.id &&
          (!text ||
            doc.filename.toLowerCase().includes(text) ||
            row.question.toLowerCase().includes(text)),
      );
      return { doc, entry };
    })
    .filter(
      ({ doc, entry }) => entry || doc.filename.toLowerCase().includes(text),
    )
    .sort((a, b) =>
      (b.entry?.created_at || "").localeCompare(a.entry?.created_at || ""),
    );
  return (
    <div className="resume-list">
      <div>
        <h2>Pick up where you left off</h2>
        <label>
          <Search size={15} />
          <input
            type="search"
            value={query}
            onChange={(e) => filter(e.target.value)}
            placeholder="Find a file or question"
            aria-label="Find a file or question"
          />
        </label>
      </div>
      {recents.slice(0, text ? 12 : 3).map(({ doc, entry }) => (
        <a
          key={doc.id}
          href={
            "/chat?" +
            (entry
              ? "entry=" + encodeURIComponent(entry.id)
              : "doc=" + encodeURIComponent(doc.id))
          }
        >
          <FileText size={19} />
          <span>
            <b>{doc.filename}</b>
            <small dir="auto">{entry?.question || "Open document"}</small>
          </span>
          <ArrowUpRight size={18} />
        </a>
      ))}
      {!recents.length && <p>No matching file or question.</p>}
    </div>
  );
}
