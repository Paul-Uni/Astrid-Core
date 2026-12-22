import { STATIONS } from "@/orbit/tokens/stations";
import { CAMERA_PITCH, MOBILE_BREAKPOINT, MOBILE_SCALE, STREAM } from "@/orbit/scene/streamSpec";

/**
 * From page scroll to camera, without React: shared by the scroll store (useScrollProgress) and the intro
 * (src/orbit/intro), which runs before React. After a reload further down the page both have to agree.
 */

/** What only changes with the layout: measure again on resize, content size change and loaded fonts. */
export type ScrollLayout = {
  /** Per station the scrollY the browser lands on after a `#slug` jump (offsetTop minus scroll-margin-top). */
  landings: number[];
  /** Stream px per px of page scroll. */
  streamScale: number;
};

export function measureLayout(): ScrollLayout {
  const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-station]")).sort((a, b) => a.offsetTop - b.offsetTop);
  const landings = sections.map((s) => {
    // Read the margin from CSS so the rule lives in one place and follows CTRL+zoom (it's in rem).
    const margin = parseFloat(getComputedStyle(s).scrollMarginTop) || 0;
    return Math.max(0, s.offsetTop - margin);
  });
  return { landings, streamScale: landings.length ? measureStreamScale(landings[landings.length - 1]!) : 1 };
}

/**
 * Stream speed relative to the page: the camera depth is scrollY × scale, so
 * the stream moves in lockstep with the content (no lag, constant rate).
 * The scale is chosen so that at the end of the page the emitter at the
 * bottom of the stream sits exactly under the Core Gate lock.
 */
function measureStreamScale(contactLanding: number) {
  const anchor = document.querySelector<HTMLElement>("[data-core-anchor]");
  if (!anchor) return 1;
  const rect = anchor.getBoundingClientRect();
  const anchorDocY = rect.top + window.scrollY + rect.height / 2;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const mobile = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches;
  // Desktop: line up at the contact landing (a rail jump shows the lock in place).
  // Phones: station 05 is taller than the screen and Enter Core sits at its
  // bottom, so line up at the end of the page, where it is read.
  const end = mobile ? maxScroll : Math.min(contactLanding, maxScroll);
  if (end <= 0) return 1;
  const scale = mobile ? MOBILE_SCALE : 1;
  // At scrollY = end the emitter must sit at the anchor's viewport y.
  // The camera looks at the viewport center; stream distances from there
  // appear × scale × cos(pitch) on screen.
  const half = window.innerHeight / 2;
  const anchorViewY = anchorDocY - end;
  const s = (STREAM.emitter.cy - (anchorViewY - half) / (scale * Math.cos(CAMERA_PITCH)) - half / scale) / end;
  return Math.min(1.6, Math.max(0.4, s));
}

/** Where the page stands between two stations, and the orbit angle (deg), depth and progress (0..1) that go with it. */
export function viewAt(landings: number[], scrollY: number) {
  const last = STATIONS.length - 1;
  const current = Math.max(0, landings.findLastIndex((y) => y <= scrollY));
  const next = Math.min(current + 1, last);
  const from = landings[current] ?? 0;
  const span = Math.max(1, (landings[next] ?? from) - from);
  const frac = Math.max(0, Math.min(1, (scrollY - from) / span));
  const [a, b] = [STATIONS[current]!, STATIONS[next]!];
  return {
    station: frac >= 0.5 ? b.id : a.id,
    frac,
    theta: a.theta + (b.theta - a.theta) * frac,
    depth: a.depth + (b.depth - a.depth) * frac,
    progress: (current + frac) / last,
  };
}
