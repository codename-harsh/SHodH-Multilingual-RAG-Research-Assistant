"use client";
import { useWorkspace } from "./auth-gate";
import { request } from "@/lib/store";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState } from "react";
import { readPreference } from "@/lib/workspace-keys";
export function ThemeToggle() {
  const [dim, setDim] = useState(false);
  const { profile } = useWorkspace();
  useEffect(() => {
    let alive = true;
    setDim(readPreference(localStorage, "anvyrith-theme") === "dark");
    if (profile.id)
      request("prefs")
        .then((r) => r.json())
        .then((p) => {
          if (alive && typeof p?.light === "boolean") setDim(p.light);
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [profile.id]);
  useEffect(() => {
    document.documentElement.classList.toggle("day", dim);
  }, [dim]);
  return (
    <button
      className="icon glass"
      aria-label={dim ? "Switch to dark theme" : "Switch to light theme"}
      aria-pressed={dim}
      onClick={() => {
        localStorage.setItem("anvyrith-theme", dim ? "light" : "dark");
        if (profile.id)
          void request("prefs", "PUT", JSON.stringify({ light: !dim })).catch(
            () => {},
          );
        setDim(!dim);
      }}
    >
      {dim ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}
