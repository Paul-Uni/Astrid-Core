"use client";

import { useActionState, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { changeAccount, type Change, type ChangeState } from "@/core/admin/actions";
import { CorePanel } from "@/core/ui/CorePanel";
import { BUTTON, BUTTON_DANGER, FIELD, LABEL } from "@/core/ui/form";

export type AccountRow = { id: number; name: string; role: string; twoFactor: boolean; locked: boolean; minPassword: number };

/** One open form: what to change, and for whom (null = a new account). */
type Task = { change: Change; row: AccountRow | null };

const otherRole = (row: AccountRow) => (row.role === "admin" ? "member" : "admin");

/** Title, explanation and button of each form. `row` is only null for "add". */
const TEXT: Record<Change, (row: AccountRow, self: boolean) => { title: string; about: string; button: string }> = {
  add: () => ({
    title: "Add account",
    about: "New accounts start without 2FA. They turn it on under Security after the first login.",
    button: "Add account",
  }),
  password: (r, self) => ({
    title: `New password for ${r.name}`,
    about: self
      ? "You're signed out everywhere, here too, and your apps have to be connected again."
      : `Signs ${r.name} out everywhere and disconnects their apps.`,
    button: "Set password",
  }),
  role: (r) => ({
    title: `Make ${r.name} ${otherRole(r) === "admin" ? "an admin" : "a member"}`,
    about:
      otherRole(r) === "admin"
        ? "Admins see every page and can change every account."
        : "Members only see the pages opened for them. Apps they may no longer use stop syncing.",
    button: "Change role",
  }),
  "reset-2fa": (r, self) => ({
    title: `Reset 2FA for ${r.name}`,
    about: `Turns 2FA off, e.g. after a lost phone, and signs ${self ? "you" : r.name} out everywhere. Without 2FA the password is the only lock, so it needs a new one.`,
    button: "Reset 2FA",
  }),
  lock: (r) => ({
    title: `Lock ${r.name}`,
    about: `Signs ${r.name} out everywhere, blocks new logins and stops their apps from syncing. An app that's offline finds out when it's back online.`,
    button: "Lock account",
  }),
  unlock: (r) => ({
    title: `Unlock ${r.name}`,
    about: `${r.name} can sign in again. Their apps have to be connected again.`,
    button: "Unlock account",
  }),
  delete: (r) => ({
    title: `Delete ${r.name}`,
    about: "Deletes the account and everything it stored in connected apps like Tracker. This can't be undone.",
    button: "Delete for good",
  }),
};

/**
 * The accounts table with a Manage menu per row, and one dialog for all
 * changes. base-ui handles keyboard, focus and Escape. What's hidden here is
 * only hidden: the server checks everything again (actions.ts).
 */
export function AccountList({ rows, selfId, canChange }: { rows: AccountRow[]; selfId: number; canChange: boolean }) {
  const [task, setTask] = useState<Task | null>(null);
  const [open, setOpen] = useState(false);
  // A fresh form every time, so no password or message from the last one is left
  const [round, setRound] = useState(0);
  const opener = useRef<HTMLElement | null>(null);
  const start = (change: Change, row: AccountRow | null) => {
    setTask({ change, row });
    setRound((n) => n + 1);
    setOpen(true);
  };

  return (
    <CorePanel title="All accounts">
      <div className="overflow-x-auto">
        <table className="w-full font-mono text-mono-data">
          <thead className="text-left text-ice/60">
            <tr>
              <th className="pr-6 pb-2 font-normal max-md:hidden">id</th>
              <th className="pr-6 pb-2 font-normal">name</th>
              <th className="pr-6 pb-2 font-normal max-md:hidden">role</th>
              <th className="pr-6 pb-2 font-normal max-md:hidden">2fa</th>
              <th className="pr-6 pb-2 font-normal max-md:hidden">status</th>
              {canChange && <th className="pb-2 font-normal"><span className="sr-only">actions</span></th>}
            </tr>
          </thead>
          <tbody className="text-ice">
            {rows.map((r) => (
              <tr key={r.id} data-account={r.name} className="border-t border-vex-cyan/10">
                <td className="pr-6 py-2 text-ice/70 max-md:hidden">{r.id}</td>
                <td className="pr-6 py-2 wrap-anywhere max-md:pr-3">
                  {r.name}
                  {r.id === selfId && <span className="whitespace-nowrap text-ice/50"> (you)</span>}
                  {/* Phones: the other columns as one line under the name */}
                  <span className="block text-ice/60 md:hidden">
                    {r.role}
                    <span className="block">2fa {r.twoFactor ? "on" : "off"}</span>
                    {r.locked && <span className="block text-dusk-pink">locked</span>}
                  </span>
                </td>
                <td className="pr-6 py-2 max-md:hidden">{r.role}</td>
                <td className={`pr-6 py-2 max-md:hidden ${r.twoFactor ? "" : "text-dusk-pink"}`}>{r.twoFactor ? "on" : "off"}</td>
                <td className={`pr-6 py-2 max-md:hidden ${r.locked ? "text-dusk-pink" : ""}`}>{r.locked ? "locked" : "active"}</td>
                {canChange && (
                  <td className="py-2 text-right">
                    <ManageMenu row={r} self={r.id === selfId} start={start} opener={opener} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canChange && (
        <button
          type="button"
          onClick={(e) => {
            opener.current = e.currentTarget;
            start("add", null);
          }}
          className={`${BUTTON} mt-6`}
        >
          Add account
        </button>
      )}

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-core-void/80 transition-opacity duration-[var(--dur-fade)] ease-[var(--ease-out)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
          <Dialog.Popup
            finalFocus={opener}
            className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-vex-cyan/40 bg-void p-6 transition-opacity duration-[var(--dur-fade)] ease-[var(--ease-out)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
          >
            {task && <ChangeForm key={round} task={task} self={task.row?.id === selfId} />}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </CorePanel>
  );
}

function ManageMenu({
  row,
  self,
  start,
  opener,
}: {
  row: AccountRow;
  self: boolean;
  start: (change: Change, row: AccountRow) => void;
  opener: React.RefObject<HTMLElement | null>;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const item = (change: Change, label: string, danger = false) => (
    <Menu.Item
      onClick={() => {
        opener.current = trigger.current;
        start(change, row);
      }}
      className={`flex h-10 cursor-pointer items-center px-4 text-body-m whitespace-nowrap outline-none data-[highlighted]:bg-vex-cyan/10 ${danger ? "text-dusk-pink" : "text-ice/85 data-[highlighted]:text-ice"}`}
    >
      {label}
    </Menu.Item>
  );
  return (
    <Menu.Root>
      <Menu.Trigger
        ref={trigger}
        aria-label={`Manage ${row.name}`}
        className="h-9 border border-vex-cyan/40 px-3 font-mono text-mono-label uppercase text-vex-cyan transition-colors duration-[var(--dur-hover)] hover:border-vex-cyan hover:bg-vex-cyan/10 data-[popup-open]:border-vex-cyan"
      >
        Manage
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-40">
          <Menu.Popup className="min-w-48 border border-vex-cyan/40 bg-void py-1 outline-none transition-opacity duration-[var(--dur-hover)] ease-[var(--ease-out)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
            {item("password", "New password")}
            {row.twoFactor && item("reset-2fa", "Reset 2FA")}
            {/* These could lock you out of your own account */}
            {!self && (
              <>
                {item("role", otherRole(row) === "admin" ? "Make admin" : "Make member")}
                {row.locked ? item("unlock", "Unlock") : item("lock", "Lock")}
                {item("delete", "Delete", true)}
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ChangeForm({ task, self }: { task: Task; self: boolean }) {
  const { change, row } = task;
  const [state, action, pending] = useActionState<ChangeState, FormData>(changeAccount, {});
  // Kept in state, or React empties the fields after a wrong code
  const [name, setName] = useState("");
  const [role, setRole] = useState("member");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const text = TEXT[change](row!, self);
  const needsPassword = change === "add" || change === "password" || change === "reset-2fa";
  const min = change === "password" ? row!.minPassword : 16;

  if (state.done)
    return (
      <div className="flex flex-col gap-4">
        <Dialog.Title className="font-pixel text-pixel-title text-ice">Done</Dialog.Title>
        <p role="status" className="text-body-m text-ice/85">{state.done}</p>
        {state.password && <NewPassword value={state.password} />}
        <Dialog.Close className={`${BUTTON} self-start`}>Close</Dialog.Close>
      </div>
    );

  return (
    <form action={action} className="flex flex-col gap-4">
      <Dialog.Title className="font-pixel text-pixel-title text-ice">{text.title}</Dialog.Title>
      <Dialog.Description className="text-body-m text-ice/85">{text.about}</Dialog.Description>
      <input type="hidden" name="change" value={change} />
      {row && <input type="hidden" name="id" value={row.id} />}

      {change === "add" && (
        <>
          <Field id="acc-name" label="Name">
            <input id="acc-name" name="name" required minLength={2} maxLength={32} autoComplete="off" autoCapitalize="none" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
          </Field>
          <fieldset className="flex gap-6">
            <legend className={`${LABEL} mb-2`}>Role</legend>
            {["member", "admin"].map((r) => (
              <label key={r} className="flex cursor-pointer items-center gap-2 text-body-m text-ice">
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="size-4 accent-vex-cyan" />
                {r}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {change === "role" && <input type="hidden" name="role" value={otherRole(row!)} />}

      {needsPassword && (
        <Field id="acc-password" label="New password" hint={`At least ${min} characters.${self ? "" : " Leave it empty to generate one."}`}>
          {/* Readable on purpose: you have to pass it on, and see typos */}
          <input id="acc-password" name="password" type="text" required={self} minLength={min} maxLength={128} autoComplete="off" autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
        </Field>
      )}
      {change === "delete" && (
        <Field id="acc-confirm" label={`Type ${row!.name} to confirm`} keepCase>
          <input id="acc-confirm" name="confirm" required autoComplete="off" autoCapitalize="none" spellCheck={false} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={FIELD} />
        </Field>
      )}
      <Field id="acc-code" label="Your 2FA code" hint="From your own authenticator app.">
        <input id="acc-code" name="code" required inputMode="numeric" autoComplete="one-time-code" className={FIELD} />
      </Field>

      {state.error && <p role="alert" className="text-body-m text-dusk-pink">{state.error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={change === "delete" ? BUTTON_DANGER : BUTTON}>
          {pending ? "Working…" : text.button}
        </button>
        <Dialog.Close className="h-11 px-3 font-mono text-mono-label uppercase text-ice/70 transition-colors duration-[var(--dur-hover)] hover:text-ice">
          Cancel
        </Dialog.Close>
      </div>
    </form>
  );
}

function Field({ id, label, hint, keepCase, children }: { id: string; label: string; hint?: string; keepCase?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={keepCase ? "font-mono text-mono-label text-ice/70" : LABEL}>{label}</label>
      {children}
      {hint && <p className="font-mono text-mono-data text-ice/60">{hint}</p>}
    </div>
  );
}

/** A generated password: shown once, gone when the dialog closes. */
function NewPassword({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-m text-ice/85">Generated password. It&apos;s shown only now, so save it before you close this.</p>
      <code data-password className="border border-vex-cyan/40 bg-core-void px-4 py-3 font-mono text-body-m break-all text-ice select-all">{value}</code>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
        className={`${BUTTON} self-start`}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
