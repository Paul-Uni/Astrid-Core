"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/backend/server/auth";
import { clientIp } from "@/backend/server/session";
import { clearFailures, recordFailure, retryAfter } from "@/backend/server/rateLimit";
import { findUserIdByPassword } from "@/backend/server/users";

export type LoginState =
  | { step: "password"; error?: string }
  | { step: "code"; error?: string };

const DENIED = "Access denied.";

function lockedOut(seconds: number) {
  return `Too many attempts. Try again in ${Math.ceil(seconds / 60)} min.`;
}

/**
 * Step 1: password. The password alone decides which user you are
 * (src/backend/server/users.ts), so the form stays a single field and the page
 * reveals nothing about the accounts.
 * With 2FA on, Better Auth answers `twoFactorRedirect` and sets a short-lived
 * (10 min) cookie that only allows step 2, unless this device is trusted.
 */
export async function submitPassword(_: LoginState, form: FormData): Promise<LoginState> {
  const ip = await clientIp();
  const wait = retryAfter(ip);
  if (wait) return { step: "password", error: lockedOut(wait) };

  const password = String(form.get("password") ?? "");
  const userId = password ? await findUserIdByPassword(password) : null;
  const ctx = await auth.$context;
  const user = userId ? await ctx.internalAdapter.findUserById(userId) : null;

  let result: Awaited<ReturnType<typeof auth.api.signInEmail>> | null = null;
  if (user) {
    try {
      result = await auth.api.signInEmail({ body: { email: user.email, password }, headers: await headers() });
    } catch {
      result = null;
    }
  }
  if (!result) {
    // Same answer for every failure: wrong password, anything.
    recordFailure(ip);
    return { step: "password", error: DENIED };
  }

  clearFailures(ip);
  if ("twoFactorRedirect" in result && result.twoFactorRedirect) return { step: "code" };
  redirect("/core");
}

/**
 * Step 2: the 6-digit code from the authenticator app, or one of the backup
 * codes (format xxxxx-xxxxx) if the phone is gone. A backup code works once.
 */
export async function submitCode(_: LoginState, form: FormData): Promise<LoginState> {
  const ip = await clientIp();
  const wait = retryAfter(ip);
  if (wait) return { step: "code", error: lockedOut(wait) };

  const code = String(form.get("code") ?? "").trim();
  const totp = code.replace(/\s/g, "");
  const isTotp = /^\d{6}$/.test(totp);
  const isBackup = /^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/.test(code);
  if (!isTotp && !isBackup) return { step: "code", error: "Enter the 6-digit code or a backup code." };

  // "Trust this device": Better Auth sets a signed cookie, and for 30 days
  // the password alone is enough on this browser.
  const trustDevice = form.get("trust") === "on";
  try {
    if (isTotp) await auth.api.verifyTOTP({ body: { code: totp, trustDevice }, headers: await headers() });
    else await auth.api.verifyBackupCode({ body: { code, trustDevice }, headers: await headers() });
  } catch {
    recordFailure(ip);
    return { step: "code", error: DENIED };
  }

  clearFailures(ip);
  redirect("/core");
}
