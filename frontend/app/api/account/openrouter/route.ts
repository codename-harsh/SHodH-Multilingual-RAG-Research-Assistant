import { NextRequest, NextResponse } from "next/server";
import { completeLink } from "@/lib/openrouter-link";
import { account, admin, configured, origin, seal } from "@/lib/server-account";

export const maxDuration = 45;

export async function GET(req: NextRequest) {
  if (!configured || req.nextUrl.origin !== origin)
    return new Response(null, { status: 404 });

  let consumed = false;
  const result = await completeLink(
    req.nextUrl.searchParams,
    req.cookies.get("av-link")?.value,
    {
      owner: async () => (await account())?.id,
      consume: () => {
        consumed = true;
      },
      async save(owner, key) {
        const { error } = await admin()
          .from("studio_connections")
          .upsert({ owner, sealed: seal(key, owner) }, { onConflict: "owner" });
        if (error) throw Error("storage");
      },
    },
  );
  // Never include the request URL, provider response, code or user in logs.
  if (result !== "connected") console.warn("OpenRouter link", result);
  const destination = new URL("/chat", origin);
  if (result !== "connected") destination.searchParams.set("account", result);
  const response = NextResponse.redirect(destination, {
    status: 303,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
  if (consumed) response.cookies.delete("av-link");
  return response;
}
