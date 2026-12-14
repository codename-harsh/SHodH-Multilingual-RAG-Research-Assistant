"use client";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState } from "react";
export function ThemeToggle() {
  const [dim, setDim] = useState(false);
  useEffect(() => setDim(localStorage.getItem("shodh-theme") === "dark"), []);
  useEffect(() => {
    document.documentElement.classList.toggle("dim", dim);
  }, [dim]);
  return (
    <button
      className="icon glass"
      aria-label="Dim landscape"
      aria-pressed={dim}
      onClick={() => {
        localStorage.setItem("shodh-theme", dim ? "light" : "dark");
        setDim(!dim);
      }}
    >
      {dim ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
