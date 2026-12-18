"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  ChevronsDown,
  FileText,
  ScanLine,
  Sparkles,
} from "lucide-react";
import { MotionButton, useMotion } from "./motion";
import { createOrbit, createFallback } from "./orbit";

// Sample the actual typeface so the last particles land on the wordmark.
function assemble(canvas: HTMLCanvasElement, title: HTMLElement) {
  const ctx = canvas.getContext("2d");
  const stamp = document.createElement("canvas");
  const ink = stamp.getContext("2d", { willReadFrequently: true });
  if (!ctx || !ink) return;
  const style = getComputedStyle(title);
  const h = title.offsetHeight,
    w = title.offsetWidth;
  if (!w || !h) return;
  const scale = 950 / w;
  stamp.width = 950;
  stamp.height = Math.ceil(scale * h);
  ink.font =
    style.fontWeight +
    " " +
    parseFloat(style.fontSize) * scale +
    "px " +
    style.fontFamily;
  ink.letterSpacing = parseFloat(style.letterSpacing) * scale + "px";
  ink.textAlign = "center";
  const measure = ink.measureText("ANVYRITH");
  ink.fillText(
    "ANVYRITH",
    475,
    (stamp.height +
      measure.actualBoundingBoxAscent -
      measure.actualBoundingBoxDescent) /
      2,
  );
  const pixels = ink.getImageData(0, 0, 950, stamp.height).data;
  const dots: number[][] = [];
  for (let v = 1; v < stamp.height; v += 3)
    for (let u = 1; u < 950; u += 3) {
      if (pixels[(v * 950 + u) * 4 + 3] > 120)
        dots.push([
          u - 475,
          v - stamp.height / 2,
          Math.random() * 6.28,
          Math.random(),
        ]);
    }
  canvas.width = 1900;
  canvas.height = 860;
  ctx.translate(950, 430);
  return (age: number) => {
    ctx.clearRect(-950, -430, 1900, 860);
    ctx.fillStyle = "#7affb1";
    for (const [u, v, a, d] of dots) {
      const f = Math.max(0, 1 - age * 1.24 + d * 0.28);
      const r = (130 + 380 * d) * f * f;
      ctx.globalAlpha =
        (1 - d * 0.56) * Math.min(1, Math.max(0, (1.17 - age) * 3.5));
      ctx.fillRect(
        u + r * Math.cos(a + f * 1.6),
        v + r * Math.sin(a + f * 1.6),
        1.5 + d,
        1.5 + d,
      );
    }
  };
}

export function LakeArt() {
  return (
    <svg viewBox="0 0 500 180" aria-hidden="true" className="lake-art">
      <path fill="#a8e3ce" d="M0 0H500V180H0z" />
      <circle cx="339" cy="53" r="31" fill="#fbffe8" />
      <path
        fill="#66b79b"
        d="M0 93L106 38l40 18 65-42 75 54 23-12 62 26 60-45 69 46v56H0Z"
      />
      <path
        fill="#155545"
        d="M0 112L61 70l43 4 90-53 86 76 18-9 56 16 69-40 77 48v17H0Z"
      />
      <path
        fill="#e8fff4"
        d="M130 59l64-38 60 53-48-29 3 11-19-17-34 26 9-16Z"
      />
      <path fill="#42af94" d="M0 116H500V180H0z" />
      <path fill="#318677" d="M32 116l143 60 97-60 94 37 116-37Z" />
      <path
        fill="#07372e"
        d="M0 57L95 99 186 117 0 132ZM500 45L411 95 326 119 500 133Z"
      />
      {Array.from({ length: 46 }, (_, i) => (
        <path
          key={i}
          stroke="#eaffd7"
          opacity=".64"
          d={
            "M" +
            ((i * 67) % 436) +
            " " +
            (118 + ((i * 7) % 60)) +
            "h" +
            ((i * 29) % 68)
          }
        />
      ))}
      {Array.from({ length: 65 }, (_, i) => {
        const n = (i % 33) * 4;
        return (
          <path
            key={i}
            fill="#07372e"
            transform={
              "translate(" +
              (i > 32 ? 500 - n : n) +
              " " +
              (73 + n * 0.31) +
              ")"
            }
            d={"M-6 0L0 -" + (8 + ((i * 13) % 33)) + " 6 0Z"}
          />
        );
      })}
    </svg>
  );
}

