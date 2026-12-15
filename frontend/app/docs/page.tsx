"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, FileText, Plus, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/auth-gate";
import { Dialog } from "@/components/ui/dialog";
import { removePaper, type Paper } from "@/lib/library";
import { FindInWorkspace, WorkspaceTitle } from "@/components/workspace-title";
import { api } from "@/lib/api";

export default function Docs() {
  const { docs, ai, refresh, loading, busy, profile } = useWorkspace();
  const [refreshing, setRefreshing] = useState(false);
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
    <section className="workspace-index library-index">
      <WorkspaceTitle section="Library">
        {ai
          ? "Shared AI workspace"
          : profile.id
            ? "Cloud workspace"
            : "Stored in this browser"}{" "}
        · {docs.length} {docs.length === 1 ? "document" : "documents"}
      </WorkspaceTitle>
      <div className="index-controls">
        <FindInWorkspace
          value={filter}
          change={setFilter}
          placeholder="Find a document or project"
        />
        <button
          className="icon refresh-index"
          aria-label="Refresh"
          title="Refresh"
          disabled={refreshing || loading}
          onClick={async () => {
            setRefreshing(true);
            try {
              await refresh();
            } finally {
              setRefreshing(false);
            }
          }}
        >
          <RefreshCw className={refreshing ? "animate-spin" : ""} size={17} />
        </button>
        <Link className="primary" href="/upload">
          <Plus size={17} /> Add file
        </Link>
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
            <span className="index-symbol">
              <FileText size={19} />
            </span>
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
              className="icon remove-file"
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
        <div className="index-empty" role="status">
          <FileText size={23} />
          <div>
            {loading ? (
              "Opening library…"
            ) : filter ? (
              "No documents match this search."
            ) : (
              <>
                <strong>Your library is empty.</strong>
                <span>Add a file or try the sample PDF in Studio.</span>
              </>
            )}
          </div>
          {!loading && !filter && (
            <Link href="/chat">
              Open Studio <ArrowUpRight size={16} />
            </Link>
          )}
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
