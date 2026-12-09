import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SIDEBAR_COOKIE, groupsFor } from "@/core/modules";
import { requireSession } from "@/core/server/session";
import { CoreDust } from "@/core/ui/CoreDust";
import { IdleGuard } from "@/core/ui/IdleGuard";
import { Sidebar } from "@/core/ui/Sidebar";
import { signOut } from "@/core/actions";

export const metadata: Metadata = {
  title: "Core — Astrid-Core",
  robots: { index: false, follow: false },
};

/** Private shell. Nothing below renders without a valid session. */
export default async function CoreLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSession();
  // Remembered sidebar width (the menu button sets this cookie), so the first paint is right.
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  return (
    <div id="core-shell" data-sidebar={collapsed ? "collapsed" : "open"} className="core-shell min-h-dvh bg-core-void">
      {/* Faint magenta glow that slowly breathes, like the core at 05 Contact. */}
      <div aria-hidden className="core-glow pointer-events-none fixed inset-0" />
      {/* The drifting dust of the public stage, so /core feels like the same space. */}
      <CoreDust />
      <IdleGuard />
      <Sidebar groups={groupsFor(user)} signOut={signOut} initialCollapsed={collapsed} />
      <main className="relative ml-[var(--core-nav)] px-14 py-12 transition-[margin-left] duration-[var(--dur-ui)] ease-[var(--ease-out)] max-md:px-6">{children}</main>
    </div>
  );
}
