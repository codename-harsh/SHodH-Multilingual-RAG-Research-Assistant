"use client";

import { useEffect, useRef } from "react";
import { useMotion } from "./motion";

// Layered panes and a bundle of light paths converge at the same vanishing point.
// Draw the bloom at reduced resolution, then add the fine filaments on top.
export function LightCorridor({ studio = false }: { studio?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { playing, gentle } = useMotion();
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d", { alpha: false });
    const haze = document.createElement("canvas");
    const fog = haze.getContext("2d");
    if (!ctx || !fog) return;
    let t = 0,
      last = 0,
      frame = 0,
      visible = false;
    let x = 0,
      y = 0,
      tx = 0,
      ty = 0;
    const draw = () => {
      const w = canvas.width,
        h = canvas.height;
      if (!w || !h) return;
      const unit = Math.min(w, h * 1.7);
      const mobile = w / h < 0.95;
      const cx = w * (0.506 + 0.106 * x + 0.012 * Math.sin(t * 0.4)),
        cy =
          h *
          ((mobile ? 0.326 : 0.436) + 0.082 * y + 0.018 * Math.cos(t * 0.56));
      ctx.fillStyle = "#020504";
      ctx.fillRect(0, 0, w, h);
      // Fine variations in light across the ceiling and the perspective walls.
      ctx.save();
      ctx.translate(cx, cy);
      const radius = Math.hypot(w, h);
      const angle = ctx.createConicGradient(t * 0.025, 0, 0);
      for (let i = 0; i <= 90; i++) {
        const f = i / 90;
        const v =
          0.06 +
          0.11 * Math.sin(f * 31.416 + t * 0.32) ** 4 +
          0.065 * Math.cos(f * 116.24) ** 6;
        angle.addColorStop(f, "rgba(32,120,58," + v + ")");
      }
      ctx.fillStyle = angle;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      const n = 14;
      for (let i = 0; i < n; i++) {
        const depth = (i + t * 0.37) % n;
        const scale = 0.045 * Math.pow(1.31, depth);
        const a = unit * scale * 0.42,
          b = unit * scale * 0.31;
        const sheen = Math.sin(depth * 2 + t * 0.42);
        const alpha = Math.min(1, depth, n - depth);
        const glass = ctx.createLinearGradient(-a, -b, a, b);
        glass.addColorStop(
          0,
          "rgba(75,186,97," + alpha * (0.086 + sheen * 0.065) + ")",
        );
        glass.addColorStop(0.24, "rgba(0,8,6,.015)");
        glass.addColorStop(0.62, "rgba(0,0,0," + 0.39 * alpha + ")");
        glass.addColorStop(0.93, "rgba(51,134,72," + 0.098 * alpha + ")");
        glass.addColorStop(1, "rgba(147,249,168," + 0.064 * alpha + ")");
        ctx.fillStyle = glass;
        ctx.fillRect(-a, -b, a * 2, b * 2);
        ctx.strokeStyle = "rgba(98,224,126," + alpha * 0.057 + ")";
        ctx.strokeRect(-a, -b, a * 2, b * 2);
      }
      ctx.restore();
      const trace = (strand: number) => {
        const path = new Path2D();
        const swing = Math.sin(t * 0.78) * 0.042;
        path.moveTo(-w * 0.12, h * (0.98 + swing) + strand * unit * 0.09);
        path.bezierCurveTo(
          w * 0.13,
          h * (0.83 + swing) + strand * unit * 0.054,
          cx - unit * 0.044,
          cy - unit * (0.157 + swing) + strand * unit * 0.018,
          cx + unit * 0.021,
          cy - unit * 0.052 + strand * unit * 0.005,
        );
        path.bezierCurveTo(
          cx + unit * 0.065,
          cy + unit * 0.036,
          cx + unit * (0.024 + swing * 0.15),
          cy + unit * 0.12,
          cx - unit * 0.017,
          cy + unit * 0.044,
        );
        path.bezierCurveTo(
          cx - unit * 0.042,
          cy - unit * 0.006,
          cx + unit * 0.004,
          cy + unit * 0.027,
          cx,
          cy,
        );
        return path;
      };
      const core = trace(0);
      fog.clearRect(0, 0, haze.width, haze.height);
      fog.save();
      fog.scale(0.25, 0.25);
      const glow = fog.createLinearGradient(0, 0, cx, 0);
      glow.addColorStop(0, "#1bb043");
      glow.addColorStop(0.64, "#20d04b");
      glow.addColorStop(1, "#0e4e23");
      fog.strokeStyle = glow;
      fog.lineWidth = unit * 0.076;
      fog.stroke(core);
      fog.restore();
      ctx.globalCompositeOperation = "lighter";
      // Fan out reflected beams across the glass panels.
      ctx.save();
      ctx.translate(cx, cy);
      for (let j = 0; j < 6; j++) {
        ctx.save();
        ctx.rotate(
          [2.52, 2.7, 3.46, 4.23, 5.86, 6.17][j] + Math.sin(t * 0.39 + j) * 0.1,
        );
        const fan = ctx.createLinearGradient(0, -unit * 0.15, 0, unit * 0.15);
        fan.addColorStop(0, "#12331a00");
        fan.addColorStop(0.48, "#24954736");
        fan.addColorStop(0.5, "#6be88850");
        fan.addColorStop(0.51, "#259f4030");
        fan.addColorStop(1, "#17351800");
        ctx.globalAlpha = j === 0 ? 0.6 : 0.2;
        ctx.fillStyle = fan;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(radius, -unit * 0.15);
        ctx.lineTo(radius, unit * 0.15);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      for (const [blur, opacity] of [
        [0.084, 0.68],
        [0.034, 0.28],
        [0.018, 0.115],
      ]) {
        ctx.filter = "blur(" + Math.max(1, unit * blur) + "px)";
        ctx.globalAlpha = opacity;
        ctx.drawImage(haze, 0, 0, w, h);
      }
      ctx.filter = "none";
      const light = ctx.createLinearGradient(0, 0, cx + unit * 0.08, 0);
      light.addColorStop(0, "#418c55");
      light.addColorStop(0.65, "#65c376");
      light.addColorStop(0.84, "#9feeab");
      light.addColorStop(0.92, "#263929");
      light.addColorStop(1, "#486347");
      const attenuation = ctx.createRadialGradient(
        cx,
        cy,
        0,
        cx,
        cy,
        unit * 0.18,
      );
      attenuation.addColorStop(0, "rgba(34,77,38,0)");
      attenuation.addColorStop(0.48, "rgba(47,94,56,.43)");
      attenuation.addColorStop(1, "#70b77c");
      ctx.strokeStyle = attenuation;
      for (let i = -36; i <= 36; i++) {
        const s = i / 36;
        ctx.lineWidth = unit * (0.0025 - 0.0019 * Math.abs(s));
        ctx.globalAlpha = 0.103 * (1 - Math.abs(s)) ** 3;
        ctx.stroke(trace(s * (1.02 + 0.23 * Math.sin(s * 6 + t))));
      }
      ctx.globalAlpha = 0.83;
      ctx.strokeStyle = light;
      ctx.lineWidth = unit * 0.00115;
      ctx.stroke(core);
      // Successive panes catch a fainter, smaller copy of the light path.
      ctx.save();
      for (let i = 0; i < 5; i++) {
        ctx.translate(cx * 0.39, cy * 0.39);
        ctx.scale(0.61, 0.61);
        ctx.globalAlpha = 0.08;
        ctx.lineWidth = unit * 0.003;
        ctx.strokeStyle = light;
        ctx.stroke(core);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < (gentle ? 48 : 32)) return;
      t += Math.min(0.06, (now - last) / 1000) * (gentle ? 0.42 : 1);
      last = now;
      x += (tx - x) * 0.065;
      y += (ty - y) * 0.065;
      draw();
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (visible && playing && !document.hidden)
        frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(
        1.5,
        devicePixelRatio,
        (studio ? 960 : 1520) / Math.max(1, canvas.clientWidth),
        1140 / Math.max(1, canvas.clientHeight),
      );
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      haze.width = canvas.width / 4;
      haze.height = canvas.height / 4;
      draw();
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const move = (e: PointerEvent) => {
      tx = e.clientX / innerWidth - 0.5;
      ty = e.clientY / innerHeight - 0.5;
    };
    resize.observe(canvas);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    if (!gentle)
      window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", move);
    };
  }, [playing, gentle, studio]);
  return <canvas className="light-corridor" ref={ref} aria-hidden />;
}