function Proof() {
  return (
    <div className="proof" aria-hidden="true">
      <div className="proof-text">
        <small>01 &nbsp; / &nbsp; Source tracing</small>
        <h2>
          Follow the <em>evidence.</em>
        </h2>
        <p>Why do some lakes look turquoise?</p>
        <div className="proof-answer">
          <Sparkles size={19} />
          <div>
            Sunlight scatters off fine particles of rock, called glacial flour.{" "}
            <b>[1]</b>
          </div>
        </div>
      </div>
      <div className="folio">
        {[2, 1, 0].map((i) => (
          <div key={i} className={"leaf leaf-" + i}>
            <header>
              Alpine Lakes <span>0{i + 1} / 03</span>
            </header>
            <LakeArt />
            <h3>Why lakes look blue</h3>
            <div>
              Glaciers grind rock into fine particles called{" "}
              <mark>glacial flour</mark>. These suspended grains scatter
              sunlight, giving some lakes a milky turquoise appearance.
            </div>
            <footer>
              Field guide <span>ANVYRITH</span>
            </footer>
            {!i && <i />}
          </div>
        ))}
        <div className="proof-tag">
          <ScanLine size={17} /> [1] &nbsp; Alpine Lakes.pdf &nbsp;·&nbsp; p. 1
        </div>
      </div>
    </div>
  );
}
const modes = ["Orbit", "Helix", "Wave"];
export function Flight() {
  const root = useRef<HTMLElement>(null),
    fx = useRef<HTMLCanvasElement>(null),
    fallback = useRef<HTMLCanvasElement>(null),
    dust = useRef<HTMLCanvasElement>(null),
    word = useRef<HTMLHeadingElement>(null);
  const { playing, gentle } = useMotion();
  const [mode, setMode] = useState(0);
  const target = useRef(0);
  const intro = useRef(true);
  useEffect(() => {
    const section = root.current!,
      canvas = fx.current!,
      flat = fallback.current!,
      label = dust.current!;
    const animated = playing && !gentle;
    const graphics = createOrbit(canvas);
    let renderer = graphics || createFallback(flat);
    const active = graphics ? canvas : flat;
    let visible = true,
      frame = 0,
      last = 0,
      t = 0,
      m = target.current,
      x = 0,
      y = 0,
      mx = 0,
      my = 0,
      ratio = 1,
      progress = 0,
      dirty = true;
    let assembleFrame: ReturnType<typeof assemble>;
    let alive = true,
      opening = 0;
    if (animated && intro.current && scrollY < 10)
      void document.fonts.ready.then(() => {
        if (!alive || scrollY > 10) return;
        intro.current = false;
        assembleFrame = assemble(label, word.current!);
        opening = performance.now();
      });
    function paint(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      const elapsed = Math.min(0.07, (now - last) / 1000);
      if (animate() && elapsed < (graphics?.draw ? 1 / 65 : 1 / 32) && !dirty) {
        frame = requestAnimationFrame(paint);
        return;
      }
      last = now;
      t += animated ? elapsed : 0;
      const ease = animated ? 1 - Math.exp(-elapsed * 6) : 1;
      m += (target.current - m) * ease;
      x += (mx - x) * ease;
      y += (my - y) * ease;
      if (dirty) {
        const box = section.getBoundingClientRect();
        progress = animated
          ? Math.min(
              1,
              Math.max(
                0,
                -box.top / Math.max(1, box.height - active.clientHeight),
              ),
            )
          : 0;
        const ramp = (a: number, b: number) =>
          Math.min(1, Math.max(0, (progress - a) / (b - a)));
        const values = {
          flight: progress,
          departure: ramp(0.01, 0.31),
          arrive: ramp(0.23, 0.58),
          fan: ramp(0.4, 0.75),
          scan: ramp(0.55, 0.78),
          answer: ramp(0.68, 0.88),
        };
        for (const [key, value] of Object.entries(values))
          section.style.setProperty("--" + key, value.toFixed(4));
        const front = section.querySelector<HTMLElement>(".flight-front")!;
        if (front.inert !== progress > 0.29) front.inert = progress > 0.29;
        dirty = false;
      }
      renderer?.draw(t, progress, m, x, y, ratio);
      if (assembleFrame) {
        const age = (now - opening) * 0.001;
        assembleFrame(age);
        if (age > 1.2) {
          assembleFrame = undefined;
          label.width = label.height = 1;
        }
      }
      if (animate()) frame = requestAnimationFrame(paint);
    }
    function animate() {
      return animated && progress < 1;
    }
    function wake() {
      dirty = true;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function resize() {
      ratio = Math.min(
        devicePixelRatio,
        1.75,
        Math.sqrt(
          3000000 / Math.max(1, active.clientWidth * active.clientHeight),
        ),
      );
      active.width = Math.round(active.clientWidth * ratio);
      active.height = Math.round(active.clientHeight * ratio);
      wake();
    }
    function point(e: PointerEvent) {
      if (!animated) return;
      mx = (e.clientX / innerWidth - 0.5) * 2;
      my = 1 - (e.clientY / innerHeight) * 2;
    }
    function lost(e: Event) {
      e.preventDefault();
      renderer?.dispose();
      renderer = createFallback(flat);
      flat.width = canvas.width;
      flat.height = canvas.height;
      wake();
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    io.observe(section);
    const observer = new ResizeObserver(resize);
    observer.observe(active);
    resize();
    canvas.addEventListener("webglcontextlost", lost);
    window.addEventListener("scroll", wake, { passive: true });
    section.addEventListener("pointermove", point);
    section.addEventListener("change-view", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      renderer?.dispose();
      io.disconnect();
      observer.disconnect();
      label.width = label.height = 1;
      flat.width = 1;
      canvas.removeEventListener("webglcontextlost", lost);
      window.removeEventListener("scroll", wake);
      section.removeEventListener("pointermove", point);
      section.removeEventListener("change-view", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [gentle, playing]);
  return (
    <section className="flight" ref={root} data-static={!playing || gentle}>
      <div className="sky-stage">
        <canvas ref={fx} aria-hidden="true" />
        <canvas ref={fallback} aria-hidden="true" />
        <div className="jump-rings" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ "--depth": i } as React.CSSProperties} />
          ))}
        </div>
        <div className="flight-front">
          <div className="word-block">
            <div className="eyebrow">
              <i />
              Document intelligence
              <i />
            </div>
            <div className="word-frame">
              <h1 ref={word}>ANVYRITH</h1>
              <canvas aria-hidden="true" ref={dust} />
            </div>
            <p>
              Ask your documents anything.
              <br />
              Trace every answer back to <em>the source.</em>
            </p>
            <div className="flight-buttons">
              <Link href="/chat" className="magnet">
                Open studio <ArrowUpRight size={18} />
              </Link>
              <a href="#preview" className="magnet">
                <FileText size={16} /> Try the demo
              </a>
            </div>
          </div>
          <div className="horizon">
            <div role="group" aria-label="Background style" className="styles">
              {modes.map((name, i) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  aria-pressed={mode === i}
                  onClick={() => {
                    target.current = i;
                    setMode(i);
                    root.current?.dispatchEvent(new Event("change-view"));
                  }}
                >
                  <span />
                </button>
              ))}
              <span>
                0{mode + 1} / {modes[mode]}
              </span>
            </div>
            <a href="#preview" aria-label="Scroll to interactive demo">
              {playing && !gentle ? (
                <>
                  <ChevronsDown size={16} /> Scroll to explore
                </>
              ) : (
                <ArrowDown size={17} />
              )}
            </a>
            <MotionButton label />
          </div>
        </div>
        <Proof />
      </div>
    </section>
  );
}
