import { InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute } from "three";
import { pick, range, seededRandom, type Rng } from "./random";
import { STREAM } from "./streamSpec";

/**
 * The data disks around the stream (DESIGN.md "Data disks"), after the rings in Destiny's Vex Network:
 * flat, concentric bands of tiny broken data segments.
 *
 * A disk is a handful of bands. A band is only a strip (radii, how many cells around and
 * across, how many of them are lit); the segments themselves are drawn by the shader
 * (createDiskMaterial). So every disk on the page is one small instanced geometry: nothing to
 * build cell by cell while the page loads, and each band can turn at its own speed.
 */

type DiskType = 1 | 2 | 3 | 4 | 5;

/** Seconds per full turn, per disk type (DESIGN.md "Ambient stream motion"). */
const TURN_PERIOD: Record<DiskType, number> = { 1: 40, 2: 55, 3: 70, 4: 60, 5: 90 };

/** Steps along each half circle. The rim is a polygon: at 96 it stays within 0.1px of the circle. */
const SEGMENTS = 96;

type Tint = "cyan" | "ice" | "magenta";
const TINT: Record<Tint, number> = { cyan: 0, ice: 1, magenta: 2 };

/** One strip of data cells around the beam. Lengths in Figma px. */
type Band = {
  /** Inner and outer radius. */
  r0: number;
  r1: number;
  /** Cells around the circle. */
  cells: number;
  /** Rows of cells across the band. */
  rows?: number;
  /** Cells per sector: each sector has its own density, some are empty, so the band looks broken up. */
  sector?: number;
  /** Share of lit cells. */
  density?: number;
  /** Lit share of a cell's length; the rest is the gap to the next one. */
  duty?: number;
  /** Cells per character: leaves every nth column dark, so a band of tiny cells reads like glyphs. 0 = off. */
  glyph?: number;
  alpha: number;
  tint?: Tint;
  /** Drawn on top of the disk's other bands. */
  over?: boolean;
  /** Speed relative to the disk; negative counter-rotates. */
  turn?: number;
};

const around = (r: number, cellPx: number, multiple = 1) => Math.max(1, Math.round((Math.PI * 2 * r) / cellPx / multiple)) * multiple;

/** Bands of one disk with outer radius `r`. */
function bandsFor(type: DiskType, r: number, rng: Rng): Band[] {
  switch (type) {
    case 1: {
      // Small, thin: 3–4 long segments and a hairline.
      const cells = pick(rng, [3, 4] as const);
      const duty = range(rng, 0.6, 0.8);
      return [
        { r0: r - 6, r1: r, cells, duty, alpha: 0.95 },
        { r0: r - 15, r1: r - 11, cells: around(r, 7, 8), sector: 8, density: 0.7, alpha: 0.5, turn: -1 },
      ];
    }
    case 2: {
      // Small, thick: a ladder of many small segments.
      const cells = around(r, 8, 9);
      return [
        { r0: r - 20, r1: r, cells, rows: 2, sector: 9, density: 0.94, duty: 0.7, alpha: 0.95 },
        { r0: r - 30, r1: r - 26, cells: around(r, 5, 10), sector: 10, density: 0.75, alpha: 0.5, turn: -0.8 },
      ];
    }
    case 3:
      // Medium, thin, nearly transparent: fine glyphs between two broken hairlines.
      return [
        { r0: r - 24, r1: r - 4, cells: around(r, 5, 30), rows: 3, sector: 15, density: 0.6, glyph: 5, duty: 0.8, alpha: 0.6 },
        { r0: r, r1: r + 4, cells: around(r, 9, 12), sector: 12, density: 0.8, duty: 0.8, alpha: 0.55, turn: -0.6 },
        { r0: r - 34, r1: r - 30, cells: around(r, 6, 10), sector: 10, density: 0.6, alpha: 0.4, turn: -0.6 },
      ];
    case 4: {
      // Medium, thick: the full data disk. Ladder rim, glyph track, inner ladder, loose machinery.
      const rim = around(r, 11, 8);
      const inner = r - 64;
      return [
        { r0: r - 22, r1: r, cells: rim, rows: 2, sector: 8, density: 0.92, duty: 0.76, alpha: 0.95 },
        { r0: r - 50, r1: r - 26, cells: around(r - 38, 5, 30), rows: 3, sector: 15, density: 0.62, glyph: 5, duty: 0.85, alpha: 0.95, turn: -0.7 },
        { r0: inner, r1: inner + 9, cells: around(inner, 7, 12), sector: 12, density: 0.9, duty: 0.7, alpha: 0.9, turn: 0.5 },
        { r0: r + 7, r1: r + 11, cells: around(r, 5, 14), sector: 14, density: 0.5, alpha: 0.5, turn: -1.2 },
        // Machinery: a few thick plates across the rim, now and then a magenta one.
        { r0: r - 27, r1: r + 4, cells: 44, density: 0.12, duty: 0.6, alpha: 0.8, tint: "ice", over: true },
        { r0: r - 24, r1: r + 2, cells: 40, density: 0.035, duty: 0.7, alpha: 0.95, tint: "magenta", over: true },
      ];
    }
    case 5: {
      // Large: 1–3 fine broken lines, wide around the stream.
      const lines = pick(rng, [1, 2, 3] as const);
      return Array.from({ length: lines }, (_, i) => ({
        r0: r + i * 9,
        r1: r + i * 9 + 4,
        cells: around(r, 8 - i * 1.5, 16),
        sector: 16,
        density: 0.85 - i * 0.22,
        duty: 0.8,
        alpha: 0.75 - i * 0.12,
        turn: i % 2 ? -0.8 : 1,
      }));
    }
  }
}

