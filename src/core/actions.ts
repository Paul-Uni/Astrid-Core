"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { auth } from "@/core/server/auth";
import { audit } from "@/core/server/audit";
import { getSession, requireSession } from "@/core/server/session";

/**
 * Activity ping from IdleGuard: reading the session in a server action may
 * refresh it (and its cookie), which pushes the idle timeout forward.
 * Returns false once the session is gone.
 */
export async function keepAlive() {
  const session = await auth.api.getSession({ headers: await headers() });
  return Boolean(session && !session.user.lockedAt);
}

export async function signOut() {
  const session = await getSession();
  if (session) await audit("logout", session.user.id);
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export type TwoFactorState =
  | { step: "start"; error?: string }
  | { step: "scan"; qrSvg: string; secretUri: string; backupCodes: string[]; error?: string };

/** One action for both setup steps; which one runs depends on the previous state. */
export async function twoFactorSetup(prev: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const { user } = await requireSession();
  return prev.step === "scan" ? confirmTwoFactor(prev, form) : startTwoFactor(form, user.name);
}

/**
 * Step 1: confirm the password, get the TOTP secret.
 * The secret is stored but not active until a code from the app is verified (step 2).
 */
async function startTwoFactor(form: FormData, name: string): Promise<TwoFactorState> {
  const password = String(form.get("password") ?? "");
  try {
    const res = await auth.api.enableTwoFactor({ body: { password }, headers: await headers() });
    if (res.method !== "totp") throw new Error("expected TOTP");
    const { backupCodes } = res;
    // Show "Astrid-Core: <name>" in the authenticator app instead of the internal email.
    // The label is only a display name; the code depends on the secret alone.
    const uri = new URL(res.totpURI);
    const totpURI = `otpauth://totp/${encodeURIComponent(`Astrid-Core:${name}`)}${uri.search}`;
    const qrSvg = await QRCode.toString(totpURI, { type: "svg", margin: 1, color: { dark: "#070a1f", light: "#b8f4ff" } });
    return { step: "scan", qrSvg, secretUri: totpURI, backupCodes };
  } catch {
    return { step: "start", error: "Wrong password." };
  }
}

/** Step 2: a valid code from the app switches 2FA on. */
async function confirmTwoFactor(
  prev: Extract<TwoFactorState, { step: "scan" }>,
  form: FormData,
): Promise<TwoFactorState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  try {
    // Better Auth swaps the session for a fresh one here (new cookie).
    const res = await auth.api.verifyTOTP({ body: { code }, headers: await headers() });
    await audit("2fa_on", res.user.id);
  } catch {
    return { ...prev, error: "That code didn't match. Check the time on your phone and try again." };
  }
  // Reload the page with the new session; it then shows 2FA as on.
  redirect("/core/security");
}
