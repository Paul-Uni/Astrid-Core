/**
 * The meeting point between the intro script (intro/main.ts, runs before React) and the full scene
 * (scene/Stage.tsx, loads later). The intro puts this object on `window` as soon as its script runs,
 * so the full scene knows to wait for it (StageLoader); later the full scene takes over its clock, so both show the same picture, and stops it once it has faded in on top.
 */
export type Intro = {
  /** performance.now() when the first frame was drawn: the scene's time 0. 0 = still preparing. */
  start: number;
  /** performance.now() when the build-up is finished. Still preparing: the latest moment to wait for it. */
  end: number;
  /** Ends the intro and frees its WebGL context. */
  stop(): void;
};

declare global {
  interface Window {
    astridIntro?: Intro;
  }
}

/** The running intro, if there is one (none after client navigation, without WebGL 2, or once handed over). */
export const getIntro = () => (typeof window === "undefined" ? undefined : window.astridIntro);
