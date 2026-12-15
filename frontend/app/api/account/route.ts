import { NextRequest, NextResponse } from "next/server";
import { startLink } from "@/lib/openrouter-link";
import { GET as openRouterCallback } from "./openrouter/route";
import { googleFailure } from "@/lib/auth-return";
import { cookies } from "next/headers";
import {
  origin,
  configured,
  server,
  account,
  admin,
  personal,
  options,
} from "@/lib/server-account";
function route(path: string) {
  return NextResponse.redirect(new URL(path, origin), {
    status: 303,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
function startResponse(url: string, json: boolean) {
  return json
    ? NextResponse.json(
        { url },
        { headers: { "Cache-Control": "private, no-store" } },
      )
    : route(url);
}
function authorize(id: string, json = false) {
  const { url, cookie } = startLink(origin!, id);
  const res = startResponse(url.href, json);
  res.cookies.set("av-link", cookie, { ...options, maxAge: 1200 });
  return res;
}
export async function GET(req: NextRequest) {
  if (!configured || req.nextUrl.origin !== origin)
    return new Response(null, { status: 404 });
  const p = req.nextUrl.searchParams;
  // Finish any in-flight authorizations issued by the previous deployment.
  if (p.get("action") === "linked") return openRouterCallback(req);
  const code = p.get("code");
  if (
    p.get("action") !== "signed" ||
    !code ||
    p.has("error") ||
    p.has("error_code")
  )
    return route("/chat?account=" + googleFailure(p));
  try {
    const db = await server();
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (error || !data.user) throw Error();
    return (await personal(data.user.id))
      ? route("/chat")
      : authorize(data.user.id);
  } catch {
    return route("/chat?account=error");
  }
}
export async function POST(req: NextRequest) {
  if (
    !configured ||
    req.headers.get("origin") !== origin ||
    req.nextUrl.origin !== origin
  )
    return new Response(null, { status: 403 });
  const action = req.nextUrl.searchParams.get("action");
  const json =
    req.headers.get("accept") === "application/json" &&
    (action === "google" || action === "connect");
  try {
    const db = await server();
    if (action === "logout") {
      await db.auth.signOut({ scope: "local" });
      const jar = await cookies();
      for (const c of jar.getAll())
        if (c.name.startsWith("av-auth") || c.name === "av-link")
          jar.delete(c.name);
      return route("/");
    }
    if (action === "google") {
      const { data, error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: origin + "/api/account?action=signed",
          skipBrowserRedirect: true,
        },
      });
      if (error || !data.url) throw Error();
      if (
        new URL(data.url).origin !== new URL(process.env.SUPABASE_URL!).origin
      )
        throw Error();
      return startResponse(data.url, json);
    }
    const a = await account();
    if (!a) throw Error();
    if (action === "connect") return authorize(a.id, json);
    if (action === "disconnect") {
      (await cookies()).delete("av-link");
      const { error } = await admin()
        .from("studio_connections")
        .delete()
        .eq("owner", a.id);
      if (error) throw Error();
      return route("/chat");
    }
    if (
      action === "delete" &&
      (await req.formData()).get("confirm") === "DELETE"
    ) {
      const files = db.storage.from("research");
      for (;;) {
        const { data, error } = await files.list(a.id, { limit: 100 });
        if (error) throw Error();
        if (!data.length) break;
        if ((await files.remove(data.map((f) => a.id + "/" + f.name))).error)
          throw Error();
      }
      if ((await admin().auth.admin.deleteUser(a.id)).error) throw Error();
      await db.auth.signOut({ scope: "local" });
      return route("/");
    }
  } catch {
    if (json) return new Response(null, { status: 503 });
    return route("/chat?account=error");
  }
  return new Response(null, { status: 400 });
}
