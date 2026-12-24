import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/core/server/session";
import { LoginStageLoader } from "@/orbit/scene/StageLoader";
import { safeNext } from "@/core/login/next";
import { LoginForm } from "@/core/login/LoginForm";

export const metadata: Metadata = {
  title: "Enter Core — Astrid-Core",
  robots: { index: false, follow: false },
};

/**
 * Gate to the private area (PRODUCT.md, principle 3): password, then the
 * authenticator code once 2FA is on. Already signed in → straight to /core, or
 * to the page in ?next= that sent you here.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  return (
    <>
      <div aria-hidden className="fixed inset-0 -z-10 sky-gradient" />
      <LoginStageLoader />
      <header className="fixed inset-x-0 top-0 z-40 px-14 pt-6 max-md:px-5 max-md:pt-4">
        <Link
          data-calm
          href="/"
          className="inline-flex h-11 items-center gap-2 font-pixel text-pixel-label text-ice transition-colors duration-[var(--dur-hover)] hover:text-vex-cyan"
        >
          <span aria-hidden>←</span>
          Go Back
        </Link>
      </header>
      <main className="flex min-h-dvh items-center justify-center px-5">
        <LoginForm next={next} />
      </main>
    </>
  );
}
