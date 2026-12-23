"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerBrackets } from "@/orbit/ui/CornerBrackets";

const RETRY_MS = 10_000; // while the app is down: look again this often
const CONFIRM_MS = 2_000; // a running app gets a second chance before the box replaces it
const TIMEOUT_MS = 5_000;

type State = "checking" | "up" | "down";

/**
 * A connected app (its own container, e.g. Tracker) in a frame, or a short
 * "currently out of service" box when it isn't available.
 *
 * Asks <src>health, the same way through Caddy and the gate as the frame
 * itself. Only a 200 counts as available: a stopped container is a 502 from
 * Caddy, and without Caddy (npm run dev) it's a 404 from Next. The app answers
 * 503 itself when a part it needs (its API, its database) is missing.
 *
 * Checks when the page opens and when you come back to the tab. While the app
 * is down it keeps looking, so the frame appears by itself once it's back.
 */
export function AppFrame({ name, src }: { name: string; src: `/core/${string}/app/` }) {
  const [state, setState] = useState<State>("checking");
  const router = useRouter();
  const running = useRef(false);

  const check = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const ask = async (): Promise<"up" | "down" | "signed-out"> => {
      try {
        const res = await fetch(`${src}health`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
        // The gate sends a browser without a valid session to /login.
        if (res.redirected) return "signed-out";
        return res.status === 200 ? "up" : "down";
      } catch {
        return "down";
      }
    };
    try {
      let answer = await ask();
      if (answer === "down" && state === "up") {
        await new Promise((r) => setTimeout(r, CONFIRM_MS));
        answer = await ask();
      }
      if (answer === "signed-out") router.replace("/login");
      else setState(answer);
    } finally {
      running.current = false;
    }
  }, [router, src, state]);

  useEffect(() => {
    if (state === "checking") void check();
    const onReturn = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    const timer = state === "down" ? window.setInterval(onReturn, RETRY_MS) : undefined;
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
      window.clearInterval(timer);
    };
  }, [check, state]);

  if (state === "up")
    return <iframe src={src} title={name} className="block h-[calc(100dvh-6rem)] w-full border-0" />;

  return (
    <div role="status" className="grid h-[calc(100dvh-6rem)] place-items-center">
      {state === "down" && (
        <div className="panel-base relative px-10 py-8 text-center">
          <CornerBrackets />
          <p className="font-pixel text-heading-s text-ice">{name} is currently out of service</p>
        </div>
      )}
    </div>
  );
}
