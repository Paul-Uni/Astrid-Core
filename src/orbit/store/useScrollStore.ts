"use client";

import { create } from "zustand";
import type { StationId } from "@/orbit/tokens/stations";
import type { viewAt } from "./scrollView";

export type ScrollState = {
  /** Global page progress, 0..1 (document-relative). */
  progress: number;
  /** Active station index 0..5 (floor of continuous position). */
  station: StationId;
  /** Fractional position within the current station, 0..1. */
  stationFrac: number;
  /** Camera angle in degrees, 0..300 (interpolated across stations). */
  theta: number;
  /** Camera depth in world units, 0..3700. */
  depth: number;
  /** Unrounded theta/depth for the WebGL camera. Read with getState() inside
   *  useFrame so the scene never re-renders React per scroll frame. */
  thetaExact: number;
  depthExact: number;
  /** Stream px (Figma) per px of page scroll. Chosen so the stream's emitter
   *  lands under the Core Gate lock at the end of the page (see useScrollProgress). */
  streamScale: number;
};

export const useScrollStore = create<ScrollState>(() => ({
  progress: 0,
  station: 0,
  stationFrac: 0,
  theta: 0,
  depth: 0,
  thetaExact: 0,
  depthExact: 0,
  streamScale: 1,
}));

/** Writes where the page stands (scrollView.ts). Called by the scroll reader (useScrollProgress). */
export function writeView({ station, frac, theta, depth, progress }: ReturnType<typeof viewAt>) {
  useScrollStore.setState({
    progress,
    station,
    stationFrac: frac,
    theta: Math.round(theta),
    depth: Math.round(depth),
    thetaExact: theta,
    depthExact: depth,
  });
}
