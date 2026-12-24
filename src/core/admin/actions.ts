"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Role } from "@/core/modules";
import {
  AccountError,
  accountById,
  addAccount,
  deleteAccount,
  generatePassword,
  lockAccount,
  resetTwoFactor,
  setPassword,
  setRole,
  unlockAccount,
} from "@/core/server/accounts";
import { adminLog } from "@/core/server/audit";
import { requireAccess } from "@/core/server/session";
import { checkCode } from "@/core/server/stepUp";

/** `password`: only a generated one, shown once and stored nowhere. */
export type ChangeState = { error?: string; done?: string; password?: string };

export type Change = "add" | "password" | "role" | "reset-2fa" | "lock" | "unlock" | "delete";

/**
 * Every change on the Accounts page. One action, so nothing can miss a check:
 * signed in and admin (anyone else gets the 404 of a page that doesn't exist),
 * then a fresh 2FA code, then the rules in accounts.ts. The form's content comes
 * from the browser, so nothing in it is trusted, also not which buttons it had.
 */
export async function changeAccount(_: ChangeState, form: FormData): Promise<ChangeState> {
  const { user: admin } = await requireAccess("/core/admin");
  const refused = await checkCode(admin, form.get("code"));
  if (refused) return { error: refused };

  const change = String(form.get("change")) as Change;
  const id = Number(form.get("id"));
  const self = change !== "add" && id === Number(admin.id);
  let state: ChangeState;
  try {
    state = await run(change, id, self, form, await adminLog(admin.id));
  } catch (err) {
    if (err instanceof AccountError) return { error: err.message };
    console.error("account change failed:", err);
    return { error: "Something went wrong. Look at the list to see whether it was changed." };
  }
  // Your own password or 2FA: this session is gone too
  if (self) redirect("/login");
  revalidatePath("/core/admin");
  return state;
}

async function run(change: Change, id: number, self: boolean, form: FormData, log: Awaited<ReturnType<typeof adminLog>>): Promise<ChangeState> {
  // Empty = generate one. Not for yourself: you'd be signed out before you could read it
  const typed = String(form.get("password") ?? "");
  if (self && !typed && (change === "password" || change === "reset-2fa")) {
    throw new AccountError("Type a password for your own account: you're signed out right after.");
  }
  const password = typed || generatePassword();
  const shown = typed ? undefined : password;

  switch (change) {
    case "add": {
      const role = String(form.get("role")) as Role;
      const { name } = await addAccount({ name: String(form.get("name") ?? "").trim(), role, password }, log);
      return { done: `${name} was added as ${role}.`, password: shown };
    }
    case "password": {
      const { name } = await setPassword(id, password, log);
      return { done: `${name} has a new password and was signed out everywhere.`, password: shown };
    }
    case "reset-2fa": {
      const { name } = await resetTwoFactor(id, password, log);
      return { done: `2FA is off for ${name}, who was signed out everywhere and has a new password.`, password: shown };
    }
  }

  // The rest could lock you out of your own account, so someone else (or the terminal) has to do it
  if (self) throw new AccountError("Not on your own account. Another admin or the core: commands can do this.");
  switch (change) {
    case "role": {
      const role = String(form.get("role")) as Role;
      return { done: `${setRole(id, role, log).name} is now ${role}.` };
    }
    case "lock":
      return { done: `${lockAccount(id, log).name} is locked and signed out everywhere.` };
    case "unlock":
      return { done: `${unlockAccount(id, log).name} can sign in again. Apps have to be connected again.` };
    case "delete": {
      const name = accountById(id)?.name;
      if (name && String(form.get("confirm") ?? "").trim() !== name) throw new AccountError(`Type ${name} to confirm.`);
      const { account, apps } = await deleteAccount(id, log);
      return { done: `${account.name} was deleted${apps.length ? `, with all data in ${apps.join(", ")}` : ""}.` };
    }
    default:
      throw new AccountError("Unknown change.");
  }
}
