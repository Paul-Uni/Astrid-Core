import "server-only";
import { headers } from "next/headers";
import { audit } from "./audit";
import { auth } from "./auth";
import { attempt } from "./rateLimit";

/**
 * "Are you really there?": asks a signed-in admin for a code from their
 * authenticator app before every change on the Accounts page. A stolen session,
 * or a connected app that misbehaves (it shares the website's address), can
 * then look but not change anything. Explained in docs/CORE.md, section 7.
 *
 * Better Auth only counts wrong codes during a login, not for someone who is
 * signed in already, so we count them here. Backup codes don't work: without
 * the phone, the core: commands are the way.
 *
 * Returns null if the code is right, otherwise what to tell the admin.
 */
export async function checkCode(user: { id: string | number; twoFactorEnabled?: boolean | null }, input: unknown) {
  // Without this check, Better Auth would switch 2FA on with the first right code
  if (!user.twoFactorEnabled) return "Turn on 2FA under Security first.";
  const code = String(input ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return "Enter the 6-digit code from your authenticator app.";

  // Counted before the check, so many guesses at the same moment can't slip through
  const { wait, succeeded } = attempt(`admin:${user.id}`);
  if (wait) {
    await audit("locked_out", user.id, "admin");
    return `Too many wrong codes. Try again in ${Math.ceil(wait / 60)} min.`;
  }
  try {
    await auth.api.verifyTOTP({ body: { code }, headers: await headers() });
  } catch {
    await audit("code_fail", user.id, "admin");
    return "That code didn't match. Nothing was changed.";
  }
  succeeded();
  return null;
}
