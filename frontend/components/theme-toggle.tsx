"use client";
import { useWorkspace } from "./auth-gate";
import { get, set } from "@/lib/store";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import { readPreference } from "@/lib/workspace-keys";
export function ThemeToggle() {
  const [dim, setDim] = useState(false);
  const { profile } = useWorkspace();
  const edited = useRef(false);
  useEffect(() => {
    let alive = true;
    setDim(readPreference(localStorage, "anvyrith-theme") === "light");
    if (profile.id)
      get<{ light: boolean }>("prefs")
        .then((p) => {
          if (alive && !edited.current && typeof p?.light === "boolean")
            setDim(p.light);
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
        edited.current = true;
        localStorage.setItem("anvyrith-theme", dim ? "dark" : "light");
        if (profile.id)
          void set("prefs", { light: !dim }).catch(() =>
            toast.error("Theme changed here but could not sync."),
          );
        setDim(!dim);
      }}
    >
      {dim ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}
