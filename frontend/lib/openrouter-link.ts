import { createHash, randomBytes } from "node:crypto";

const api = "https://openrouter.ai/api/v1/";
const token = () => randomBytes(32).toString("base64url");

export function startLink(origin: string, id: string) {
  const state = token();
  const verifier = token();
  const url = new URL("https://openrouter.ai/auth");
  // Keep the callback path independent of provider-added query parameters.
  url.searchParams.set(
    "callback_url",
    new URL("/api/account/openrouter", origin).href,
  );
  url.searchParams.set("state", state);
  url.searchParams.set("key_label", "ANVYRITH");
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set(
    "code_challenge",
    createHash("sha256").update(verifier).digest("base64url"),
  );
  return { url, cookie: JSON.stringify({ id, state, verifier }) };
}

// Only retry the read. An authorization code can be exchanged just once.
export async function freeAccount(key: string, send = fetch): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await send(api + "key", {
        headers: { Authorization: "Bearer " + key },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if (res.status === 429) throw Error("quota");
      if (res.ok) {
        const tier = (await res.json()).data?.is_free_tier;
        if (typeof tier === "boolean") return tier;
      } else if (res.status < 500 && res.status !== 401) break;
    } catch (error) {
      if (error instanceof Error && error.message === "quota") throw error;
    }
    if (!attempt) await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw Error("verification");
}

type LinkActions = {
  owner: () => Promise<string | undefined>;
  consume: () => void;
  save: (owner: string, key: string) => Promise<void>;
  send?: typeof fetch;
};

export async function completeLink(
  params: URLSearchParams,
  cookie: string | undefined,
  { owner, consume, save, send = fetch }: LinkActions,
) {
  if (params.has("error") || params.has("error_code"))
    return params.get("error") === "access_denied"
      ? "link-denied"
      : "link-failed";
  if (!cookie) return "link-expired";
  const code = params.get("code");
  if (!code || params.getAll("code").length !== 1) return "link-failed";
  let link;
  try {
    link = JSON.parse(cookie);
  } catch {
    return "link-expired";
  }
  if (
    !link?.state ||
    params.getAll("state").length !== 1 ||
    params.get("state") !== link.state ||
    typeof link.verifier !== "string" ||
    !/^[a-zA-Z0-9_-]{43}$/.test(link.verifier)
  )
    return "link-state";

  const id = await owner().catch(() => undefined);
  if (!id || link.id !== id) return "link-session";
  consume();
  let key: string;
  try {
    const res = await send(api + "auth/keys", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        code_verifier: link.verifier,
        code_challenge_method: "S256",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 429) return "link-quota";
    if (!res.ok) return "link-exchange";
    key = (await res.json()).key;
    if (typeof key !== "string" || !key.trim()) return "link-exchange";
  } catch {
    return "link-exchange";
  }
  try {
    if (!(await freeAccount(key, send))) return "tier";
  } catch (error) {
    return error instanceof Error && error.message === "quota"
      ? "link-quota"
      : "link-check";
  }
  try {
    await save(id, key);
    return "connected";
  } catch {
    return "link-storage";
  }
}
