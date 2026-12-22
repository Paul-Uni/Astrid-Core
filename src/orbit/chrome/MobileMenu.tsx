"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const loadDialog = () => import("./MobileMenuDialog").then((m) => m.MobileMenuDialog);
const MobileMenuDialog = dynamic(loadDialog, { ssr: false });

/** Load the menu this long after the page became interactive, so it's there before the first tap (ms). */
const PRELOAD_DELAY = 1500;

/**
 * The phone menu button. The menu itself (MobileMenuDialog) loads shortly
 * after the page on phones, or on the first tap if that comes earlier.
 * Desktop never downloads it.
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      // The button is only displayed on phones (max-md).
      if (trigger.current?.offsetParent) setMounted(true);
    }, PRELOAD_DELAY);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        className="hidden size-10 items-center justify-center border border-vex-cyan bg-void max-md:flex"
      >
        <span aria-hidden className="flex flex-col gap-1">
          <span className="block h-px w-4.5 bg-ice" />
          <span className="block h-px w-4.5 bg-ice" />
          <span className="block h-px w-4.5 bg-ice" />
        </span>
      </button>
      {mounted && <MobileMenuDialog open={open} setOpen={setOpen} trigger={trigger} />}
    </>
  );
}
