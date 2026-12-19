"use client";
import { useEffect, useRef } from "react";
import { useMotion } from "./motion";
export type SceneName = "Studio" | "Library" | "History" | "Discover";

type Point = [number, number, number];
type Curve = (u: number) => Point;
const { cos, sin, PI } = Math,
  tau = 2 * PI;

// The geometry is projected around a shared vanishing point, with a brighter
// front face. No images, external models or timers outside the visible header.
export function Sculpture({ name }: { name: SceneName }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { playing, gentle } = useMotion();
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d");
    if (!ctx) return;
    const g = ctx,
      active = playing && !gentle;
    let frame = 0,
      visible = true,
      w = 0,
      h = 0,
      clock = 0,
      prev = 0,
      scale = 1;
    let x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      scroll = 0,
      zoom = 1;
    let seed = 414;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const stars = Array.from({ length: 1600 }, () => [
      random(),
      random(),
      random(),
      random() * tau,
    ]);
    const cloud: Point[] = [];
    // Equal-area spiral sampling on the celestial sphere.
    for (let i = 0; i < 6600; i++) {
      const a = i * 2.399963,
        dy = 1 - (2 * (i + 0.5)) / 6600,
        r = Math.sqrt(1 - dy * dy);
      const grain =
        sin(4 * a + dy * 8) + cos(3 * a - dy * 5) + 0.5 * sin(13 * a + dy * 13);
      if (grain > -0.24 || random() > 0.77)
        cloud.push([cos(a) * r, dy, sin(a) * r]);
    }
    const grains = Array.from({ length: 780 }, () => [
      random(),
      random() * tau,
      random(),
    ]);
    const ink = ["#21c582", "#39ee9f", "#97ffb0", "#c3ffe6"];
    let sy = 0,
      cy = 0,
      sx = 0,
      cx = 0,
      sz = 0,
      cz = 0;
    function rotate(yaw: number, pitch: number, roll: number) {
      sy = sin(yaw);
      cy = cos(yaw);
      sx = sin(pitch);
      cx = cos(pitch);
      sz = sin(roll);
      cz = cos(roll);
    }
    function project(a: number, b: number, c: number): Point {
      const p = a * cy + c * sy,
        z = c * cy - a * sy,
        q = b * cx - z * sx,
        d = z * cx + b * sx;
      const k = (scale * zoom) / (1.0 - d * 0.147);
      return [(p * cz - q * sz) * k, (q * cz + p * sz) * k, d];
    }
    function line(
      n: number,
      curve: Curve,
      alpha: number,
      tone = 1,
      width = 0.82,
      glints = 0,
    ) {
      g.beginPath();
      g.strokeStyle = ink[tone];
      g.lineWidth = width;
      let depth = 0;
      for (let i = 0; i <= n; i++) {
        const [u, v, d] = project(...curve(i / n));
        depth += d;
        if (!i) g.moveTo(u, v);
        else g.lineTo(u, v);
        if (glints && i % glints === 0) {
          g.fillStyle = ink[3];
          g.globalAlpha = 0.42 + 0.25 * d;
          g.fillRect(u - 0.7, v - 0.7, 1.35, 1.35);
        }
      }
      g.globalAlpha = Math.min(1, alpha * (1 + (depth / (n + 1)) * 0.45));
      g.stroke();
    }
    function sparkle(u: number, v: number, r: number) {
      const radial = g.createRadialGradient(u, v, 0, u, v, r * 8);
      radial.addColorStop(0, "#eaffff");
      radial.addColorStop(0.09, "#79ffb9");
      radial.addColorStop(0.23, "#26f9a04d");
      radial.addColorStop(1, "#00e77800");
      g.fillStyle = radial;
      g.globalAlpha = 0.95;
      g.fillRect(u - r * 8, v - r * 8, r * 16, r * 16);
    }
    function orbit(radius: number, t: number, angle: number) {
      const path: Curve = (u) => [
        cos(tau * u) * radius,
        sin(tau * u) * radius * sin(angle),
        sin(tau * u) * radius * cos(angle),
      ];
      line(144, path, 0.34, 2, 0.8, 9);
      const [a, b] = project(...path(t));
      sparkle(a, b, 3.2);
    }
    function draw() {
      g.clearRect(0, 0, w, h);
      const t = clock;
      const small = w < 700;
      g.save();
      g.globalCompositeOperation = "lighter";
      for (const [u, v, d, a] of stars) {
        const glow = sin(a + t * (d + 0.25));
        g.fillStyle = ink[d > 0.9 ? 3 : 1];
        g.globalAlpha = (0.2 + 0.18 * glow) * d + 0.045;
        const r = 0.42 + 1.38 * d ** 6;
        g.fillRect(
          u * w + x * d * 24,
          v * h + y * d * 18 + scroll * 30 * d,
          r,
          r,
        );
      }
      // Streams curve out from the sculpture and fade below the controls.
      for (let i = 0; i < 44; i++) {
        const f = i / 43;
        g.beginPath();
        g.moveTo(-8, h * (0.72 + 0.24 * f));
        g.bezierCurveTo(
          w * 0.36,
          h * (0.86 + sin(f * 4 + t * 0.22) * 0.09),
          w * 0.55,
          h * (0.05 + 0.59 * f),
          w * 1.09,
          h * (0.25 + 0.58 * f + 0.14 * sin(t * 0.28 + f * 4)),
        );
        g.strokeStyle = ink[i % 3];
        g.lineWidth = 0.67;
        g.globalAlpha = 0.034 + 0.067 * (0.5 + 0.5 * sin(i * 0.4 + t));
        g.stroke();
      }
      const centerX = w * (small ? 0.79 : 0.747),
        centerY = h * (small ? 0.43 : 0.475);
      g.translate(centerX + x * 9, centerY + y * 6 - scroll * 24);
      scale = Math.min(h * (small ? 0.2 : 0.287), w * (small ? 0.117 : 0.128));
      zoom = 1 + scroll * 0.09;
      const haze = g.createRadialGradient(0, 0, 0, 0, 0, scale * 1.9);
      haze.addColorStop(0, "#0cd77a22");
      haze.addColorStop(0.58, "#00b96813");
      haze.addColorStop(1, "#00854000");
      g.globalAlpha = 1;
      g.fillStyle = haze;
      g.fillRect(-scale * 2, -scale * 2, scale * 4, scale * 4);
      const tilt = x * 0.36 + scroll * 0.8,
        lean = y * 0.25;
      if (name === "Studio") {
        rotate(
          0.26 * sin(t * 0.43) + tilt,
          0.32 * cos(t * 0.34) + lean,
          t * 0.095 - 0.14,
        );
        // Family of phase-shifted trefoil curves forms a braided light tube.
        for (let i = 0; i < 86; i++) {
          const f = (i / 86) * tau;
          const path: Curve = (u) => {
            const a = tau * u,
              b = 3 * a + f + t * 0.46;
            const r = 0.88 + 0.36 * cos(3 * a) + 0.176 * cos(b);
            return [
              r * cos(2 * a),
              r * sin(2 * a),
              0.54 * sin(3 * a) + 0.25 * sin(b),
            ];
          };
          line(
            194,
            path,
            0.126 + 0.12 * (0.5 + 0.5 * sin(f * 6 + t)),
            i % 6 ? i % 3 : 3,
            0.86,
            10,
          );
          if (i % 19 === 0) {
            const [u, v] = project(...path(i / 86 + t * 0.043));
            sparkle(u, v, 2.4);
          }
        }
      } else if (name === "Library") {
        rotate(
          -0.59 + 0.16 * sin(t * 0.6) + tilt,
          0.47 + lean,
          -0.11 + 0.05 * sin(t * 0.53),
        );
        for (let i = 0; i < 7; i++) {
          const level =
            (i - 3) * (0.22 + 0.032 * sin(t * 1.4)) +
            0.07 * sin(t * 1.55 + i * 0.77);
          const at = (u: number, v: number): Point => [
            (u - 0.5) * 2.04,
            level + 0.09 * sin(5 * u + t + i * 0.41) + 0.05 * cos(v * 4 + i),
            (v - 0.5) * 1.46,
          ];
          for (let j = 0; j <= 15; j++) {
            const rim = j === 0 || j === 15;
            line(
              38,
              (u) => at(u, j / 15),
              rim ? 0.72 : 0.115,
              rim ? 2 : 1,
              rim ? 1.27 : 0.7,
              6,
            );
          }
          for (const side of [0, 1]) line(24, (v) => at(side, v), 0.76, 3, 1);
          const [u, v] = project(...at((t * 0.155 + i / 7) % 1, 1));
          sparkle(u, v, 2.1);
        }
      } else if (name === "Discover") {
        rotate(t * 0.21 + tilt, 0.17 + lean, -0.25);
        for (let j = -5; j <= 5; j++) {
          const v = j * 0.18,
            r = Math.sqrt(1 - v * v);
          line(
            84,
            (u) => [cos(tau * u) * r, v, sin(tau * u) * r],
            0.23,
            1,
            0.7,
          );
          line(
            70,
            (u) => [
              sin(PI * u) * cos(j * 0.56),
              cos(PI * u),
              sin(PI * u) * sin(j * 0.56),
            ],
            0.2,
            0,
            0.72,
          );
        }
        for (const p of cloud) {
          const [u, v, d] = project(...p);
          const r = 1.22 + d * 0.7;
          g.fillStyle = ink[d > 0.7 ? 2 : 1];
          g.globalAlpha = 0.47 + 0.4 * d;
          g.fillRect(u, v, r, r);
        }
        rotate(tilt * 0.4, lean, -0.33);
        orbit(1.51, t * 0.073, 0.22);
        orbit(1.27, -t * 0.065 + 0.4, -0.28);
      } else {
        rotate(t * 0.14 + tilt, 0.17 + lean, 0.14 * sin(t * 0.42) - 0.1);
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 32; i++) {
            const f = i / 31,
              r = 0.035 + 0.79 * Math.pow(f, 1.32);
            line(
              77,
              (u) => [r * cos(tau * u), side * f, r * sin(tau * u)],
              0.13 + 0.55 * f ** 10,
              i % 3,
              0.84,
              7,
            );
          }
          for (let j = 0; j < 24; j++) {
            const a = (j * tau) / 24;
            line(
              34,
              (f) => [
                (0.025 + 0.79 * f ** 1.32) * cos(a + 0.68 * f),
                f * side,
                (0.025 + 0.79 * f ** 1.32) * sin(a + 0.68 * f),
              ],
              0.22,
              2,
            );
          }
        }
        for (const [f, a, r] of grains) {
          const y = ((f + t * 0.22) % 1) * 1.86 - 0.93;
          const n =
            y < 0 ? 0.73 * y * y * r : 0.75 * Math.max(0, (y - 0.59) * 2.7) * r;
          const [u, v] = project(cos(a) * n, y, sin(a) * n);
          g.globalAlpha = 0.67;
          g.fillStyle = ink[2];
          g.fillRect(u, v, 1.5, 1.5);
        }
        sparkle(0, 0, 3.4);
      }
      g.restore();
    }
    function tick(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      if (now - prev >= 32 || !active) {
        clock += active ? Math.min(0.065, (now - prev) * 0.001) : 0;
        prev = now;
        x += (tx - x) * 0.105;
        y += (ty - y) * 0.105;
        scroll = active ? Math.min(1, Math.max(0, window.scrollY / h)) : 0;
        draw();
      }
      if (active) frame = requestAnimationFrame(tick);
    }
    function wake() {
      if (!frame) frame = requestAnimationFrame(tick);
    }
    function resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const pixel = Math.min(
        1.7,
        devicePixelRatio,
        Math.sqrt(2300000 / Math.max(1, w * h)),
      );
      canvas.width = w * pixel;
      canvas.height = h * pixel;
      g.setTransform(pixel, 0, 0, pixel, 0, 0);
      wake();
    }
    function pointer(e: PointerEvent) {
      tx = (e.clientX / innerWidth) * 2 - 1;
      ty = (e.clientY / innerHeight) * 2 - 1;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake();
    });
    io.observe(canvas);
    resize();
    if (active) window.addEventListener("pointermove", pointer);
    document.addEventListener("visibilitychange", wake);
    return () => {
      ro.disconnect();
      io.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", pointer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [playing, gentle, name]);
  return <canvas className="sculpture" ref={ref} aria-hidden="true" />;
}
