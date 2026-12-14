"use client";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState } from "react";
export function ThemeToggle() {
  const [dim, setDim] = useState(false);
  useEffect(() => setDim(localStorage.getItem("shodh-theme") === "dark"), []);
  useEffect(() => {
    document.documentElement.classList.toggle("day", dim);
  }, [dim]);
  return (
    <button
      className="icon glass"
      aria-label={dim ? "Switch to dark theme" : "Switch to light theme"}
      aria-pressed={dim}
      onClick={() => {
        localStorage.setItem("shodh-theme", dim ? "light" : "dark");
        setDim(!dim);
      }}
    >
      {dim ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}
