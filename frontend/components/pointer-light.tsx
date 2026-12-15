"use client";

import { useEffect, useRef } from "react";
import { useMotion } from "./motion";

type Point = { x: number; y: number; at: number };

// One sample per rendered frame keeps the trail the same length on high-polling mice.
export function PointerLight() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { gentle } = useMotion();
  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const points: Point[] = [];
    const life = gentle ? 400 : 540;
    let frame = 0;
    let latest: Point | undefined;
    let overLink = false;
    let darkInk = false;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      latest = undefined;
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
      frame = 0;
      if (!latest) return;
      const head = latest;
      const age = Math.max(0, now - head.at);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (age >= life) {
        points.length = 0;
        return;
      }
      if (points.at(-1) !== head) points.push(head);
      while (points.length && now - points[0].at > life) points.shift();
      const alpha = 1 - age / life;
      const glow = darkInk ? "#00934e" : "#22ff84";
      const ink = darkInk ? "#004525" : "#f4fff9";
      ctx.lineCap = "round";
      // Join adjacent midpoints so a change of direction leaves a smooth curve.
      const segments = [];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          c = points[i + 1] ?? b;
        const curve = new Path2D();
        if (i === 1) curve.moveTo(a.x, a.y);
        else curve.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
        curve.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
        segments.push({ curve, weight: Math.min(1, 1 - (now - b.at) / life) });
      }
      // Soft edge, emerald body and a fine contrasting filament.
      for (const [width, opacity] of [
        [15, 0.075],
        [7, 0.23],
        [3.4, 0.93],
      ]) {
        ctx.strokeStyle = width < 4 ? ink : glow;
        for (const { curve, weight } of segments) {
          ctx.lineWidth = Math.max(0.35, width * weight);
          ctx.globalAlpha = opacity * weight;
          ctx.stroke(curve);
        }
      }
      const halo = ctx.createRadialGradient(
        head.x,
        head.y,
        0,
        head.x,
        head.y,
        23,
      );
      halo.addColorStop(0, glow + "ab");
      halo.addColorStop(1, glow + "00");
      ctx.globalAlpha = alpha;
      ctx.fillStyle = halo;
      ctx.fillRect(head.x - 23, head.y - 23, 46, 46);
      ctx.beginPath();
      ctx.arc(head.x, head.y, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      if (overLink) {
        ctx.beginPath();
        ctx.arc(head.x, head.y, 13, 0, Math.PI * 2);
        ctx.strokeStyle = glow;
        ctx.lineWidth = 1.2;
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
        if (latest) reset();
        return;
      }
      const now = performance.now();
      if (
        latest &&
        (now - latest.at > life ||
          Math.hypot(latest.x - e.clientX, latest.y - e.clientY) > 600)
      )
        points.length = 0;
      latest = { x: e.clientX, y: e.clientY, at: now };
      if (!points.length) points.push(latest);
      overLink = !!e.target.closest("a,button,[role=button]");
      darkInk =
        document.documentElement.classList.contains("day") &&
        !e.target.closest(".hero-av,.showcase .mast");
      if (!frame) frame = requestAnimationFrame(draw);
    };
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
    resize();
    return () => {
      reset();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", reset);
      window.removeEventListener("blur", reset);
    };
  }, [gentle]);
  return <canvas aria-hidden className="pointer-light" ref={ref} />;
}
