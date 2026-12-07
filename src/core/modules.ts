/**
 * The /core sidebar, as data. Adding a project to the private side means
 * adding an entry here (and its page under src/app/core/...).
 *
 * - A group is one expandable section of the sidebar.
 * - An item with `href` is a page. An item with `planned: true` has no page
 *   yet: it shows as a dimmed, non-clickable slot so the layout is ready for it.
 */
export type CoreItem =
  | { label: string; href: `/core${string}`; planned?: never }
  | { label: string; planned: true; href?: never };

export type CoreGroup = {
  id: string;
  label: string;
  items: CoreItem[];
};

export const CORE_GROUPS: CoreGroup[] = [
  {
    id: "core",
    label: "Core",
    items: [{ label: "Overview", href: "/core" }],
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
      { label: "Security", href: "/core/security" },
    ],
  },
];
