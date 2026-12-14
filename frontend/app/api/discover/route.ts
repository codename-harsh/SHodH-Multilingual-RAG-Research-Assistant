import { NextRequest } from "next/server";
export const maxDuration = 20;
export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim(),
    via = req.nextUrl.searchParams.get("via");
  if (
    !query ||
    query.length > 140 ||
    !via ||
    !["crossref", "openalex", "arxiv"].includes(via)
  )
    return Response.json(
      { detail: "Enter a research topic." },
      { status: 400 },
    );
  const q = encodeURIComponent(query);
  const url =
    via === "crossref"
      ? "https://api.crossref.org/works?rows=10&query.title=" + q
      : via === "openalex"
        ? "https://api.openalex.org/works?per_page=10&search=" +
          q +
          (process.env.OPENALEX_API_KEY
            ? "&api_key=" + encodeURIComponent(process.env.OPENALEX_API_KEY)
            : "")
        : "https://export.arxiv.org/api/query?max_results=10&search_query=all%3A" +
          q;
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      next: { revalidate: 3600 },
    });
    if (!r.ok) throw Error();
    if (via === "arxiv") return Response.json({ xml: await r.text() });
    const data = await r.json();
    if (via === "openalex") {
      const works: {
        title: string;
        doi: string;
        id: string;
        publication_year: number;
        authorships: { author: { display_name: string } }[];
        is_retracted: boolean;
        open_access: { oa_url?: string };
      }[] = data.results;
      return Response.json({
        rows: works.map((x) => ({
          title: x.title,
          url: x.doi || x.id,
          year: x.publication_year,
          authors: x.authorships.slice(0, 4).map((a) => a.author.display_name),
          open: x.open_access?.oa_url,
          retracted: x.is_retracted,
        })),
      });
    }
    const works: {
      title: string[];
      DOI: string;
      published: { "date-parts": number[][] };
      author?: { given: string; family: string }[];
    }[] = data.message.items;
    return Response.json({
      rows: works.map((x) => ({
        title: x.title?.[0],
        year: x.published?.["date-parts"]?.[0]?.[0],
        authors: x.author
          ?.slice(0, 4)
          .map((a) => [a.given, a.family].filter(Boolean).join(" ")),
        url: "https://doi.org/" + x.DOI,
      })),
    });
  } catch {
    return Response.json(
      {
        detail:
          "This catalogue is unavailable or rate limited. Try another source.",
      },
      { status: 503 },
    );
  }
}
