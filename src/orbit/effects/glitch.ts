/**
 * The site's glitch: things switch on with their colors pulled apart, jumping between a few splits before
 * they settle. Red is shifted `r` px to the right, green and blue `c` px. Used by the panels
 * (ChromaticFilters, "crt-content" in globals.css) and by the rings while the page loads (createRingMaterial).
 */
export const SPLITS = {
  "ca-1": { r: 4, c: -4 },
  "ca-2": { r: -3, c: 5 },
  "ca-3": { r: 6, c: -2 },
  "ca-4": { r: -2, c: 3 },
  "ca-5": { r: 1, c: -1 },
} as const;

/** Seconds, and the order of the splits: each holds until that share of the time. The same steps as "crt-content". */
export const GLITCH = {
  seconds: 0.4,
  steps: [
    { until: 0.12, split: "ca-1" },
    { until: 0.26, split: "ca-2" },
    { until: 0.42, split: "ca-3" },
    { until: 0.58, split: "ca-1" },
    { until: 0.76, split: "ca-4" },
    { until: 0.92, split: "ca-5" },
  ],
} as const;
