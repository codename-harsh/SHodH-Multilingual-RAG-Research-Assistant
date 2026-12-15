"use client";
import { useState, useEffect, useMemo } from "react";
import { Dialog } from "./ui/dialog";
import { flashcard, studyPassages, locationLabel } from "@/lib/research";
import { quizRows } from "@/lib/intent";
import { localLogs, type Passage, type Paper, type Entry } from "@/lib/library";
import { download } from "@/lib/outputs";
import { toast } from "sonner";
export function Quiz({
  rows,
  go,
  done,
  change,
}: {
  rows: Passage[];
  go: (p: Passage) => void;
  done: string[];
  change: (ids: string[]) => void;
}) {
  const qs = useMemo(
    () => quizRows(studyPassages(rows, 48), flashcard),
    [rows],
  );
  const [answers, set] = useState<Record<number, string>>({});
  if (!qs.length)
    return (
      <p>
        No usable questions found. Choose another chapter or check the extracted
        text.
      </p>
    );
  return (
    <>
      <h2>Practice quiz</h2>
      <small>
        Choose the missing term from the source.{" "}
        {qs.filter((q) => done.includes(q.row.chunk_id)).length} of {qs.length}{" "}
        mastered
      </small>
      {qs.map(({ row, key, quiz, options }, i) => (
        <article className="quiz-av" key={row.chunk_id}>
          <b>
            {i + 1}. {quiz}
          </b>
          <div>
            {options.length > 1 ? (
              options.map((o) => (
                <button
                  className="chip"
                  key={o}
                  onClick={() => choose(i, o, key, row.chunk_id)}
                >
                  {o}
                </button>
              ))
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  choose(
                    i,
                    String(new FormData(e.currentTarget).get("term"))
                      .trim()
                      .toLowerCase(),
                    key,
                    row.chunk_id,
                  );
                }}
              >
                <input name="term" aria-label="Missing term" required />
                <button>Check</button>
              </form>
            )}
          </div>
          {answers[i] && (
            <p role="status">
              {answers[i] === key ? "Correct" : "Try again"} ·{" "}
              <button onClick={() => go(row)}>Read source</button>
            </p>
          )}
        </article>
      ))}
    </>
  );
  function choose(i: number, s: string, key: string, id: string) {
    set({ ...answers, [i]: s });
    if (s === key && !done.includes(id)) change([...done, id]);
  }
}
export function Palette({
  open,
  close,
  rows,
  go,
  actions,
}: {
  open: boolean;
  close: () => void;
  rows: Passage[];
  go: (p: Passage) => void;
  actions: [string, () => void][];
}) {
  const [q, filter] = useState("");
  const query = q.trim().toLowerCase();
  const items = actions.filter(([name]) => name.toLowerCase().includes(query));
  if (query)
    for (const p of rows
      .filter((p) => p.text_snippet.toLowerCase().includes(query))
      .slice(0, 20)) {
      const i = p.text_snippet.toLowerCase().indexOf(query);
      items.push([
        p.chunk_id + " · " + p.text_snippet.slice(Math.max(0, i - 22), i + 85),
        () => go(p),
      ]);
    }
  return (
    <Dialog open={open} title="Tools & passages" onClose={close}>
      <input
        autoFocus
        value={q}
        placeholder="Search document text or commands"
        aria-label="Find tools or passages"
        onChange={(e) => filter(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && items[0]) {
            close();
            items[0][1]();
          }
        }}
      />
      {items.map(([n, fn], i) => (
        <button
          key={i}
          className="row w-full text-left"
          onClick={() => {
            close();
            fn();
          }}
        >
          {n}
        </button>
      ))}
      {!items.length && <p>No commands or passages found.</p>}
    </Dialog>
  );
}
export function Tabs({
  docs,
  id,
  active,
  busy,
}: {
  docs: Paper[];
  id: string;
  active?: Entry;
  busy: boolean;
}) {
  const [logs, set] = useState<Entry[]>([]);
  useEffect(() => {
    localLogs()
      .then((rows) =>
        set(
          rows
            .filter(
              (r, i) =>
                r.doc_id === id &&
                rows.findIndex(
                  (x) => (x.conversation || x.id) === (r.conversation || r.id),
                ) === i,
            )
            .slice(0, 5),
        ),
      )
      .catch(() => {});
  }, [id, active]);
  return (
    <div className="tabs-av">
      {docs
        .filter((x) => x.id !== id)
        .slice(0, 5)
        .map((d) => (
          <button
            disabled={busy}
            key={d.id}
            onClick={() => location.assign("/chat?doc=" + d.id)}
          >
            {d.filename}
          </button>
        ))}
      {logs.map((r) => (
        <button
          disabled={busy}
          key={r.id}
          aria-pressed={
            !!active &&
            (active.conversation || active.id) === (r.conversation || r.id)
          }
          onClick={() => location.assign("/chat?entry=" + r.id)}
        >
          {r.question}
        </button>
      ))}
      {active && (
        <button
          disabled={busy}
          onClick={() => location.assign("/chat?doc=" + id)}
        >
          + New chat
        </button>
      )}
    </div>
  );
}
export function Artifact({
  entry,
  save,
  regen,
}: {
  entry: Entry;
  save: (text: string) => void;
  regen: () => void;
}) {
  const [text, edit] = useState(entry.answer);
  const lines = text
    .split("\n")
    .filter((s) => s.includes("|") && !/^\s*\|?[\s:|-]+$/.test(s));
  return (
    <details className="artifact-av" open>
      <summary>Working draft · {entry.artifact}</summary>
      {lines.length > 1 && (
        <div className="overflow-auto">
          <table>
            <tbody>
              {lines.map((row, i) => (
                <tr key={i}>
                  {row
                    .replace(/^\||\|$/g, "")
                    .split("|")
                    .map((cell, j) => (
                      <td key={j}>{cell}</td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <textarea
        aria-label="Edit draft"
        rows={7}
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="bar">
        <button onClick={() => save(text)}>Save draft</button>
        <button onClick={regen}>Regenerate</button>
        <button
          onClick={() =>
            download(
              text +
                "\n\n" +
                entry.citations
                  ?.map(
                    (c, i) =>
                      "[S" +
                      (i + 1) +
                      "] " +
                      c.filename +
                      " · " +
                      locationLabel(c.filename) +
                      " " +
                      c.page,
                  )
                  .join("\n"),
              entry.artifact === "slides" ? "pptx" : "md",
            ).catch(() => toast.error("Export failed"))
          }
        >
          Download {entry.artifact === "slides" ? "PPTX" : "MD"}
        </button>
      </div>
    </details>
  );
}
