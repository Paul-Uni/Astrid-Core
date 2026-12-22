"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { getIntro } from "@/orbit/intro/handover";
import { useScrollStore } from "@/orbit/store/useScrollStore";

/** Panels boot first (up to ~0.6s of power-on); the stage mounts this long after the boot started, so its first frame can't hold them back. */
const MOUNT_DELAY = 700;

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
      // Never in the middle of the intro's build-up: setting up WebGL would make it stutter.
      const intro = getIntro()?.end ?? 0;
      id = window.setTimeout(() => setGo(true), Math.max(0, Math.max(panels, intro) - performance.now()));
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
  // The intro runs outside React: tell it where the page is scrolled to.
  useEffect(() => {
    const push = () => {
      const { thetaExact, progress, streamScale } = useScrollStore.getState();
      Object.assign(getIntro()?.view ?? {}, { theta: thetaExact, progress, streamScale });
    };
    push();
    return useScrollStore.subscribe(push);
  }, []);
  return go ? <Stage /> : null;
}

const loadLoginStage = () => import("./LoginStage");
const LoginStage = dynamic(loadLoginStage, { ssr: false });

/** The login page's backdrop (dust, cubes, floor grid), client only. */
export function LoginStageLoader() {
  const go = useAfterBoot(loadLoginStage);
  return go ? <LoginStage /> : null;
}
