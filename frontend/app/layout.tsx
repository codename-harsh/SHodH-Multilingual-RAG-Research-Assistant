import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/instrument-serif/latin-400.css";
import "./globals.css";
import "./studio.css";
import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { Shell } from "@/components/shell";

// Resolve the runtime capability without a client-side health request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ANVYRITH — Document research",
  description: "Multilingual RAG research assistant",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthGate cloud={Boolean(process.env.ANVYRITH_GEMINI_API_KEY?.trim())}>
          <Shell>{children}</Shell>
        </AuthGate>
      </body>
    </html>
  );
}
