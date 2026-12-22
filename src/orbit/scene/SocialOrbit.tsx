"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { STREAM, toWorld, toWorldY } from "./streamSpec";
import { STATIONS } from "@/orbit/tokens/stations";

const { orbit, well, cy } = STREAM.emitter;
const DEG = Math.PI / 180;
/** px a social node fades over as it slides out from under the contact panel. */
const FADE = 48;

/** Sheet sag at r px from the axis (same curve as the floor), so the orbit lies on the sheet. */
const sag = (r: number) => (well.depth * well.radius ** 2) / (r * r + well.radius ** 2);
const orbitY = (r: number) => toWorldY(cy + well.drop + sag(r));

/** Point on the orbit, `radius` px from the axis, at `deg` (0 = screen right, 90 = straight back, as seen from the last station's camera). */
function orbitPoint(deg: number, radius: number, out: Vector3) {
  const t = STATIONS[STATIONS.length - 1]!.theta * DEG;
  const a = deg * DEG;
  // Station 05 view in world xz: screen right and "behind the axis".
  const rx = Math.cos(t);
  const rz = -Math.sin(t);
  const bx = -Math.sin(t);
  const bz = -Math.cos(t);
  const r = toWorld(radius);
  return out.set((Math.cos(a) * rx + Math.sin(a) * bx) * r, orbitY(radius), (Math.cos(a) * rz + Math.sin(a) * bz) * r);
}

type NodeId = keyof typeof orbit.nodes;
const NODE_IDS = Object.keys(orbit.nodes) as NodeId[];

/**
 * The social nodes (DOM, `data-orbit-node`) ride an invisible circle on the
 * sheet around the well: each frame their points on it are projected to the
 * screen and the nodes are moved there on a fixed layer (transform only),
 * diamond center on the point, so they turn smoothly with the camera instead of lagging a
 * frame behind the page scroll. Off screen they are hidden.
 * Under reduced motion the camera stays put, so the nodes keep their
 * Figma positions from the markup. Phones use the smaller `orbit.mobile`.
 */
export function SocialOrbit({ still, mobile }: { still: boolean; mobile: boolean }) {
  const radius = mobile ? orbit.mobile.r : orbit.r;
  const angles = mobile ? orbit.mobile.nodes : orbit.nodes;
  const points = useMemo(() => NODE_IDS.map((id) => orbitPoint(angles[id], radius, new Vector3())), [angles, radius]);
  const screen = useMemo(() => new Vector3(), []);
  // Closest a node gets to the screen edge (--gutter-mobile), so a wide label like DISCORD·COPY
  // never touches it. Read once: it's in rem, so it follows the root font size at mount.
  const edge = useMemo(() => {
    const root = getComputedStyle(document.documentElement);
    return parseFloat(root.getPropertyValue("--gutter-mobile")) * parseFloat(root.fontSize) || 0;
  }, []);
  useFrame(({ camera, size }) => {
    if (still) return;
    // CameraRig moved the camera this frame; its matrices refresh only at render time.
    camera.updateMatrixWorld();
    // The contact panel scrolls with the page while the nodes ride the orbit with
    // the camera, so mid-scroll they can meet (mostly on phones).
    const panel = document.querySelector<HTMLElement>("#contact [data-panel]")?.getBoundingClientRect();
    NODE_IDS.forEach((id, i) => {
      const el = document.querySelector<HTMLElement>(`[data-orbit-node="${id}"]`);
      if (!el) return;
      // Fixed layer, like the canvas: positioned only from the projection,
      // in the same frame as the scene, so page scrolling can't make it lag.
      el.style.position = "fixed";
      screen.copy(points[i]!).project(camera);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // Diamond center (top 32px of the node) on its orbit point; the whole node stays `edge` px inside the screen.
      const cx = (screen.x * 0.5 + 0.5) * size.width;
      const cy = (0.5 - screen.y * 0.5) * size.height;
      const x = Math.min(size.width - w - edge, Math.max(edge, cx - w / 2));
      const y = cy - 32;
      // A node under the panel fades out over its last FADE px of overlap.
      let fade = 1;
      if (panel && x < panel.right && x + w > panel.left) {
        fade = Math.min(1, Math.max(0, (y - panel.bottom) / FADE + 1));
      }
      el.style.opacity = fade.toFixed(2);
      // Hidden (and out of the tab order) while its orbit point is off screen or it sits under the panel.
      el.style.visibility = y + h < 0 || y > size.height || fade === 0 ? "hidden" : "visible";
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    });
  });

  return null;
}
