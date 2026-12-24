"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import { CORE_HOME, SIDEBAR_COOKIE, type CoreGroup } from "@/core/modules";
import { Icon, type IconName } from "@/core/ui/icons";

/** Icon per sidebar group (modules.ts group id). Groups without one get the widgets icon. */
const GROUP_ICON: Record<string, IconName> = { projects: "widgets", system: "settings", admin: "person" };

/**
 * Text next to an icon. In the rail it fades out while sliding a little toward
 * the icon; when the sidebar widens it slides back out. Driven by data-collapsed
 * on the <nav> (Tailwind group "nav"), so it animates together with the width.
 */
const LABEL =
  "whitespace-nowrap transition-[opacity,translate] duration-[var(--dur-ui)] ease-[var(--ease-out)] group-data-[collapsed]/nav:-translate-x-2 group-data-[collapsed]/nav:opacity-0";

/**
 * /core sidebar: one collapsible section per group in modules.ts, already
 * filtered on the server to what this user may see (groupsFor).
 *
 * Two widths, like YouTube's: full (icon + text, pages listed under each group)
 * and a narrow rail (bigger icons only). Pages with their own icon (Projects:
 * Astrid, Tracker) stay in the rail under their group's icon; the other pages
 * fold away there. The menu button at the top switches
 * between them (next to it, "// CORE" in the full width). In the rail, a click
 * anywhere that isn't Home or Sign out also widens it, and a group icon widens
 * it with that group open.
 *
 * Everything stays in place while switching: icons keep their center and only
 * grow (20 → 24px), the text fades and slides, and the page lists fold shut.
 *
 * The section holding the current page starts open (and opens when you navigate
 * into it). Home (the /core start page) and Sign out sit at the bottom.
 * base-ui Collapsible handles aria-expanded / aria-controls and the height var.
 */
