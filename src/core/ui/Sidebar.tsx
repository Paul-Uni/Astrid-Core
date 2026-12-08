"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import type { CoreGroup } from "@/core/modules";

/**
 * /core sidebar: one collapsible section per group in modules.ts, already
 * filtered on the server to what this user may see (groupsFor).
 * The section holding the current page starts open (and opens when you navigate
 * into it); the rest start closed.
 * base-ui Collapsible handles aria-expanded / aria-controls and the height var.
 */
export function Sidebar({ groups, signOut }: { groups: CoreGroup[]; signOut: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Core"
      className="fixed inset-y-0 left-0 z-30 flex w-[var(--core-sidebar)] flex-col border-r border-vex-cyan/15 bg-void/70 backdrop-blur-md"
    >
      <Link
        href="/core"
        className="flex h-16 items-center gap-2.5 px-6 font-pixel text-pixel-label text-ice transition-colors duration-[var(--dur-hover)] hover:text-vex-cyan"
      >
        {/* Astrid logo, deep version. */}
        <img src="/logo/astrid-deep.svg" alt="" aria-hidden className="block size-6 [image-rendering:pixelated]" />
        ASTRID-CORE
      </Link>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {groups.map((group) => (
          <Group key={group.id} group={group} pathname={pathname} />
        ))}
      </div>
      <div className="border-t border-vex-cyan/15 p-3">{signOut}</div>
    </nav>
  );
}

function Group({ group, pathname }: { group: CoreGroup; pathname: string }) {
  const holdsCurrent = group.items.some((i) => i.href === pathname);
  // Controlled: you open/close sections freely, and navigating into a closed
  // section opens it. (Adjusting state during render when the input changes
  // is React's recommended alternative to an effect for this.)
  const [open, setOpen] = useState(holdsCurrent);
  const [prevHolds, setPrevHolds] = useState(holdsCurrent);
  if (holdsCurrent !== prevHolds) {
    setPrevHolds(holdsCurrent);
    if (holdsCurrent) setOpen(true);
  }
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="mb-1">
      <Collapsible.Trigger className="group flex h-11 w-full items-center justify-between px-3 font-mono text-mono-label uppercase text-ice/80 transition-colors duration-[var(--dur-hover)] hover:text-vex-cyan">
        {group.label}
        <span
          aria-hidden
          className="text-mono-data transition-transform duration-[var(--dur-ui)] ease-[var(--ease-out)] group-data-[panel-open]:rotate-90 motion-reduce:transition-none"
        >
          ▸
        </span>
      </Collapsible.Trigger>
      <Collapsible.Panel className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-[var(--dur-ui)] ease-[var(--ease-out)] data-[ending-style]:h-0 data-[starting-style]:h-0 motion-reduce:transition-none">
        <ul className="pb-2">
          {group.items.map((item) =>
            item.href ? (
              <li key={item.label}>
                <Link
                  href={item.href}
                  aria-current={item.href === pathname ? "page" : undefined}
                  className="flex h-10 items-center gap-3 pl-6 pr-3 text-body-m text-ice/75 transition-colors duration-[var(--dur-hover)] hover:text-vex-cyan aria-[current=page]:text-vex-cyan"
                >
                  <span
                    aria-hidden
                    className={`size-2 rotate-45 border border-current ${item.href === pathname ? "bg-vex-cyan" : ""}`}
                  />
                  {item.label}
                </Link>
              </li>
            ) : (
              <li
                key={item.label}
                className="flex h-10 items-center gap-3 pl-6 pr-3 text-body-m text-ice/35"
                aria-label={`${item.label} (not connected yet)`}
              >
                <span aria-hidden className="size-2 rotate-45 border border-dashed border-current" />
                {item.label}
                <span className="ml-auto font-mono text-mono-data">soon</span>
              </li>
            ),
          )}
        </ul>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
