"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, FileText, Plus, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/auth-gate";
import { Dialog } from "@/components/ui/dialog";
import { removePaper, type Paper } from "@/lib/library";
import { api } from "@/lib/api";

export default function Docs() {
  const { docs, ai, refresh, loading, busy } = useWorkspace();
  const [filter, setFilter] = useState("");
  const [target, setTarget] = useState<Paper | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (
      !ai ||
      !docs.some(
        (d) =>
          ["queued", "processing"].includes(d.status) &&
          Date.now() - Date.parse(d.uploaded_at) < 300000,
      )
    )
      return;
    const timer = setTimeout(refresh, 3000);
    return () => clearTimeout(timer);
  }, [ai, docs, refresh]);
  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      if (ai) await api("/documents/" + target.id, { method: "DELETE" });
      else await removePaper(target.id);
      setTarget(null);
      await refresh();
      toast.success("Document removed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }
  const filtered = docs.filter((d) =>
    ((d.project || "") + " " + d.filename)
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return (
    <section className="panel glass">
      <header>
        <h1>Library</h1>
        <Link className="primary" href="/upload">
          <Plus size={17} />
          Add file
        </Link>
      </header>
      <p className="muted">
        {ai ? "Shared AI workspace" : "Stored in this browser"} · {docs.length}{" "}
        documents
      </p>
      <div className="my-5 flex gap-3">
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Find a document or project"
          aria-label="Find a document"
        />
        <button
          className="icon"
          aria-label="Refresh"
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {filtered.map((d) => {
        const ready = d.status === "complete" && d.n_chunks > 0;
        const status =
          ["queued", "processing"].includes(d.status) &&
          Date.now() - Date.parse(d.uploaded_at) > 300000
            ? "Delayed · refresh to check"
            : d.status;
        const info = (
          <>
            <FileText size={19} />
            <span className="min-w-0">
              <b className="block truncate">{d.filename}</b>
              <small>
                {d.project && d.project + " · "}
                {ready ? d.n_chunks + " passages" : status} ·{" "}
                {new Date(d.uploaded_at).toLocaleDateString()}
              </small>
            </span>
          </>
        );
        return (
          <div key={d.id} className="row">
            {ready ? (
              <Link className="doc" href={"/chat?doc=" + d.id}>
                {info}
                <ArrowUpRight className="ml-auto" size={17} />
              </Link>
            ) : (
              <div className="doc">{info}</div>
            )}
            <button
              className="icon"
              disabled={busy || d.status === "processing"}
              aria-label={"Remove " + d.filename}
              onClick={() => setTarget(d)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        );
      })}
      {!filtered.length && (
        <div className="empty">
          {loading
            ? "Opening library…"
            : filter
              ? "No matching documents."
              : "Your documents will appear here."}
        </div>
      )}
      <Dialog
        open={!!target}
        onClose={() => setTarget(null)}
        title="Remove document?"
      >
        <p className="muted break-words">
          {target?.filename}{" "}
          {ai
            ? "will be removed from the shared index. Saved answers remain."
            : "and its saved notes and answers will be deleted from this browser."}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="chip" onClick={() => setTarget(null)}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={deleting}
            onClick={() => void remove()}
          >
            Remove
          </button>
        </div>
      </Dialog>
    </section>
  );
}
