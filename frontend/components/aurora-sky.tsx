"use client";

import { useEffect, useRef } from "react";
import { useMotion } from "./motion";

const TAU = Math.PI * 2;

// A strip of light for each column of the curtain. Reuse the texture as the
// crest moves, so the animation doesn't allocate hundreds of gradients per frame.
function curtain(color: string) {
  const tile = document.createElement("canvas");
  tile.width = 1;
  tile.height = 192;
  const ctx = tile.getContext("2d")!;
  const glow = ctx.createLinearGradient(0, 0, 0, 192);
  for (const [offset, alpha] of [
    [0, 0],
    [0.4, 0.12],
    [0.7, 0.4],
    [0.81, 0.9],
    [0.82, 1],
    [0.84, 0.6],
    [0.9, 0.12],
    [1, 0],
  ]) {
    glow.addColorStop(offset, "rgba(" + color + "," + alpha + ")");
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1, 192);
  return tile;
}

export function AuroraSky({ studio = false }: { studio?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { playing } = useMotion();
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const bands = ["61,255,224", "105,151,255", "192,112,255"].map(curtain);
    const stars = Array.from(
      { length: el.clientWidth < 700 ? 55 : 125 },
      () => ({
        x: Math.random(),
        y: Math.random(),
        phase: Math.random() * TAU,
        size: Math.random() ** 3 * 1.65 + 0.42,
      }),
    );
    const bursts: { x: number; y: number; start: number }[] = [];
    let t = 0,
      last = 0,
      frame = 0,
      inView = false;
    let x = -1,
      y = -1,
      fx = -1,
      fy = -1,
      energy = 0;
    const draw = () => {
      const w = el.width,
        h = el.height;
      ctx.clearRect(0, 0, w, h);
      const mobile = w < 700;
      const height = h * (studio ? 0.68 : 0.53);
      ctx.globalCompositeOperation = "lighter";
      for (let band = 0; band < bands.length; band++) {
        const tile = bands[band];
        const phase = t * (band === 1 ? -0.68 : 0.62) + band * 1.8;
        for (let i = 0; i < w; i += 2) {
          const u = i / w,
            side = Math.abs(u - 0.5) * 2;
          const d = (u - fx) * 4;
          const pull = energy * Math.exp(-d * d);
          const wave =
            Math.sin(8 * u + phase) +
            0.42 * Math.sin(15 * u - phase * 1.4) +
            0.14 * Math.sin(25 * u + phase);
          const crest =
            height *
            ((studio ? 0.98 : 0.69) +
              band * 0.12 -
              side * 0.26 +
              wave * 0.116 +
              pull * (fy - 0.4) * 0.55);
          const column =
            height *
            (0.62 +
              0.21 * Math.sin(13 * u - phase) +
              0.08 * Math.cos(i * 0.11 + t) +
              0.13 * pull);
          const folds =
            0.7 +
            0.16 * Math.cos(i * 0.15 + phase) +
            0.08 * Math.sin(i * 0.57 - phase) +
            0.06 * Math.sin(i * 1.8);
          ctx.globalAlpha = Math.min(
            1,
            (0.07 + side ** 1.45 * 0.87 + pull * 0.21) * folds,
          );
          ctx.drawImage(tile, i, crest - column * 0.82, 2, column);
        }
      }
      // Nearby stars form a transient constellation under the pointer.
      ctx.lineWidth = 1;
      const span = mobile ? 86 : 155;
      for (const s of stars) {
        const px = s.x * w + 15 * Math.sin(t * 0.37 + s.phase);
        const py = s.y * h * 0.89 + 18 * Math.cos(t * 0.48 + s.phase);
        const strength =
          Math.max(0, 1 - Math.hypot(px - fx * w, py - fy * h) / span) * energy;
        if (strength > 0.08) {
          ctx.globalAlpha = strength * 0.84;
          ctx.strokeStyle = "#8eeaff";
          ctx.beginPath();
          ctx.moveTo(fx * w, fy * h);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        const pulse = (1 + Math.cos(s.phase + t * 2.6)) / 2;
        const radius = (s.size + strength * 2) * (0.65 + pulse * 0.55);
        ctx.globalAlpha = Math.min(1, 0.16 + pulse * 0.75 + strength);
        ctx.fillStyle = "#dbfaff";
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, TAU);
        ctx.fill();
        if (radius > 1.9) {
          ctx.fillRect(px - 0.5, py - radius * 3, 1, radius * 6);
          ctx.fillRect(px - radius * 2, py - 0.5, radius * 4, 1);
        }
      }
      for (const burst of bursts) {
        const age = Math.min(1, (t - burst.start) / 0.95);
        ctx.globalAlpha = (1 - age) ** 2;
        for (let j = 0; j < 18; j++) {
          const a = (TAU * j) / 18,
            r = (1 - (1 - age) ** 3) * (42 + 18 * (j % 3));
          ctx.beginPath();
          ctx.arc(
            burst.x * w + Math.cos(a) * r,
            burst.y * h + Math.sin(a) * r,
            1.8,
            0,
            TAU,
          );
          ctx.fill();
        }
      }
      while (bursts.length && t - bursts[0].start >= 0.95) bursts.shift();
    };
    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (now - last < 32) return;
      t += Math.min(0.06, (now - last) / 1000);
      last = now;
      energy += (x < 0 ? -energy : 1 - energy) * 0.13;
      if (x >= 0) {
        fx += (x - fx) * 0.22;
        fy += (y - fy) * 0.22;
      }
      draw();
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (playing && inView && !document.hidden)
        frame = requestAnimationFrame(tick);
    }
    const resize = new ResizeObserver(() => {
      el.width = Math.min(el.clientWidth, 1600);
      el.height = Math.round(
        (el.clientHeight * el.width) / Math.max(1, el.clientWidth),
      );
      draw();
    });
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    function point(e: PointerEvent) {
      if (!inView || !playing) return;
      const bounds = el.getBoundingClientRect();
      const next = (e.clientX - bounds.left) / bounds.width;
      const top = (e.clientY - bounds.top) / bounds.height;
      if (
        top < 0 ||
        top > 1 ||
        (e.target instanceof Element &&
          e.target.closest("textarea, input, dialog, .stage-av"))
      ) {
        x = -1;
        return;
      }
      if (x < 0) {
        fx = next;
        fy = top;
      }
      x = next;
      y = top;
      if (e.type === "pointerdown") {
        if (bursts.length === 4) bursts.shift();
        bursts.push({ x, y, start: t });
      }
    }
    const leave = () => {
      x = -1;
    };
    const endTouch = (e: PointerEvent) => {
      if (e.pointerType === "touch") leave();
    };
    resize.observe(el);
    observer.observe(el);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pointermove", point, { passive: true });
    window.addEventListener("pointerdown", point, { passive: true });
    window.addEventListener("pointerup", endTouch);
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", leave, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", point);
      window.removeEventListener("pointerdown", point);
      window.removeEventListener("pointerup", endTouch);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", leave);
    };
  }, [playing, studio]);
  return <canvas ref={canvas} className="aurora-sky" aria-hidden="true" />;
}
