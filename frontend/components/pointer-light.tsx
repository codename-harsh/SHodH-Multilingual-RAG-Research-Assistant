"use client";
import { useEffect, useRef } from "react";

// Keep the trail in viewport coordinates. Each point expires independently,
// even when the mouse stops moving or leaves the window.
export function PointerLight() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const points: { x: number; y: number; at: number }[] = [];
    let frame = 0;
    const life = 265;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      points.length = 0;
      ctx.clearRect(0, 0, el.width, el.height);
    };
    const resize = () => {
      reset();
      const scale = Math.min(1.5, window.devicePixelRatio);
      el.width = Math.ceil(innerWidth * scale);
      el.height = Math.ceil(innerHeight * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    const draw = (now: number) => {
      while (points.length && now - points[0].at > life) points.shift();
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      frame = 0;
      if (!points.length) return;
      ctx.lineCap = "butt";
      const day =
        document.documentElement.classList.contains("day") &&
        (!el.closest(".showcase") || window.scrollY > innerHeight * 0.85);
      ctx.strokeStyle = day ? "#077641" : "#f3fff7";
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          c = points[i + 1] || b;
        const strength = Math.max(0, 1 - (now - b.at) / life);
        ctx.globalAlpha = strength ** 1.35;
        ctx.lineWidth = 1.4 + 2.1 * strength;
        ctx.beginPath();
        ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
        ctx.stroke();
      }
      frame = requestAnimationFrame(draw);
    };
    const move = (e: PointerEvent) => {
      if (
        e.pointerType !== "mouse" ||
        e.buttons ||
        !(e.target instanceof Element) ||
        e.target.closest(
          "input,textarea,[contenteditable],.reader,.editor-av,article p,dialog,.studio-grid",
        )
      ) {
        if (frame) reset();
        return;
      }
      const last = points.at(-1);
      if (last && Math.hypot(last.x - e.clientX, last.y - e.clientY) > 480)
        reset();
      points.push({ x: e.clientX, y: e.clientY, at: performance.now() });
      if (points.length > 80) points.shift();
      if (!frame) frame = requestAnimationFrame(draw);
    };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
    return () => {
      reset();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", reset);
      window.removeEventListener("blur", reset);
    };
  }, []);
  return <canvas aria-hidden className="pointer-light" ref={ref} />;
}
