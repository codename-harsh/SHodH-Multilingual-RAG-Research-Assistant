"use client";
import { useState, useEffect } from "react";
import { ArrowUpRight, Bookmark, Copy, Search } from "lucide-react";
import { toast } from "sonner";
import { get, set } from "idb-keyval";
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
    year: Number(e.querySelector("published")?.textContent?.slice(0, 4)),
    authors: Array.from(
      e.querySelectorAll("author name"),
      (a) => a.textContent || "",
    ).slice(0, 4),
  }));
}
export default function Discover() {
  const [q, query] = useState(""),
    [via, source] = useState("openalex"),
    [rows, results] = useState<Work[]>([]),
    [saved, save] = useState<Work[]>([]),
    [msg, message] = useState("Search any topic or paste a paper title."),
    [busy, setBusy] = useState(false),
    [view, show] = useState(false);
  useEffect(() => {
    get<Work[]>("anvyrith-reading")
      .then((x) => save(x || []))
      .catch(() => message("Reading list unavailable."));
  }, []);
  async function search() {
    if (!q.trim()) return;
    show(false);
    setBusy(true);
    message("Searching…");
    results([]);
    try {
      const r = await fetch(
        "/api/discover?via=" + via + "&q=" + encodeURIComponent(q),
        { signal: AbortSignal.timeout(18000) },
      );
      const data = await r.json();
      if (!r.ok) throw Error(data.detail);
      const hits: Work[] = data.xml ? parse(data.xml) : data.rows;
      results(hits.filter((x) => x.title && x.url?.startsWith("https://")));
      message("No records. Try a different query.");
    } catch (e) {
      message((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel glass discover">
      <header>
        <h1>Discover</h1>
        <button className="chip" onClick={() => show(!view)}>
          {view ? "Results" : "Reading list · " + saved.length}
        </button>
      </header>
      <form
        className="flex gap-2 flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          className="flex-1 min-w-40"
          aria-label="Topic or paper"
          placeholder="Topic or paper title"
          required
          maxLength={140}
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <select
          aria-label="Catalogue"
          value={via}
          onChange={(e) => source(e.target.value)}
        >
          <option value="openalex">OpenAlex</option>
          <option value="crossref">Crossref</option>
          <option value="arxiv">arXiv</option>
        </select>
        <button disabled={busy} className="primary">
          <Search />
          Search
        </button>
      </form>
      <small className="my-5">
        Publication timeline · Up to four authors shown. Verify citations and
        publication status at the source.
      </small>
      {!(view ? saved : rows).length && (
        <p role="status" className="empty">
          {view ? "Save papers to build a reading list on this device." : msg}
        </p>
      )}
      {[...(view ? saved : rows)]
        .sort((a, b) => b.year - a.year)
        .map((x, i) => {
          const has = saved.some((w) => w.url === x.url);
          return (
            <div key={i} className="row">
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
