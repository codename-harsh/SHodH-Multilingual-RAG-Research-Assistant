"use client";
import { useState, useEffect } from "react";
import { WorkspaceTitle } from "@/components/workspace-title";
import {
  ArrowUpRight,
  Bookmark,
  Copy,
  Search,
  MountainSnow,
  Languages,
  Orbit,
} from "lucide-react";
import { newResults, openAlexRows } from "@/lib/catalogue";
import { toast } from "sonner";
import { get, set } from "@/lib/store";
type Work = {
  title: string;
  year: number;
  authors?: string[];
  url: string;
  retracted?: boolean;
  open?: string;
};
function parse(xml: string) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror"))
    throw Error("Invalid catalogue response.");
  return Array.from(doc.querySelectorAll("entry"), (e) => ({
    title: e.querySelector("title")?.textContent?.trim() || "",
    url:
      e.querySelector("id")?.textContent?.replace("http://", "https://") || "",
    open: e
      .querySelector("link[title='pdf']")
      ?.getAttribute("href")
      ?.replace("http://", "https://"),
    year: Number(e.querySelector("published")?.textContent?.slice(0, 4)),
    authors: Array.from(
      e.querySelectorAll("author name"),
      (a) => a.textContent || "",
    ).slice(0, 4),
  }));
}
type Watch = { q: string; via: string; seen: string[] };
const watchKey = "anvyrith-alerts";
const key = (w: Watch) => w.via + ":" + w.q.trim().toLowerCase();
async function catalogue(q: string, via: string) {
  const r = await fetch(
    "/api/discover?via=" + via + "&q=" + encodeURIComponent(q),
    { signal: AbortSignal.timeout(18000) },
  );
  const data = await r.json();
  let hits: Work[];
  if (!r.ok && via === "openalex" && r.status === 503) {
    // The hosting network and the reader may have different public catalogue quotas.
    const direct = await fetch(
      "https://api.openalex.org/works?per_page=10&search=" +
        encodeURIComponent(q.trim()),
      {
        signal: AbortSignal.timeout(12000),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      },
    );
    if (!direct.ok) throw Error(data.detail);
    hits = openAlexRows(await direct.json());
  } else {
    if (!r.ok) throw Error(data.detail);
    hits = data.xml ? parse(data.xml) : data.rows;
  }
  return newResults(
    hits.filter((x) => x.title && x.url),
    [],
  );
}
export default function Discover() {
  const [ordering, sort] = useState("recent");
  const [accessible, onlyOpen] = useState(false);
  const [watches, setWatches] = useState<Watch[]>([]);
  const [last, setLast] = useState<Watch>();
  const [updates, setUpdates] = useState<Record<string, Work[] | null>>({});
  useEffect(() => {
    let open = true;
    get<Watch[]>(watchKey)
      .then((items = []) => {
        if (!open) return;
        setWatches(items);
        for (const w of items) {
          const record = (hits: Work[] | null) => {
            if (open) setUpdates((prev) => ({ ...prev, [key(w)]: hits }));
          };
          catalogue(w.q, w.via)
            .then((hits) => record(newResults(hits, w.seen)))
            .catch(() => record(null));
        }
      })
      .catch(() => toast.error("Saved topics unavailable."));
    return () => {
      open = false;
    };
  }, []);
  async function persist(items: Watch[]) {
    try {
      await set(watchKey, items);
      setWatches(items);
    } catch {
      toast.error("Could not update saved topics.");
    }
  }

  const [q, query] = useState(""),
    [via, source] = useState("crossref"),
    [rows, results] = useState<Work[]>([]),
    [saved, save] = useState<Work[]>([]),
    [msg, message] = useState(""),
    [busy, setBusy] = useState(false),
    [view, show] = useState(false);
  useEffect(() => {
    get<Work[]>("anvyrith-reading")
      .then((x) => save(x || []))
      .catch(() => message("Reading list unavailable."));
  }, []);
  async function search(topic = q) {
    if (!topic.trim() || busy) return;
    show(false);
    onlyOpen(false);
    setBusy(true);
    message("Searching…");
    results([]);
    setLast(undefined);
    try {
      const hits = await catalogue(topic, via);
      results(hits);
      setLast({ q: topic, via, seen: hits.map((w) => w.url) });
      message(hits.length ? "" : "No records. Try a different query.");
    } catch (e) {
      message(
        e instanceof TypeError
          ? "Catalogue unreachable. Try a different source."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  const pool = view ? saved : rows;
  const hasOpen = pool.some((p) => p.open?.startsWith("https://"));
  const visible = pool.filter(
    (x) => !accessible || !hasOpen || x.open?.startsWith("https://"),
  );
  if (ordering === "recent") visible.sort((a, b) => b.year - a.year);
  return (
    <section className="workspace-index discover">
      <WorkspaceTitle section="Discover">
        Find papers across <em>Crossref, OpenAlex and arXiv.</em>
      </WorkspaceTitle>
      <form
        className="index-controls"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <div className="index-filter">
          <Search size={18} aria-hidden />
          <input
            aria-label="Topic or paper"
            placeholder="Topic or paper title"
            required
            maxLength={140}
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </div>
        <select
          aria-label="Catalogue"
          value={via}
          onChange={(e) => source(e.target.value)}
        >
          <option value="openalex">OpenAlex</option>
          <option value="crossref">Crossref</option>
          <option value="arxiv">arXiv</option>
        </select>
        <button disabled={busy || !q.trim()} className="primary">
          {busy ? "Searching…" : "Search"} <ArrowUpRight />
        </button>
      </form>
      <div className="reading-switch">
        <button
          aria-pressed={!view}
          onClick={() => {
            show(false);
            onlyOpen(false);
          }}
        >
          Results
        </button>
        <button
          aria-pressed={view}
          onClick={() => {
            show(true);
            onlyOpen(false);
          }}
        >
          <Bookmark size={15} />
          Reading list <span>{saved.length}</span>
        </button>
      </div>
      {!view && !msg && !last && (
        <div className="topic-samples">
          <small>Try a topic</small>
          {["Glacial lakes", "Multilingual retrieval", "Quantum computing"].map(
            (topic, i) => {
              const Icon = [MountainSnow, Languages, Orbit][i];
              return (
                <button
                  key={topic}
                  onClick={() => {
                    query(topic);
                    void search(topic);
                  }}
                >
                  <Icon />
                  {topic}
                  <ArrowUpRight />
                </button>
              );
            },
          )}
        </div>
      )}
      <small className="search-notice">
        {view
          ? "Saved papers are available in this workspace."
          : "Queries go to the selected catalogue. OpenAlex may receive searches directly. Results show up to four authors. Verify citations at the source."}
      </small>
      {!view &&
        last &&
        rows.length > 0 &&
        !watches.some((w) => key(w) === key(last)) && (
          <button
            className="chip mb-4"
            disabled={watches.length >= 3}
            onClick={() => {
              setUpdates((prev) => ({ ...prev, [key(last)]: [] }));
              void persist([...watches, last]);
            }}
          >
            {watches.length >= 3
              ? "Three topics saved"
              : "Watch this search on each visit"}
          </button>
        )}
      {watches.length > 0 && (
        <details
          className="mb-5"
          open={watches.some((w) => updates[key(w)]?.length)}
        >
          <summary className="cursor-pointer">
            Saved searches · {watches.length} ·{" "}
            {watches.reduce((n, w) => n + (updates[key(w)]?.length || 0), 0)}{" "}
            unseen results
          </summary>
          <small>
            Checks the first 10 catalogue matches when you open Discover. A new
            match may be an older publication.
          </small>
          {watches.map((w) => {
            const hits = updates[key(w)],
              rest = watches.filter((x) => key(x) !== key(w));
            return (
              <div className="my-3" key={key(w)}>
                <div className="bar">
                  <b className="break-all">
                    {w.q} · {w.via}
                  </b>
                  <button className="chip" onClick={() => void persist(rest)}>
                    Stop watching
                  </button>
                </div>
                <small>
                  {hits === null
                    ? "Catalogue unavailable."
                    : !hits
                      ? "Checking…"
                      : hits.length
                        ? hits.length + " unseen"
                        : "No unseen results"}
                </small>
                {hits?.map((h) => (
                  <a
                    key={h.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block underline my-2"
                    href={h.url}
                  >
                    {h.title} ↗
                  </a>
                ))}
                {!!hits?.length && (
                  <button
                    className="chip"
                    onClick={() => {
                      void persist([
                        ...rest,
                        {
                          ...w,
                          seen: [...w.seen, ...hits.map((h) => h.url)].slice(
                            -500,
                          ),
                        },
                      ]);
                      setUpdates((prev) => ({ ...prev, [key(w)]: [] }));
                    }}
                  >
                    Mark seen
                  </button>
                )}
              </div>
            );
          })}
        </details>
      )}
      {!(view ? saved : rows).length && (view || msg) && (
        <p role="status" className="index-empty">
          {view
            ? "Bookmark a search result to add it to your reading list."
            : msg}
        </p>
      )}
      {!!pool.length && (
        <div className="collection-bar">
          <strong>
            {visible.length} {visible.length === 1 ? "paper" : "papers"}
          </strong>
          <select
            aria-label="Sort papers"
            value={ordering}
            onChange={(e) => sort(e.target.value)}
          >
            <option value="recent">Newest first</option>
            <option value="original">
              {view ? "Saved order" : "Catalogue order"}
            </option>
          </select>
          {hasOpen && (
            <button
              aria-pressed={accessible}
              onClick={() => onlyOpen(!accessible)}
            >
              Open access
            </button>
          )}
        </div>
      )}
      {!!pool.length && !visible.length && (
        <p className="muted py-6">
          No open-access links in these results. Turn off the filter to see all
          papers.
        </p>
      )}
      {visible.map((x, i) => {
        const has = saved.some((w) => w.url === x.url);
        return (
          <div
            key={x.url}
            className="row"
            style={{ "--order": Math.min(i, 8) } as React.CSSProperties}
          >
            <b>{x.year || "—"}</b>
            <div className="flex-1 min-w-0">
              <a target="_blank" rel="noreferrer" href={x.url}>
                {x.title} <ArrowUpRight className="inline" />
              </a>
              <small>
                {x.authors?.join(", ")} {x.retracted && " · RETRACTED"}
              </small>
              {x.open?.startsWith("https://") && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                  href={x.open}
                >
                  Open access
                </a>
              )}
            </div>
            <button
              className="icon"
              aria-label="Copy citation"
              title="Copy citation"
              onClick={() =>
                navigator.clipboard
                  .writeText(
                    [x.authors?.join(", "), x.year, x.title, x.url]
                      .filter(Boolean)
                      .join(". "),
                  )
                  .then(() => toast.success("Citation copied"))
                  .catch(() => toast.error("Clipboard unavailable"))
              }
            >
              <Copy />
            </button>
            <button
              className="icon"
              aria-label="Save paper"
              title={has ? "Remove from reading list" : "Save paper"}
              aria-pressed={has}
              onClick={() => {
                const next = has
                  ? saved.filter((w) => w.url !== x.url)
                  : [...saved, x];
                set("anvyrith-reading", next)
                  .then(() => save(next))
                  .catch(() => toast.error("Could not save."));
              }}
            >
              <Bookmark fill={has ? "currentColor" : "none"} />
            </button>
          </div>
        );
      })}
    </section>
  );
}
