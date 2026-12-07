"use client";

import { create } from "zustand";
import { STATIONS, type StationId } from "@/frontend/tokens/stations";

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

const DEPTH_MAX = STATIONS[STATIONS.length - 1]!.depth;
const THETA_MAX = STATIONS[STATIONS.length - 1]!.theta;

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

/**
 * Writes scroll state derived from which DOM section is active and how
 * far through it we've scrolled.
 *
 * Called from the rAF reader (useScrollProgress hook). Honours whatever
 * heights the sections actually have in the DOM, so jumping to a `#slug`
 * lights up the matching rail diamond regardless of per-section height.
 */
export function writeFromSections(currentIndex: number, frac: number) {
  const clampedFrac = Math.max(0, Math.min(1, frac));
  const safeIndex = Math.max(0, Math.min(currentIndex, STATIONS.length - 1));
  const nextIndex = Math.min(safeIndex + 1, STATIONS.length - 1);

  const a = STATIONS[safeIndex]!;
  const b = STATIONS[nextIndex]!;

  const thetaExact = a.theta + (b.theta - a.theta) * clampedFrac;
  const depthExact = a.depth + (b.depth - a.depth) * clampedFrac;
  const stationId = (clampedFrac >= 0.5 ? nextIndex : safeIndex) as StationId;
  const progress = (safeIndex + clampedFrac) / (STATIONS.length - 1);

  useScrollStore.setState({
    progress,
    station: stationId,
    stationFrac: clampedFrac,
    theta: Math.round(thetaExact),
    depth: Math.round(depthExact),
    thetaExact,
    depthExact,
  });
}

export const SCROLL_LIMITS = { DEPTH_MAX, THETA_MAX } as const;
