"use client";

import { useEffect } from "react";
import { measureLayout, viewAt } from "@/orbit/store/scrollView";
import { useScrollStore, writeView } from "@/orbit/store/useScrollStore";

/**
 * Drives the scroll store (camera, HUD, orbit rail) from the page scroll.
 *
 * Station boundaries are each section's "landing scrollY": the position the
 * browser scrolls to on a `#slug` jump (offsetTop minus scroll-margin-top).
 * That way the HUD reads depth 0 at load and exactly a station's depth after
 * a rail jump.
 *
 * Landings are measured only when layout can change (resize, content size
 * change, fonts loaded). Scroll events just do a cheap lookup, batched to
 * one update per frame. Nothing runs while the page is idle.
 */
export function useScrollProgress() {
  useEffect(() => {
    let landings: number[] = [];
    let raf = 0;

    const measure = () => {
      const layout = measureLayout();
      landings = layout.landings;
      useScrollStore.setState({ streamScale: layout.streamScale });
    };

    const update = () => {
      raf = 0;
      if (landings.length > 1) writeView(viewAt(landings, window.scrollY));
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    const remeasure = () => {
      measure();
      schedule();
    };

    // Scroll: write right away. The browser fires scroll before the frame's rAF callbacks, so the
    // scene (its own rAF, which runs before one scheduled here) reads this frame's angle, not the last one.
    const onScroll = () => {
      if (raf) window.cancelAnimationFrame(raf);
      update();
    };

    remeasure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", remeasure);
    const resizeObserver = new ResizeObserver(remeasure);
    resizeObserver.observe(document.body);
    document.fonts?.ready.then(remeasure);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", remeasure);
      resizeObserver.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);
}
