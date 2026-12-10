import { requireAccess } from "@/core/server/session";

/**
 * Tracker (CAstrid) inside the shell. The app runs in its own container;
 * Caddy forwards /core/tracker/app/* to it after asking /core/gate/tracker.
 * This page only checks access and shows the frame (docs/CORE.md).
 */
export default async function TrackerPage() {
  await requireAccess("/core/tracker");
  return (
    <iframe
      src="/core/tracker/app/"
      title="Tracker"
      className="block h-[calc(100dvh-6rem)] w-full border-0"
    />
  );
}
