import { CORE_Y, STREAM } from "./streamSpec";

/**
 * The core's heartbeat. One clock drives the pulse of light rising
 * up the beam, the lock's flare and the wave of data running over the floor,
 * so all three read as one beat: the pulse leaves the core deep in the well,
 * and the moment it passes the lock (LOCK_PHASE) the lock flares and the
 * wave sets off. Hovering or focusing Enter Core ("boost") speeds it up and
 * tints the light from ice to dusk pink.
 *
 * The uniform objects are shared by reference between materials, so
 * updating them once per frame updates every shader that uses them.
 */
export const CORE_PULSE = {
  /** Seconds per beat at rest / while Enter Core is hovered. */
  period: 7,
  boostPeriod: 1.5,
  /** Phase shown under reduced motion: between beats, nothing in flight. */
  restPhase: 0.9,
  /** Share of a beat the pulse needs to rise and shrink away (gulp) / the wave to cross the floor. */
  riseShare: 0.8,
  waveShare: 0.36,
  /** The pulse starts this far below the core and rises this far, px. Height = rise * (1 - (1 - s)^2), s = 0..1 of the rise. */
  start: 40,
  rise: 1700,
} as const;

/**
 * Beat phase (0..1) at which the rising pulse passes the lock: the lock and its ring flare and
 * the wave sets off.
 */
const lockHeight = CORE_Y + CORE_PULSE.start - (STREAM.emitter.cy + STREAM.emitter.well.drop - STREAM.emitter.lock.hover);
export const LOCK_PHASE = CORE_PULSE.riseShare * (1 - Math.sqrt(1 - lockHeight / CORE_PULSE.rise));

export const pulseUniforms = {
  uPulse: { value: CORE_PULSE.restPhase as number },
  uBoost: { value: 0 },
};

/** Core flare for a beat phase (0..1): sharp rise, fast decay. Same curve as `pulseFlareGLSL`. */
export function pulseFlare(phase: number) {
  return Math.min(1, phase / 0.03) * Math.exp(-Math.max(phase - 0.03, 0) * 14);
}

export const pulseFlareGLSL = /* glsl */ `
  float pulseFlare(float phase) {
    return min(1.0, phase / 0.03) * exp(-max(phase - 0.03, 0.0) * 14.0);
  }
  // The same flare, at its peak as the pulse passes the lock.
  float lockFlare(float phase) {
    return pulseFlare(fract(phase - ${(LOCK_PHASE - 0.03).toFixed(4)}));
  }
`;
