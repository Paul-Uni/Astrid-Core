"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Float32BufferAttribute, type Points, type ShaderMaterial, type Vector2 } from "three";
import { createDustMaterial } from "./materials";
import type { Palette } from "./palette";
import { makeDust } from "./fields";
import { useScrollStore } from "@/orbit/store/useScrollStore";

/**
 * Dust and data specks drifting in the space around the stream
 * (STREAM.dust). Under reduced motion they hold still.
 */
export function Dust({ palette, scale, still, mobile }: { palette: Palette; scale: number; still: boolean; mobile: boolean }) {
  const geometry = useMemo(() => {
    const { seed, layer } = makeDust(mobile);
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(new Float32Array(layer.length * 3), 3));
    g.setAttribute("aSeed", new Float32BufferAttribute(seed, 4));
    g.setAttribute("aLayer", new Float32BufferAttribute(layer, 1));
    return g;
  }, [mobile]);
  const material = useMemo(() => createDustMaterial({ ice: palette.ice, cyan: palette["vex-cyan"] }), [palette]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const points = useRef<Points>(null);
  useFrame(({ size, gl, clock }) => {
    if (!points.current) return;
    const { uniforms } = points.current.material as ShaderMaterial;
    (uniforms.uResolution!.value as Vector2).set(size.width, size.height);
    uniforms.uDpr!.value = gl.getPixelRatio();
    uniforms.uScale!.value = scale;
    uniforms.uScroll!.value = still ? 0 : window.scrollY;
    uniforms.uTheta!.value = still ? 0 : useScrollStore.getState().thetaExact;
    uniforms.uTime!.value = still ? 0 : clock.elapsedTime;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={0} />;
}
