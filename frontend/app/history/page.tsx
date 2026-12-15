"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { FindInWorkspace, WorkspaceTitle } from "@/components/workspace-title";
import { ArrowUpRight, History as Clock, Plus } from "lucide-react";
import { useWorkspace } from "@/components/auth-gate";
import { filterHistory } from "@/lib/history-filter";
import { api } from "@/lib/api";
import { localLogs, type Entry } from "@/lib/library";

export default function History() {
  const { ai, docs, loading, profile } = useWorkspace();
  const [filter, setFilter] = useState("");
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
  }, [ai, loading]);
  const recent = filterHistory(rows, docs, filter);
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
      {recent.map((r) => (
        <Link className="row" key={r.id} href={"/chat?entry=" + r.id}>
          <span className="index-symbol">
            <Clock size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block truncate">{r.question}</b>
            <p className="line-clamp-2 my-2 muted">{r.answer}</p>
            <small>
              {docs.find((d) => d.id === r.doc_id)?.filename || "Saved answer"}{" "}
              · {new Date(r.created_at).toLocaleString()}
            </small>
          </div>
          <ArrowUpRight size={16} />
        </Link>
      ))}
      {!recent.length && (
        <div className="index-empty" role="status">
          <Clock size={23} />
          <div>
            {rows.length ? "No conversations match this search." : status}
          </div>
        </div>
      )}
    </section>
  );
}
