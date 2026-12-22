/**
 * How much of the stream is switched on, for the intro (src/orbit/intro). In px along the stream,
 * like the shaders: `uBeamRise` is the tip of the rising beam (up is positive), `uRingFront` the
 * depth down to which cubes have been reached. `uRingLevel` counts the ring levels from the top:
 * at n, the levels before n are switched on, `uRingEvery` seconds apart. All start past the end, so everything is on
 * wherever no intro plays (the full scene, /login).
 */
export const ALL_ON = 1e5;

export const revealUniforms = {
  uBeamRise: { value: ALL_ON },
  uRingFront: { value: ALL_ON },
  uRingLevel: { value: ALL_ON },
  uRingEvery: { value: 1 },
};
