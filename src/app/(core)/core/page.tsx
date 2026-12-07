import { requireAccess } from "@/backend/server/session";
import { CorePanel, Rows } from "@/backend/ui/CorePanel";
import Link from "next/link";

const fmt = (d: Date) =>
  d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

export default async function CoreOverview() {
  const { user, session } = await requireAccess("/core");
  const twoFactor = Boolean((user as { twoFactorEnabled?: boolean }).twoFactorEnabled);
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="font-pixel text-heading-m text-ice">Welcome back, {user.name}.</h1>
      <CorePanel title="Session">
        <Rows
          rows={[
            ["role", user.role ?? "member"],
            ["signed in", fmt(session.createdAt)],
            ["expires", fmt(session.expiresAt)],
            ["from", session.ipAddress || "unknown"],
            [
              "2fa",
              twoFactor ? (
                <span className="text-vex-cyan">on</span>
              ) : (
                <Link href="/core/security" className="text-dusk-pink underline underline-offset-4">
                  off: turn it on
                </Link>
              ),
            ],
          ]}
        />
      </CorePanel>
    </div>
  );
}
