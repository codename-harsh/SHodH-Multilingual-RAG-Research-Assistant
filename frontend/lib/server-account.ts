import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
const env = process.env;
export const origin = env.ANVYRITH_ORIGIN;
export const configured = !!(
  origin?.startsWith("https://") &&
  env.SUPABASE_URL &&
  env.SUPABASE_PUBLISHABLE_KEY &&
  env.SUPABASE_SERVICE_ROLE_KEY &&
  env.STUDIO_ENCRYPTION_KEY?.match(/^[a-f0-9]{64}$/i)
);
export const options = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};
export async function server() {
  const jar = await cookies();
  return createServerClient(env.SUPABASE_URL!, env.SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { name: "av-auth", ...options },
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
  return createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function account() {
  const jar = await cookies();
  if (!jar.getAll().some((c) => /^av-auth(\.\d+)?$/.test(c.name))) return null;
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
