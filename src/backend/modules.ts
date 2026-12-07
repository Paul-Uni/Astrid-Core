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
 * The sidebar only hides links. The real check is requireAccess() at the top
 * of each page (src/backend/server/session.ts): without access, the page is a 404.
 */
export type Role = "admin" | "member";
export type Access = Role | (string & {});

type Base = { label: string; allow?: Access[] };
export type CoreItem =
  | (Base & { href: `/core${string}`; planned?: never })
  | (Base & { planned: true; href?: never });

export type CoreGroup = {
  id: string;
  label: string;
  items: CoreItem[];
};

export const CORE_GROUPS: CoreGroup[] = [
  {
    id: "core",
    label: "Core",
    items: [{ label: "Overview", href: "/core", allow: ["member"] }],
  },
  {
    id: "projects",
    label: "Projects",
    items: [{ label: "Astrid", planned: true }],
  },
  {
    id: "system",
    label: "System",
    items: [
      { label: "Server", href: "/core/system" },
      { label: "Security", href: "/core/security", allow: ["member"] },
    ],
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
export function itemFor(href: string) {
  for (const g of CORE_GROUPS) for (const i of g.items) if (i.href === href) return i;
  return undefined;
}
