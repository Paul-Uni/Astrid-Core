/**
 * How much of the stream is switched on, for the intro (src/orbit/intro). In px along the stream,
 * like the shaders: `uBeamRise` is the tip of the rising beam (up is positive), `uDiskFront` the
 * depth down to which disks and cubes have been reached. Both start past the end, so everything is
 * on wherever no intro plays (the full scene, /login).
 */
export const ALL_ON = 1e5;

export const revealUniforms = {
  uBeamRise: { value: ALL_ON },
  uDiskFront: { value: ALL_ON },
};
