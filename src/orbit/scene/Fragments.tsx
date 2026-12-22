"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  BufferGeometry,
  EdgesGeometry,
  Float32BufferAttribute,
  type Group,
  type ShaderMaterial,
} from "three";
import { createFragmentMaterial } from "./materials";
import type { Palette } from "./palette";
import { type Cube, type CubeField, STREAM_FIELD, makeCubes } from "./fields";
import { RENDER_ORDER } from "./streamSpec";

/** Copies a base cube geometry once per cube, adding the per-cube animation attributes. */
function mergeCubes(base: BufferGeometry, cubes: Cube[]) {
  const basePos = base.getAttribute("position");
  const baseNrm = base.getAttribute("normal");
  const n = basePos.count;
  const pos = new Float32Array(cubes.length * n * 3);
  const nrm = new Float32Array(cubes.length * n * 3);
  const origin = new Float32Array(cubes.length * n * 3);
  const seed = new Float32Array(cubes.length * n * 4);
  const orbit = new Float32Array(cubes.length * n);
  cubes.forEach((cube, c) => {
    for (let v = 0; v < n; v++) {
      const i = c * n + v;
      pos.set([basePos.getX(v), basePos.getY(v), basePos.getZ(v)], i * 3);
      nrm.set(baseNrm ? [baseNrm.getX(v), baseNrm.getY(v), baseNrm.getZ(v)] : [0, 1, 0], i * 3);
      origin.set(cube.origin, i * 3);
      seed.set(cube.seed, i * 4);
      orbit[i] = cube.orbit;
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nrm, 3));
  g.setAttribute("aOrigin", new Float32BufferAttribute(origin, 3));
  g.setAttribute("aSeed", new Float32BufferAttribute(seed, 4));
  g.setAttribute("aOrbit", new Float32BufferAttribute(orbit, 1));
  return g;
}

export function Fragments({
  palette,
  count,
  still,
  stillTime,
  field = STREAM_FIELD,
  calm = 0,
}: {
  palette: Palette;
  count: number;
  still: boolean;
  stillTime: number;
  field?: CubeField;
  /** Fade inside calm zones (DOM `data-calm`), 0..1. Off on the main stage. */
  calm?: number;
}) {
  const geometry = useMemo(() => {
    const cubes = makeCubes(count, field);
    const box = new BoxGeometry(1, 1, 1).toNonIndexed();
    const edges = new EdgesGeometry(new BoxGeometry(1, 1, 1));
    const result = { faces: mergeCubes(box, cubes), edges: mergeCubes(edges, cubes) };
    box.dispose();
    edges.dispose();
    return result;
  }, [count, field]);

  const materials = useMemo(() => {
    const colors = { top: palette["indigo-raised"], side: palette.indigo, edge: palette["vex-cyan"] };
    return {
      facesBack: createFragmentMaterial("back", "faces", colors, calm),
      edgesBack: createFragmentMaterial("back", "edges", colors, calm),
      facesFront: createFragmentMaterial("front", "faces", colors, calm),
      edgesFront: createFragmentMaterial("front", "edges", colors, calm),
    };
  }, [palette, calm]);

  useEffect(
    () => () => {
      geometry.faces.dispose();
      geometry.edges.dispose();
      Object.values(materials).forEach((m) => m.dispose());
    },
    [geometry, materials],
  );

  const group = useRef<Group>(null);
  useFrame(({ clock, camera }) => {
    const time = still ? stillTime : clock.elapsedTime;
    group.current?.children.forEach((child) => {
      const { uniforms } = (child as unknown as { material: ShaderMaterial }).material;
      uniforms.uTime!.value = time;
      uniforms.uCamPos!.value.copy(camera.position);
    });
  });

  return (
    <group ref={group}>
      <mesh geometry={geometry.faces} material={materials.facesBack} renderOrder={RENDER_ORDER.back} frustumCulled={false} />
      <lineSegments geometry={geometry.edges} material={materials.edgesBack} renderOrder={RENDER_ORDER.back} frustumCulled={false} />
      <mesh geometry={geometry.faces} material={materials.facesFront} renderOrder={RENDER_ORDER.front} frustumCulled={false} />
      <lineSegments geometry={geometry.edges} material={materials.edgesFront} renderOrder={RENDER_ORDER.front} frustumCulled={false} />
    </group>
  );
}
