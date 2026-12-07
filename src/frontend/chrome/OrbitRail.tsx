"use client";

import { STATIONS } from "@/frontend/tokens/stations";
import { useScrollStore } from "@/frontend/store/useScrollStore";

/**
 * Right-edge orbit rail. All six diamonds and labels are visible: the active
 * label full, the others faint (--rail-label-idle). Hovering (fine pointers) or focusing the rail pops
 * the full label list on a glass backdrop. 05 Contact, where the Core Gate
 * sits, is drawn in magenta (the way into the core).
 *
 * Each item is a single <a> wrapping both label and diamond, so clicking
 * anywhere on the row (including the label once it appears on hover)
 * jumps to that station.
 */
export function OrbitRail() {
  const activeStation = useScrollStore((s) => s.station);

  return (
    <aside
      aria-label="Orbit rail — section navigator"
      className="group pointer-events-auto fixed right-14 top-1/2 z-40 -translate-y-1/2 max-md:right-2.5"
    >
      {/* Glass backdrop appears on hover/focus-within (desktop only) */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 scale-x-0 opacity-0 transition-[opacity,transform] duration-[160ms] ease-[var(--ease-out)] group-hover:scale-x-100 group-hover:opacity-100 group-focus-within:scale-x-100 group-focus-within:opacity-100 motion-reduce:transition-none max-md:hidden border border-vex-cyan/22 bg-void/72"
        style={{
          backdropFilter: "var(--panel-blur)",
          WebkitBackdropFilter: "var(--panel-blur)",
          transformOrigin: "right",
        }}
      />

      <ol className="relative flex flex-col items-end gap-5 px-3 py-4">
        {STATIONS.map((station) => {
          const isActive = station.id === activeStation;
          const isCore = station.id === 5;
          return (
            <li key={station.id}>
              <a
                href={`#${station.slug}`}
                aria-label={`Jump to station 0${station.id} ${station.label.toLowerCase()}`}
                aria-current={isActive ? "location" : undefined}
                className="flex items-center gap-3 py-0.5 max-md:-m-2.5 max-md:p-2.5"
              >
                {/* Label: the active one full, the others faint so the stations read without hovering; all full on hover/focus */}
                <span
                  className={
                    "font-mono text-mono-data uppercase transition-opacity duration-[160ms] motion-reduce:transition-none max-md:hidden " +
                    (isCore ? "text-dusk-pink " : "text-ice/90 ") +
                    (isActive
                      ? "opacity-100"
                      : "opacity-[var(--rail-label-idle)] group-hover:opacity-100 group-focus-within:opacity-100")
                  }
                >
                  {`0${station.id} ${station.label}`}
                </span>
                <span
                  aria-hidden
                  className={
                    "block size-2 rotate-45 border transition-colors duration-[var(--dur-hover)] " +
                    (isCore
                      ? isActive
                        ? "border-magenta-core bg-magenta-core shadow-[var(--glow-magenta)]"
                        : "border-magenta-core/70 bg-transparent"
                      : isActive
                        ? "border-vex-cyan bg-vex-cyan shadow-[var(--glow-cyan)]"
                        : "border-vex-cyan/70 bg-transparent")
                  }
                />
              </a>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
