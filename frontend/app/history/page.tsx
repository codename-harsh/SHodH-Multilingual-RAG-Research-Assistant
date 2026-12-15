"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useWorkspace } from "@/components/auth-gate";
import { api } from "@/lib/api";
import { localLogs, type Entry } from "@/lib/library";

export default function History() {
  const { ai, docs, loading, profile } = useWorkspace();
  const [rows, setRows] = useState<Entry[]>([]);
  const [status, setStatus] = useState("Opening history…");
  useEffect(() => {
    if (loading) return;
    (ai ? api<Entry[]>("/query_logs?limit=100") : localLogs())
      .then((entries) => {
        setRows(entries);
        setStatus("Your saved questions and answers will appear here.");
      })
      .catch((e) => setStatus(e.message));
  }, [ai, loading]);
  const recent = rows.filter(
    (row, i) =>
      !row.conversation ||
      rows.findIndex((r) => r.conversation === row.conversation) === i,
  );
  return (
    <section className="glass panel">
      <header>
        <h1>History</h1>
        <Link className="primary" href="/chat">
          New search
        </Link>
      </header>
      <p className="muted mb-6">
        {ai
          ? "Shared AI workspace · Recent answers"
          : profile.id
            ? "Cloud workspace · Recent conversations"
            : "This browser · Recent conversations"}
      </p>
      {recent.map((r) => (
        <Link className="row" key={r.id} href={"/chat?entry=" + r.id}>
          <div className="min-w-0 flex-1">
            <b className="block truncate">{r.question}</b>
            <p className="line-clamp-2 my-2 text-blue-100">{r.answer}</p>
            <small>
              {docs.find((d) => d.id === r.doc_id)?.filename || "Saved answer"}{" "}
              · {new Date(r.created_at).toLocaleString()}
            </small>
          </div>
          <ArrowUpRight size={16} />
        </Link>
      ))}
      {!rows.length && <div className="empty">{status}</div>}
    </section>
  );
}
