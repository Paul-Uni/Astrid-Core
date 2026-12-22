"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Mesh, ShaderMaterial, Vector2, Vector4 } from "three";
import { frameCamera, skylineGround } from "./framing";
import { columns, createSilhouetteMaterial } from "./materials";
import type { Palette } from "./palette";
import { STREAM } from "./streamSpec";
import { useScrollStore } from "@/orbit/store/useScrollStore";

const S = STREAM.silhouettes;
/** The floor haze falls off as exp(-d / hazePx); past this many hazePx it is below the shader's 0.002 cutoff. */
const HAZE_REACH = 6;

/**
 * Distant blocky skyline behind the stream (STREAM.silhouettes): rises as
 * you descend, pans with the camera orbit, and on the way to 05 stands on
 * the floor's far edge and sinks into it. Under reduced motion it holds the
 * station 00 view, like the camera.
 */
export function Silhouettes({ palette, scale, still, mobile }: { palette: Palette; scale: number; still: boolean; mobile: boolean }) {
  const material = useMemo(
    () =>
      createSilhouetteMaterial({
        void: palette.void,
        indigo: palette.indigo,
        duskPink: palette["dusk-pink"],
        ice: palette.ice,
      }),
    [palette],
  );
  useEffect(() => () => material.dispose(), [material]);

  const mesh = useRef<Mesh>(null);
  useFrame(({ size, gl }) => {
    if (!mesh.current) return;
    const { uniforms } = mesh.current.material as ShaderMaterial;
    const { thetaExact, progress, streamScale } = useScrollStore.getState();
    const theta = still ? 0 : thetaExact;
    (uniforms.uResolution!.value as Vector2).set(size.width, size.height);
    uniforms.uDpr!.value = gl.getPixelRatio();
    uniforms.uScale!.value = scale;
    uniforms.uBoost!.value = mobile ? S.mobileBoost : 1;
    uniforms.uTheta!.value = theta;
    uniforms.uProgress!.value = still ? 0 : progress;
    const frame = frameCamera(still ? 0 : window.scrollY * streamScale, theta, size.height, scale);
    // Roof depth on screen: sin(pitch) of the camera looking down, same as the rings.
    uniforms.uRoof!.value = S.roof.depth * Math.sin(frame.pitch);

    const { rim: edge, sink } = skylineGround(frame, size.width, size.height, progress);
    uniforms.uSink!.value = still ? 0 : sink;
    const rim = uniforms.uRim!.value as Vector4;
    if (still) rim.set(0, 1e5, 1, 0);
    else rim.set(...edge);

    // Draw only the strip where something can show: below the tallest roof of any layer
    // (same bound as the shader's layers) and below the floor edge's haze. Above it is plain sky.
    const groundTop = rim.y - rim.w;
    let top = groundTop - S.ground.hazePx * HAZE_REACH * scale;
    for (const l of S.layers) {
      const horizon = (l.horizon[0] + (l.horizon[1] - l.horizon[0]) * (still ? 0 : progress)) * size.height;
      const roofBand = ((360 * l.pan) / columns(l)) * scale * l.group * uniforms.uRoof!.value;
      top = Math.min(top, Math.min(horizon, groundTop) - (l.maxH + l.towerH) * scale - roofBand - (S.rimPx + 1));
    }
    uniforms.uTop!.value = 1 - 2 * Math.min(Math.max(top, 0), size.height) / size.height;
  });

  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={-1}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}
