"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Pause, Play } from "lucide-react";

const Motion = createContext({ playing: false, toggle: () => {} });
export const useMotion = () => useContext(Motion);

export function MotionProvider({ children }: { children: ReactNode }) {
  const [override, setOverride] = useState<boolean>();
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setReduce(query.matches);
      setOverride(undefined);
      try {
        localStorage.removeItem("anvyrith-motion");
      } catch {
        /* Session only. */
      }
    };
    setReduce(query.matches);
    try {
      const saved = localStorage.getItem("anvyrith-motion");
      if (saved === "on" || saved === "off") setOverride(saved === "on");
    } catch {
      /* Private browsing may restrict storage. */
    }
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const playing = override ?? !reduce;
  function toggle() {
    setOverride(!playing);
    try {
      localStorage.setItem("anvyrith-motion", playing ? "off" : "on");
    } catch {
      /* Session only. */
    }
  }
  return (
    <Motion.Provider value={{ playing, toggle }}>{children}</Motion.Provider>
  );
}

export function MotionButton({ label = false }: { label?: boolean }) {
  const { playing, toggle } = useMotion();
  const title = playing ? "Pause animations" : "Play animations";
  return (
    <button
      className="motion-av"
      onClick={toggle}
      aria-label={title}
      title={title}
    >
      {playing ? <Pause size={14} /> : <Play size={14} />}
      {label && <span>{playing ? "Motion on" : "Enable FX"}</span>}
    </button>
  );
}
