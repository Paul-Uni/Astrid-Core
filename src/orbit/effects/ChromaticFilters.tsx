import { SPLITS } from "./glitch";

/**
 * RGB-split filters for the panel power-on glitch (globals.css
 * "crt-content"), after codepen.io/fand/pen/EgGwjg: each filter splits the
 * image into its red channel and its green/blue channels, shifts them in
 * opposite directions and screens them back together. At zero shift that
 * is the original image, so only the fringes show. One filter per split
 * (glitch.ts); the animation steps through them. Pure channel math, no colors.
 */
export function ChromaticFilters() {
  return (
    <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
      {Object.entries(SPLITS).map(([id, { r, c }]) => (
        <filter key={id} id={id} x="-2%" y="0" width="104%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx={r} dy="0" result="redShift" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx={c} dy="0" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
        </filter>
      ))}
    </svg>
  );
}
