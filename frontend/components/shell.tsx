"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Telescope,
  History,
  MessagesSquare,
  ChevronDown,
  HardDrive,
  Cloud,
  ChartNoAxesCombined,
} from "lucide-react";
import { Toaster } from "sonner";
import { ThemeToggle } from "./theme-toggle";
import { useWorkspace } from "./auth-gate";
import { PointerLight } from "./pointer-light";
import { MotionProvider, useMotion } from "./motion";

export function Mark() {
  return (
    <svg
      width="35"
      height="35"
      viewBox="0 0 40 40"
      fill="currentColor"
      aria-hidden
    >
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + 30 * i + " 20 20)"}
          d="M18 2 Q25 7 21 17 L19 17 Q21 10 15 5Z"
        />
      ))}
    </svg>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <Content>{children}</Content>
    </MotionProvider>
  );
}
function Content({ children }: { children: React.ReactNode }) {
  const { playing } = useMotion();
  const path = usePathname();
  const { profile, ai, settings, busy, error, refresh } = useWorkspace();
  const links = [
    ["/chat", "Studio", MessagesSquare],
    ["/docs", "Library", BookOpen],
    ["/discover", "Discover", Telescope],
    ["/history", "History", History],
  ] as const;
  return (
    <div
      className={path === "/" ? "scene showcase" : "scene workspace"}
      data-motion={playing ? "on" : "off"}
    >
      <div className="landscape" aria-hidden />
      {playing && <PointerLight />}
      <div className="stars" aria-hidden />
      <header className="mast">
        <Link href="/" className="logo">
          <Mark />
          ANVYRITH
        </Link>
        {path === "/" ? (
          <nav className="glass">
            <a href="#tools">Features</a>
            <Link href="/discover">Discover</Link>
            <Link href="/docs">Library</Link>
            <Link href="/chat">Studio ↗</Link>
          </nav>
        ) : (
          <nav className="glass">
            {links.map(([url, label, Icon]) => (
              <Link
                key={url}
                href={url}
                aria-current={
                  path === url ||
                  (url === "/chat" && ["/chat", "/upload"].includes(path))
                    ? "page"
                    : undefined
                }
              >
                <Icon size={16} />
                {label}
              </Link>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-2 justify-end">
          <button className="chip glass" onClick={settings} disabled={busy}>
            {ai || profile.id ? <Cloud size={16} /> : <HardDrive size={16} />}
            {profile.connected
              ? "AI Connected"
              : profile.id
                ? "Connect AI"
                : profile.enabled
                  ? "Sign in"
                  : ai
                    ? "Shared index"
                    : "Personal"}
            <ChevronDown size={14} />
          </button>
          <ThemeToggle />
        </div>
      </header>
      {error && (
        <div
          className="warning glass mx-auto my-2 p-3 text-center"
          role="alert"
        >
          {error} <button onClick={settings}>Settings</button> ·{" "}
          <button onClick={() => void refresh()}>Retry</button>
        </div>
      )}
      <main>{children}</main>
      <footer>
        <span>
          RESEARCH <i /> STUDIO
        </span>
        <Link href="/privacy">Privacy policy</Link>
        {ai && (
          <Link href="/eval">
            <ChartNoAxesCombined size={14} /> Evaluation
          </Link>
        )}
      </footer>
      <Toaster theme="dark" position="bottom-center" richColors />
    </div>
  );
}
