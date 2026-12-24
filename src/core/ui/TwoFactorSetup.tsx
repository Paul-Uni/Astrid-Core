"use client";

import { useActionState } from "react";
import { twoFactorSetup, type TwoFactorState } from "@/core/actions";
import { BUTTON, FIELD } from "@/core/ui/form";

/**
 * Saves the backup codes as a Markdown file. Built in the browser (Blob), so the
 * codes never travel to the server a second time.
 */
function downloadCodes(codes: string[]) {
  const date = new Date().toISOString().slice(0, 10);
  const md = [
    "# Astrid-Core backup codes",
    "",
    `Created ${date}. Each code works once, instead of the authenticator code.`,
    "Keep this file somewhere safe (password manager), not next to your password.",
    "",
    ...codes.map((c) => `- [ ] \`${c}\``),
    "",
  ].join("\n");
  const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `astrid-core-backup-codes-${date}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Two steps: password → scan the QR code and confirm with one code. */
export function TwoFactorSetup() {
  const [state, action, pending] = useActionState<TwoFactorState, FormData>(twoFactorSetup, {
    step: "start",
  });

  if (state.step === "scan") {
    const scan = state;
    return (
      <div className="flex flex-col gap-5">
        <p className="text-body-m text-ice/85">
          Scan this with an authenticator app (e.g. Aegis, 2FAS, Google Authenticator), then enter the
          6-digit code it shows.
        </p>
        <div
          className="size-48 [&>svg]:size-full"
          role="img"
          aria-label="QR code for the authenticator app"
          dangerouslySetInnerHTML={{ __html: scan.qrSvg }}
        />
        <details className="font-mono text-mono-data text-ice/70">
          <summary className="cursor-pointer">Can&apos;t scan? Show the setup key</summary>
          <p className="mt-2 break-all">{scan.secretUri}</p>
        </details>
        <div>
          <p className="mb-2 text-body-m text-ice/85">
            Backup codes: each works once if you lose your phone. Store them in your password manager.
          </p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-mono-data text-ice">
            {scan.backupCodes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <button type="button" onClick={() => downloadCodes(scan.backupCodes)} className={`${BUTTON} mt-3`}>
            Download as .md
          </button>
        </div>
        <form action={action} className="flex flex-col gap-3">
          <label htmlFor="code" className="font-mono text-mono-label uppercase text-ice/70">
            Code from the app
          </label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required className={FIELD} />
          {scan.error && <p role="alert" className="font-mono text-mono-data text-dusk-pink">{scan.error}</p>}
          <button type="submit" disabled={pending} className={`${BUTTON} self-start`}>
            Turn on 2FA
          </button>
        </form>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-body-m text-ice/85">Off. Confirm your password to set it up.</p>
      <label htmlFor="pw" className="sr-only">
        Password
      </label>
      <input id="pw" name="password" type="password" autoComplete="current-password" required placeholder="Password" className={FIELD} />
      {state.error && (
        <p role="alert" className="font-mono text-mono-data text-dusk-pink">{state.error}</p>
      )}
      <button type="submit" disabled={pending} className={`${BUTTON} self-start`}>
        Continue
      </button>
    </form>
  );
}
