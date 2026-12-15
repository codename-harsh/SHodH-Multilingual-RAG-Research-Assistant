import * as idb from "idb-keyval";
let owner = "";
export function scope(id: string) {
  owner = id;
}
export const identity = () => owner || "guest";
export async function request(k: string, method = "GET", body?: BodyInit) {
  const r = await fetch("/api/workspace?k=" + encodeURIComponent(k), {
    method,
    body,
    headers: { "x-workspace": owner },
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok)
    throw Error(
      "Cloud workspace unavailable. Check your session or storage quota.",
    );
  return r;
}
const pending = new Map<string, Promise<void>>();
export function enqueue(k: string, fn: () => Promise<void>) {
  const p = (pending.get(k) || Promise.resolve()).catch(() => {}).then(fn);
  pending.set(k, p);
  const clear = () => {
    if (pending.get(k) === p) pending.delete(k);
  };
  p.then(clear, clear);
  return p;
}
export async function get<T>(k: string): Promise<T | undefined> {
  if (!owner) return idb.get<T>(k);
  await pending.get(k);
  return (await (await request(k)).json()) ?? undefined;
}
export function set(k: string, v: unknown) {
  if (!owner) return idb.set(k, v);
  return enqueue(k, async () => {
    await request(k, "PUT", JSON.stringify(v));
  });
}
export function del(k: string) {
  if (!owner) return idb.del(k);
  return enqueue(k, async () => {
    await request(k, "DELETE");
  });
}
export async function update<T>(k: string, fn: (old: T | undefined) => T) {
  if (!owner) return idb.update(k, fn);
  return enqueue(k, async () => {
    const old = await (await request(k)).json();
    await request(k, "PUT", JSON.stringify(fn(old ?? undefined)));
  });
}
