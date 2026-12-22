"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Mesh, ShaderMaterial } from "three";
import { BEAM_PLANE, beamMaterial } from "./fields";
import type { Palette } from "./palette";
import { RENDER_ORDER, toWorld } from "./streamSpec";
import { Billboard } from "./Billboard";

/** The vertical beam of light running from above the page down into the core at the bottom of the well. */
export function Beam({ palette, still, stillTime }: { palette: Palette; still: boolean; stillTime: number }) {
  const material = useMemo(() => beamMaterial(palette), [palette]);
  useEffect(() => () => material.dispose(), [material]);

  const mesh = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    (mesh.current.material as ShaderMaterial).uniforms.uTime!.value = still ? stillTime : clock.elapsedTime;
  });

  const top = toWorld(BEAM_PLANE.top);
  const bottom = toWorld(BEAM_PLANE.bottom);
  return (
    <Billboard>
      <mesh ref={mesh} renderOrder={RENDER_ORDER.beam} position={[0, (top + bottom) / 2, 0]} material={material}>
        <planeGeometry args={[toWorld(BEAM_PLANE.width), top - bottom]} />
      </mesh>
    </Billboard>
  );
}