/** Outer radius range per type, px. Nested types never touch: small < medium < large. */
const RADIUS: Record<DiskType, readonly [number, number]> = {
  1: [72, 100],
  2: [84, 104],
  3: [150, 214],
  4: [178, 222],
  5: [290, 460],
};

/** Which types sit inside each other on one level: 1–3, mixed at random. */
const NESTS: ReadonlyArray<readonly DiskType[]> = [[2, 4], [1, 3], [4, 5], [1, 4], [2, 3, 5], [2], [3, 5], [1, 4, 5]];

type Placed = Band & { y: number; spin: number; seed: number };

function placeDisks(seed: number): Placed[] {
  const rng = seededRandom(seed);
  const placed: Placed[] = [];
  let nest = 0;
  for (const [top, bottom, levels] of STREAM.disks.clusters) {
    const clusterDir = rng() < 0.5 ? 1 : -1;
    for (let l = 0; l < levels; l++) {
      const y = top + ((bottom - top) * l) / (levels - 1);
      // Walk through the nests with a random skip: mixed, but never the same level twice in a row.
      nest = (nest + 1 + Math.floor(rng() * 3)) % NESTS.length;
      const types = NESTS[nest]!.filter((t) => y < STREAM.disks.smallBelow || t <= 2);
      for (const type of types.length ? types : ([1] as const)) {
        const spin = ((Math.PI * 2) / (TURN_PERIOD[type] * range(rng, 0.8, 1.2))) * clusterDir * (l % 2 ? -1 : 1);
        for (const band of bandsFor(type, range(rng, ...RADIUS[type]), rng)) {
          placed.push({ ...band, y, spin: spin * (band.turn ?? 1), seed: Math.floor(rng() * 512) });
        }
      }
    }
  }
  // Lowest first: the camera looks down, so higher disks cover lower ones.
  return placed.sort((a, b) => b.y - a.y);
}

/** Every disk of the stream as one instanced half-circle strip (see createDiskMaterial). */
export function buildDiskGeometry(seed = 20261024) {
  const bands = placeDisks(seed);
  const g = new InstancedBufferGeometry();

  // x = along the half circle (−0.5..0.5), y = across the band (0 inner, 1 outer).
  const pos = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const index = new Uint16Array(SEGMENTS * 6);
  for (let i = 0; i <= SEGMENTS; i++) {
    const x = i / SEGMENTS - 0.5;
    pos.set([x, 0, 0, x, 1, 0], i * 6);
    if (i < SEGMENTS) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
  }
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setIndex(new BufferAttribute(index, 1));

  const attribute = (name: string, size: number, values: (b: Placed) => number[]) =>
    g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(bands.flatMap(values)), size));
  attribute("aShape", 3, (b) => [b.r0, b.r1, (b.over ? 0.5 : 0) - b.y]);
  attribute("aCells", 4, (b) => [b.cells, b.rows ?? 1, b.sector ?? 1, b.seed]);
  attribute("aLook", 4, (b) => [b.density ?? 1, b.duty ?? 0.7, b.glyph ?? 0, b.alpha]);
  attribute("aTurn", 2, (b) => [b.spin, TINT[b.tint ?? "cyan"]]);
  g.instanceCount = bands.length;
  return g;
}
