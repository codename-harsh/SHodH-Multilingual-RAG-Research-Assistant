import { NextRequest, NextResponse } from "next/server";
import { freeAccount } from "@/lib/router";
import { googleFailure } from "@/lib/auth-return";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import {
  origin,
  configured,
  server,
  account,
  admin,
  seal,
  personal,
  options,
} from "@/lib/server-account";
const token = () => randomBytes(32).toString("base64url");
function route(path: string) {
  return NextResponse.redirect(new URL(path, origin), {
    status: 303,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
async function authorize(id: string) {
  const jar = await cookies(),
    verifier = token(),
    state = token();
  jar.set("av-link", JSON.stringify({ id, state, verifier }), {
    ...options,
    maxAge: 600,
  });
  const u = new URL("https://openrouter.ai/auth");
  u.searchParams.set("callback_url", origin + "/api/account?action=linked");
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set(
    "code_challenge",
    createHash("sha256").update(verifier).digest("base64url"),
  );
  return route(u.toString());
}
export async function GET(req: NextRequest) {
  if (!configured || req.nextUrl.origin !== origin)
    return new Response(null, { status: 404 });
  const p = req.nextUrl.searchParams,
    code = p.get("code"),
    jar = await cookies();
  try {
    if (!code || p.has("error") || p.has("error_code"))
      return route(
        p.get("action") === "linked"
          ? "/chat?account=link-failed"
          : "/chat?account=" + googleFailure(p),
      );
    if (p.get("action") === "signed") {
      const db = await server();
      const { data, error } = await db.auth.exchangeCodeForSession(code);
      if (error || !data.user) throw Error();
      return (await personal(data.user.id))
        ? route("/chat")
        : await authorize(data.user.id);
    }
    if (p.get("action") === "linked") {
      const a = await account(),
        link = JSON.parse(jar.get("av-link")?.value || "null");
      if (!link) return route("/chat?account=link-expired");
      if (
        !a ||
        link.id !== a.id ||
        !link.state ||
        link.state !== p.get("state")
      )
        throw Error();
      jar.delete("av-link");
      const r = await fetch("https://openrouter.ai/api/v1/auth/keys", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          code_verifier: link.verifier,
          code_challenge_method: "S256",
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) throw Error();
      const { key } = await r.json();
      if (!key || typeof key !== "string") throw Error();
      if (!(await freeAccount(key))) return route("/chat?account=tier");
      const { error } = await admin()
        .from("studio_connections")
        .upsert({ owner: a.id, sealed: seal(key, a.id) });
      if (error) throw Error();
      return route("/chat");
    }
  } catch {
    return route(
      p.get("action") === "linked"
        ? "/chat?account=link-failed"
        : "/chat?account=error",
    );
  }
  return route("/chat?account=error");
}
export async function POST(req: NextRequest) {
  if (
    !configured ||
    req.headers.get("origin") !== origin ||
    req.nextUrl.origin !== origin
  )
    return new Response(null, { status: 403 });
  const action = req.nextUrl.searchParams.get("action");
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
      return route(data.url);
    }
    const a = await account();
    if (!a) throw Error();
    if (action === "connect") return await authorize(a.id);
    if (action === "disconnect") {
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
    return route("/chat?account=error");
  }
  return new Response(null, { status: 400 });
}
