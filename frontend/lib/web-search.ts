export type WebSource = {
  url: string;
  title: string;
  snippet: string;
  date?: string;
};
export function webIntent(q: string) {
  if (
    /\b(no web|offline|(?:pdf|document) only|without (?:the )?(?:internet|web)|(?:don't|do not|never) (?:use|search|browse|check))\b|(?:web|net|reddit|online).{0,20}\bmat\b|मत खोज/i.test(
      q,
    )
  )
    return false;
  return /\b(?:reddit|internet|online|web|websites?)\b|\bgoogle (?:it|se|pe|par|pr|karo|search)\b|\bnet (?:se|pe|par|pr|p)\b|search the net|वेब|इंटरनेट|ऑनलाइन|रेडिट/i.test(
    q,
  );
}

export function suggestSearch(
  name: string,
  heading: string,
  question: string,
  previous = "",
) {
  const title = name
    .replace(/\.[a-z0-9]{1,6}$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
  const subject =
    /^(?:document|untitled|scan|download|file|pdf|brochure|internship|[a-f0-9]{10,})\s*\d*$/i.test(
      title,
    )
      ? heading.split(/[\n|]/)[0].slice(0, 70)
      : title.slice(0, 78);
  const follow = webIntent(question) && previous && question !== previous;
  const topic = follow ? previous : question;
  const pay = /\b(paid|unpaid|stipend|salary|payment|fees?)\b|वेतन|स्टाइपेंड/i.test(
    topic + " " + question,
  );
  const focus = pay ? "paid unpaid stipend fees" : "";
  const words = [
    subject,
    focus,
    /reddit|रेडिट/i.test(question) ? "Reddit" : "",
    follow ? topic.slice(0, 100) : "",
    question.slice(0, 110),
  ].join(" ");
  return words
    .replace(/\S+@\S+|https?:\/\/\S+|\d{8,}/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
}

export function publicLink(value: string) {
  try {
    const u = new URL(value);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
      /\.(?:local|localhost|internal)$/i.test(u.hostname)
    )
      return;
    u.hash = "";
    return u;
  } catch {
    return;
  }
}

export function community(host: string) {
  return /(^|\.)(reddit\.com|quora\.com|news\.ycombinator\.com|stackoverflow\.com|stackexchange\.com|medium\.com)$/i.test(
    host,
  );
}

// Keep the section most likely to answer the question, even in a long FAQ.
function excerpt(text: string, query: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 870) return clean;
  const words = Array.from(
    new Set(query.toLowerCase().match(/[\p{L}\p{N}\p{M}]{3,}/gu)),
  ).slice(0, 25);
  let best = 0,
    score = 0;
  for (let start = 0; start < clean.length; start += 320) {
    const window = clean.slice(start, start + 800).toLowerCase();
    const hits = words.filter((w) => window.includes(w)).length;
    if (hits > score) {
      best = start;
      score = hits;
    }
  }
  return (
    (best ? "…" : "") +
    clean.slice(best, best + 865) +
    (best + 865 < clean.length ? "…" : "")
  );
}

export function parseSearch(raw: string, query: string) {
  const body = raw.trimStart().startsWith("{")
    ? raw
    : raw
        .split(/\r?\n/)
        .filter((s) => s.startsWith("data:"))
        .map((s) => s.slice(5))
        .join("\n");
  const result = JSON.parse(body)?.result;
  if (
    result?.isError &&
    /rate.limit|quota|too many requests/i.test(result.content?.[0]?.text)
  )
    throw Error("quota");
  if (!Array.isArray(result?.content) || result.isError)
    throw Error("unavailable");
  const links = new Map<string, WebSource>();
  function add(title: string, url: string, text: string, published?: string) {
    const link = publicLink(url);
    if (!link || link.href.length > 700 || links.has(link.href)) return;
    const snippet = excerpt(text, query);
    if (snippet.length < 30) return;
    links.set(link.href, {
      url: link.href,
      title: title.trim().slice(0, 155),
      snippet,
      date: published?.match(/^\d{4}-\d{2}-\d{2}/)?.[0],
    });
  }
  for (const part of result.content) {
    if (part?.type !== "text" || typeof part.text !== "string") continue;
    if (part.text.trimStart().startsWith("{")) {
      const rows = JSON.parse(part.text)?.results;
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (
          typeof row?.title !== "string" ||
          typeof row.url !== "string" ||
          !Array.isArray(row.excerpts)
        )
          continue;
        add(
          row.title,
          row.url,
          row.excerpts
            .filter((v: unknown) => typeof v === "string")
            .join(" … "),
          typeof row.publish_date === "string" ? row.publish_date : undefined,
        );
      }
      continue;
    }
    for (const block of part.text
      .replace(/\r/g, "")
      .split(/\n---\n+(?=Title: )/)) {
      const header = block.match(
        /(?:^|\n)Title: ([^\n]+)\nURL: (\S+)\n(?:Published: ([^\n]*)\n)?(?:Author: [^\n]*\n)?(?:Highlights|Text|Content):\s*([\s\S]+)/,
      );
      if (!header) continue;
      const [, title, url, published, text] = header;
      add(title, url, text, published);
    }
  }
  const rows = [...links.values()];
  const reddit = rows.find((r) =>
    /(^|\.)reddit\.com$/.test(new URL(r.url).hostname),
  );
  if (reddit && rows.indexOf(reddit) >= 6 && /reddit|रेडिट/i.test(query))
    rows[5] = reddit;
  return rows.slice(0, 6);
}

export async function searchWeb(
  query: string,
  send = fetch,
  provider: "Exa" | "Parallel" = "Exa",
) {
  const parallel = provider === "Parallel";
  const keywords =
    query
      .replace(/["“”]/g, "")
      .replace(/reddit|रेडिट/gi, "")
      .trim()
      .split(/\s+/)
      .slice(0, 9)
      .join(" ") || query;
  const response = await send(
    parallel ? "https://mcp.parallel.ai/mcp" : "https://mcp.exa.ai/mcp",
    {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(9200),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: parallel
          ? {
              name: "web_search",
              arguments: {
                objective:
                  "Find first-party evidence for this question, matching the program and year. Include relevant community experiences if requested. " +
                  query,
                search_queries: /reddit|रेडिट/i.test(query)
                  ? [keywords, keywords + " site:reddit.com"]
                  : [keywords],
              },
            }
          : {
              name: "web_search_exa",
              arguments: {
                query,
                numResults: 6,
                objective:
                  "Find direct evidence for the exact named organization, program, year and question. Prefer first-party pages and recent FAQs. Include relevant Reddit discussions when requested. Look for explicit pay, stipend or fees if asked about cost or compensation.",
              },
            },
      }),
    },
  );
  if (response.status === 429) throw Error("quota");
  if (!response.ok || !response.body) throw Error("unavailable");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let raw = "",
    size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > 512000) {
      await reader.cancel();
      throw Error("unavailable");
    }
    raw += decoder.decode(value, { stream: true });
  }
  return parseSearch(raw + decoder.decode(), query);
}

export async function lookup(query: string, send = fetch) {
  let empty = false,
    limited = false;
  for (const provider of ["Parallel", "Exa"] as const) {
    try {
      const results = await searchWeb(query, send, provider);
      if (results.length) return { provider, results };
      empty = true;
    } catch (e) {
      if (e instanceof Error && e.message === "quota") limited = true;
    }
  }
  if (empty) return { provider: null, results: [] };
  throw Error(limited ? "quota" : "unavailable");
}
