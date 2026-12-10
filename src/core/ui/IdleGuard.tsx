"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { keepAlive, signOut } from "@/core/actions";

const IDLE_MS = 30 * 60 * 1000; // matches session.expiresIn in auth.ts
const PING_MS = 4 * 60 * 1000; // tell the server "still here" at most this often
const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"] as const;

/**
 * 30-minute idle timeout on the client side.
 * - While you use the page (mouse, keys, scroll), it pings the server every few
 *   minutes so the session stays alive even without page loads.
 * - After 30 min without any activity it signs you out and goes to /login,
 *   so private content doesn't stay on screen.
 * - An app in a frame (Tracker) can't fire these events here, so it posts a
 *   { type: "core:activity" } message instead; it counts the same.
 */
export function IdleGuard() {
  const lastActivity = useRef(0);
  const lastPing = useRef(0);
  const router = useRouter();

  useEffect(() => {
    const start = Date.now();
    lastActivity.current = start;
    lastPing.current = start;

    const onActivity = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (now - lastPing.current > PING_MS) {
        lastPing.current = now;
        void keepAlive().then((alive) => {
          if (!alive) router.replace("/login");
        });
      }
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "core:activity") onActivity();
    };
    window.addEventListener("message", onMessage);

    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity.current > IDLE_MS) {
        window.clearInterval(timer);
        void signOut();
      }
    }, 30 * 1000);

    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      window.removeEventListener("message", onMessage);
      window.clearInterval(timer);
    };
  }, [router]);

  return null;
}
