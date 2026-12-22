"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { getIntro } from "@/orbit/intro/handover";
import { usePrefersReducedMotion } from "@/orbit/hooks/usePrefersReducedMotion";
import { readPalette } from "./palette";
import { CAMERA_FOV } from "./framing";
import { CUBE_COUNT } from "./fields";
import { MOBILE_SCALE, STILL_TIME } from "./streamSpec";
import { useIsMobile } from "./useIsMobile";
import { Sky } from "./Sky";
import { Silhouettes } from "./Silhouettes";
import { Dust } from "./Dust";
import { LightSource } from "./LightSource";
import { Beam } from "./Beam";
import { CameraRig } from "./CameraRig";
import { Rings } from "./Rings";
import { Fragments } from "./Fragments";
import { EmitterFloor } from "./EmitterFloor";
import { CoreLock } from "./CoreLock";
import { SocialOrbit } from "./SocialOrbit";
import { CoreHeartbeat } from "./CoreHeartbeat";
import { AdaptiveEffects } from "./Effects";
import { Warmup } from "./Warmup";
import { CalmZoneTracker } from "./CalmZoneTracker";

/** The intro stops this long after the full scene is ready: past the fade (--dur-handover). */
const HANDOVER_MS = 1000;

/** Carries on with the intro's clock, so rings and cubes are exactly where the intro has them. */
function IntroClock({ start }: { start: number }) {
  const synced = useRef(false);
  useFrame(({ clock }) => {
    if (synced.current) return;
    synced.current = true;
    clock.elapsedTime = (performance.now() - start) / 1000;
  }, -2);
  return null;
}

/**
 * The WebGL data stream behind the page. Client only (loaded by StageLoader
 * with ssr: false), so the DOM content paints first and stays readable
 * without it. The CSS sky gradient behind it is the fallback when WebGL is
 * unavailable.
 */
export default function Stage() {
  const still = usePrefersReducedMotion();
  const isMobile = useIsMobile();
  const scale = isMobile ? MOBILE_SCALE : 1;
  const palette = useMemo(() => readPalette(), []);
  // Ready once every shader is compiled (Warmup). Until then nothing renders and the canvas stays hidden.
  const [ready, setReady] = useState(false);
  const onWarm = useCallback(() => setReady(true), []);

  // The intro (src/orbit/intro) is still running underneath: fade in over it, then stop it.
  const [intro] = useState(() => {
    const running = getIntro();
    return running?.start ? running : undefined;
  });
  useEffect(() => {
    if (!ready || !intro) return;
    const id = window.setTimeout(() => intro.stop(), HANDOVER_MS);
    return () => window.clearTimeout(id);
  }, [ready, intro]);

  return (
    <div
      aria-hidden
      data-stage={ready ? "ready" : "loading"}
      className={
        "pointer-events-none fixed inset-0 -z-10 transition-opacity ease-[var(--ease-out)] " +
        (intro ? "duration-[var(--dur-handover)] " : "duration-[var(--dur-ui)] ") +
        (ready ? "opacity-100" : "opacity-0")
      }
    >
      <Canvas
        flat
        dpr={[1, 1.75]}
        frameloop={!ready ? "never" : still ? "demand" : "always"}
        camera={{ fov: CAMERA_FOV, near: 1, far: 600, position: [0, 0, 60] }}
        gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
        fallback={null}
      >
        {ready && intro && !still && <IntroClock start={intro.start} />}
        <CoreHeartbeat still={still} />
        <CalmZoneTracker />
        <CameraRig scale={scale} still={still} />
        <Sky palette={palette} scale={scale} />
        <Silhouettes palette={palette} scale={scale} still={still} mobile={isMobile} />
        <Dust palette={palette} scale={scale} still={still} mobile={isMobile} />
        <LightSource palette={palette} />
        <EmitterFloor palette={palette} />
        <SocialOrbit still={still} mobile={isMobile} />
        <CoreLock palette={palette} still={still} stillTime={STILL_TIME} />
        <Rings palette={palette} still={still} stillTime={STILL_TIME} />
        <Fragments
          palette={palette}
          count={isMobile ? CUBE_COUNT.mobile : CUBE_COUNT.desktop}
          still={still}
          stillTime={STILL_TIME}
        />
        <Beam palette={palette} still={still} stillTime={STILL_TIME} />
        <AdaptiveEffects still={still} />
        <Warmup onDone={onWarm} />
      </Canvas>
    </div>
  );
}
