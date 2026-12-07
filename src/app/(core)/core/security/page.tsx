import { requireAccess } from "@/backend/server/session";
import { CorePanel } from "@/backend/ui/CorePanel";
import { TwoFactorSetup } from "@/backend/ui/TwoFactorSetup";

export default async function SecurityPage() {
  const { user } = await requireAccess("/core/security");
  const enabled = Boolean((user as { twoFactorEnabled?: boolean }).twoFactorEnabled);
  return (
    <div className="flex max-w-3xl flex-col gap-8">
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
    </div>
  );
}
