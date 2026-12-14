import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/instrument-serif/latin-400.css";
import "./globals.css";
import "./studio.css";
import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { Shell } from "@/components/shell";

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
        <AuthGate>
          <Shell>{children}</Shell>
        </AuthGate>
      </body>
    </html>
  );
}
