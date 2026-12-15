"use client";
import { useEffect, useRef } from "react";

export function PointerLight() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = ref.current!;
    const allowed = matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    const nodes = Array.from(layer.children) as HTMLElement[];
    const dots = nodes.map(() => ({ x: 0, y: 0 }));
    let x = 0,
      y = 0,
      frame = 0,
      hideTimer = 0,
      active = false;
    function hide() {
      active = false;
      layer.style.opacity = "0";
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(hideTimer);
    }
    function draw() {
      let a = x,
        b = y;
      nodes.forEach((node, i) => {
        const p = dots[i];
        const speed = i === 0 ? 0.24 : 0.54;
        p.x += (a - p.x) * speed;
        p.y += (b - p.y) * speed;
        node.style.transform =
          "translate3d(" + p.x + "px," + p.y + "px,0) translate(-50%,-50%)";
        if (i > 0) {
          a = p.x;
          b = p.y;
        }
      });
      const end = dots[dots.length - 1];
      frame =
        Math.hypot(x - end.x, y - end.y) > 0.4
          ? requestAnimationFrame(draw)
          : 0;
    }
    function move(e: PointerEvent) {
      if (
        !allowed.matches ||
        e.pointerType !== "mouse" ||
        e.buttons ||
        !(e.target instanceof Element) ||
        e.target.closest(
          "input,textarea,[contenteditable],.reader,.editor-av,article p,dialog",
        )
      ) {
        if (active) hide();
        return;
      }
      x = e.clientX;
      y = e.clientY;
      if (!active) {
        dots.forEach((p) => {
          p.x = x;
          p.y = y;
        });
        layer.style.opacity = "1";
        active = true;
      }
      if (!frame) frame = requestAnimationFrame(draw);
      clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hide, 380);
    }
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("blur", hide);
    allowed.addEventListener("change", hide);
    return () => {
      hide();
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      allowed.removeEventListener("change", hide);
    };
  }, []);
  return (
    <div aria-hidden className="pointer-light" ref={ref}>
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
