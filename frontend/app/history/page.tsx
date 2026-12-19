"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { FindInWorkspace, WorkspaceTitle } from "@/components/workspace-title";
import { ArrowUpRight, History as Clock, Plus, Quote } from "lucide-react";
import { useWorkspace } from "@/components/auth-gate";
import { filterHistory } from "@/lib/history-filter";
import { api } from "@/lib/api";
import { localLogs, type Entry } from "@/lib/library";

export default function History() {
  const { ai, docs, loading, profile } = useWorkspace();
  const [filter, setFilter] = useState("");
  const [kind, choose] = useState("All");
  const [rows, setRows] = useState<Entry[]>([]);
  const [status, setStatus] = useState("Opening history…");
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setRows([]);
    setStatus("Opening history…");
    (ai ? api<Entry[]>("/query_logs?limit=100") : localLogs())
      .then((entries) => {
        if (cancelled) return;
        setRows(entries);
        setStatus("Your saved questions and answers will appear here.");
      })
      .catch((e) => {
        if (!cancelled) setStatus(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [ai, loading, profile.id]);
  const recent = filterHistory(
    rows.filter(
      (r) =>
        kind === "All" ||
        (kind === "Cited"
          ? r.citations?.length
          : kind === "Study"
            ? r.study || r.artifact
            : r.webQuery),
    ),
    docs,
    filter,
  );
  const date = (r: Entry) =>
    new Date(r.created_at).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return (
    <section className="workspace-index history-index">
      <WorkspaceTitle section="History">
        {ai
          ? "Recent answers from the shared workspace"
          : profile.id
            ? "Conversations in your cloud workspace"
            : "Conversations saved in this browser"}
      </WorkspaceTitle>
      <div className="index-controls">
        <FindInWorkspace
          value={filter}
          change={setFilter}
          placeholder="Search questions, answers or documents"
        />
        <Link className="primary" href="/chat">
          <Plus size={16} />
          New search
        </Link>
      </div>
      {!!rows.length && (
        <div
          className="reading-switch"
          role="group"
          aria-label="Filter history"
        >
          {["All", "Cited", "Study", "Web"].map((label) => (
            <button
              key={label}
              onClick={() => choose(label)}
              aria-pressed={kind === label}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {recent.map((r, i) => (
        <div
          key={r.id}
          className="time-entry"
          style={{ "--order": Math.min(i, 8) } as React.CSSProperties}
        >
          {(!i || date(r) !== date(recent[i - 1])) && <h2>{date(r)}</h2>}
          <Link className="row" href={"/chat?entry=" + r.id}>
            <span className="index-symbol">
              <Clock size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block truncate">{r.question}</b>
              <p className="line-clamp-2 my-2 muted">{r.answer}</p>
              <small>
                {docs.find((d) => d.id === r.doc_id)?.filename ||
                  "Saved answer"}{" "}
                ·{" "}
                {new Date(r.created_at).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {!!r.citations?.length && (
                  <span className="trace-count">
                    <Quote size={12} />
                    {r.citations.length}{" "}
                    {r.citations.length === 1 ? "source" : "sources"}
                  </span>
                )}
              </small>
            </div>
            <ArrowUpRight size={16} />
          </Link>
        </div>
      ))}
      {!recent.length && (
        <div className="index-empty" role="status">
          <Clock size={23} />
          <div>
            {rows.length ? (
              "No conversations match this search."
            ) : status.startsWith("Your saved") ? (
              <>
                <strong>
                  Return to a <em>conversation.</em>
                </strong>
                Ask a question in Studio to save your first answer here.
              </>
            ) : (
              status
            )}
          </div>
          {rows.length ? (
            <button
              onClick={() => {
                choose("All");
                setFilter("");
              }}
            >
              Clear filters
            </button>
          ) : (
            <Link href="/chat">
              Open Studio <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
