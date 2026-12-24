"use client";

import { useActionState, useEffect } from "react";
import { ButtonCore } from "@/orbit/ui/ButtonCore";
import { submitCode, submitPassword, type LoginState } from "./actions";

const FIELD =
  "w-full border border-vex-cyan/60 bg-void/55 px-4 py-3.5 font-mono text-body-m text-ice backdrop-blur-sm outline-none transition-colors duration-[var(--dur-hover)] placeholder:text-ice/75 focus:border-vex-cyan";

/**
 * Boxed field with the boxed arrow button beneath (References/"lock screen exlpl").
 * Step 1 asks for the password; if 2FA is on, the same box then asks for the
 * authenticator code. Both steps run as server actions (./actions.ts).
 * `next` is the page to open afterwards; the server checks it again.
 */
export function LoginForm({ next }: { next: string }) {
  const [pwState, pwAction, pwPending] = useActionState<LoginState, FormData>(submitPassword, {
    step: "password",
  });
  const [codeState, codeAction, codePending] = useActionState<LoginState, FormData>(submitCode, {
    step: "code",
  });

  const to = pwState.step === "done" ? pwState.to : codeState.step === "done" ? codeState.to : null;
  useEffect(() => {
    if (to) window.location.replace(to);
  }, [to]);

  const onCode = pwState.step === "code";
  const error = onCode ? codeState.error : pwState.error;
  const pending = (onCode ? codePending : pwPending) || to !== null;

  return (
    <form
      data-calm
      action={onCode ? codeAction : pwAction}
      className="flex w-full max-w-[22rem] flex-col items-center gap-4"
    >
      <input type="hidden" name="next" value={next} />
      {onCode ? (
        <>
          <label htmlFor="code" className="sr-only">
            Authenticator code
          </label>
          <input
            key="code"
            id="code"
            name="code"
            autoComplete="one-time-code"
            placeholder="Enter Code"
            autoFocus
            required
            aria-describedby={error ? "login-error" : undefined}
            className={FIELD}
          />
          <label className="flex cursor-pointer items-center gap-2.5 self-start font-mono text-mono-data text-ice/80">
            {/* Real checkbox stays in the DOM (keyboard + screen readers), visually replaced by the box. */}
            <input type="checkbox" name="trust" defaultChecked className="peer sr-only" />
            <span
              aria-hidden
              className="grid size-4 place-items-center border border-magenta-core/70 bg-void/55 text-magenta-core transition-colors duration-[var(--dur-hover)] peer-checked:border-magenta-core peer-checked:[&>svg]:opacity-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ice"
            >
              <svg viewBox="0 0 10 10" className="size-2.5 opacity-0 transition-opacity duration-[var(--dur-hover)]">
                <path d="M1 1 L9 9 M9 1 L1 9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" />
              </svg>
            </span>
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
