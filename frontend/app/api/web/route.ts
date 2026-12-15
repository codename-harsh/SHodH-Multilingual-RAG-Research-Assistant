import { account, origin } from "@/lib/server-account";
import { lookup } from "@/lib/web-search";
import { ipAddress } from "@vercel/functions";

export const maxDuration = 25;
const windows = new Map<string, { until: number; count: number }>();
function limited(id: string, max: number) {
  const now = Date.now();
  for (const [key, row] of windows) if (row.until <= now) windows.delete(key);
  const row = windows.get(id) ?? { until: now + 60000, count: 0 };
  windows.set(id, row);
  return ++row.count > max;
}
export async function POST(req: Request) {
  const reply = (detail: string, status: number) =>
    Response.json(
      { detail },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  const from = req.headers.get("origin");
  if (
    !from ||
    !URL.canParse(from) ||
    new URL(from).host !== req.headers.get("host") ||
    (origin && from !== origin) ||
    req.headers.get("x-search-consent") !== "yes" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply("Confirm your search in the studio.", 403);
  if (Number(req.headers.get("content-length")) > 2048)
    return reply("Shorten the search.", 413);
  const body = await req.json().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (query.length < 3 || query.length > 260)
    return reply("Enter 3–260 characters.", 400);
  const user = await account().catch(() => undefined);
  if (
    user === undefined ||
    req.headers.get("x-workspace") !== (user?.id ?? "guest")
  )
    return reply("Reopen the workspace and try again.", 403);
  if (limited("ip:" + (ipAddress(req) || "local"), 8) || limited("all", 24))
    return reply("Search limit reached. Try again in a minute.", 429);
  try {
    const { provider, results } = await lookup(query);
    if (!results.length)
      return reply(
        "No usable web sources found. Try the official name, year and topic.",
        404,
      );
    return Response.json(
      { provider, results },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof Error && e.message === "quota")
      return reply(
        "Free web searches are temporarily limited. Try again later.",
        429,
      );
    return reply(
      "Web search is unavailable. Try again or use your documents.",
      503,
    );
  }
}
