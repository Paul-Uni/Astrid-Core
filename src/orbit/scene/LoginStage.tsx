"use client";

import { useCallback, useMemo, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import { usePrefersReducedMotion } from "@/orbit/hooks/usePrefersReducedMotion";
import { readPalette } from "./palette";
import { CAMERA_FOV } from "./framing";
import { MOBILE_SCALE, PX_PER_UNIT, STILL_TIME, STREAM } from "./streamSpec";
import { useIsMobile } from "./useIsMobile";
import { Sky } from "./Sky";
import { Dust } from "./Dust";
import { Fragments } from "./Fragments";
import type { CubeField } from "./fields";
import { CalmZoneTracker } from "./CalmZoneTracker";
import { AdaptiveEffects } from "./Effects";
import { Warmup } from "./Warmup";

/** Looking down at the cubes like station 05 does. */
const PITCH = (STREAM.end.pitchDeg * Math.PI) / 180;
const CUBE_COUNT = { desktop: 70, mobile: 36 } as const;
/** Cubes circle the form, spawning outside its column so they rarely cross the field. */
const CUBE_FIELD: CubeField = { rMin: 3.2, rMax: 8.5, yMin: -1.5, yMax: 2 };

/** Fixed camera: the cubes' axis runs through the middle of the screen. */
function LoginCamera({ scale }: { scale: number }) {
  useFrame(({ camera, size }) => {
    const cam = camera as PerspectiveCamera;
    const halfHeight = size.height / 2 / (PX_PER_UNIT * scale);
    const distance = halfHeight / Math.tan((cam.fov * Math.PI) / 360);
    cam.position.set(0, Math.sin(PITCH) * distance, Math.cos(PITCH) * distance);
    cam.lookAt(0, 0, 0);
  });
  return null;
}

/**
 * WebGL backdrop for /login: the main stage's sky (dark core gradient only,
 * no magenta haze), dust and data cubes, seen from a fixed camera. No beam,
 * rings, lock or floor grid. Cubes fade out around the form and the back link (data-calm). The
 * CSS sky behind it stays the fallback without WebGL.
 */
export default function LoginStage() {
  const still = usePrefersReducedMotion();
  const isMobile = useIsMobile();
  const scale = isMobile ? MOBILE_SCALE : 1;
  const palette = useMemo(() => readPalette(), []);
  // Ready once every shader is compiled (Warmup). Until then nothing renders and the canvas stays hidden.
  const [ready, setReady] = useState(false);
  const onWarm = useCallback(() => setReady(true), []);

  return (
    <div
      aria-hidden
      className={
        "pointer-events-none fixed inset-0 -z-10 transition-opacity duration-[var(--dur-ui)] ease-[var(--ease-out)] " +
        (ready ? "opacity-100" : "opacity-0")
      }
    >
      <Canvas
        flat
        dpr={[1, 1.75]}
        frameloop={!ready ? "never" : still ? "demand" : "always"}
        camera={{ fov: CAMERA_FOV, near: 1, far: 2000, position: [0, 0, 60] }}
        gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
        fallback={null}
      >
        <CalmZoneTracker />
        <LoginCamera scale={scale} />
        <Sky palette={palette} scale={scale} haze={0} />
        <Dust palette={palette} scale={scale} still={still} mobile={isMobile} />
        <Fragments
          palette={palette}
          count={isMobile ? CUBE_COUNT.mobile : CUBE_COUNT.desktop}
          still={still}
          stillTime={STILL_TIME}
          field={CUBE_FIELD}
          calm={1}
        />
        <AdaptiveEffects still={still} />
        <Warmup onDone={onWarm} />
      </Canvas>
    </div>
  );
}
