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
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setReduce(query.matches);
      setOverride(undefined);
    };
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const playing = override ?? !reduce;
  return (
    <Motion.Provider value={{ playing, toggle: () => setOverride(!playing) }}>
      {children}
    </Motion.Provider>
  );
}

export function MotionButton() {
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
    </button>
  );
}
