"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { getIntro } from "@/orbit/intro/handover";

/** Panels boot first (up to ~0.6s of power-on); the stage mounts this long after the boot started, so its first frame can't hold them back. */
const MOUNT_DELAY = 700;
/** The intro's script normally runs before React. If it isn't there by now (ms since the page load), don't wait for it. */
const INTRO_LATEST = 1500;

/** When the intro's build-up is over, performance.now(). Moves while the intro is still preparing. */
function introEnd() {
  const intro = getIntro();
  if (intro) return intro.end;
  return document.querySelector("canvas[data-intro]:not([data-intro=off])") && performance.now() < INTRO_LATEST ? INTRO_LATEST : 0;
}

/**
 * Mounts a stage once the page content has painted and powered on. The chunk is
 * requested right away, so the delay only holds back the (main-thread heavy)
 * WebGL setup. Without the boot (reduced motion, or a page without PanelPowerOn
 * like /login) it mounts straight away.
 */
function useAfterBoot(preload: () => Promise<unknown>) {
  const [go, setGo] = useState(false);
  useEffect(() => {
    void preload();
    // PanelPowerOn flags `powerReady` (and `boot`, if nothing did yet) in its own effect, which runs after
    // this one: read them a tick later. On a slow connection the boot is long over by now: no extra wait.
    let id = window.setTimeout(() => {
      const { powerReady, boot } = document.documentElement.dataset;
      const panels = powerReady ? Number(boot) + MOUNT_DELAY : 0;
      let hidden = false;
      // Never before or during the intro's build-up: the full scene would cover it, and setting up WebGL
      // would make it stutter. Asked again and again, because on a fast machine React is here first.
      const check = () => {
        const left = Math.max(panels, introEnd()) - performance.now();
        // Opened in a background tab: the intro only starts once the tab is looked at.
        const wait = document.hidden || hidden ? 200 : Math.min(left, 50);
        hidden = document.hidden;
        if (wait <= 0) setGo(true);
        else id = window.setTimeout(check, wait);
      };
      check();
    }, 0);
    return () => window.clearTimeout(id);
  }, [preload]);
  return go;
}

const loadStage = () => import("./Stage");
/** Loads the WebGL stage on the client only, after the DOM content has painted. */
const Stage = dynamic(loadStage, { ssr: false });

export function StageLoader() {
  const go = useAfterBoot(loadStage);
  return go ? <Stage /> : null;
}

const loadLoginStage = () => import("./LoginStage");
const LoginStage = dynamic(loadLoginStage, { ssr: false });

/** The login page's backdrop (dust, cubes, floor grid), client only. */
export function LoginStageLoader() {
  const go = useAfterBoot(loadLoginStage);
  return go ? <LoginStage /> : null;
}