export function Sidebar({
  groups,
  signOut,
  initialCollapsed,
}: {
  groups: CoreGroup[];
  signOut: () => Promise<void>;
  initialCollapsed: boolean;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  // Which groups are open. Navigating into a closed group opens it.
  // (Adjusting state during render when an input changes is React's
  // recommended alternative to an effect for this.)
  const holding = groups.find((g) => g.items.some((i) => i.href === pathname))?.id;
  const [open, setOpen] = useState<string[]>(holding ? [holding] : []);
  const [prevHolding, setPrevHolding] = useState(holding);
  if (holding !== prevHolding) {
    setPrevHolding(holding);
    if (holding && !open.includes(holding)) setOpen([...open, holding]);
  }
  const setGroupOpen = (id: string, isOpen: boolean) =>
    setOpen((o) => (isOpen ? [...o.filter((x) => x !== id), id] : o.filter((x) => x !== id)));

  function toggle(next = !collapsed) {
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/core; max-age=31536000; samesite=lax`;
    // The page beside it follows the width (see the core-shell utility in globals.css).
    document.getElementById("core-shell")?.setAttribute("data-sidebar", next ? "collapsed" : "open");
  }

  return (
    <nav
      aria-label="Core"
      data-collapsed={collapsed || undefined}
      // In the rail, a click on its empty space widens it. Links and buttons
      // handle their own clicks.
      onClick={(e) => {
        if (collapsed && !(e.target as HTMLElement).closest("a, button")) toggle(false);
      }}
      className="group/nav fixed inset-y-0 left-0 z-30 flex w-[var(--core-nav)] flex-col overflow-hidden border-r border-vex-cyan/15 bg-void/70 backdrop-blur-md transition-[width] data-[collapsed]:cursor-pointer duration-[var(--dur-ui)] ease-[var(--ease-out)]"
    >
      <div className="flex h-16 shrink-0 items-center gap-1 px-3">
        <button
          type="button"
          onClick={() => toggle()}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="core-nav grid size-12 shrink-0 place-items-center text-ice/85"
        >
          <Icon name="menu" className="size-6" />
        </button>
        <span aria-hidden className={`font-pixel text-pixel-title text-ice ${LABEL}`}>
          {"// CORE"}
        </span>
      </div>

      <div className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-2">
        {groups.map((group) => (
          <Group
            key={group.id}
            group={group}
            pathname={pathname}
            collapsed={collapsed}
            holdsCurrent={group.id === holding}
            // In the rail, a group whose pages have icons stays open so they show.
            open={collapsed ? hasRailItems(group) : open.includes(group.id)}
            onOpenChange={(o) => {
              if (collapsed) {
                setGroupOpen(group.id, true);
                toggle(false);
              } else setGroupOpen(group.id, o);
            }}
          />
        ))}
      </div>

      <div className="shrink-0 border-t border-vex-cyan/15 p-3">
        <Link
          href={CORE_HOME.href}
          aria-current={pathname === CORE_HOME.href ? "page" : undefined}
          title={collapsed ? CORE_HOME.label : undefined}
          className="core-nav flex h-10 items-center gap-3 px-3 font-mono text-mono-label uppercase text-ice/85"
        >
          <RailIcon name="home" collapsed={collapsed} />
          <span className={LABEL}>{CORE_HOME.label}</span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            title={collapsed ? "Sign out" : undefined}
            className="core-nav flex h-10 w-full items-center gap-3 px-3 font-mono text-mono-label uppercase text-dusk-pink"
          >
            <RailIcon name="logout" collapsed={collapsed} />
            <span className={LABEL}>Sign out</span>
          </button>
        </form>
      </div>
    </nav>
  );
}

/**
 * Icon in a fixed 24px box so its center stays put when the sidebar changes
 * width: 20px next to text, growing to 24px alone in the rail.
 */
/** Does this group keep its pages in the rail (any page with an icon)? */
function hasRailItems(group: CoreGroup) {
  return group.items.some((i) => i.icon);
}

function RailIcon({ name, collapsed }: { name: IconName; collapsed: boolean }) {
  return (
    <span aria-hidden className="grid size-6 shrink-0 place-items-center">
      <Icon
        name={name}
        className={`transition-[width,height] duration-[var(--dur-ui)] ease-[var(--ease-out)] ${collapsed ? "size-6" : "size-5"}`}
      />
    </span>
  );
}

function Group({
  group,
  pathname,
  collapsed,
  holdsCurrent,
  open,
  onOpenChange,
}: {
  group: CoreGroup;
  pathname: string;
  collapsed: boolean;
  holdsCurrent: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // In the rail the group holding the current page glows like the page itself,
  // unless that page shows in the rail with its own icon (then it glows itself).
  const currentInRail = group.items.some((i) => i.icon && i.href === pathname);
  return (
    <Collapsible.Root open={open} onOpenChange={onOpenChange}>
      <Collapsible.Trigger
        title={collapsed ? group.label : undefined}
        aria-current={collapsed && holdsCurrent && !currentInRail ? "true" : undefined}
        className="core-nav group flex h-10 w-full items-center gap-3 px-3 font-mono text-mono-label uppercase text-ice/80"
      >
        <RailIcon name={GROUP_ICON[group.id] ?? "widgets"} collapsed={collapsed} />
        <span className={LABEL}>{group.label}</span>
        <span
          aria-hidden
          className={`ml-auto text-mono-data transition-[opacity,rotate] duration-[var(--dur-ui)] ease-[var(--ease-out)] group-data-[panel-open]:rotate-90 group-data-[collapsed]/nav:opacity-0 motion-reduce:transition-none`}
        >
          ▸
        </span>
      </Collapsible.Trigger>
      <Collapsible.Panel className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-[var(--dur-ui)] ease-[var(--ease-out)] data-[ending-style]:h-0 data-[starting-style]:h-0 motion-reduce:transition-none">
        {/* Pages line up under the group label (past the icon). Pages with their
            own icon put it in the icon column, so it stays put in the rail. */}
        <ul>
          {group.items.map((item) =>
            item.icon ? (
              <li key={item.label}>
                <IconItem item={item} icon={item.icon} pathname={pathname} collapsed={collapsed} />
              </li>
            ) : item.href ? (
              <li key={item.label} className="group-data-[collapsed]/nav:hidden">
                <Link
                  href={item.href}
                  aria-current={item.href === pathname ? "page" : undefined}
                  className="core-nav group/item flex h-8 items-center gap-3 pl-12 pr-3 text-body-m whitespace-nowrap text-ice/75"
                >
                  {/* Current page: filled cyan diamond with a glow; it turns pink with the text on hover. */}
                  <span
                    aria-hidden
                    className="size-2 rotate-45 border border-current group-aria-[current=page]/item:border-vex-cyan group-aria-[current=page]/item:bg-vex-cyan group-aria-[current=page]/item:shadow-[var(--glow-cyan)] group-aria-[current=page]/item:group-hover/item:border-current group-aria-[current=page]/item:group-hover/item:bg-current group-aria-[current=page]/item:group-hover/item:shadow-[var(--glow-hover-pink-box)]"
                  />
                  {item.label}
                </Link>
              </li>
            ) : (
              <li
                key={item.label}
                className="flex h-8 cursor-default group-data-[collapsed]/nav:hidden items-center gap-3 pl-12 pr-3 text-body-m whitespace-nowrap text-ice/35"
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

/**
 * A page with its own icon: icon in the same column as the group icons (center
 * 36px from the left in both widths), label under the group label. Stays in the
 * rail, where the label fades out and shows as a tooltip instead. Planned pages
 * are dimmed and not clickable, like the ones without an icon.
 */
function IconItem({
  item,
  icon,
  pathname,
  collapsed,
}: {
  item: CoreGroup["items"][number];
  icon: IconName;
  pathname: string;
  collapsed: boolean;
}) {
  const row = "flex h-10 items-center gap-3 px-3 text-body-m whitespace-nowrap";
  if (!item.href)
    return (
      <div
        title={collapsed ? `${item.label} (soon)` : undefined}
        aria-label={`${item.label} (not connected yet)`}
        className={`${row} cursor-default text-ice/35`}
      >
        <RailIcon name={icon} collapsed={collapsed} />
        <span className={LABEL}>{item.label}</span>
        <span className={`ml-auto font-mono text-mono-data ${LABEL}`}>soon</span>
      </div>
    );
  return (
    <Link
      href={item.href}
      aria-current={item.href === pathname ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={`core-nav ${row} text-ice/75`}
    >
      <RailIcon name={icon} collapsed={collapsed} />
      <span className={LABEL}>{item.label}</span>
    </Link>
  );
}
