import type { Metadata } from "next";
import { groupsFor } from "@/backend/modules";
import { requireSession } from "@/backend/server/session";
import { IdleGuard } from "@/backend/ui/IdleGuard";
import { Sidebar } from "@/backend/ui/Sidebar";
import { signOut } from "@/backend/core/actions";

export const metadata: Metadata = {
  title: "Core — Astrid-Core",
  robots: { index: false, follow: false },
};

/** Private shell. Nothing below renders without a valid session. */
export default async function CoreLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSession();
  return (
    <div className="min-h-dvh bg-core-void">
      <IdleGuard />
      <Sidebar
        groups={groupsFor(user)}
        signOut={
          <form action={signOut}>
            <button
              type="submit"
              className="flex h-10 w-full items-center px-3 font-mono text-mono-label uppercase text-ice/70 transition-colors duration-[var(--dur-hover)] hover:text-dusk-pink"
            >
              Sign out
            </button>
          </form>
        }
      />
      <main className="ml-[var(--core-sidebar)] px-14 py-12 max-md:px-6">{children}</main>
    </div>
  );
}
