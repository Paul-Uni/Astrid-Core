import { auth, db } from "./auth";

/**
 * Password-only login: the password itself decides which user you are.
 *
 * Every user still has their own salted scrypt hash. To find who a password
 * belongs to, we check it against *every* user's hash. That's a few ms per
 * user (fine for a handful of accounts) and it means passwords must be unique,
 * which `npm run core:add` and `core:password` enforce.
 *
 * Better Auth itself still works with emails, so each user gets an internal
 * address `<name>@users.astridcore.internal` that is never shown anywhere.
 */
export const MIN_PASSWORD = 16;
/** With 2FA on, the code from the phone is a second lock, so the password may be shorter. */
export const MIN_PASSWORD_2FA = 8;

/**
 * How long this user's new password has to be. Only 2FA that really asks for a
 * code counts: switched on, and with a confirmed authenticator behind it.
 * Whoever turns 2FA off has to set a password with MIN_PASSWORD again
 * (core:reset-2fa does): a hash doesn't show how long the old one was.
 */
export function minPasswordFor(userId: string | number) {
  const on = db
    .prepare(
      `SELECT 1 FROM "user" u JOIN "twoFactor" t ON t."userId" = u.id
       WHERE u.id = ? AND u."twoFactorEnabled" = 1 AND coalesce(t.verified, 1) = 1`,
    )
    .get(Number(userId));
  return on ? MIN_PASSWORD_2FA : MIN_PASSWORD;
}

export function internalEmail(name: string) {
  return `${name.toLowerCase()}@users.astridcore.internal`;
}

type CredentialAccount = { userId: string; password: string | null };

/** User id whose password matches, or null. Checks all hashes (no early exit). */
export async function findUserIdByPassword(password: string, exceptUserId?: string | number) {
  const ctx = await auth.$context;
  const accounts = await ctx.adapter.findMany<CredentialAccount>({
    model: "account",
    where: [{ field: "providerId", value: "credential" }],
  });
  const results = await Promise.all(
    accounts.map(async (a) =>
      a.password && String(a.userId) !== String(exceptUserId) && (await ctx.password.verify({ password, hash: a.password }))
        ? a.userId
        : null,
    ),
  );
  return results.find((id) => id !== null) ?? null;
}
