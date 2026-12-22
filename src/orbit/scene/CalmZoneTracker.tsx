"use client";

import { useFrame } from "@react-three/fiber";
import { readCalmZones } from "./calmZones";

/** Reads the calm boxes on screen once per frame (layout reads only, no writes). */
export function CalmZoneTracker() {
  useFrame(({ gl, size }) => readCalmZones(gl.getPixelRatio(), size.width, size.height));
  return null;
}
