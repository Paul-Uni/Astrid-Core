/**
 * The /core sidebar and who may see what, as data. Adding a project to the
 * private side means adding an entry here (and its page under src/app/(core)/core/...).
 *
 * - A group is one expandable section of the sidebar. It only shows if the
 *   user may see at least one of its items.
 * - An item with `href` is a page. An item with `planned: true` has no page
 *   yet: a dimmed, non-clickable slot so the layout is ready for it.
 * - `allow` lists who may see an item: a role ("admin", "member") or a user
 *   name ("kitty"). Without `allow`, only admins see it (private by default).
 *   Admins always see everything.
 *
 * - `app: true` marks a page that only frames a separate app (its own container,
 *   e.g. Tracker). Caddy asks /core/gate/<name> before it lets a request through
 *   to that app (src/app/(core)/core/gate/[app]/route.ts, docs/CORE.md).
 *
 * - `icon` gives a page its own icon (a name from src/core/ui/icons.tsx). In a
 *   group where any page has one, those pages stay visible in the collapsed
 *   sidebar (the rail), one icon each. Pages without an icon fold away there.
 *
 * The sidebar only hides links. The real check is requireAccess() at the top
 * of each page (src/core/server/session.ts): without access, the page is a 404.
 */
import type { IconName } from "@/core/ui/icons";

export type Role = "admin" | "member";
export type Access = Role | (string & {});

type Base = { label: string; allow?: Access[]; app?: boolean; icon?: IconName };
export type CoreItem =
  | (Base & { href: `/core${string}`; planned?: never })
  | (Base & { planned: true; href?: never });

export type CoreGroup = {
  id: string;
  label: string;
  items: CoreItem[];
};

/**
 * The /core start page. Not part of a group: the sidebar shows it as the
 * Home button above Sign out. Everyone who is signed in may see it.
 */
export const CORE_HOME = { label: "Home", href: "/core", allow: ["member"] } satisfies CoreItem;

/**
 * Cookie that remembers the collapsed sidebar (set by the menu button), read by
 * the /core layout so the first paint already has the right width. Lives here,
 * not in Sidebar.tsx: a "use client" file can't hand plain values to the server.
 */
export const SIDEBAR_COOKIE = "core-sidebar";

export const CORE_GROUPS: CoreGroup[] = [
  {
    id: "projects",
    label: "Projects",
    items: [
      { label: "Astrid", planned: true, icon: "astrid" },
      { label: "Tracker", href: "/core/tracker", app: true, icon: "payments" },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      // Security first: everyone has it, Server is admin-only.
      { label: "Security", href: "/core/security", allow: ["member"] },
      { label: "Server", href: "/core/system" },
    ],
  },
  {
    // Admins only: no `allow`. Changing anything there also needs a 2FA code.
    id: "admin",
    label: "Admin",
    items: [{ label: "Accounts", href: "/core/admin" }],
  },
];

export type Viewer = { name: string; role?: string | null };

export function canSee(viewer: Viewer, item: Pick<CoreItem, "allow">) {
  if (viewer.role === "admin") return true;
  const allow = item.allow ?? [];
  return allow.includes(viewer.role ?? "member") || allow.includes(viewer.name);
}

/** The sidebar as this viewer may see it. */
export function groupsFor(viewer: Viewer): CoreGroup[] {
  return CORE_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => canSee(viewer, i)) })).filter(
    (g) => g.items.length > 0,
  );
}

/** The registry entry for a page path, if any. */
export function itemFor(href: string): Pick<CoreItem, "allow" | "app"> | undefined {
  if (href === CORE_HOME.href) return CORE_HOME;
  for (const g of CORE_GROUPS) for (const i of g.items) if (i.href === href) return i;
  return undefined;
}
