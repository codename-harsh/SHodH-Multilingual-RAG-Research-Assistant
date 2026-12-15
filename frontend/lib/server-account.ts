import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { options, hasSession, sessionName, authConfig } from "./session";
export { options };
const env = process.env;
const config = authConfig(env);
export const { origin, configured } = config;
export async function server() {
  const jar = await cookies();
  return createServerClient(config.url!, config.publishable!, {
    cookieOptions: { name: sessionName, ...options },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list) {
        try {
          for (const c of list)
            jar.set(c.name, c.value, { ...c.options, ...options });
        } catch {
          /* Server components cannot persist refreshes. */
        }
      },
    },
  });
}
export function admin() {
  return createClient(config.url!, config.secret!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function account() {
  const jar = await cookies();
  if (!hasSession(jar.getAll())) return null;
  if (!configured) throw Error("Login unavailable");
  const db = await server(),
    {
      data: { user },
      error,
    } = await db.auth.getUser();
  if (error || !user) throw Error("Sign in again");
  return { db, id: user.id };
}
export function seal(value: string, id: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(env.STUDIO_ENCRYPTION_KEY!, "hex"),
      iv,
    );
  cipher.setAAD(Buffer.from(id));
  return Buffer.concat([
    iv,
    cipher.update(value),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export async function personal(id: string) {
  const { data, error } = await admin()
    .from("studio_connections")
    .select("sealed")
    .eq("owner", id)
    .maybeSingle();
  if (error) throw Error("Account unavailable");
  if (!data) return null;
  const b = Buffer.from(data.sealed, "base64"),
    dec = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(env.STUDIO_ENCRYPTION_KEY!, "hex"),
      b.subarray(0, 12),
    );
  dec.setAAD(Buffer.from(id));
  dec.setAuthTag(b.subarray(-16));
  return Buffer.concat([
    dec.update(b.subarray(12, -16)),
    dec.final(),
  ]).toString();
}
