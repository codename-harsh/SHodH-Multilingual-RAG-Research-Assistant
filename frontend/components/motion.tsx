"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Pause, Play } from "lucide-react";

const Motion = createContext({
  playing: true,
  gentle: false,
  toggle: () => {},
});
export const useMotion = () => useContext(Motion);

export function MotionProvider({ children }: { children: ReactNode }) {
  const [playing, setPlaying] = useState(true);
  const [gentle, setGentle] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    // OS preferences adjust the intensity. Only a deliberate pause stops FX.
    const change = () => setGentle(query.matches);
    change();
    try {
      setPlaying(localStorage.getItem("anvyrith-motion") !== "off");
    } catch {
      /* Private browsing may restrict storage. */
    }
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  function toggle() {
    setPlaying(!playing);
    try {
      localStorage.setItem("anvyrith-motion", playing ? "off" : "on");
    } catch {
      /* Session only. */
    }
  }
  return (
    <Motion.Provider value={{ playing, gentle, toggle }}>
      {children}
    </Motion.Provider>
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
      {label && <span>{playing ? "Pause FX" : "Resume FX"}</span>}
    </button>
  );
}
