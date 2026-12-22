/**
 * The meeting point between the intro script (intro/main.ts, runs before React) and the full scene
 * (scene/Stage.tsx, loads later). The intro puts this object on `window`; the full scene takes over
 * its clock, so both show the same picture, and stops it once it has faded in on top.
 */
export type Intro = {
  /** performance.now() when the first frame was drawn: the scene's time 0. */
  start: number;
  /** performance.now() when the build-up is finished. */
  end: number;
  /** Where the camera is. React's scroll driver keeps it up to date (StageLoader). */
  view: { theta: number; progress: number; streamScale: number };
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
