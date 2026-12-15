import { account, origin } from "@/lib/server-account";
import { NextRequest } from "next/server";
import { catalogue } from "@/lib/router";
import { eligible } from "@/lib/routing";
import { historyKey, previousHistoryKey } from "@/lib/workspace-keys";
async function handle(r: NextRequest) {
  try {
    const a = await account();
    if (
      !a ||
      a.id !== r.headers.get("x-workspace") ||
      r.nextUrl.origin !== origin ||
      (r.method !== "GET" && r.headers.get("origin") !== origin)
    )
      return new Response(null, { status: 403 });
    let key = r.nextUrl.searchParams.get("k") || "";
    const result = (v: unknown) =>
      Response.json(v, { headers: { "Cache-Control": "private, no-store" } });
    if (key === "models")
      return result(
        (await catalogue())
          .filter((m) => eligible(m, false, 8192))
          .map((m) => m.id),
      );
    const table = a.db.from("studio_objects");
    if (key === "list") {
      const { data, error } = await table
        .select("payload")
        .eq("owner", a.id)
        .like("name", "doc:%");
      if (error) throw Error();
      return result(data.map((row) => row.payload));
    }
    // Keep one history per owner, including requests from tabs opened before deployment.
    if (key === previousHistoryKey || key === historyKey) {
      const { data, error } = await table
        .select("name")
        .eq("owner", a.id)
        .eq("name", previousHistoryKey)
        .maybeSingle();
      if (error) throw Error();
      key = data ? previousHistoryKey : historyKey;
    } else if (
      !/^(?:doc:[a-f0-9]{64}|file:[a-f0-9]{64}-[0-9]{1,2}|anvyrith:[a-f0-9]{64}|editor:[a-f0-9]{64}|anvyrith-reading|anvyrith-alerts|prefs)$/.test(
        key,
      )
    )
      return new Response(null, { status: 400 });
    if (key.startsWith("file:")) {
      const path = a.id + "/" + key.slice(5),
        bucket = a.db.storage.from("research");
      if (r.method === "GET") {
        const { data, error } = await bucket.download(path);
        if (error) throw Error();
        return new Response(data, {
          headers: {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "private,no-store",
          },
        });
      }
      if (r.method === "DELETE") {
        if ((await bucket.remove([path])).error) throw Error();
      } else {
        const bytes = await r.arrayBuffer();
        if (bytes.byteLength > 3000000)
          return new Response(null, { status: 413 });
        if (
          (
            await bucket.upload(path, bytes, {
              upsert: true,
              contentType: "application/octet-stream",
            })
          ).error
        )
          throw Error();
      }
      return result(true);
    }
    if (r.method === "GET") {
      const { data, error } = await table
        .select("payload")
        .eq("owner", a.id)
        .eq("name", key)
        .maybeSingle();
      if (error) throw Error();
      return result(data?.payload ?? null);
    }
    const { error } =
      r.method === "DELETE"
        ? await table.delete().eq("owner", a.id).eq("name", key)
        : await table.upsert({
            owner: a.id,
            name: key,
            payload: await r.json(),
          });
    if (error) throw Error();
    return result(true);
  } catch {
    return new Response(null, { status: 503 });
  }
}
export const GET = handle,
  PUT = handle,
  DELETE = handle;
