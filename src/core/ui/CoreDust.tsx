"use client";

import { useEffect, useRef } from "react";
import { seededRandom } from "@/stream/scene/random";
import { STREAM } from "@/stream/scene/streamSpec";

const D = STREAM.dust;

/**
 * The dust and data specks of the public stage (scene/Dust.tsx), as a plain 2D
 * canvas behind the /core pages: same spec (STREAM.dust), seed, layers and
 * glints, so it reads as the same space. No orbit camera here, so only the
 * slow drift and a little scroll parallax move it. Reduced motion: one still frame.
 * Same port as the CAstrid mockup's dust.js.
 */
export function CoreDust() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;

    const mobile = matchMedia("(max-width: 47.99rem)").matches;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rng = seededRandom(4242);
    const count = mobile ? D.count.mobile : D.count.desktop;
    const specks = Array.from({ length: count }, () => {
      const r = rng();
      const l = r < D.layers[0].share ? 0 : r < D.layers[0].share + D.layers[1].share ? 1 : 2;
      return { x: rng(), y: rng(), phase: rng(), glint: rng() < D.glint.share, layer: D.layers[l] };
    });

    const css = getComputedStyle(document.documentElement);
    const ice = css.getPropertyValue("--color-ice").trim();
    const cyan = css.getPropertyValue("--color-vex-cyan").trim();

    let w = 0;
    let h = 0;
    let dpr = 1;
    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 1.75);
      w = innerWidth;
      h = innerHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
    };
    size();
    addEventListener("resize", size);

    const mod = (a: number, m: number) => ((a % m) + m) % m;
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = still ? 0 : (now - t0) / 1000;
      const scroll = still ? 0 : scrollY;
      // The field is 20% bigger than the screen, so specks wrap off-screen.
      const fw = w * 1.2;
      const fh = h * 1.2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const s of specks) {
        const L = s.layer;
        const x = mod(s.x * fw, fw) - (fw - w) / 2;
        const y = mod(s.y * fh - scroll * L.speed - t * L.drift, fh) - (fh - h) / 2;
        if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue;
        // Glinting specks flash briefly now and then, brighter, bigger and cyan.
        const g = s.glint ? Math.pow(Math.max(0, Math.sin(t * D.glint.rate + s.phase * Math.PI * 2)), D.glint.sharp) : 0;
        ctx.globalAlpha = Math.min(1, L.alpha * (1 + g * D.glint.boost));
        ctx.fillStyle = g > 0.5 ? cyan : ice;
        ctx.beginPath();
        ctx.arc(x, y, (L.size * (1 + g)) / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", size);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 size-full" />;
}
