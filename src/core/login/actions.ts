"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, isLocked } from "@/core/server/auth";
import { audit } from "@/core/server/audit";
import { clientIp } from "@/core/server/session";
import { clearFailures, recordFailure, retryAfter } from "@/core/server/rateLimit";
import { findUserIdByPassword } from "@/core/server/users";
import { safeNext } from "./next";

export type LoginState =
  | { step: "password"; error?: string }
  | { step: "code"; error?: string }
  | { step: "done"; to: string; error?: never };

const DENIED = "Access denied.";

function lockedOut(seconds: number) {
  return `Too many attempts. Try again in ${Math.ceil(seconds / 60)} min.`;
}

/**
 * Signed in: on to the page that asked for the login, or /core.
 * The form sends the address along, so it's checked here again.
 *
 * Why not redirect() for every address? After a server action, Next fetches the
 * new page from itself first. An app's page (/core/tracker/app/…) only exists
 * behind Caddy, so Next would show its own 404. The form opens it as a normal
 * page load instead.
 */
function enter(form: FormData): LoginState {
  const to = safeNext(form.get("next"));
  if (to === "/core") redirect(to);
  return { step: "done", to };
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
  if (wait) {
    await audit("locked_out", null, "password");
    return { step: "password", error: lockedOut(wait) };
  }

  const password = String(form.get("password") ?? "");
  const userId = password ? await findUserIdByPassword(password) : null;
  const ctx = await auth.$context;
  const user = userId ? await ctx.internalAdapter.findUserById(userId) : null;

  let result: Awaited<ReturnType<typeof auth.api.signInEmail>> | null = null;
  const locked = Boolean(user && isLocked(user.id));
  if (user && !locked) {
    try {
      result = await auth.api.signInEmail({ body: { email: user.email, password }, headers: await headers() });
    } catch {
      result = null;
    }
  }
  if (!result) {
    // Same answer for every failure: wrong password, locked account, anything.
    recordFailure(ip);
    await audit("password_fail", locked ? user!.id : null, locked ? "account locked" : null);
    return { step: "password", error: DENIED };
  }

  clearFailures(ip);
  if ("twoFactorRedirect" in result && result.twoFactorRedirect) {
    await audit("password_ok", user!.id);
    return { step: "code" };
  }
  // Signed in with the password alone: 2FA is off, or this device is trusted.
  const has2fa = Boolean((user as { twoFactorEnabled?: boolean }).twoFactorEnabled);
  await audit("login", user!.id, has2fa ? "trusted device" : "password only");
  return enter(form);
}

/**
 * Step 2: the 6-digit code from the authenticator app, or one of the backup
 * codes (format xxxxx-xxxxx) if the phone is gone. A backup code works once.
 */
export async function submitCode(_: LoginState, form: FormData): Promise<LoginState> {
  const ip = await clientIp();
  const wait = retryAfter(ip);
  if (wait) {
    await audit("locked_out", null, "code");
    return { step: "code", error: lockedOut(wait) };
  }

  const code = String(form.get("code") ?? "").trim();
  const totp = code.replace(/\s/g, "");
  const isTotp = /^\d{6}$/.test(totp);
  const isBackup = /^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/.test(code);
  if (!isTotp && !isBackup) return { step: "code", error: "Enter the 6-digit code or a backup code." };

  // "Trust this device": Better Auth sets a signed cookie, and for 30 days
  // the password alone is enough on this browser.
  const trustDevice = form.get("trust") === "on";
  let userId: string;
  try {
    const res = isTotp
      ? await auth.api.verifyTOTP({ body: { code: totp, trustDevice }, headers: await headers() })
      : await auth.api.verifyBackupCode({ body: { code, trustDevice }, headers: await headers() });
    userId = res.user.id;
  } catch {
    recordFailure(ip);
    await audit("code_fail", null, isTotp ? "totp" : "backup");
    return { step: "code", error: DENIED };
  }

  clearFailures(ip);
  await audit("login", userId, `${isTotp ? "totp" : "backup code"}${trustDevice ? ", device trusted" : ""}`);
  return enter(form);
}
