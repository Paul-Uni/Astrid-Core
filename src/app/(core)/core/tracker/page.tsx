import { requireAccess } from "@/core/server/session";
import { AppFrame } from "@/core/ui/AppFrame";

/**
 * Tracker (CAstrid) inside the shell. The app runs in its own container;
 * Caddy forwards /core/tracker/app/* to it after asking /core/gate/tracker.
 * This page only checks access and shows the frame, or a box when Tracker
 * isn't available (docs/TRACKER.md).
 */
export default async function TrackerPage() {
  await requireAccess("/core/tracker");
  return <AppFrame name="Tracker" src="/core/tracker/app/" />;
}
