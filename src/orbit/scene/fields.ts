import { CORE_Y, STREAM, toWorldY } from "./streamSpec";
import { createBeamMaterial } from "./materials";
import type { Palette } from "./palette";
import { pulseUniforms } from "./corePulse";
import { range, seededRandom } from "./random";

/** What the full scene and the intro both place, from the same seeds: cubes, dust and the beam. */

export type Cube = { origin: [number, number, number]; seed: [number, number, number, number]; orbit: number };
/** Where cubes spawn, world units: radius from the axis and starting height. */
export type CubeField = { rMin: number; rMax: number; yMin: number; yMax: number };

/** Around the beam, from the emitter up to the light. */
export const STREAM_FIELD: CubeField = { rMin: 0.7, rMax: 4.6, yMin: toWorldY(STREAM.emitter.cy), yMax: 0.5 };
/** Fewer cubes on phones: smaller screen, weaker GPU. */
export const CUBE_COUNT = { desktop: 170, mobile: 90 } as const;

/**
 * Small cubes in front of and behind the stream (DESIGN.md "Fragments"):
 * drift up ~4–10 px/s and a little outward, tumble one turn per 20–40 s,
 * orbit the beam counter-clockwise (one turn per 60–120 s), fade near the
 * end of each life and respawn near the beam.
 */
export function makeCubes(count: number, field: CubeField): Cube[] {
  const rng = seededRandom(4600);
  return Array.from({ length: count }, () => ({
    origin: [range(rng, field.rMin, field.rMax), range(rng, 0, Math.PI * 2), range(rng, field.yMin, field.yMax)],
    seed: [range(rng, 4, 10), (Math.PI * 2) / range(rng, 20, 40), rng(), range(rng, 9, 17)],
    orbit: (Math.PI * 2) / range(rng, 60, 120),
  }));
}

/** Dust specks: per speck a seed (x, y, phase, glint 0/1) and its layer. */
export function makeDust(mobile: boolean) {
  const { count, layers, glint } = STREAM.dust;
  const rng = seededRandom(4242);
  const seed: number[] = [];
  const layer: number[] = [];
  for (let i = 0; i < (mobile ? count.mobile : count.desktop); i++) {
    const r = rng();
    layer.push(r < layers[0].share ? 0 : r < layers[0].share + layers[1].share ? 1 : 2);
    seed.push(rng(), rng(), rng(), rng() < glint.share ? 1 : 0);
  }
  return { seed, layer };
}

/** The beam's plane in px: wide enough for the 88px beam plus its outer glow, from above the page (STREAM.beamTop) to the core. */
export const BEAM_PLANE = { width: 240, top: -STREAM.beamTop.y, bottom: -CORE_Y } as const;

export const beamMaterial = (palette: Palette) =>
  createBeamMaterial(
    { cyan: palette["vex-cyan"], ice: palette.ice, light: palette.light, dusk: palette["dusk-pink"] },
    BEAM_PLANE.width,
    BEAM_PLANE.top,
    STREAM.beamTop.fade,
    BEAM_PLANE.bottom,
    pulseUniforms,
    // Sheet level in px, up positive (the beam shader's py).
    { sheetPx: -(STREAM.emitter.cy + STREAM.emitter.well.drop), ...STREAM.end.throat },
  );
