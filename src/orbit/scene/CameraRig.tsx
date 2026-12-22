"use client";

import { useFrame } from "@react-three/fiber";
import { useScrollStore } from "@/orbit/store/useScrollStore";
import { endUniforms } from "./endBlend";
import { frameCamera } from "./framing";

/**
 * Scroll drives the camera: it descends the stream and orbits it
 * (θ 0° at 00 → 300° at 05). Where it stands: framing.ts.
 *
 * Depth reads window.scrollY directly every frame (× the measured stream
 * scale), with no easing, so the stream moves in lockstep with the page
 * content and the emitter meets the Core Gate at the end. The browser's own
 * smooth scrolling already softens anchor jumps.
 */
export function CameraRig({ scale, still }: { scale: number; still: boolean }) {
  useFrame(({ camera, size }) => {
    const { thetaExact, streamScale } = useScrollStore.getState();
    // Reduced motion: no camera movement, the stream stays a still.
    const frame = frameCamera(still ? 0 : window.scrollY * streamScale, still ? 0 : thetaExact, size.height, scale);
    endUniforms.uEnd.value = frame.end;
    camera.position.set(...frame.position);
    camera.lookAt(0, frame.centerY, 0);
    // Others project world points with this camera in their own useFrame (Sky's well glow, Silhouettes).
    // three only refreshes the view matrix at render time; without this they'd use last frame's
    // camera, and on a slow frame during fast scrolling the glow trails behind the lock.
    camera.updateMatrixWorld();
    // Negative priority: runs before every other useFrame, without taking over rendering.
  }, -1);

  return null;
}
