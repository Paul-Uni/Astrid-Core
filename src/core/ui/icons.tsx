/**
 * /core sidebar icons. Paths from Paul's SVGs in public/materials/design-kit/icons (Google
 * Material Symbols, 24px grid), drawn with currentColor so hover, current-page
 * glow and color changes apply to them like to text.
 *
 * Adding one: open the SVG, copy the d="..." of its <path> (a 24 × 24 viewBox,
 * like every Material Symbol), add it below under a short name. That name is
 * then usable as `icon` in src/core/modules.ts.
 */
const PATHS = {
  menu: "M3,18V16H21v2H3Zm0-5V11H21v2H3ZM3,8V6H21V8H3Z",
  widgets: "M16.65,13L11,7.35L16.65,1.7L22.3,7.35L16.65,13ZM3,11V3h8v8H3ZM13,21V13h8v8H13ZM3,21V13h8v8H3ZM5,9H9V5H5V9Zm11.68,1.2L19.5,7.38L16.68,4.55L13.85,7.38l2.82,2.82ZM15,19h4V15H15v4ZM5,19H9V15H5v4ZM9,9Zm4.85-1.63ZM9,15Zm6,0Z",
  settings:
    "M9.25,22l-0.4-3.2q-0.32-0.13-0.61-0.3T7.68,18.13L4.7,19.38L1.95,14.63l2.58-1.95Q4.5,12.5 4.5,12.34q0-0.16 0-0.34t0-0.34t0.03-0.34L1.95,9.38L4.7,4.63L7.68,5.88Q7.95,5.68 8.25,5.5t0.6-0.3L9.25,2h5.5l0.4,3.2q0.33,0.13 0.61,0.3t0.56,0.38L19.3,4.63l2.75,4.75l-2.57,1.95q0.02,0.18 0.02,0.34t0,0.34t0,0.34t-0.05,0.34l2.57,1.95l-2.75,4.75l-2.95-1.25q-0.27,0.2-0.57,0.38t-0.6,0.3L14.75,22H9.25ZM11,20h1.98l0.35-2.65q0.78-0.2 1.44-0.59t1.21-0.94l2.47,1.03l0.98-1.7l-2.15-1.63q0.13-0.35 0.17-0.74T17.5,12t-0.05-0.79q-0.05-0.39-0.17-0.74l2.15-1.63l-0.98-1.7L15.98,8.2q-0.55-0.57-1.21-0.96T13.33,6.65L13,4H11.03L10.68,6.65Q9.9,6.85 9.24,7.24T8.03,8.17L5.55,7.15L4.58,8.85l2.15,1.6Q6.6,10.83 6.55,11.2T6.5,12q0,0.4 0.05,0.77t0.17,0.75L4.58,15.15l0.98,1.7L8.03,15.8q0.55,0.58 1.21,0.96t1.44,0.59L11,20Zm1.05-4.5q1.45,0 2.47-1.03T15.55,12T14.53,9.52T12.05,8.5q-1.47,0-2.49,1.02T8.55,12t1.01,2.47t2.49,1.03ZM12,12Z",
  home: "M6,19H9V13h6v6h3V10L12,5.5L6,10v9ZM4,21V9l8-6l8,6V21H13V15H11v6H4Zm8-8.75Z",
  // Tracker: Material "payments" (Paul's SVG, 2026-12-11).
  payments:
    "M14,13q-1.25,0-2.13-0.88T11,10t0.88-2.13T14,7t2.13,0.88T17,10t-0.88,2.13T14,13ZM7,16q-0.82,0-1.41-0.59T5,14V6Q5,5.18 5.59,4.59T7,4H21q0.83,0 1.41,0.59Q23,5.18 23,6v8q0,0.82-0.59,1.41T21,16H7Zm2-2H19q0-0.83 0.59-1.41T21,12V8q-0.82,0-1.41-0.59T19,6H9Q9,6.82 8.41,7.41Q7.83,8 7,8v4q0.83,0 1.41,0.59Q9,13.18 9,14Zm11,6H3q-0.82,0-1.41-0.59T1,18V7H3V18H20v2ZM7,14V6v8Z",
  // Astrid: the dark outline and the eye of the pixel logo (public/logo/astrid-blue.svg),
  // one pixel = one unit, centered in the 24 grid. Drawn with crisp edges (PIXEL below).
  astrid:
    "M10,2h4v1h-4zM9,3h6v1h-6zM8,4h8v1h-8zM7,5h3v1h-3zM14,5h3v1h-3zM6,6h3v1h-3zM15,6h3v1h-3zM6,7h2v1h-2zM16,7h2v1h-2zM6,8h2v1h-2zM16,8h2v1h-2zM5,9h3v1h-3zM16,9h3v1h-3zM4,10h3v1h-3zM17,10h3v1h-3zM4,11h2v1h-2zM11,11h2v1h-2zM18,11h2v1h-2zM4,12h2v1h-2zM11,12h2v1h-2zM18,12h2v1h-2zM3,13h3v1h-3zM18,13h3v1h-3zM2,14h3v1h-3zM9,14h6v1h-6zM19,14h3v1h-3zM2,15h3v1h-3zM8,15h8v1h-8zM19,15h3v1h-3zM2,16h3v1h-3zM8,16h3v1h-3zM13,16h3v1h-3zM19,16h3v1h-3zM2,17h3v1h-3zM8,17h2v1h-2zM14,17h2v1h-2zM19,17h3v1h-3zM3,18h3v1h-3zM8,18h2v1h-2zM14,18h2v1h-2zM18,18h3v1h-3zM4,19h6v1h-6zM14,19h6v1h-6zM5,20h5v1h-5zM14,20h5v1h-5zM6,21h3v1h-3zM15,21h3v1h-3z",
  // Admin: Material "person", outlined.
  person:
    "M12,5.9c1.16,0 2.1,0.94 2.1,2.1s-0.94,2.1-2.1,2.1S9.9,9.16 9.9,8S10.84,5.9 12,5.9M12,14.9c2.97,0 6.1,1.46 6.1,2.1v1.1H5.9V17C5.9,16.36 9.03,14.9 12,14.9M12,4C9.79,4 8,5.79 8,8s1.79,4 4,4s4-1.79 4-4S14.21,4 12,4ZM12,13c-2.67,0-8,1.34-8,4v3h16v-3C20,14.34 14.67,13 12,13Z",
  logout: "M5,21q-0.83,0-1.41-0.59T3,19V5Q3,4.17 3.59,3.59T5,3h7V5H5V19h7v2H5Zm11-4l-1.38-1.45L17.18,13H9V11h8.18L14.63,8.45L16,7l5,5l-5,5Z",
} as const;

export type IconName = keyof typeof PATHS;

/** Pixel-art icons: no anti-aliasing, so the pixels stay square like the logo. */
const PIXEL: ReadonlySet<IconName> = new Set(["astrid"]);

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="currentColor"
      shapeRendering={PIXEL.has(name) ? "crispEdges" : undefined}
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
