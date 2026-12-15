"use client";
import { useState, useEffect } from "react";
import { ArrowUpRight, Bookmark, Copy, Search } from "lucide-react";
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
    setLast(undefined);
    try {
      const hits = await catalogue(q, via);
      results(hits);
      setLast({ q, via, seen: hits.map((w) => w.url) });
      message("No records. Try a different query.");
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
        Search terms go to the selected catalogue. OpenAlex may be contacted
        directly. Up to four authors shown. Verify citations and publication
        status at the source.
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
