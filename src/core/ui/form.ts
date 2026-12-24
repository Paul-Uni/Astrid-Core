/** Shared looks of the /core forms (docs/DESIGN.md, "Core shell"). */
export const FIELD =
  "w-full max-w-[22rem] border border-vex-cyan/60 bg-void/55 px-4 py-3 font-mono text-body-m text-ice outline-none transition-colors duration-[var(--dur-hover)] placeholder:text-ice/60 focus:border-vex-cyan";
const BUTTON_BASE =
  "h-11 border px-5 font-mono text-mono-label uppercase transition-colors duration-[var(--dur-hover)] disabled:opacity-50";
export const BUTTON = `${BUTTON_BASE} border-vex-cyan/60 text-vex-cyan hover:border-vex-cyan hover:bg-vex-cyan/10`;
/** For what can't be undone. */
export const BUTTON_DANGER = `${BUTTON_BASE} border-dusk-pink/60 text-dusk-pink hover:border-dusk-pink hover:bg-dusk-pink/10`;
export const LABEL = "font-mono text-mono-label uppercase text-ice/70";
