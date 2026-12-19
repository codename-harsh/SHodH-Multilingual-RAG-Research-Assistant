import "@fontsource-variable/geist";
import { account, configured, personal } from "@/lib/server-account";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/instrument-serif/latin-400.css";
import "./globals.css";
import "./studio.css";
import "./aurora.css";
import "./research.css";
import "./motion.css";
import "./workspace.css";
import "./collection.css";
import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { Shell } from "@/components/shell";

// Resolve the runtime capability without a client-side health request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ANVYRITH — Research Reimagined.",
  description: "Multilingual RAG research assistant",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await account().catch(() => undefined);
  const profile = {
    enabled: configured,
    id: user?.id || "",
    expired: user === undefined,
    connected: !!(user && (await personal(user.id).catch(() => null))),
  };
  return (
    <html lang="en">
      <body>
        <AuthGate
          profile={profile}
          cloud={
            user === null
              ? process.env.ANVYRITH_GUEST_FREE?.trim() === "confirmed" &&
                Boolean(process.env.ANVYRITH_GEMINI_API_KEY?.trim())
              : profile.connected
          }
        >
          <Shell>{children}</Shell>
        </AuthGate>
      </body>
    </html>
  );
}
