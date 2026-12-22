"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, ShaderMaterial } from "three";
import { buildDiskGeometry } from "./diskGeometry";
import { createDiskMaterial } from "./materials";
import type { Palette } from "./palette";
import { RENDER_ORDER } from "./streamSpec";

/** All data disks around the stream, their bands slowly counter-rotating around the beam. */
export function DataDisks({ palette, still, stillTime }: { palette: Palette; still: boolean; stillTime: number }) {
  const geometry = useMemo(() => buildDiskGeometry(), []);
  const materials = useMemo(() => {
    const colors = { cyan: palette["vex-cyan"], shade: palette["cyan-shade"], ice: palette.ice, magenta: palette["magenta-core"] };
    return { back: createDiskMaterial("back", colors), front: createDiskMaterial("front", colors) };
  }, [palette]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(
    () => () => {
      materials.back.dispose();
      materials.front.dispose();
    },
    [materials],
  );

  const group = useRef<Group>(null);
  useFrame(({ clock, camera }) => {
    const time = still ? stillTime : clock.elapsedTime;
    const toCamera = Math.atan2(camera.position.z, camera.position.x);
    group.current?.children.forEach((child) => {
      const { uniforms } = (child as unknown as { material: ShaderMaterial }).material;
      uniforms.uTime!.value = time;
      uniforms.uToCamera!.value = toCamera;
    });
  });

  return (
    <group ref={group}>
      <mesh geometry={geometry} material={materials.back} renderOrder={RENDER_ORDER.back} frustumCulled={false} />
      <mesh geometry={geometry} material={materials.front} renderOrder={RENDER_ORDER.front} frustumCulled={false} />
    </group>
  );
}
