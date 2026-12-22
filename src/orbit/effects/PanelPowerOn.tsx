"use client";

import { useEffect } from "react";

/** Gap between panels that come into view together (ms). */
const STAGGER = 60;

/**
 * Switches each glass panel ([data-panel]) on the first time it scrolls into
 * view by setting `data-power-on`; the CRT animation itself is CSS
 * (globals.css, "Panel power-on"). Panels entering together turn on top to
 * bottom, left to right, STAGGER ms apart. Station 00 panels (boot style)
 * are started before React loads, by the BOOT script in layout.tsx; only those
 * still off screen are held back here until they scroll into view. Does nothing
 * unless the head script armed it (<html data-power>), so reduced motion skips
 * it entirely.
 */
export function PanelPowerOn() {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.dataset.power) return;
    root.dataset.powerReady = "1";
    // Normally set long ago by the BOOT script. Covers arriving here from another page without a reload.
    root.dataset.boot ??= String(Math.round(performance.now()));

    const observer = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          .sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return ra.top - rb.top || ra.left - rb.left;
          });
        entering.forEach((el, i) => {
          observer.unobserve(el);
          el.style.setProperty("--power-delay", `${i * STAGGER}ms`);
          if (el.dataset.powerStyle === "boot") delete el.dataset.powerHold;
          else el.dataset.powerOn = "";
        });
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll<HTMLElement>("[data-panel]").forEach((el) => {
      if (el.dataset.powerStyle === "boot") {
        const { top, bottom } = el.getBoundingClientRect();
        if (top < window.innerHeight && bottom > 0) return; // on screen: already booting
        el.dataset.powerHold = "";
      }
      observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
