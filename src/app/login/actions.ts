"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/core/server/auth";
import { clientIp } from "@/core/server/session";
import { clearFailures, recordFailure, retryAfter } from "@/core/server/rateLimit";
import { findUserIdByPassword } from "@/core/server/users";

export type LoginState =
  | { step: "password"; error?: string }
  | { step: "code"; error?: string };

const DENIED = "Access denied.";

function lockedOut(seconds: number) {
  return `Too many attempts. Try again in ${Math.ceil(seconds / 60)} min.`;
}

/**
 * Step 1: password. The password alone decides which user you are
 * (src/core/server/users.ts), so the form stays a single field and the page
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

/** Step 2: the 6-digit code from the authenticator app. */
export async function submitCode(_: LoginState, form: FormData): Promise<LoginState> {
  const ip = await clientIp();
  const wait = retryAfter(ip);
  if (wait) return { step: "code", error: lockedOut(wait) };

  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { step: "code", error: "Enter the 6-digit code." };

  try {
    // "Trust this device": Better Auth sets a signed cookie, and for 30 days
    // the password alone is enough on this browser.
    const trustDevice = form.get("trust") === "on";
    await auth.api.verifyTOTP({ body: { code, trustDevice }, headers: await headers() });
  } catch {
    recordFailure(ip);
    return { step: "code", error: DENIED };
  }

  clearFailures(ip);
  redirect("/core");
}
