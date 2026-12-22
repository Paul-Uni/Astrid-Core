import { headers } from "next/headers";
import { INTRO_SRC } from "./script.generated";

/**
 * The intro's canvas and script (intro/main.ts). Loads next to the stylesheet, before any other
 * script, so the beam starts with the first paint. Hidden until its first frame; without WebGL 2 the
 * CSS sky behind it stays.
 */
export async function IntroCanvas() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      {/* The script sizes and shows the canvas before React takes over, so its attributes differ by then. */}
      <canvas data-intro aria-hidden className="pointer-events-none invisible fixed inset-0 -z-10 size-full" suppressHydrationWarning />
      <script async nonce={nonce} src={INTRO_SRC} fetchPriority="high" />
    </>
  );
}
