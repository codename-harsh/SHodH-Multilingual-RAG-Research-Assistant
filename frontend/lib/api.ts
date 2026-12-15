const configured = (process.env.NEXT_PUBLIC_API_URL || "")
  .trim()
  .replace(/\/+$/, "");
export function endpoint() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (local && !configured) return "http://localhost:8000";
  try {
    const url = new URL(configured);
    if (
      url.hostname.endsWith(".invalid") ||
      url.hostname.endsWith(".trycloudflare.com")
    )
      return "";
    if (
      url.protocol === "https:" ||
      (local && ["localhost", "127.0.0.1"].includes(url.hostname))
    )
      return configured;
  } catch {
    /* Static deployments can run without FastAPI. */
  }
  return "";
}

export const keyName = () => "anvyrith:key:" + endpoint();
export async function api<T>(
  path: string,
  init: RequestInit = {},
  key = sessionStorage.getItem(keyName()),
): Promise<T> {
  if (!endpoint())
    throw new Error(
      "No AI server is configured on this site. Use browser search.",
    );
  const headers = new Headers(init.headers);
  if (key) headers.set("X-API-Key", key);
  let response: Response;
  try {
    response = await fetch(endpoint() + path, {
      ...init,
      headers,
      cache: "no-store",
      redirect: "error",
      signal:
        init.signal ??
        AbortSignal.timeout(
          path === "/evaluate"
            ? 920000
            : path === "/query"
              ? 180000
              : path === "/ingest"
                ? 120000
                : 15000,
        ),
    });
  } catch {
    throw new Error(
      "Cannot reach the AI server. Check the connection or switch to browser search.",
    );
  }
  if (response.status === 401) {
    if (key === sessionStorage.getItem(keyName()))
      sessionStorage.removeItem(keyName());
    throw new Error("Enter a valid ANVYRITH access key to connect.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Request failed (" + response.status + "). Please retry.",
    );
  return data;
}
