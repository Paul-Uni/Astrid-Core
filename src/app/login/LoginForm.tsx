"use client";

import { useActionState } from "react";
import { ButtonCore } from "@/ui/ButtonCore";
import { submitCode, submitPassword, type LoginState } from "./actions";

const FIELD =
  "w-full border border-vex-cyan/60 bg-void/55 px-4 py-3.5 font-mono text-body-m text-ice backdrop-blur-sm outline-none transition-colors duration-[var(--dur-hover)] placeholder:text-ice/75 focus:border-vex-cyan";

/**
 * Boxed field with the boxed arrow button beneath (References/"lock screen exlpl").
 * Step 1 asks for the password; if 2FA is on, the same box then asks for the
 * authenticator code. Both steps run as server actions (./actions.ts).
 */
export function LoginForm() {
  const [pwState, pwAction, pwPending] = useActionState<LoginState, FormData>(submitPassword, {
    step: "password",
  });
  const [codeState, codeAction, codePending] = useActionState<LoginState, FormData>(submitCode, {
    step: "code",
  });

  const onCode = pwState.step === "code";
  const error = onCode ? codeState.error : pwState.error;
  const pending = onCode ? codePending : pwPending;

  return (
    <form
      data-calm
      action={onCode ? codeAction : pwAction}
      className="flex w-full max-w-[22rem] flex-col items-center gap-4"
    >
      {onCode ? (
        <>
          <label htmlFor="code" className="sr-only">
            Authenticator code
          </label>
          <input
            key="code"
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            placeholder="Enter Code"
            autoFocus
            required
            aria-describedby={error ? "login-error" : undefined}
            className={FIELD}
          />
          <label className="flex items-center gap-2.5 self-start font-mono text-mono-data text-ice/80">
            <input
              type="checkbox"
              name="trust"
              defaultChecked
              className="size-4 appearance-none border border-vex-cyan/60 bg-void/55 checked:bg-vex-cyan/80 focus-visible:outline-2 focus-visible:outline-offset-2"
            />
            trust this device for 30 days
          </label>
        </>
      ) : (
        <>
          <label htmlFor="password" className="sr-only">
            Password
          </label>
          <input
            key="password"
            id="password"
            name="password"
            type="password"
            placeholder="Enter Password"
            autoComplete="current-password"
            required
            aria-describedby={error ? "login-error" : undefined}
            className={FIELD}
          />
        </>
      )}
      <p id="login-error" role="alert" className="min-h-[1.4em] font-mono text-mono-data text-dusk-pink">
        {error}
      </p>
      <ButtonCore
        type="submit"
        variant="outline"
        aria-label="Enter"
        disabled={pending}
        className="justify-center"
      >
        <span aria-hidden>→</span>
      </ButtonCore>
    </form>
  );
}
