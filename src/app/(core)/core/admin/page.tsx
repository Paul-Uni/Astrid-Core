import Link from "next/link";
import { AccountList } from "@/core/admin/AccountList";
import { listAccounts } from "@/core/server/accounts";
import { requireAccess } from "@/core/server/session";
import { minPasswordFor } from "@/core/server/users";
import { CorePanel } from "@/core/ui/CorePanel";

/** Accounts: what the core: commands do, for admins, in the browser (docs/CORE.md, section 7). */
export default async function AccountsPage() {
  const { user } = await requireAccess("/core/admin");
  // Every change asks for a 2FA code, so without 2FA there's only the list
  const canChange = Boolean((user as { twoFactorEnabled?: boolean }).twoFactorEnabled);
  const rows = listAccounts().map((a) => ({
    id: a.id,
    name: a.name,
    role: a.role,
    twoFactor: a.twoFactor,
    locked: a.lockedAt !== null,
    minPassword: minPasswordFor(a.id),
  }));
  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <h1 className="font-pixel text-heading-m text-ice">Accounts</h1>
      {!canChange && (
        <CorePanel title="Two-factor login needed">
          <p className="text-body-m text-ice/85">
            Every change here asks for a code from your authenticator app.{" "}
            <Link href="/core/security" className="core-nav text-vex-cyan underline underline-offset-4">
              Turn on 2FA under Security
            </Link>{" "}
            first.
          </p>
        </CorePanel>
      )}
      <AccountList rows={rows} selfId={Number(user.id)} canChange={canChange} />
    </div>
  );
}
