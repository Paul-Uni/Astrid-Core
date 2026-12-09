import { PAGE_SIZE, eventsPage } from "@/core/server/audit";
import { requireAccess } from "@/core/server/session";
import { ActivityLog, Pager } from "@/core/ui/ActivityLog";
import { CorePanel } from "@/core/ui/CorePanel";
import { TwoFactorSetup } from "@/core/ui/TwoFactorSetup";

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { user } = await requireAccess("/core/security");
  const enabled = Boolean((user as { twoFactorEnabled?: boolean }).twoFactorEnabled);
  const isAdmin = user.role === "admin";
  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <h1 className="font-pixel text-heading-m text-ice">Security</h1>
      <CorePanel title="Two-factor login">
        {enabled ? (
          <p className="text-body-m text-ice/85">
            On. Logging in asks for a code from your authenticator app after the password.
          </p>
        ) : (
          <TwoFactorSetup />
        )}
      </CorePanel>
      {/* Login activity is for admins only: it shows every account's logins. */}
      {isAdmin && <LoginActivity page={Number((await searchParams).page ?? 1)} />}
    </div>
  );
}

function LoginActivity({ page }: { page: number }) {
  const log = eventsPage(page);
  return (
    <CorePanel title="Login activity">
      <ActivityLog rows={log.rows} />
      <Pager page={log.page} pages={log.pages} total={log.total} size={PAGE_SIZE} />
    </CorePanel>
  );
}
